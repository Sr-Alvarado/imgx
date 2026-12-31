import { expose, transfer } from 'comlink'
import { z } from 'zod'
import { es } from 'zod/locales'
import type { Assets, TemplateSource } from '../../../src/core/assets'
import { drawImage, planImages, prepareImages } from '../../../src/core/pipeline'
import { loadTemplate } from '../../../src/core/template'
import type { OutputFormat } from '../../../src/types'
import { request, type ApiFailure } from '../api'
import type { FieldSchema } from '../studio/data'

export interface Job {
  token: string
  template: string
  files: Map<string, File>
}

export interface TemplateDetails {
  isCarousel: boolean
  textVariables: string[]
  schema: FieldSchema
}

export type Answer<Result> = { result: Result } | { failure: ApiFailure }

z.config(es())

const PDF_SIGNATURE = '%PDF-'
const sources = new Map<string, Promise<TemplateSource>>()

const isPdf = (bytes: Uint8Array) => new TextDecoder().decode(bytes.subarray(0, 5)) === PDF_SIGNATURE

const fetchDirectly = (url: string) => fetch(url).then(response => response.ok ? response.bytes() : undefined, () => undefined)

const jobAssets = ({ token, files }: Job): Assets => ({
  template(name) {
    const source = sources.get(name) ?? request(token, `/v1/templates/${name}/source`).then(response => response.json())
    sources.set(name, source)
    source.catch(() => sources.delete(name))
    return source
  },
  font: async name => (await request(token, `/v1/fonts/${name}`)).arrayBuffer(),
  async image(path) {
    const file = files.get(path)
    if (file) {
      const bytes = await file.bytes()
      return isPdf(bytes) ? (await request(token, '/v1/images/pdf', { method: 'POST', body: bytes })).bytes() : bytes
    }
    const bytes = /^(https?:\/\/|data:)/.test(path) ? await fetchDirectly(path) : undefined
    return bytes && !isPdf(bytes) ? bytes : (await request(token, `/v1/images?source=${encodeURIComponent(path)}`)).bytes()
  },
})

const valueAt = (data: any, path: string) => path.split('.').reduce((value, key) => value?.[key], data)

const answering = <Input extends unknown[], Result>(task: (...input: Input) => Promise<Result>, data: (...input: Input) => unknown = () => undefined) =>
  async (...input: Input): Promise<Answer<Result>> => {
    try {
      return { result: await task(...input) }
    } catch (err: any) {
      const fields = err.errors?.map(({ path, message }: { path: string; message: string }) =>
        ({ path, message: valueAt(data(...input), path) === undefined ? 'Falta este campo' : message }))
      return { failure: { code: err.code ?? 'INVALID_INPUT', message: err.message, fields } }
    }
  }

const engine = {
  describe: answering(async (job: Job): Promise<TemplateDetails> => {
    const template = await loadTemplate(job.template, jobAssets(job))
    return {
      isCarousel: 'slides' in template,
      textVariables: 'slides' in template ? [] : template.textVariables ?? [],
      schema: z.toJSONSchema(template.schema, { io: 'input', unrepresentable: 'any' }) as FieldSchema,
    }
  }),
  slides: answering(async (job: Job, data: Record<string, unknown>): Promise<number[]> => {
    const assets = jobAssets(job)
    const images = await planImages(job.template, await loadTemplate(job.template, assets), data, { assets })
    return images.map(({ number }) => number!)
  }, (_, data) => data),
  draw: answering(async (job: Job, data: Record<string, unknown>, format: OutputFormat, fit: string[], slide?: number): Promise<Uint8Array<ArrayBuffer>> => {
    const options = { assets: jobAssets(job), fit, only: slide === undefined ? undefined : [slide] }
    const { value: image } = await prepareImages(job.template, await loadTemplate(job.template, options.assets), data, options).next()
    const bytes = new Uint8Array(await drawImage(image!, format, options))
    return transfer(bytes, [bytes.buffer])
  }, (_, data) => data),
}

export type Engine = typeof engine

expose(engine)
postMessage('ready')
