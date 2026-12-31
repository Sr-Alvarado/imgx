import { fetchCanvaDesign } from '../core/canva-design.js'
import { importCanvaPage } from '../core/canva-import.js'
import { canvaTemplate, type CanvaTemplateDocument } from '../core/canva-template.js'
import { describeTemplate } from '../core/describe-template.js'
import { publicImages } from '../core/image-reader.js'
import { checkOptions, drawImage, prepareImages } from '../core/pipeline.js'
import { listTemplates, loadTemplate } from '../core/template-loader.js'
import { globalFontsDir, globalTemplatesDir } from '../core/xdg.js'
import type { OutputFormat } from '../types/index.js'
import { CanvaPageNotFoundError } from '../utils/errors.js'
import { allowOnlyPublicNetwork } from './public-network.js'

export interface TemplateReference {
  name: string
  document?: CanvaTemplateDocument
}

export interface ImportTask {
  name: string
  url: string
  page: number
}

export interface RenderTask extends TemplateReference {
  data: Record<string, unknown>
  format: OutputFormat
  only?: number[]
  fit: string[]
}

export interface Failure {
  status: 404 | 422
  error: { code: string; message: string; fields?: Array<{ path: string; message: string }> }
}

const INPUT_ERRORS = ['VALIDATION_ERROR', 'IMAGE_NOT_FOUND', 'IMAGE_CORRUPT', 'PDF_UNREADABLE', 'CANVA_PAGE_UNREADABLE', 'CANVA_UNSUPPORTED', 'CANVA_DOWNLOAD_FAILED', 'CANVA_PAGE_NOT_FOUND']

allowOnlyPublicNetwork()

const answering = <Input, Output>(task: (input: Input) => Promise<Output>) => async (input: Input): Promise<{ result: Output } | Failure> => {
  try {
    return { result: await task(input) }
  } catch (err: any) {
    if (err.code === 'TEMPLATE_NOT_FOUND') return { status: 404, error: { code: err.code, message: 'Template not found' } }
    if (INPUT_ERRORS.includes(err.code) || err.constructor === Error) {
      return { status: 422, error: { code: err.code ?? 'INVALID_INPUT', message: err.message, fields: err.errors } }
    }
    throw err
  }
}

const load = async ({ name, document }: TemplateReference) => document ? canvaTemplate(document) : loadTemplate(name, globalTemplatesDir)

export const list = answering(() => listTemplates(globalTemplatesDir))

export const describe = answering(async (reference: TemplateReference) => describeTemplate(await load(reference)))

export const importCanva = answering(async ({ name, url, page }: ImportTask) => {
  const design = await fetchCanvaDesign(url)
  if (!design.pages[page - 1]) throw new CanvaPageNotFoundError(String(page), design.pages.length)
  return importCanvaPage(design, page - 1, name)
})

export const render = answering(async ({ name, document, data, format, only, fit }: RenderTask) => {
  const options = { templatesDir: globalTemplatesDir, fontsDir: globalFontsDir, readImage: publicImages, only, fit }
  const template = await load({ name, document })
  checkOptions(name, template, options)
  const images: Array<{ slide?: number; content: Uint8Array }> = []
  for await (const image of prepareImages(name, template, data, options)) {
    images.push({ slide: image.number, content: await drawImage(image, format, options) })
  }
  return images
})
