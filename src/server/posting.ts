import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { createAlarms } from './alarms.js'
import type { Cipher } from './cipher.js'
import type { PostStore, RequestKey } from './post-store.js'
import type { Outcome, PostContent, Publisher } from './publisher.js'

export const STOP = Symbol('stop')

interface PostingOptions {
  store: PostStore
  publisher: Publisher
  cipher: Cipher
  isAllowed: (user: string) => Promise<boolean>
}

export async function startPosting({ store, publisher, cipher, isAllowed }: PostingOptions) {
  const changes = new EventEmitter().setMaxListeners(0)

  const finish = async (user: string, outcome: Outcome) => {
    await store.finish(user, outcome)
    changes.emit(user)
  }

  const deliver = async (user: string, post: string, scheduledFor: string, content: PostContent) => {
    const [allowed, saved] = await Promise.all([isAllowed(user), store.publisher(user)])
    if (!allowed) throw new Error('POSTING_NOT_ALLOWED')
    if (!saved?.account) throw new Error('ACCOUNT_MISSING')
    await publisher.publish(cipher.decrypt(saved.key), { post, attempt: `${post}-${Date.parse(scheduledFor)}`, account: saved.account, content, images: await store.images(post) })
  }

  const alarms = createAlarms(async (id) => {
    const post = await store.claim(id)
    if (!post) return
    changes.emit(post.user)
    try {
      await deliver(post.user, id, post.scheduledFor, post.content)
      await store.accept(id)
    } catch (err) {
      await finish(post.user, { post: id, status: 'failed', error: (err as Error).message })
    }
  })

  await store.failInterrupted('POST_INTERRUPTED')
  for (const { id, scheduledFor } of await store.scheduled()) alarms.set(id, Date.parse(scheduledFor))

  return {
    changes,
    finish,
    stop() {
      changes.emit(STOP)
      return alarms.stop()
    },
    async schedule(user: string, scheduledFor: string, content: PostContent, images: Uint8Array[], request?: RequestKey): Promise<string> {
      const id = randomUUID()
      await store.add(user, id, scheduledFor, content, images, request)
      alarms.set(id, Date.parse(scheduledFor))
      return id
    },
    async reschedule(user: string, id: string, scheduledFor: string): Promise<boolean> {
      const isMoved = await store.reschedule(user, id, scheduledFor)
      if (isMoved) alarms.set(id, Date.parse(scheduledFor))
      return isMoved
    },
    async remove(user: string, id: string): Promise<boolean> {
      const isRemoved = await store.remove(user, id)
      if (isRemoved) alarms.cancel(id)
      return isRemoved
    },
  }
}
