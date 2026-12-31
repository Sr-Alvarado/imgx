import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'
import { MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, QUALITY, type DrawableImage, type Pixels, type Raster, type RasterOptions } from './types.js'

const MIME_TYPES: Partial<Record<string, DrawableImage['mimeType']>> = { png: 'image/png', jpeg: 'image/jpeg', svg: 'image/svg+xml' }

export const loadPdfDocument = async () => (await import('pdfkit')).default

export function rasterize<Result>(svg: string, { scale = 1, crop }: RasterOptions, read: (raster: Raster) => Result): Result {
  return read(new Resvg(svg, { fitTo: { mode: 'zoom', value: scale }, crop }).render())
}

export function imageSize(svg: string): { width: number; height: number } {
  return new Resvg(svg).getBBox()!
}

export async function encode({ data, width, height }: Pixels, format: 'jpg' | 'webp'): Promise<Uint8Array> {
  const image = sharp(data, { raw: { width, height, channels: 4 } })
  return format === 'jpg' ? image.jpeg({ quality: QUALITY }).toBuffer() : image.webp({ quality: QUALITY }).toBuffer()
}

export async function toDrawable(bytes: Uint8Array): Promise<DrawableImage> {
  const { format, orientation = 1 } = await sharp(bytes).metadata()
  const mimeType = MIME_TYPES[format]
  if (mimeType && orientation === 1 && bytes.length <= MAX_IMAGE_BYTES) return { bytes, mimeType }

  const image = sharp(bytes).rotate()
  if (bytes.length > MAX_IMAGE_BYTES) image.resize(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE, { fit: 'inside' })
  return mimeType === 'image/jpeg'
    ? { bytes: await image.jpeg({ quality: QUALITY }).toBuffer(), mimeType }
    : { bytes: await image.png().toBuffer(), mimeType: 'image/png' }
}
