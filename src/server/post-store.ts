import type { Database, Value } from './database.js'
import type { Account, Outcome, PostContent } from './publisher.js'

const TABLES = [
  'CREATE TABLE IF NOT EXISTS publishers (user TEXT PRIMARY KEY, key TEXT NOT NULL, secret TEXT NOT NULL, account TEXT, username TEXT)',
  'CREATE TABLE IF NOT EXISTS posts (id TEXT PRIMARY KEY, user TEXT NOT NULL, status TEXT NOT NULL, scheduled_for TEXT NOT NULL, content TEXT NOT NULL, url TEXT, error TEXT)',
  'CREATE INDEX IF NOT EXISTS posts_by_user ON posts (user, scheduled_for)',
  'CREATE TABLE IF NOT EXISTS post_requests (user TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL, post TEXT NOT NULL, scheduled_for TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user, key))',
  'CREATE TABLE IF NOT EXISTS post_images (post TEXT NOT NULL, position INTEGER NOT NULL, image BLOB NOT NULL, PRIMARY KEY (post, position))',
]

const LISTED_POSTS = 200
const REQUEST_LIFE_MS = 24 * 3_600_000

export type PostStatus = 'scheduled' | 'sending' | 'accepted' | 'published' | 'failed'

export interface StoredPost {
  id: string
  status: PostStatus
  scheduledFor: string
  content: PostContent
  images: number
  url: string | null
  error: string | null
}

/** Names a request, so that repeating it does not create another post. */
export interface RequestKey {
  key: string
  fingerprint: string
}

export interface StoredPublisher {
  key: string
  secret: string
  account: string | null
  username: string | null
}

export async function postStore({ query, change }: Database) {
  await change(...TABLES.map((sql): [string] => [sql]))

  return {
    publisher: async (user: string): Promise<StoredPublisher | undefined> =>
      (await query('SELECT key, secret, account, username FROM publishers WHERE user = ?', user))[0],
    savePublisher: async (user: string, key: string, secret: string): Promise<void> => {
      await query('INSERT OR REPLACE INTO publishers (user, key, secret) VALUES (?, ?, ?)', user, key, secret)
    },
    chooseAccount: async (user: string, { id, username }: Account): Promise<void> => {
      await query('UPDATE publishers SET account = ?, username = ? WHERE user = ?', id, username, user)
    },
    removePublisher: async (user: string): Promise<void> => { await query('DELETE FROM publishers WHERE user = ?', user) },

    add: async (user: string, id: string, scheduledFor: string, content: PostContent, images: Uint8Array[], request?: RequestKey): Promise<void> => {
      await change(
        ["INSERT INTO posts (id, user, status, scheduled_for, content) VALUES (?, ?, 'scheduled', ?, ?)", id, user, scheduledFor, JSON.stringify(content)],
        ...request ? [
          ['DELETE FROM post_requests WHERE created_at < ?', Date.now() - REQUEST_LIFE_MS] as [string, number],
          ['INSERT INTO post_requests (user, key, fingerprint, post, scheduled_for, created_at) VALUES (?, ?, ?, ?, ?, ?)', user, request.key, request.fingerprint, id, scheduledFor, Date.now()] as [string, ...Value[]],
        ] : [],
        ...images.map((image, position): [string, string, number, Uint8Array] => ['INSERT INTO post_images (post, position, image) VALUES (?, ?, ?)', id, position, image]),
      )
    },
    request: async (user: string, key: string): Promise<{ fingerprint: string; id: string; scheduledFor: string } | undefined> =>
      (await query('SELECT fingerprint, post AS id, scheduled_for AS scheduledFor FROM post_requests WHERE user = ? AND key = ?', user, key))[0],
    list: async (user: string): Promise<StoredPost[]> =>
      (await query(`SELECT id, status, scheduled_for AS scheduledFor, content, url, error, (SELECT COUNT(*) FROM post_images WHERE post = id) AS images
        FROM posts WHERE user = ? ORDER BY scheduled_for DESC LIMIT ${LISTED_POSTS}`, user)).map(post => ({ ...post, content: JSON.parse(post.content) })),
    scheduled: async (): Promise<Array<{ id: string; scheduledFor: string }>> => query("SELECT id, scheduled_for AS scheduledFor FROM posts WHERE status = 'scheduled'"),
    claim: async (id: string): Promise<{ user: string; scheduledFor: string; content: PostContent } | undefined> => {
      const [post] = await query("UPDATE posts SET status = 'sending' WHERE id = ? AND status = 'scheduled' RETURNING user, scheduled_for AS scheduledFor, content", id)
      return post && { ...post, content: JSON.parse(post.content) }
    },
    accept: async (id: string): Promise<void> => { await query("UPDATE posts SET status = 'accepted' WHERE id = ? AND status = 'sending'", id) },
    failInterrupted: async (error: string): Promise<void> => { await query("UPDATE posts SET status = 'failed', error = ? WHERE status = 'sending'", error) },
    finish: async (user: string, outcome: Outcome): Promise<void> => {
      if (outcome.status === 'failed') {
        await query("UPDATE posts SET status = 'failed', error = ? WHERE id = ? AND user = ? AND status <> 'published'", outcome.error, outcome.post, user)
      } else {
        await change(
          ["UPDATE posts SET status = 'published', url = ?, error = NULL WHERE id = ? AND user = ?", outcome.url, outcome.post, user],
          ['DELETE FROM post_images WHERE post IN (SELECT id FROM posts WHERE id = ? AND user = ?)', outcome.post, user],
        )
      }
    },
    reschedule: async (user: string, id: string, scheduledFor: string): Promise<boolean> =>
      (await query("UPDATE posts SET status = 'scheduled', scheduled_for = ?, error = NULL WHERE id = ? AND user = ? AND status IN ('scheduled', 'failed') RETURNING id", scheduledFor, id, user)).length > 0,
    remove: async (user: string, id: string): Promise<boolean> => {
      const removed = await query("DELETE FROM posts WHERE id = ? AND user = ? AND status <> 'sending' RETURNING id", id, user)
      if (removed.length) await query('DELETE FROM post_images WHERE post = ?', id)
      return removed.length > 0
    },
    images: async (id: string): Promise<Uint8Array[]> =>
      (await query('SELECT image FROM post_images WHERE post = ? ORDER BY position', id)).map(({ image }) => new Uint8Array(image)),
    cover: async (user: string, id: string): Promise<Uint8Array<ArrayBuffer> | undefined> => {
      const [row] = await query('SELECT image FROM post_images JOIN posts ON posts.id = post WHERE post = ? AND user = ? AND position = 0', id, user)
      return row && new Uint8Array(row.image)
    },
  }
}

export type PostStore = Awaited<ReturnType<typeof postStore>>
