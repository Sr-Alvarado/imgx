import { createClerkClient, verifyToken } from '@clerk/backend'
import { isClerkAPIResponseError, TokenVerificationError, TokenVerificationErrorReason } from '@clerk/backend/errors'
import { serve } from '@hono/node-server'
import { Hono, type Context } from 'hono'
import { bearerAuth } from 'hono/bearer-auth'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { logger } from 'hono/logger'
import { Piscina } from 'piscina'
import { z } from 'zod'
import { bootstrap } from '../core/bootstrap.js'
import { parseSlideNumbers } from '../core/carousel.js'
import { fetchCanvaDesign } from '../core/canva-design.js'
import { importCanvaPage } from '../core/canva-import.js'
import { describeTemplate } from '../core/describe-template.js'
import { DEFAULT_FONT } from '../core/fonts.js'
import { drawableImage } from '../core/image-processor.js'
import { listTemplates, localAssets, onlyBackgrounds } from '../core/local-assets.js'
import { isPdf, pdfToSvg } from '../core/pdf-input.js'
import { openTemplate } from '../core/template.js'
import { OUTPUT_FORMATS } from '../types/index.js'
import { CanvaPageNotFoundError, FontNotFoundError, TemplateNotFoundError } from '../utils/errors.js'
import { requestFailure, type Failure } from './failure.js'
import { allowOnlyPublicNetwork } from './public-network.js'
import { templateStore } from './template-store.js'
import type { RenderedImage, RenderTask } from './worker.js'

interface Env {
  Variables: { owner: string }
}

const CONTENT_TYPES = { png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }

const IMAGE_HEADERS = { 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff' }

const env = z.object({ PORT: z.coerce.number().default(3000), CLERK_SECRET_KEY: z.string().min(1), TURSO_DATABASE_URL: z.string().min(1), TURSO_AUTH_TOKEN: z.string().min(1), WEB_ORIGIN: z.url(), ADMIN_ID: z.string().min(1), PUBLIC_TEMPLATES: z.string().transform(names => names.split(',')) }).parse(process.env)
const query = z.object({
  format: z.enum(OUTPUT_FORMATS).default('png'),
  slides: z.string().transform(parseSlideNumbers).optional(),
  fit: z.string().transform(value => value.split(',')).default([]),
}).strict()
const body = z.record(z.string(), z.unknown())
const imageQuery = z.object({ source: z.string().min(1) }).strict()
const canvaImport = z.object({
  name: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use lowercase letters, numbers and hyphens'),
  url: z.url({ protocol: /^https$/, hostname: /^(www\.)?canva\.(com|link)$/, error: 'use a https://canva.link or https://www.canva.com link' }),
  page: z.int().positive().default(1),
}).strict()

allowOnlyPublicNetwork()
await bootstrap()
const assets = localAssets(onlyBackgrounds)
const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
const store = await templateStore(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
const pool = new Piscina({
  filename: new URL('./worker.js', import.meta.url).href,
  minThreads: 1,
  maxThreads: 1,
})

const failure = (status: 400 | 404 | 409, code: string, message: string) =>
  new HTTPException(status, { res: Response.json({ error: { code, message } }, { status }) })

const parse = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw failure(400, 'INVALID_REQUEST', z.prettifyError(parsed.error))
  return parsed.data
}

const readJson = <T>(c: Context, schema: z.ZodType<T>) =>
  c.req.json().catch(() => { throw failure(400, 'INVALID_JSON', 'The body is not valid JSON') }).then(value => parse(schema, value))

const unauthorized = { message: { error: { code: 'UNAUTHORIZED', message: 'Send a valid API key: Authorization: Bearer <key>' } } }
const API_KEY_PREFIX = 'ak_'
const INVALID_KEY_STATUSES = [400, 404, 422]

async function verifyOwner(token: string): Promise<string | undefined> {
  try {
    return token.startsWith(API_KEY_PREFIX)
      ? (await clerk.apiKeys.verify(token)).subject
      : (await verifyToken(token, { secretKey: env.CLERK_SECRET_KEY, authorizedParties: [env.WEB_ORIGIN] })).sub
  } catch (err) {
    const isInvalid = err instanceof TokenVerificationError
      ? err.reason !== TokenVerificationErrorReason.RemoteJWKFailedToLoad
      : isClerkAPIResponseError(err) && INVALID_KEY_STATUSES.includes(err.status)
    if (isInvalid) return undefined
    throw err
  }
}

const authenticate = bearerAuth({
  async verifyToken(token, c: Context<Env>) {
    const owner = await verifyOwner(token)
    if (owner) c.set('owner', owner)
    return owner !== undefined
  },
  noAuthenticationHeader: unauthorized,
  invalidAuthenticationHeader: unauthorized,
  invalidToken: unauthorized,
})

const isPublic = (name: string) => env.PUBLIC_TEMPLATES.includes(name)
const canUse = (owner: string, name: string) => owner === env.ADMIN_ID || isPublic(name)
const sharedTemplates = async (owner: string) => (await listTemplates(assets)).filter(({ name }) => canUse(owner, name))

async function ownDocument(owner: string, name: string) {
  const document = await store.find(owner, name)
  if (!document && !canUse(owner, name)) throw new TemplateNotFoundError(name, 'the public templates')
  return document
}

async function templateSource(owner: string, name: string) {
  const document = await ownDocument(owner, name)
  return document ? { document } : assets.template(name)
}

const app = new Hono<Env>()
app.use(logger())
app.get('/health', c => c.json({ ok: true }))
app.use('/v1/*', cors({ origin: env.WEB_ORIGIN, allowHeaders: ['Authorization', 'Content-Type'], maxAge: 86400 }), authenticate)
app.get('/v1/templates', async (c) => {
  const [own, shared] = await Promise.all([store.list(c.get('owner')), sharedTemplates(c.get('owner'))])
  return c.json([...own.map(template => ({ ...template, title: template.name, own: true, private: true })),
    ...shared.map(({ fonts: _, ...template }) => ({ ...template, own: false, private: !isPublic(template.name) })),
  ])
})
app.post('/v1/templates', async (c) => {
  const { name, url, page } = await readJson(c, canvaImport)
  const taken = failure(409, 'TEMPLATE_EXISTS', `There is already a template called "${name}"`)
  if ((await sharedTemplates(c.get('owner'))).some(template => template.name === name)) throw taken
  const design = await fetchCanvaDesign(url)
  if (!design.pages[page - 1]) throw new CanvaPageNotFoundError(String(page), design.pages.length)
  const document = await importCanvaPage(design, page - 1, name)
  if (!await store.add(c.get('owner'), name, document)) throw taken
  return c.json(describeTemplate(openTemplate(name, { document })), 201)
})
app.get('/v1/templates/:name{[\\w-]+}', async (c) => {
  const name = c.req.param('name')
  return c.json(describeTemplate(openTemplate(name, await templateSource(c.get('owner'), name))))
})
app.get('/v1/templates/:name{[\\w-]+}/source', async c => c.json(await templateSource(c.get('owner'), c.req.param('name'))))
app.delete('/v1/templates/:name{[\\w-]+}', async (c) => {
  if (!await store.remove(c.get('owner'), c.req.param('name'))) throw failure(404, 'TEMPLATE_NOT_FOUND', 'You have no template with that name')
  return c.body(null, 204)
})
app.get('/v1/fonts/:name{[\\w-]+}', async (c) => {
  const name = c.req.param('name')
  if (name !== DEFAULT_FONT && !(await sharedTemplates(c.get('owner'))).some(({ fonts }) => fonts.includes(name))) throw new FontNotFoundError(name)
  return c.body(await assets.font(name), 200, { 'Content-Type': 'font/ttf', 'Cache-Control': 'private, max-age=86400' })
})
app.get('/v1/images', async (c) => {
  const { bytes, mimeType } = await drawableImage(parse(imageQuery, c.req.query()).source, assets)
  return c.body(new Uint8Array(bytes), 200, { ...IMAGE_HEADERS, 'Content-Type': mimeType, 'Cache-Control': 'private, max-age=3600' })
})
app.post('/v1/images/pdf', async (c) => {
  const pdf = await c.req.bytes()
  if (!isPdf(pdf)) throw failure(400, 'INVALID_REQUEST', 'The body is not a PDF')
  return c.body(await pdfToSvg(pdf, 'file'), 200, { ...IMAGE_HEADERS, 'Content-Type': 'image/svg+xml' })
})
app.post(
  '/v1/render/:name{[\\w-]+}',
  async (c) => {
    const { format, slides, fit } = parse(query, c.req.query())
    const data = await readJson(c, body)
    const name = c.req.param('name')
    const document = await ownDocument(c.get('owner'), name)
    const images: RenderedImage[] | Failure = await pool.run({ name, document, data, format, only: slides, fit } satisfies RenderTask)
    if ('error' in images) return c.json({ error: images.error }, images.status)
    const contentType = CONTENT_TYPES[format]
    if (images[0].slide === undefined) return c.body(images[0].content, 200, { 'Content-Type': contentType })
    return c.json({
      images: images.map(({ slide, content }) => ({ slide, contentType, base64: content.toBase64() })),
    })
  },
)
app.notFound(c => c.json({ error: { code: 'NOT_FOUND', message: 'Unknown address' } }, 404))
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse()
  const known = requestFailure(err)
  if (known) return c.json({ error: known.error }, known.status)
  console.error(err)
  return c.json({ error: { code: 'INTERNAL', message: 'Something failed on the server' } }, 500)
})

const server = serve({ fetch: app.fetch, port: env.PORT }, ({ port }) => console.log(`imgx API on port ${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(() => process.exit()))
