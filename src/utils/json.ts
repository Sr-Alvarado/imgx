import { readFile } from 'node:fs/promises'
import stripJsonComments from 'strip-json-comments'

/** Parses JSON, also accepting comments and trailing commas. */
export function parseJson(text: string): any {
  return JSON.parse(stripJsonComments(text, { trailingCommas: true }))
}

export async function readJson(path: string): Promise<any> {
  const text = await readFile(path, 'utf-8')
  try {
    return parseJson(text)
  } catch (err: any) {
    throw new Error(`Invalid JSON in ${path}: ${err.message}`)
  }
}
