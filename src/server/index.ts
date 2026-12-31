import { createClerkClient, verifyToken } from '@clerk/backend'
import { isClerkAPIResponseError, TokenVerificationError, TokenVerificationErrorReason } from '@clerk/backend/errors'
import { serve } from '@hono/node-server'
import { Hono, type Context } from 'hono'
import { bearerAuth } from 'hono/bearer-auth'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { resolver } from 'hono-openapi'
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
import { createCipher } from './cipher.js'
import { openDatabase } from './database.js'
import { problem, requestFailure, type Failure } from './failure.js'
import { file, json, openApi, operation } from './openapi.js'
import { postStore } from './post-store.js'
import { startPosting } from './posting.js'
import { postingRoutes } from './posting-routes.js'
import { allowOnlyPublicNetwork } from './public-network.js'
import { PublisherError } from './publisher.js'
import { failure, parse, readJson, type Env } from './request.js'
import { templateStore } from './template-store.js'
import type { RenderedImage, RenderTask } from './worker.js'
import { zernio } from './zernio.js'

const CONTENT_TYPES = { png: 'image/png', svg: 'image/svg+xml', jpg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }

const IMAGE_HEADERS = { 'Content-Security-Policy': "default-src 'none'; sandbox", 'X-Content-Type-Options': 'nosniff' }

const env = z.object({ PORT: z.coerce.number().default(3000), CLERK_SECRET_KEY: z.string().min(1), TURSO_DATABASE_URL: z.string().min(1), TURSO_AUTH_TOKEN: z.string().min(1), WEB_ORIGIN: z.url(), API_ORIGIN: z.url(), ENCRYPTION_KEY: z.base64().transform(key => Buffer.from(key, 'base64')).refine(key => key.length === 32), ADMIN_ID: z.string().min(1), PUBLIC_TEMPLATES: z.string().transform(names => names.split(',')) }).parse(process.env)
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
const templateDetails = z.object({ title: z.string().trim().min(1).max(80), description: z.string().trim().max(200) }).strict()
const shareWith = z.object({ email: z.email().toLowerCase() }).strict()

const templateSummary = z.object({ name: z.string(), title: z.string().optional(), description: z.string(), owned: z.boolean(), imported: z.boolean(), public: z.boolean(), carousel: z.boolean(), archived: z.boolean(), sharedWith: z.int() })
const templateDescription = z.object({
  name: z.string(),
  title: z.string().optional(),
  description: z.string(),
  carousel: z.literal(true).optional(),
  resolution: z.object({ width: z.number(), height: z.number() }).optional(),
  fonts: z.array(z.string()).optional(),
  schema: z.record(z.string(), z.unknown()).meta({ description: 'JSON Schema of the data that the template takes' }),
})
const share = z.object({ user: z.string(), email: z.email() })
const carouselImages = z.object({ images: z.array(z.object({ slide: z.int(), contentType: z.string(), base64: z.base64() })) })

allowOnlyPublicNetwork()
await bootstrap()
const assets = localAssets(onlyBackgrounds)
const engineTemplates = await listTemplates(assets)
const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY })
const database = openDatabase(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
const store = await templateStore(database)
const pool = new Piscina({
  filename: new URL('./worker.js', import.meta.url).href,
  minThreads: 1,
  maxThreads: 1,
})

const unauthorized = { message: problem({ status: 401, code: 'UNAUTHORIZED', detail: 'Send a valid API key: Authorization: Bearer <key>' }) }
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

/** The templates of the engine that a person can use. */
async function libraryOf(user: string) {
  const shared = await store.sharedBy(env.ADMIN_ID, user)
  return engineTemplates.filter(({ name }) => user === env.ADMIN_ID || isPublic(name) || shared.includes(name))
}

/** Who owns the template a person calls by that name; without a document, it belongs to the engine. */
async function findAccess(user: string, name: string) {
  const stored = await store.find(user, name)
  if (stored) return stored
  if ((await libraryOf(user)).some(template => template.name === name)) return { owner: env.ADMIN_ID, document: undefined }
}

async function access(user: string, name: string) {
  const found = await findAccess(user, name)
  if (!found) throw new TemplateNotFoundError(name, 'the templates of this person')
  return found
}

async function owned(user: string, name: string) {
  const found = await access(user, name)
  if (found.owner !== user) throw failure(403, 'NOT_OWNER', 'Only the owner of the template can do that')
  return found
}

async function templateSource(user: string, name: string) {
  const { document } = await access(user, name)
  return document ? { document } : assets.template(name)
}

async function findPerson(email: string) {
  const { data } = await clerk.users.getUserList({ emailAddress: [email] })
  return data.find(({ emailAddresses }) => emailAddresses.some(({ emailAddress, verification }) => emailAddress.toLowerCase() === email && verification?.status === 'verified'))
}

async function render(user: string, task: Omit<RenderTask, 'document'>): Promise<RenderedImage[] | Failure> {
  const { document } = await access(user, task.name)
  return pool.run({ ...task, document } satisfies RenderTask)
}

const posts = await postStore(database)
const cipher = createCipher(env.ENCRYPTION_KEY)
const isAllowed = async (user: string) => (await clerk.users.getUser(user)).publicMetadata.instagram === true
const posting = await startPosting({ store: posts, publisher: zernio, cipher, isAllowed })
const routes = postingRoutes({
  store: posts,
  publisher: zernio,
  posting,
  cipher,
  isAllowed,
  apiOrigin: env.API_ORIGIN,
  settingsPage: `${env.WEB_ORIGIN}/configuracion`,
  async drawPost(user, name, data, fit) {
    const images = await render(user, { name, data, format: 'jpg', fit })
    if ('code' in images) throw failure(images.status, images.code, images.detail, images.errors)
    return images.map(({ content }) => content)
  },
})

function failureOf(err: Error): HTTPException {
  if (err instanceof HTTPException) return err
  if (err instanceof PublisherError) return err.status === 401 ? failure(422, 'PUBLISHER_KEY_INVALID', 'The service does not accept that key') : failure(422, 'PUBLISHER_FAILED', err.message)
  const known = requestFailure(err)
  if (known) return failure(known.status, known.code, known.detail, known.errors)
  console.error(err)
  return failure(500, 'INTERNAL', 'Something failed on the server')
}

const app = new Hono<Env>()
app.use(logger())
app.get('/health', c => c.json({ ok: true }))
app.get('/emojis/:code', cors({ origin: env.WEB_ORIGIN }), async (c) => {
  const svg = await assets.emoji(c.req.param('code'))
  return svg ? c.body(new Uint8Array(svg), 200, { ...IMAGE_HEADERS, 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=31536000, immutable' }) : c.notFound()
})
app.use('/v1/*', cors({ origin: env.WEB_ORIGIN, allowHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key'], maxAge: 86400 }), authenticate)
app.get('/v1/templates', operation({ tag: 'Templates', summary: 'List your templates', answer: json(z.array(templateSummary)) }), async (c) => {
  const user = c.get('owner')
  const [stored, library, libraryDetails, archived, people] = await Promise.all([store.list(user), libraryOf(user), store.details(env.ADMIN_ID), store.archived(user), store.shareCounts(user)])
  return c.json([
    ...stored.map(({ owner, ...template }) => ({ ...template, owned: owner === user, imported: true, public: false, carousel: false })),
    ...library.map(({ fonts: _, isCarousel, ...template }) => ({ ...template, ...libraryDetails.get(template.name), owned: user === env.ADMIN_ID, imported: false, public: isPublic(template.name), carousel: isCarousel })),
  ].map(template => ({ ...template, archived: archived.includes(template.name), sharedWith: template.owned ? people.get(template.name) ?? 0 : 0 })))
})
app.post('/v1/templates', operation({ tag: 'Templates', summary: 'Import a page of a Canva design', body: json(canvaImport), status: 201, answer: json(templateDescription) }), async (c) => {
  const { name, url, page } = await readJson(c, canvaImport)
  const taken = failure(409, 'TEMPLATE_EXISTS', `There is already a template called "${name}"`)
  if (await findAccess(c.get('owner'), name)) throw taken
  const design = await fetchCanvaDesign(url)
  if (!design.pages[page - 1]) throw new CanvaPageNotFoundError(String(page), design.pages.length)
  const document = await importCanvaPage(design, page - 1, name)
  if (!await store.add(c.get('owner'), name, document)) throw taken
  return c.json(describeTemplate(openTemplate(name, { document })), 201)
})
app.get('/v1/templates/:name{[\\w-]+}', operation({ tag: 'Templates', summary: 'See a template and the data it takes', answer: json(templateDescription) }), async (c) => {
  const name = c.req.param('name')
  const { owner, document } = await access(c.get('owner'), name)
  const template = openTemplate(name, document ? { document } : await assets.template(name))
  return c.json({ ...describeTemplate(template), ...(await store.details(owner)).get(name) })
})
app.get('/v1/templates/:name{[\\w-]+}/source', operation({ tag: 'Templates', summary: 'Get the source of a template', answer: json(z.record(z.string(), z.unknown())) }), async c => c.json(await templateSource(c.get('owner'), c.req.param('name'))))
app.patch('/v1/templates/:name{[\\w-]+}', operation({ tag: 'Templates', summary: 'Change the title and description of a template', body: json(templateDetails), status: 204 }), async (c) => {
  const name = c.req.param('name')
  const details = await readJson(c, templateDetails)
  await owned(c.get('owner'), name)
  await store.describe(c.get('owner'), name, details)
  return c.body(null, 204)
})
app.delete('/v1/templates/:name{[\\w-]+}', operation({ tag: 'Templates', summary: 'Delete a template', status: 204 }), async (c) => {
  const name = c.req.param('name')
  const { document } = await owned(c.get('owner'), name)
  if (!document) throw failure(409, 'TEMPLATE_OF_ENGINE', 'The templates of the engine are removed from their repository')
  await store.remove(c.get('owner'), name)
  return c.body(null, 204)
})
app.put('/v1/templates/:name{[\\w-]+}/archive', operation({ tag: 'Templates', summary: 'Archive a template', status: 204 }), async (c) => {
  await access(c.get('owner'), c.req.param('name'))
  await store.archive(c.get('owner'), c.req.param('name'))
  return c.body(null, 204)
})
app.delete('/v1/templates/:name{[\\w-]+}/archive', operation({ tag: 'Templates', summary: 'Take a template out of the archive', status: 204 }), async (c) => {
  await store.restore(c.get('owner'), c.req.param('name'))
  return c.body(null, 204)
})
app.get('/v1/templates/:name{[\\w-]+}/shares', operation({ tag: 'Templates', summary: 'List who can use a template', answer: json(z.array(share)) }), async (c) => {
  await owned(c.get('owner'), c.req.param('name'))
  return c.json(await store.shares(c.get('owner'), c.req.param('name')))
})
app.post('/v1/templates/:name{[\\w-]+}/shares', operation({ tag: 'Templates', summary: 'Share a template', body: json(shareWith), status: 201, answer: json(share) }), async (c) => {
  const name = c.req.param('name')
  const { email } = await readJson(c, shareWith)
  const { document } = await owned(c.get('owner'), name)
  if (!document && isPublic(name)) throw failure(409, 'ALREADY_PUBLIC', 'Everybody can already use this template')
  const person = await findPerson(email)
  if (!person) throw failure(404, 'PERSON_NOT_FOUND', 'Nobody has an account with that email')
  if (person.id === c.get('owner')) throw failure(409, 'SHARED_WITH_YOURSELF', 'The template is already yours')
  const taken = await findAccess(person.id, name)
  if (taken && taken.owner !== c.get('owner')) throw failure(409, 'PERSON_HAS_NAME', 'That person already has another template with this name')
  await store.share(c.get('owner'), name, { user: person.id, email })
  return c.json({ user: person.id, email }, 201)
})
app.delete('/v1/templates/:name{[\\w-]+}/shares/:user', operation({ tag: 'Templates', summary: 'Stop sharing a template', status: 204 }), async (c) => {
  await store.unshare(c.get('owner'), c.req.param('name'), c.req.param('user'))
  return c.body(null, 204)
})
app.get('/v1/fonts/:name{[\\w-]+}', operation({ tag: 'Templates', summary: 'Get a font', answer: file('font/ttf') }), async (c) => {
  const name = c.req.param('name')
  if (name !== DEFAULT_FONT && !(await libraryOf(c.get('owner'))).some(({ fonts }) => fonts.includes(name))) throw new FontNotFoundError(name)
  return c.body(await assets.font(name), 200, { 'Content-Type': 'font/ttf', 'Cache-Control': 'private, max-age=86400' })
})
app.get('/v1/images', operation({ tag: 'Images', summary: 'Get an image ready to draw', query: imageQuery, answer: file('image/*') }), async (c) => {
  const { bytes, mimeType } = await drawableImage(parse(imageQuery, c.req.query()).source, assets)
  return c.body(new Uint8Array(bytes), 200, { ...IMAGE_HEADERS, 'Content-Type': mimeType, 'Cache-Control': 'private, max-age=3600' })
})
app.post('/v1/images/pdf', operation({ tag: 'Images', summary: 'Turn the first page of a PDF into SVG', body: file('application/pdf'), answer: file('image/svg+xml') }), async (c) => {
  const pdf = await c.req.bytes()
  if (!isPdf(pdf)) throw failure(400, 'INVALID_REQUEST', 'The body is not a PDF')
  return c.body(await pdfToSvg(pdf, 'file'), 200, { ...IMAGE_HEADERS, 'Content-Type': 'image/svg+xml' })
})
app.post(
  '/v1/render/:name{[\\w-]+}',
  operation({
    tag: 'Images',
    summary: 'Draw a template',
    description: 'The body is the data of the template: its JSON Schema is in GET /v1/templates/{name}. A carousel answers with JSON.',
    query,
    body: json(body),
    answer: { ...file(...Object.values(CONTENT_TYPES)), ...json(carouselImages) },
  }),
  async (c) => {
    const { format, slides, fit } = parse(query, c.req.query())
    const data = await readJson(c, body)
    const name = c.req.param('name')
    const images = await render(c.get('owner'), { name, data, format, only: slides, fit })
    if ('code' in images) throw failure(images.status, images.code, images.detail, images.errors)
    const contentType = CONTENT_TYPES[format]
    if (images[0].slide === undefined) return c.body(images[0].content, 200, { 'Content-Type': contentType })
    return c.json({
      images: images.map(({ slide, content }) => ({ slide, contentType, base64: content.toBase64() })),
    })
  },
)
app.route('/webhooks', routes.webhooks)
app.route('/v1/publisher', routes.publishers)
app.route('/v1/posts', routes.posts)
app.get('/openapi.json', cors(), openApi(app, env.API_ORIGIN))
app.notFound(() => { throw failure(404, 'NOT_FOUND', 'Unknown address') })
app.onError((err) => {
  const response = failureOf(err).getResponse()
  response.headers.set('Content-Type', 'application/problem+json')
  return response
})

const server = serve({ fetch: app.fetch, port: env.PORT }, ({ port }) => console.log(`imgx API on port ${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, async () => {
  await Promise.all([new Promise(resolve => server.close(resolve)), posting.stop()])
  process.exit()
})
