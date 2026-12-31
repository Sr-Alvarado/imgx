import { createClerkClient } from '@clerk/backend'
import { isClerkAPIResponseError } from '@clerk/backend/errors'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { bearerAuth } from 'hono/bearer-auth'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { logger } from 'hono/logger'
import { Piscina } from 'piscina'
import { z } from 'zod'
import { bootstrap } from '../core/bootstrap.js'
import { parseSlideNumbers } from '../core/carousel.js'
import { OUTPUT_FORMATS } from '../types/index.js'
import type * as worker from './worker.js'
import type { RenderTask } from './worker.js'

const CONTENT_TYPES = { png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }
const MAX_BODY_BYTES = 15 * 1024 * 1024
const MAX_WAITING = 20
const TIMEOUT_MS = 120_000

const env = z.object({ PORT: z.coerce.number().default(3000), CLERK_SECRET_KEY: z.string().min(1) }).parse(process.env)
const query = z.object({
  format: z.enum(OUTPUT_FORMATS).default('png'),
  slides: z.string().transform(parseSlideNumbers).optional(),
  fit: z.string().transform(value => value.split(',')).default([]),
}).strict()
const body = z.record(z.string(), z.unknown())

await bootstrap()
const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
const pool = new Piscina({
  filename: new URL('./worker.js', import.meta.url).href,
  minThreads: 1,
  maxThreads: 1,
  maxQueue: MAX_WAITING,
})

const failure = (status: 400 | 401 | 413 | 503 | 504, code: string, message: string) =>
  new HTTPException(status, { res: Response.json({ error: { code, message } }, { status }) })

async function run<Task extends keyof typeof worker>(name: Task, input?: Parameters<(typeof worker)[Task]>[0]) {
  if (pool.queueSize >= MAX_WAITING) throw failure(503, 'BUSY', 'Too many images waiting: try again in a moment')
  const answer: Awaited<ReturnType<(typeof worker)[Task]>> = await pool.run(input, { name, signal: AbortSignal.timeout(TIMEOUT_MS) })
    .catch((err) => { throw err.name === 'AbortError' ? failure(504, 'TIMEOUT', `Not finished after ${TIMEOUT_MS / 1000} s`) : err })
  if ('error' in answer) throw new HTTPException(answer.status, { res: Response.json({ error: answer.error }, { status: answer.status }) })
  return answer.result as Extract<Awaited<ReturnType<(typeof worker)[Task]>>, { result: unknown }>['result']
}

const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw failure(400, 'INVALID_REQUEST', z.prettifyError(parsed.error))
  return parsed.data
}

async function verifyToken(key: string): Promise<boolean> {
  try {
    await clerk.apiKeys.verify(key)
    return true
  } catch (err) {
    if (isClerkAPIResponseError(err) && [400, 404, 422].includes(err.status)) return false
    throw err
  }
}

const unauthorized = { message: { error: { code: 'UNAUTHORIZED', message: 'Send a valid API key: Authorization: Bearer <key>' } } }

const app = new Hono()
app.use(logger())
app.get('/health', c => c.json({ ok: true }))
app.use('/v1/*', bearerAuth({ verifyToken, noAuthenticationHeader: unauthorized, invalidAuthenticationHeader: unauthorized, invalidToken: unauthorized }))
app.get('/v1/templates', async c => c.json(await run('list')))
app.get('/v1/templates/:name{[\\w-]+}', async c => c.json(await run('describe', c.req.param('name'))))
app.post(
  '/v1/render/:name{[\\w-]+}',
  bodyLimit({ maxSize: MAX_BODY_BYTES, onError: () => { throw failure(413, 'TOO_LARGE', `Data over ${MAX_BODY_BYTES / 1024 / 1024} MB`) } }),
  async (c) => {
    const { format, slides, fit } = parse(query, c.req.query())
    const data = parse(body, await c.req.json().catch(() => { throw failure(400, 'INVALID_JSON', 'The body is not valid JSON') }))
    const images = await run('render', { name: c.req.param('name'), data, format, only: slides, fit } satisfies RenderTask)
    const contentType = CONTENT_TYPES[format]
    if (images[0].slide === undefined) return c.body(images[0].content as Uint8Array<ArrayBuffer>, 200, { 'Content-Type': contentType })
    return c.json({
      images: images.map(({ slide, content }) => ({ slide, contentType, base64: Buffer.from(content).toString('base64') })),
    })
  },
)
app.notFound(c => c.json({ error: { code: 'NOT_FOUND', message: 'Unknown address' } }, 404))
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse()
  console.error(err)
  return c.json({ error: { code: 'INTERNAL', message: 'Something failed on the server' } }, 500)
})

const server = serve({ fetch: app.fetch, port: env.PORT }, ({ port }) => console.log(`imgx API on port ${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(() => process.exit()))
