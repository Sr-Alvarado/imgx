import { request } from './api'

export interface PostContent {
  kind: 'feed' | 'story'
  caption: string
  firstComment: string
  collaborators: string[]
  altText: string
}

export interface PublisherState {
  hasKey: boolean
  accounts: Array<{ id: string; username: string }>
  account: string | null
}

export interface Post {
  id: string
  status: 'scheduled' | 'sending' | 'accepted' | 'published' | 'failed'
  scheduledFor: string
  content: PostContent
  images: number
  url: string | null
  error: string | null
}

const json = (method: string, body: object = {}): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export function publishing(getToken: () => Promise<string | null>) {
  const send = async (path: string, init?: RequestInit) => request((await getToken())!, `/v1${path}`, init)
  return {
    publisher: async (): Promise<PublisherState> => (await send('/publisher')).json(),
    saveKey: (key: string) => send('/publisher', json('PUT', { key })),
    removeKey: () => send('/publisher', { method: 'DELETE' }),
    connect: async (): Promise<string> => (await (await send('/publisher/connection', json('POST'))).json()).url,
    chooseAccount: (id: string) => send('/publisher/account', json('PUT', { id })),
    posts: async (): Promise<Post[]> => (await send('/posts')).json(),
    image: async (id: string) => (await send(`/posts/${id}/image`)).blob(),
    create(content: PostContent, scheduledFor: string | undefined, images: Blob[], idempotencyKey: string) {
      const form = new FormData()
      form.set('post', JSON.stringify({ ...content, scheduledFor }))
      images.forEach(image => form.append('images', image, 'imagen.jpg'))
      return send('/posts', { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: form })
    },
    reschedule: (id: string, scheduledFor?: string) => send(`/posts/${id}`, json('PATCH', { scheduledFor })),
    remove: (id: string) => send(`/posts/${id}`, { method: 'DELETE' }),
    async listen(onChange: () => void, signal: AbortSignal) {
      const { body } = await send('/posts/events', { signal })
      for await (const _ of body!) onChange()
    },
  }
}

export type Publishing = ReturnType<typeof publishing>
