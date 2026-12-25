import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { fileExists, resolvePath } from '../utils/paths.js'
import { ImageNotFoundError, ImageCorruptError } from '../utils/errors.js'
import { warning } from '../utils/logger.js'
import { isPdf, pdfToSvg } from './pdf-input.js'

const MAX_SIZE_BYTES = 10 * 1024 * 1024
const SUPPORTED_FORMATS = ['jpg', 'jpeg', 'png', 'svg']
const CONVERT_FORMATS = ['bmp', 'tiff', 'tif', 'webp', 'gif']

function isImageField(fieldName: string): boolean {
  const imageKeywords = ['image', 'img', 'photo', 'avatar', 'logo', 'icon', 'banner', 'thumbnail', 'watermark']
  return imageKeywords.some(kw => fieldName.toLowerCase().includes(kw))
}

function getMimeType(format: string): string {
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    svg: 'image/svg+xml',
  }
  return map[format] ?? 'image/png'
}

function isUrl(path: string): boolean {
  return path.startsWith('http://') || path.startsWith('https://')
}

async function fetchImage(url: string): Promise<Buffer> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new ImageNotFoundError(url)
    return Buffer.from(await response.arrayBuffer())
  } finally {
    clearTimeout(timeout)
  }
}

async function processSingleImage(
  value: string,
  cwd: string,
  fieldName = '',
): Promise<string> {
  let buffer: Buffer

  if (isUrl(value)) {
    buffer = await fetchImage(value)
  } else {
    let fullPath = resolvePath(cwd, value)
    const isBackgroundField = ['bgimage', 'backgroundimage'].includes(fieldName.toLowerCase())

    if (!(await fileExists(fullPath)) && isBackgroundField) {
      const backgroundPath = join(homedir(), '.config', 'imgx', 'backgrounds', value)
      if (await fileExists(backgroundPath)) fullPath = backgroundPath
    }

    if (!(await fileExists(fullPath))) {
      throw new ImageNotFoundError(value)
    }
    buffer = await readFile(fullPath)
  }

  if (isPdf(buffer)) {
    return `data:image/svg+xml;base64,${(await pdfToSvg(buffer, value)).toString('base64')}`
  }

  let format: string
  try {
    const metadata = await sharp(buffer).metadata()
    format = metadata.format ?? 'png'

    if (!SUPPORTED_FORMATS.includes(format) && CONVERT_FORMATS.includes(format)) {
      const result = await sharp(buffer).png().toBuffer({ resolveWithObject: true })
      buffer = result.data
      format = result.info.format
    }

    if (buffer.length > MAX_SIZE_BYTES) {
      warning(`Image ${value} is ${(buffer.length / 1024 / 1024).toFixed(1)}MB, resizing...`)
      const result = await sharp(buffer).resize(2000, 2000, { fit: 'inside' }).toBuffer({ resolveWithObject: true })
      buffer = result.data
      format = result.info.format
    }
  } catch (err: any) {
    if (err.code === 'IMAGE_NOT_FOUND') throw err
    throw new ImageCorruptError(value)
  }

  const base64 = buffer.toString('base64')
  const mime = getMimeType(format)
  return `data:${mime};base64,${base64}`
}

export async function processImages(
  data: Record<string, unknown>,
  schema: any,
  cwd: string,
): Promise<Record<string, unknown>> {
  const result = { ...data }
  const shape = schema.shape ?? {}

  for (const [key, _zodType] of Object.entries(shape)) {
    const value = result[key]
    if (isImageField(key) && typeof value === 'string') {
      result[key] = await processSingleImage(value, cwd, key)
    } else if (Array.isArray(value)) {
      // arrays of objects: process their image fields too (e.g. items[].photo)
      result[key] = await Promise.all(value.map(entry => processNested(entry, cwd)))
    } else {
      // objects: same (e.g. brand.image)
      result[key] = await processNested(value, cwd)
    }
  }

  return result
}

async function processNested(entry: unknown, cwd: string): Promise<unknown> {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry
  const out: Record<string, unknown> = { ...(entry as Record<string, unknown>) }
  for (const [key, value] of Object.entries(out)) {
    if (isImageField(key) && typeof value === 'string') {
      out[key] = await processSingleImage(value, cwd, key)
    }
  }
  return out
}
