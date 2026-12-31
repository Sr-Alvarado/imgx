import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'
import { pointerTo, problem, type Failure } from './failure.js'

export interface Env {
  Variables: { owner: string }
}

export const failure = (status: Failure['status'], code: string, detail: string, errors?: Failure['errors']) =>
  new HTTPException(status, { res: Response.json(problem({ status, code, detail, errors }), { status }) })

export const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw failure(400, 'INVALID_REQUEST', z.prettifyError(parsed.error), parsed.error.issues.map(({ path, message }) => ({ pointer: pointerTo(path), detail: message })))
  return parsed.data
}

export const readJson = <T>(c: Context, schema: z.ZodType<T>) =>
  c.req.json().catch(() => { throw failure(400, 'INVALID_JSON', 'The body is not valid JSON') }).then(value => parse(schema, value))
