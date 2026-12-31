import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { z } from 'zod'

export interface Env {
  Variables: { owner: string }
}

export const failure = (status: 400 | 403 | 404 | 409 | 422, code: string, message: string) =>
  new HTTPException(status, { res: Response.json({ error: { code, message } }, { status }) })

export const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw failure(400, 'INVALID_REQUEST', z.prettifyError(parsed.error))
  return parsed.data
}

export const readJson = <T>(c: Context, schema: z.ZodType<T>) =>
  c.req.json().catch(() => { throw failure(400, 'INVALID_JSON', 'The body is not valid JSON') }).then(value => parse(schema, value))
