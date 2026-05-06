import { resolve, isAbsolute } from 'node:path'
import { access, mkdir } from 'node:fs/promises'

export function resolvePath(cwd: string, input: string): string {
  if (isAbsolute(input)) return input
  return resolve(cwd, input)
}

export async function ensureDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true })
}

export async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}
