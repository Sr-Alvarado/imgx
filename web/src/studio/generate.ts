import { OUTPUT_FORMATS, type OutputFormat } from '../../../src/types'
import type { ApiFailure } from '../api'
import { describeError } from '../engine/messages'
import type { EnginePool } from '../engine/pool'
import type { Job } from '../engine/worker'

export const FORMATS: Record<OutputFormat, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf' }
export const FORMAT_NAMES = OUTPUT_FORMATS

export interface Item {
  row: number
  name: string
  data: Record<string, unknown>
}

interface Order {
  job: () => Promise<Job>
  isCarousel: boolean
  items: Item[]
  format: OutputFormat
  fit: string[]
  onDone: () => void
}

const UNSAFE = /[\\/:*?"<>|\p{Cc}\s]+/gu
const NAME_LENGTH = 80

export const describeFailure = (failure: ApiFailure) => failure.fields?.map(({ path, message }) => `${path}: ${message}`).join('. ') ?? describeError(failure)

export async function generate(pool: EnginePool, { job, isCarousel, items, format, fit, onDone }: Order) {
  const times = new Map<string, number>()
  const unique = (text: string) => {
    const name = text.replace(UNSAFE, ' ').trim().slice(0, NAME_LENGTH) || 'imagen'
    const count = (times.get(name) ?? 0) + 1
    times.set(name, count)
    return count > 1 ? `${name} (${count})` : name
  }

  const results = await Promise.all(items.map(({ row, name, data }) => ({ row, data, name: unique(name) })).map(async ({ row, name, data }) => {
    const plan = isCarousel ? await pool.run(async engine => engine.slides(await job(), data)) : { result: [undefined] }
    const drawn = 'failure' in plan ? [plan] : await Promise.all(plan.result.map(async (slide) => {
      const answer = await pool.run(async engine => engine.draw(await job(), data, format, fit, slide))
      return 'failure' in answer ? answer : { row, name: `${name}${slide ? `-${slide}` : ''}.${format}`, input: new Blob([answer.result], { type: FORMATS[format] }) }
    }))
    onDone()
    return drawn.map(image => 'failure' in image ? { row, problem: describeFailure(image.failure) } : image)
  }))
  const images = results.flat()
  return {
    files: images.filter(image => 'input' in image),
    problems: images.filter(image => 'problem' in image),
  }
}
