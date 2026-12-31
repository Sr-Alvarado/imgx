import { randomUUID } from 'node:crypto'
import { Webhook } from 'standardwebhooks'
import { PublisherError, type Account, type Publisher } from './publisher.js'

const API = 'https://api.zernio.com/v2'
const EVENTS = ['post.published', 'post.failed']

interface PostEvent {
  data: { object: { externalId: string | null; platforms: Array<{ status: string; platformPostUrl: string | null; error: { message: string } | null }> } }
}

async function call(key: string, method: string, path: string, body?: object, attempt: string = randomUUID()) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': attempt },
    body: body && JSON.stringify(body),
  })
  const answer = await response.json()
  if (!response.ok) throw new PublisherError(response.status, answer.error.message)
  return answer
}

async function upload(key: string, image: Uint8Array, name: string): Promise<string> {
  const { id, uploadUrl } = await call(key, 'POST', '/media/uploads', { filename: name, contentType: 'image/jpeg' })
  const sent = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array(image) })
  if (!sent.ok) throw new PublisherError(sent.status, 'The image could not be uploaded')
  return (await call(key, 'POST', `/media/uploads/${id}/complete`)).url
}

async function unsubscribe(key: string, callback: string) {
  const { data } = await call(key, 'GET', '/webhooks')
  await Promise.all(data.filter(({ url }: { url: string }) => url === callback).map(({ id }: { id: string }) => call(key, 'DELETE', `/webhooks/${id}`)))
}

export const zernio: Publisher = {
  unsubscribe,
  async subscribe(key, callback) {
    await unsubscribe(key, callback)
    return call(key, 'POST', '/webhooks', { name: 'imgx', url: callback, events: EVENTS })
  },
  async connect(key, returnTo) {
    const { data } = await call(key, 'GET', '/profiles')
    const profile = data.find(({ isDefault }: { isDefault: boolean }) => isDefault) ?? data[0]
    return (await call(key, 'POST', '/connections', { platform: 'instagram', profileId: profile.id, redirectUrl: returnTo })).authUrl
  },
  async accounts(key) {
    const { data } = await call(key, 'GET', '/accounts?platform=instagram&status=connected')
    return data.map(({ id, username }: Account) => ({ id, username }))
  },
  async publish(key, { post, attempt, account, content, images }) {
    const { kind, caption, firstComment, collaborators, altText } = content
    const urls = await Promise.all(images.map((image, index) => upload(key, image, `${post}-${index + 1}.jpg`)))
    const isStory = kind === 'story'
    await call(key, 'POST', '/posts', {
      externalId: post,
      publishNow: true,
      content: isStory ? undefined : caption,
      mediaItems: urls.map(url => ({ type: 'image', url, altText: isStory ? undefined : altText || undefined })),
      platforms: [{
        platform: 'instagram',
        accountId: account,
        platformOptions: isStory ? { contentType: 'story' } : { firstComment: firstComment || undefined, collaborators: collaborators.length ? collaborators : undefined },
      }],
    }, attempt)
  },
  outcome(event, headers, secret) {
    const { externalId, platforms } = (new Webhook(secret).verify(event, headers) as PostEvent).data.object
    if (!externalId) return
    const [{ status, platformPostUrl, error }] = platforms
    return status === 'published'
      ? { post: externalId, status, url: platformPostUrl }
      : { post: externalId, status: 'failed', error: error?.message ?? 'Instagram rejected the post' }
  },
}
