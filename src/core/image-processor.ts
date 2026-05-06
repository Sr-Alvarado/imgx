import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { fileExists, resolvePath } from '../utils/paths.js'
import { ImageNotFoundError, ImageCorruptError } from '../utils/errors.js'
import { warning } from '../utils/logger.js'

const MAX_SIZE_BYTES = 10 * 1024 * 1024
const SUPPORTED_FORMATS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg']
const CONVERT_FORMATS = ['bmp', 'tiff', 'tif']

function isImageField(fieldName: string): boolean {
  const imageKeywords = ['image', 'img', 'photo', 'avatar', 'logo', 'icon', 'banner', 'thumbnail', 'watermark']
  return imageKeywords.some(kw => fieldName.toLowerCase().includes(kw))
}

function getMimeType(format: string): string {
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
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
): Promise<string> {
  let buffer: Buffer

  if (isUrl(value)) {
    buffer = await fetchImage(value)
  } else {
    const fullPath = resolvePath(cwd, value)
    if (!(await fileExists(fullPath))) {
      throw new ImageNotFoundError(value)
    }
    buffer = await readFile(fullPath)
  }

  try {
    const metadata = await sharp(buffer).metadata()

    if (!SUPPORTED_FORMATS.includes(metadata.format ?? '')) {
      if (CONVERT_FORMATS.includes(metadata.format ?? '')) {
        buffer = await sharp(buffer).png().toBuffer()
      }
    }

    if (buffer.length > MAX_SIZE_BYTES) {
      warning(`Image ${value} is ${(buffer.length / 1024 / 1024).toFixed(1)}MB, resizing...`)
      buffer = await sharp(buffer).resize(2000, 2000, { fit: 'inside' }).toBuffer()
    }
  } catch (err: any) {
    if (err.code === 'IMAGE_NOT_FOUND') throw err
    throw new ImageCorruptError(value)
  }

  const metadata = await sharp(buffer).metadata()
  const base64 = buffer.toString('base64')
  const mime = getMimeType(metadata.format ?? 'png')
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
    if (!isImageField(key)) continue
    const value = result[key]
    if (typeof value !== 'string') continue
    result[key] = await processSingleImage(value, cwd)
  }

  return result
}
