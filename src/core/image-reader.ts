import { readFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import { fileExists, resolvePath } from '../utils/paths.js'
import { ImageNotFoundError } from '../utils/errors.js'
import { globalBackgroundsDir } from './xdg.js'

export type ImageReader = (path: string) => Promise<Buffer>

const REMOTE = /^(https?:\/\/|data:)/
const TIMEOUT_MS = 10000

async function fetchImage(url: string, maxBytes = Infinity): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new ImageNotFoundError(url)
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body!) {
    size += chunk.length
    if (size > maxBytes) throw new Error(`Image over ${maxBytes / 1024 / 1024} MB: ${url.slice(0, 200)}`)
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export const localImages = (cwd: string): ImageReader => async (path) => {
  if (REMOTE.test(path)) return fetchImage(path)
  for (const dir of [cwd, globalBackgroundsDir]) {
    const file = resolvePath(dir, path)
    if (await fileExists(file)) return readFile(file)
  }
  throw new ImageNotFoundError(path)
}

/** For data sent by strangers: remote images and the shared backgrounds, never other files of this computer. */
export const publicImages = (maxBytes: number): ImageReader => async (path) => {
  if (REMOTE.test(path)) {
    return fetchImage(path, maxBytes).catch((err) => {
      throw err.constructor === Error ? err : new ImageNotFoundError(path.slice(0, 200))
    })
  }
  const file = resolve(globalBackgroundsDir, path)
  const inside = relative(globalBackgroundsDir, file)
  if (inside.startsWith('..') || isAbsolute(inside) || !(await fileExists(file))) throw new ImageNotFoundError(path)
  return readFile(file)
}
