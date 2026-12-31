import { readFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'
import { fileExists, resolvePath } from '../utils/paths.js'
import { ImageNotFoundError } from '../utils/errors.js'
import { globalBackgroundsDir } from './xdg.js'

export type ImageReader = (path: string) => Promise<Buffer>

const REMOTE = /^(https?:\/\/|data:)/
const TIMEOUT_MS = 10000

async function fetchImage(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new ImageNotFoundError(url)
  return Buffer.from(await response.arrayBuffer())
}

export const localImages = (cwd: string): ImageReader => async (path) => {
  if (REMOTE.test(path)) return fetchImage(path)
  for (const dir of [cwd, globalBackgroundsDir]) {
    const file = resolvePath(dir, path)
    if (await fileExists(file)) return readFile(file)
  }
  throw new ImageNotFoundError(path)
}

export const publicImages: ImageReader = async (path) => {
  if (REMOTE.test(path)) {
    return fetchImage(path).catch(() => { throw new ImageNotFoundError(path.slice(0, 200)) })
  }
  const file = resolve(globalBackgroundsDir, path)
  const inside = relative(globalBackgroundsDir, file)
  if (inside.startsWith('..') || isAbsolute(inside) || !(await fileExists(file))) throw new ImageNotFoundError(path)
  return readFile(file)
}
