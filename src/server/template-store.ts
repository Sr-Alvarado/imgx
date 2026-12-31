import { connect } from '@tursodatabase/serverless'
import type { CanvaTemplateDocument } from '../core/canva-template.js'

export async function templateStore(url: string, authToken: string) {
  const query = (sql: string, ...values: string[]) => connect({ url, authToken }).all(sql, ...values)

  await query(`CREATE TABLE IF NOT EXISTS templates (
    owner TEXT NOT NULL,
    name TEXT NOT NULL,
    document TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (owner, name)
  )`)

  return {
    list: async (owner: string): Promise<Array<{ name: string; description: string }>> =>
      query("SELECT name, document ->> '$.config.description' AS description FROM templates WHERE owner = ? ORDER BY name", owner),
    find: async (owner: string, name: string): Promise<CanvaTemplateDocument | undefined> => {
      const [row] = await query('SELECT document FROM templates WHERE owner = ? AND name = ?', owner, name)
      return row && JSON.parse(row.document)
    },
    add: async (owner: string, name: string, document: CanvaTemplateDocument): Promise<boolean> =>
      (await query('INSERT INTO templates (owner, name, document) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING name', owner, name, JSON.stringify(document))).length > 0,
    remove: async (owner: string, name: string): Promise<boolean> =>
      (await query('DELETE FROM templates WHERE owner = ? AND name = ? RETURNING name', owner, name)).length > 0,
  }
}
