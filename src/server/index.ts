import { createClerkClient } from '@clerk/backend'
import { isClerkAPIResponseError } from '@clerk/backend/errors'
import { serve } from '@hono/node-server'
import { Hono, type Context } from 'hono'
import { bearerAuth } from 'hono/bearer-auth'
import { HTTPException } from 'hono/http-exception'
import { logger } from 'hono/logger'
import { Piscina } from 'piscina'
import { z } from 'zod'
import { bootstrap } from '../core/bootstrap.js'
import { parseSlideNumbers } from '../core/carousel.js'
import { OUTPUT_FORMATS } from '../types/index.js'
import type * as worker from './worker.js'
import type { RenderTask } from './worker.js'
import { templateStore } from './template-store.js'

interface Env {
  Variables: { owner: string }
}

const CONTENT_TYPES = { png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }

const env = z.object({ PORT: z.coerce.number().default(3000), CLERK_SECRET_KEY: z.string().min(1), TURSO_DATABASE_URL: z.string().min(1), TURSO_AUTH_TOKEN: z.string().min(1) }).parse(process.env)
const query = z.object({
  format: z.enum(OUTPUT_FORMATS).default('png'),
  slides: z.string().transform(parseSlideNumbers).optional(),
  fit: z.string().transform(value => value.split(',')).default([]),
}).strict()
const body = z.record(z.string(), z.unknown())
const canvaImport = z.object({
  name: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use lowercase letters, numbers and hyphens'),
  url: z.url({ protocol: /^https$/, hostname: /^(www\.)?canva\.(com|link)$/, error: 'use a https://canva.link or https://www.canva.com link' }),
  page: z.int().positive().default(1),
}).strict()

await bootstrap()
const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
const store = await templateStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
const pool = new Piscina({
  filename: new URL('./worker.js', import.meta.url).href,
  minThreads: 1,
  maxThreads: 1,
})

const failure = (status: 400 | 404 | 409, code: string, message: string) =>
  new HTTPException(status, { res: Response.json({ error: { code, message } }, { status }) })

async function run<Task extends keyof typeof worker>(name: Task, input?: Parameters<(typeof worker)[Task]>[0]) {
  const answer: Awaited<ReturnType<(typeof worker)[Task]>> = await pool.run(input, { name })
  if ('error' in answer) throw new HTTPException(answer.status, { res: Response.json({ error: answer.error }, { status: answer.status }) })
  return answer.result as Extract<Awaited<ReturnType<(typeof worker)[Task]>>, { result: unknown }>['result']
}

const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw failure(400, 'INVALID_REQUEST', z.prettifyError(parsed.error))
  return parsed.data
}

const readJson = <T>(c: Context, schema: z.ZodType<T>) =>
  c.req.json().catch(() => { throw failure(400, 'INVALID_JSON', 'The body is not valid JSON') }).then(value => parse(schema, value))

async function verifyToken(key: string, c: Context<Env>): Promise<boolean> {
  try {
    c.set('owner', (await clerk.apiKeys.verify(key)).subject)
    return true
  } catch (err) {
    if (isClerkAPIResponseError(err) && [400, 404, 422].includes(err.status)) return false
    throw err
  }
}

const unauthorized = { message: { error: { code: 'UNAUTHORIZED', message: 'Send a valid API key: Authorization: Bearer <key>' } } }

const app = new Hono<Env>()
app.use(logger())
app.get('/health', c => c.json({ ok: true }))
app.use('/v1/*', bearerAuth({ verifyToken, noAuthenticationHeader: unauthorized, invalidAuthenticationHeader: unauthorized, invalidToken: unauthorized }))
app.get('/v1/templates', async (c) => {
  const [own, shared] = await Promise.all([store.list(c.get('owner')), run('list')])
  return c.json([...own.map(template => ({ ...template, own: true })), ...shared.map(template => ({ ...template, own: false }))])
})
app.post('/v1/templates', async (c) => {
  const { name, url, page } = await readJson(c, canvaImport)
  const taken = failure(409, 'TEMPLATE_EXISTS', `There is already a template called "${name}"`)
  if ((await run('list')).some(template => template.name === name)) throw taken
  const document = await run('importCanva', { name, url, page })
  if (!await store.add(c.get('owner'), name, document)) throw taken
  return c.json(await run('describe', { name, document }), 201)
})
app.get('/v1/templates/:name{[\\w-]+}', async (c) => {
  const name = c.req.param('name')
  return c.json(await run('describe', { name, document: await store.find(c.get('owner'), name) }))
})
app.delete('/v1/templates/:name{[\\w-]+}', async (c) => {
  if (!await store.remove(c.get('owner'), c.req.param('name'))) throw failure(404, 'TEMPLATE_NOT_FOUND', 'You have no template with that name')
  return c.body(null, 204)
})
app.post(
  '/v1/render/:name{[\\w-]+}',
  async (c) => {
    const { format, slides, fit } = parse(query, c.req.query())
    const data = await readJson(c, body)
    const name = c.req.param('name')
    const document = await store.find(c.get('owner'), name)
    const images = await run('render', { name, document, data, format, only: slides, fit } satisfies RenderTask)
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
