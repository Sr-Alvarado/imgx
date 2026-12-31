export interface Pixels {
  data: Uint8ClampedArray<ArrayBuffer>
  width: number
  height: number
}

export interface Raster {
  readonly width: number
  readonly height: number
  readonly pixels: Uint8Array
  asPng(): Uint8Array
}

export interface RasterOptions {
  scale?: number
  crop?: { left: number; top: number; right: number; bottom: number }
}

export interface DrawableImage {
  bytes: Uint8Array
  mimeType: 'image/png' | 'image/jpeg' | 'image/svg+xml'
}

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_IMAGE_SIDE = 2000
export const QUALITY = 90
