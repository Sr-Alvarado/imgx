import { Hono, type Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { streamSSE } from 'hono/streaming'
import sharp from 'sharp'
import { z } from 'zod'
import type { Cipher } from './cipher.js'
import type { PostStore, StoredPublisher } from './post-store.js'
import { STOP, type startPosting } from './posting.js'
import { PublisherError, type Publisher } from './publisher.js'
import { failure, parse, readJson, type Env } from './request.js'

interface RouteOptions {
  store: PostStore
  publisher: Publisher
  posting: Awaited<ReturnType<typeof startPosting>>
  cipher: Cipher
  isAllowed: (user: string) => Promise<boolean>
  drawPost: (user: string, template: string, data: Record<string, unknown>, fit: string[]) => Promise<Uint8Array[]>
  apiOrigin: string
  settingsPage: string
}

const MAX_IMAGES = 20
const CLOCK_MARGIN_MS = 60_000

const time = z.iso.datetime({ offset: true }).refine(value => Date.parse(value) > Date.now() - CLOCK_MARGIN_MS, 'the date has passed').transform(value => new Date(value).toISOString())
const postFields = z.object({
  kind: z.enum(['feed', 'story']).default('feed'),
  caption: z.string().max(2200).default(''),
  firstComment: z.string().max(2200).default(''),
  collaborators: z.array(z.string().regex(/^[\w.]{1,30}$/, 'write the username without @')).max(3).default([]),
  altText: z.string().max(1000).default(''),
  scheduledFor: time.optional(),
})
const drawnPost = postFields.extend({ template: z.string().regex(/^[\w-]+$/), data: z.record(z.string(), z.unknown()), fit: z.array(z.string()).default([]) }).strict()
const uploadedPost = postFields.strict()
const publisherKey = z.object({ key: z.string().trim().regex(/^[\x21-\x7e]+$/) }).strict()
const chosenAccount = z.object({ id: z.string().min(1) }).strict()
const newTime = z.object({ scheduledFor: time.optional() }).strict()

async function readUpload(c: Context) {
  const form = await c.req.formData().catch(() => { throw failure(400, 'INVALID_REQUEST', 'The body is not a form') })
  const text = form.get('post')
  const files = form.getAll('images').filter(file => file instanceof File)
  const post = parse(z.string().transform((value, context) => {
    try {
      return JSON.parse(value)
    } catch {
      context.addIssue('"post" is not valid JSON')
      return z.NEVER
    }
  }).pipe(uploadedPost), text)
  const images = await Promise.all(files.map(file => file.bytes()))
  const formats = await Promise.all(images.map(image => sharp(image).metadata().then(({ format }) => format, () => undefined)))
  if (formats.some(format => format !== 'jpeg')) throw failure(400, 'INVALID_REQUEST', 'Send the images as JPG')
  return { post, images }
}

export function postingRoutes({ store, publisher, posting, cipher, isAllowed, drawPost, apiOrigin, settingsPage }: RouteOptions) {
  const callbackOf = (user: string) => `${apiOrigin}/webhooks/${user}`
  const connected = async (user: string): Promise<StoredPublisher> => {
    const saved = await store.publisher(user)
    if (!saved) throw failure(409, 'PUBLISHER_MISSING', 'Save the key of your publishing service first')
    return { ...saved, key: cipher.decrypt(saved.key) }
  }
  const requireAccess = createMiddleware<Env>(async (c, next) => {
    if (!await isAllowed(c.get('owner'))) throw failure(403, 'POSTING_NOT_ALLOWED', 'Your account cannot publish on Instagram')
    await next()
  })

  const webhooks = new Hono().post('/:user', async (c) => {
    const user = c.req.param('user')
    const saved = await store.publisher(user)
    if (!saved) throw failure(404, 'NOT_FOUND', 'Unknown address')
    let outcome
    try {
      outcome = publisher.outcome(await c.req.text(), c.req.header(), cipher.decrypt(saved.secret))
    } catch {
      throw failure(400, 'INVALID_REQUEST', 'The signature is not valid')
    }
    if (outcome) await posting.finish(user, outcome)
    return c.body(null, 204)
  })

  const publishers = new Hono<Env>().use(requireAccess)
    .get('/', async (c) => {
      const saved = await store.publisher(c.get('owner'))
      if (!saved) return c.json({ hasKey: false, accounts: [], account: null })
      return c.json({ hasKey: true, accounts: await publisher.accounts(cipher.decrypt(saved.key)), account: saved.account })
    })
    .put('/', async (c) => {
      const user = c.get('owner')
      const { key } = await readJson(c, publisherKey)
      const { secret } = await publisher.subscribe(key, callbackOf(user))
      await store.savePublisher(user, cipher.encrypt(key), cipher.encrypt(secret))
      return c.body(null, 204)
    })
    .delete('/', async (c) => {
      const { key } = await connected(c.get('owner'))
      await publisher.unsubscribe(key, callbackOf(c.get('owner'))).catch((err) => { if (!(err instanceof PublisherError)) throw err })
      await store.removePublisher(c.get('owner'))
      return c.body(null, 204)
    })
    .post('/connection', async (c) => {
      const { key } = await connected(c.get('owner'))
      return c.json({ url: await publisher.connect(key, settingsPage) })
    })
    .put('/account', async (c) => {
      const { id } = await readJson(c, chosenAccount)
      const { key } = await connected(c.get('owner'))
      const account = (await publisher.accounts(key)).find(option => option.id === id)
      if (!account) throw failure(404, 'ACCOUNT_NOT_FOUND', 'That Instagram account is not connected')
      await store.chooseAccount(c.get('owner'), account)
      return c.body(null, 204)
    })

  const posts = new Hono<Env>().use(requireAccess)
    .get('/', async c => c.json(await store.list(c.get('owner'))))
    .get('/events', c => streamSSE(c, stream => new Promise((resolve) => {
      const user = c.get('owner')
      const tell = () => stream.writeSSE({ data: '' })
      posting.changes.on(user, tell)
      const leave = () => {
        posting.changes.off(user, tell).off(STOP, leave)
        resolve()
      }
      posting.changes.on(STOP, leave)
      stream.onAbort(leave)
    })))
    .post('/', async (c) => {
      const user = c.get('owner')
      const isUpload = c.req.header('Content-Type')?.startsWith('multipart/form-data')
      const { post: { scheduledFor = new Date().toISOString(), ...content }, images } = isUpload
        ? await readUpload(c)
        : await readJson(c, drawnPost).then(async ({ template, data, fit, ...post }) => ({ post, images: await drawPost(user, template, data, fit) }))
      if (!images.length || images.length > (content.kind === 'story' ? 1 : MAX_IMAGES)) throw failure(422, 'WRONG_IMAGE_COUNT', `A story has one image and a post has 1 to ${MAX_IMAGES}`)
      if (!(await connected(user)).account) throw failure(409, 'ACCOUNT_MISSING', 'Choose your Instagram account first')
      return c.json({ id: await posting.schedule(user, scheduledFor, content, images), scheduledFor }, 202)
    })
    .get('/:id/image', async (c) => {
      const image = await store.cover(c.get('owner'), c.req.param('id'))
      if (!image) throw failure(404, 'NOT_FOUND', 'The image is no longer stored')
      return c.body(image, 200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' })
    })
    .patch('/:id', async (c) => {
      const { scheduledFor = new Date().toISOString() } = await readJson(c, newTime)
      if (!await posting.reschedule(c.get('owner'), c.req.param('id'), scheduledFor)) throw failure(409, 'POST_ALREADY_SENT', 'That post can no longer be changed')
      return c.body(null, 204)
    })
    .delete('/:id', async (c) => {
      if (!await posting.remove(c.get('owner'), c.req.param('id'))) throw failure(409, 'POST_ALREADY_SENT', 'That post can no longer be removed')
      return c.body(null, 204)
    })

  return { webhooks, publishers, posts }
}
