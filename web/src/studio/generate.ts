import type { OutputFormat } from '../../../src/types'
import type { ApiFailure } from '../api'
import { describeError } from '../engine/messages'
import type { EnginePool } from '../engine/pool'
import type { Job } from '../engine/worker'
import { buildData, fillRow, type FieldSchema, type FormObject, type Row } from './data'

export const FORMATS: Record<OutputFormat, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', pdf: 'application/pdf' }

export interface Picture {
  name: string
  url: string
  blob: Blob
}

export interface Problem {
  row: number
  message: string
  fields: Array<{ path: string; message: string }>
}

export interface Order {
  job: () => Promise<Job>
  isCarousel: boolean
  schema: FieldSchema
  form: FormObject
  rows: Row[]
  format: OutputFormat
  fit: string[]
  fileName: string
}

interface Progress {
  onPicture: (picture: Picture, position: number) => void
  onProblem: (problem: Problem) => void
  onDone: (rows: number) => void
}

const UNSAFE = /[\\/:*?"<>|\p{Cc}]+/gu

export async function generate(pool: EnginePool, order: Order, { onPicture, onProblem, onDone }: Progress): Promise<void> {
  const names = new Map<string, number>()
  const unique = (name: string) => {
    const times = (names.get(name) ?? 0) + 1
    names.set(name, times)
    return times > 1 ? `${name} (${times})` : name
  }

  await Promise.all(order.rows.map(async (cells, index) => {
    const row = index + 1
    const vars = { fila: String(row), ...cells }
    const data = buildData(order.schema, fillRow(order.form, vars))
    const name = unique(fillRow(order.fileName, vars).replace(UNSAFE, '-').trim() || String(row))
    const report = (failure: ApiFailure) => onProblem({ row, message: failure.fields ? '' : describeError(failure), fields: failure.fields ?? [] })

    const plan = order.isCarousel ? await pool.run(async engine => engine.slides(await order.job(), data)) : { result: [undefined] }
    if ('failure' in plan) report(plan.failure)
    else {
      await Promise.all(plan.result.map(async (slide) => {
        const drawn = await pool.run(async engine => engine.draw(await order.job(), data, order.format, order.fit, slide))
        if ('failure' in drawn) return report(drawn.failure)
        const blob = new Blob([drawn.result], { type: FORMATS[order.format] })
        onPicture({ name: `${name}${slide ? `-${slide}` : ''}.${order.format}`, url: URL.createObjectURL(blob), blob }, index * 1000 + (slide ?? 0))
      }))
    }
    onDone(1)
  }))
}
