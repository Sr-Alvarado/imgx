import sharp from 'sharp'
import { ImageCorruptError } from '../utils/errors.js'
import { warning } from '../utils/logger.js'
import { ImageSource } from './image-field.js'
import type { ImageReader } from './image-reader.js'
import { isPdf, pdfToSvg } from './pdf-input.js'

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

async function processSingleImage(value: string, readImage: ImageReader): Promise<string> {
  let buffer = await readImage(value)
  const label = value.slice(0, 200)

  if (isPdf(buffer)) {
    return `data:image/svg+xml;base64,${(await pdfToSvg(buffer, label)).toString('base64')}`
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
      warning(`Image ${label} is ${(buffer.length / 1024 / 1024).toFixed(1)}MB, resizing...`)
      const result = await sharp(buffer).resize(2000, 2000, { fit: 'inside' }).toBuffer({ resolveWithObject: true })
      buffer = result.data
      format = result.info.format
    }
  } catch {
    throw new ImageCorruptError(label)
  }

  const base64 = buffer.toString('base64')
  const mime = getMimeType(format)
  return `data:${mime};base64,${base64}`
}

export async function processImages(value: any, readImage: ImageReader): Promise<any> {
  if (value instanceof ImageSource) return processSingleImage(value.path, readImage)
  if (Array.isArray(value)) return Promise.all(value.map(entry => processImages(entry, readImage)))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(await Promise.all(
    Object.entries(value).map(async ([key, entry]) => [key, await processImages(entry, readImage)]),
  ))
}
