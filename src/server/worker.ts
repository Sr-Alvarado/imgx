import type { CanvaTemplateDocument } from '../core/canva-template.js'
import { localAssets, onlyBackgrounds } from '../core/local-assets.js'
import { checkOptions, drawImage, prepareImages } from '../core/pipeline.js'
import { loadTemplate, openTemplate } from '../core/template.js'
import type { OutputFormat } from '../types/index.js'
import { requestFailure, type Failure } from './failure.js'
import { allowOnlyPublicNetwork } from './public-network.js'

export interface RenderTask {
  name: string
  document?: CanvaTemplateDocument
  data: Record<string, unknown>
  format: OutputFormat
  only?: number[]
  fit: string[]
}

export interface RenderedImage {
  slide?: number
  content: Uint8Array<ArrayBuffer>
}

allowOnlyPublicNetwork()
const assets = localAssets(onlyBackgrounds)

export default async function render({ name, document, data, format, only, fit }: RenderTask): Promise<RenderedImage[] | Failure> {
  try {
    const options = { assets, only, fit }
    const template = document ? openTemplate(name, { document }) : await loadTemplate(name, assets)
    checkOptions(name, template, options)
    const images: RenderedImage[] = []
    for await (const image of prepareImages(name, template, data, options)) {
      images.push({ slide: image.number, content: new Uint8Array(await drawImage(image, format, options)) })
    }
    return images
  } catch (err: any) {
    const failure = requestFailure(err)
    if (failure) return failure
    if (err.constructor === Error) return { status: 422, error: { code: 'INVALID_INPUT', message: err.message } }
    throw err
  }
}
