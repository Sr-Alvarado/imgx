import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { fileExists, resolvePath } from '../utils/paths.js'
import { ImageNotFoundError, ImageCorruptError } from '../utils/errors.js'
import { warning } from '../utils/logger.js'
import { ImageSource } from './image-field.js'
import { isPdf, pdfToSvg } from './pdf-input.js'
import { globalBackgroundsDir } from './xdg.js'

const MAX_SIZE_BYTES = 10 * 1024 * 1024
const SUPPORTED_FORMATS = ['jpg', 'jpeg', 'png', 'svg']
const CONVERT_FORMATS = ['bmp', 'tiff', 'tif', 'webp', 'gif']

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

async function processSingleImage(value: string, cwd: string): Promise<string> {
  let buffer: Buffer

  if (isUrl(value)) {
    buffer = await fetchImage(value)
  } else {
    let fullPath = resolvePath(cwd, value)
    if (!(await fileExists(fullPath))) fullPath = resolvePath(globalBackgroundsDir, value)
    if (!(await fileExists(fullPath))) throw new ImageNotFoundError(value)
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

export async function processImages(value: any, cwd: string): Promise<any> {
  if (value instanceof ImageSource) return processSingleImage(value.path, cwd)
  if (Array.isArray(value)) return Promise.all(value.map(entry => processImages(entry, cwd)))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(await Promise.all(
    Object.entries(value).map(async ([key, entry]) => [key, await processImages(entry, cwd)]),
  ))
}
