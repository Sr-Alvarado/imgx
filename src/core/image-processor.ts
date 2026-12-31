import { toDrawable } from '#platform'
import type { DrawableImage } from '../platform/types.js'
import { ImageCorruptError } from '../utils/errors.js'
import type { Assets } from './assets.js'
import { dataUri } from './base64.js'
import { ImageSource } from './image-field.js'

export async function drawableImage(path: string, assets: Assets): Promise<DrawableImage> {
  const bytes = await assets.image(path)
  return toDrawable(bytes).catch(() => { throw new ImageCorruptError(path.slice(0, 200)) })
}

export async function processImages(value: any, assets: Assets): Promise<any> {
  if (value instanceof ImageSource) {
    const { bytes, mimeType } = await drawableImage(value.path, assets)
    return dataUri(mimeType, bytes)
  }
  if (Array.isArray(value)) return Promise.all(value.map(entry => processImages(entry, assets)))
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(await Promise.all(
    Object.entries(value).map(async ([key, entry]) => [key, await processImages(entry, assets)]),
  ))
}
