import { connect } from '@tursodatabase/serverless'

export type Value = string | number | null | Uint8Array

export const openDatabase = (url: string, authToken: string) => ({
  query: (sql: string, ...values: Value[]) => connect({ url, authToken }).all(sql, ...values),
  change: (...statements: Array<[sql: string, ...args: Value[]]>) =>
    connect({ url, authToken }).batch(statements.map(([sql, ...args]) => ({ sql, args })), 'immediate'),
})

export type Database = ReturnType<typeof openDatabase>
