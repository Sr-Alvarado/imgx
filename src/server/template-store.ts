import { connect } from '@tursodatabase/serverless'
import type { CanvaTemplateDocument } from '../core/canva-template.js'

const TABLES = [
  `CREATE TABLE IF NOT EXISTS templates (
    owner TEXT NOT NULL,
    name TEXT NOT NULL,
    document TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (owner, name)
  )`,
  'CREATE TABLE IF NOT EXISTS details (owner TEXT NOT NULL, name TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, PRIMARY KEY (owner, name))',
  'CREATE TABLE IF NOT EXISTS shares (owner TEXT NOT NULL, name TEXT NOT NULL, user TEXT NOT NULL, email TEXT NOT NULL, PRIMARY KEY (owner, name, user))',
  'CREATE INDEX IF NOT EXISTS shares_by_user ON shares (user, name)',
  'CREATE TABLE IF NOT EXISTS archived (user TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (user, name))',
]

export interface Details {
  title: string
  description: string
}

export interface StoredTemplate extends Details {
  owner: string
  name: string
}

export interface Share {
  user: string
  email: string
}

/** `details`, `shares` and `archived` also hold the templates of the engine, whose owner is the administrator. */
export async function templateStore(url: string, authToken: string) {
  const query = (sql: string, ...values: string[]) => connect({ url, authToken }).all(sql, ...values)
  const change = (...statements: Array<[sql: string, ...args: string[]]>) =>
    connect({ url, authToken }).batch(statements.map(([sql, ...args]) => ({ sql, args })), 'immediate')

  await change(...TABLES.map((sql): [string] => [sql]))

  return {
    /** The templates a person imported and the ones others imported and shared with them. */
    list: async (user: string): Promise<StoredTemplate[]> =>
      query(`SELECT owner, name, COALESCE(title, name) AS title, COALESCE(details.description, document ->> '$.config.description') AS description
        FROM templates LEFT JOIN details USING (owner, name)
        WHERE owner = ? OR (owner, name) IN (SELECT owner, name FROM shares WHERE user = ?) ORDER BY name`, user, user),
    find: async (user: string, name: string): Promise<{ owner: string; document: CanvaTemplateDocument } | undefined> => {
      const [row] = await query(`SELECT owner, document FROM templates
        WHERE name = ? AND (owner = ? OR owner IN (SELECT owner FROM shares WHERE user = ? AND name = ?)) ORDER BY owner = ? DESC`, name, user, user, name, user)
      return row && { owner: row.owner, document: JSON.parse(row.document) }
    },
    add: async (owner: string, name: string, document: CanvaTemplateDocument): Promise<boolean> =>
      (await query('INSERT INTO templates (owner, name, document) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING name', owner, name, JSON.stringify(document))).length > 0,
    remove: async (owner: string, name: string): Promise<void> => {
      await change(
        ['DELETE FROM archived WHERE name = ? AND (user = ? OR user IN (SELECT user FROM shares WHERE owner = ? AND name = ?))', name, owner, owner, name],
        ['DELETE FROM shares WHERE owner = ? AND name = ?', owner, name],
        ['DELETE FROM details WHERE owner = ? AND name = ?', owner, name],
        ['DELETE FROM templates WHERE owner = ? AND name = ?', owner, name],
      )
    },
    details: async (owner: string): Promise<Map<string, Details>> =>
      new Map((await query('SELECT name, title, description FROM details WHERE owner = ?', owner)).map(({ name, title, description }) => [name, { title, description }])),
    describe: async (owner: string, name: string, { title, description }: Details): Promise<void> => {
      await query('INSERT INTO details (owner, name, title, description) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET title = excluded.title, description = excluded.description', owner, name, title, description)
    },
    archived: async (user: string): Promise<string[]> => (await query('SELECT name FROM archived WHERE user = ?', user)).map(({ name }) => name),
    archive: async (user: string, name: string): Promise<void> => { await query('INSERT INTO archived (user, name) VALUES (?, ?) ON CONFLICT DO NOTHING', user, name) },
    restore: async (user: string, name: string): Promise<void> => { await query('DELETE FROM archived WHERE user = ? AND name = ?', user, name) },
    shares: async (owner: string, name: string): Promise<Share[]> => query('SELECT user, email FROM shares WHERE owner = ? AND name = ? ORDER BY email', owner, name),
    shareCounts: async (owner: string): Promise<Map<string, number>> =>
      new Map((await query('SELECT name, COUNT(*) AS people FROM shares WHERE owner = ? GROUP BY name', owner)).map(({ name, people }) => [name, people])),
    sharedBy: async (owner: string, user: string): Promise<string[]> => (await query('SELECT name FROM shares WHERE owner = ? AND user = ?', owner, user)).map(({ name }) => name),
    share: async (owner: string, name: string, { user, email }: Share): Promise<void> => {
      await query('INSERT INTO shares (owner, name, user, email) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING', owner, name, user, email)
    },
    unshare: async (owner: string, name: string, user: string): Promise<void> => {
      await change(['DELETE FROM archived WHERE name = ? AND user IN (SELECT user FROM shares WHERE owner = ? AND name = ? AND user = ?)', name, owner, name, user], ['DELETE FROM shares WHERE owner = ? AND name = ? AND user = ?', owner, name, user])
    },
  }
}
