import { expose, transfer } from 'comlink'
import { z } from 'zod'
import { es } from 'zod/locales'
import type { Assets, TemplateSource } from '../../../src/core/assets'
import { inputSchema } from '../../../src/core/describe-template'
import { loadFonts } from '../../../src/core/fonts'
import { drawImage, planImages, prepareImages } from '../../../src/core/pipeline'
import { validateData } from '../../../src/core/schema-validator'
import { loadTemplate } from '../../../src/core/template'
import type { OutputFormat } from '../../../src/types'
import { fetchEmoji, request, type ApiFailure } from '../api'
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
  example: Record<string, unknown>
}

export type FieldProblem = NonNullable<ApiFailure['fields']>[number]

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
  emoji: fetchEmoji,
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

const fieldProblems = (err: any, data: unknown): FieldProblem[] | undefined => err.errors?.map(({ path, message }: FieldProblem) =>
  ({ path, message: valueAt(data, path) === undefined ? 'Falta este campo' : message }))

const answering = <Input extends unknown[], Result>(task: (...input: Input) => Promise<Result>, data: (...input: Input) => unknown = () => undefined) =>
  async (...input: Input): Promise<Answer<Result>> => {
    try {
      return { result: await task(...input) }
    } catch (err: any) {
      return { failure: { code: err.code ?? 'INVALID_INPUT', message: err.message, fields: fieldProblems(err, data(...input)) } }
    }
  }

async function describe(job: Job): Promise<TemplateDetails> {
  const assets = jobAssets(job)
  const template = await loadTemplate(job.template, assets)
  const { example } = await assets.template(job.template)
  const textVariables = 'slides' in template ? [] : template.textVariables ?? []
  return {
    isCarousel: 'slides' in template,
    textVariables,
    example: example ?? Object.fromEntries(textVariables.map(name => [name, name])),
    schema: inputSchema(template) as FieldSchema,
  }
}

async function draw(job: Job, data: Record<string, unknown>, format: OutputFormat, fit: string[], slide?: number): Promise<Uint8Array<ArrayBuffer>> {
  const options = { assets: jobAssets(job), fit, only: slide === undefined ? undefined : [slide] }
  const { value: image } = await prepareImages(job.template, await loadTemplate(job.template, options.assets), data, options).next()
  const bytes = new Uint8Array(await drawImage(image!, format, options))
  return transfer(bytes, [bytes.buffer])
}

const engine = {
  describe: answering(describe),
  cover: answering(async (job: Job) => draw(job, (await describe(job)).example, 'svg', [])),
  check: answering(async (job: Job, rows: Array<Record<string, unknown>>): Promise<FieldProblem[][]> => {
    const assets = jobAssets(job)
    const template = await loadTemplate(job.template, assets)
    if (!('slides' in template)) await loadFonts(template, assets)
    return rows.map((data) => {
      try {
        validateData(template.schema, data)
        return []
      } catch (err) {
        return fieldProblems(err, data) ?? [{ path: '', message: (err as Error).message }]
      }
    })
  }),
  slides: answering(async (job: Job, data: Record<string, unknown>): Promise<number[]> => {
    const assets = jobAssets(job)
    const images = await planImages(job.template, await loadTemplate(job.template, assets), data, { assets })
    return images.map(({ number }) => number!)
  }, (_, data) => data),
  draw: answering(draw, (_, data) => data),
}

export type Engine = typeof engine

expose(engine)
postMessage('ready')
