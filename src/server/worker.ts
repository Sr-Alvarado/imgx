import { describeTemplate } from '../core/describe-template.js'
import { publicImages } from '../core/image-reader.js'
import { checkOptions, drawImage, prepareImages } from '../core/pipeline.js'
import { listTemplates, loadTemplate } from '../core/template-loader.js'
import { globalFontsDir, globalTemplatesDir } from '../core/xdg.js'
import type { OutputFormat } from '../types/index.js'
import { allowOnlyPublicNetwork } from './public-network.js'

export interface RenderTask {
  name: string
  data: Record<string, unknown>
  format: OutputFormat
  only?: number[]
  fit: string[]
}

export interface Failure {
  status: 404 | 422
  error: { code: string; message: string; fields?: Array<{ path: string; message: string }> }
}

const INPUT_ERRORS = ['VALIDATION_ERROR', 'IMAGE_NOT_FOUND', 'IMAGE_CORRUPT', 'PDF_UNREADABLE']
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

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

export const list = answering(() => listTemplates(globalTemplatesDir))

export const describe = answering(async (name: string) => describeTemplate(await loadTemplate(name, globalTemplatesDir)))

export const render = answering(async ({ name, data, format, only, fit }: RenderTask) => {
  const options = { templatesDir: globalTemplatesDir, fontsDir: globalFontsDir, readImage: publicImages(MAX_IMAGE_BYTES), only, fit }
  const template = await loadTemplate(name, globalTemplatesDir)
  checkOptions(name, template, options)
  const images: Array<{ slide?: number; content: Uint8Array }> = []
  for await (const image of prepareImages(name, template, data, options)) {
    images.push({ slide: image.number, content: await drawImage(image, format, options) })
  }
  return images
})
