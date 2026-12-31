import { rasterize } from '#platform'
import type { Pixels, Raster, RasterOptions } from '../platform/types.js'

const TRIM_THRESHOLD = 10

export function straightPixels({ pixels, width, height }: Raster): Pixels {
  const data = new Uint8ClampedArray(pixels)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]
    if (alpha === 0 || alpha === 255) continue
    for (let channel = i; channel < i + 3; channel++) data[channel] = data[channel] * 255 / alpha
  }
  return { data, width, height }
}

function contentBox({ pixels, width, height }: Raster): RasterOptions['crop'] {
  const isContent = (x: number, y: number) => {
    const offset = (y * width + x) * 4
    for (let channel = 0; channel < 4; channel++) if (Math.abs(pixels[offset + channel] - pixels[channel]) > TRIM_THRESHOLD) return true
    return false
  }
  const rowHasContent = (y: number) => { for (let x = 0; x < width; x++) if (isContent(x, y)) return true; return false }

  let top = 0
  while (top < height && !rowHasContent(top)) top++
  if (top === height) return undefined
  let bottom = height
  while (!rowHasContent(bottom - 1)) bottom--
  const columnHasContent = (x: number) => { for (let y = top; y < bottom; y++) if (isContent(x, y)) return true; return false }
  let left = 0
  while (!columnHasContent(left)) left++
  let right = width
  while (!columnHasContent(right - 1)) right--
  return right - left < width || bottom - top < height ? { left, top, right, bottom } : undefined
}

export function rasterizeTrimmed<Result>(svg: string, options: RasterOptions, read: (raster: Raster) => Result): Result {
  const { crop, result } = rasterize(svg, options, (raster) => {
    const box = contentBox(raster)
    return { crop: box, result: box ? undefined : read(raster) }
  })
  return crop ? rasterize(svg, { ...options, crop }, read) : result!
}
