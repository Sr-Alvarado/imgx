import { readFile } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fileExists } from '../utils/paths.js'
import { FontNotFoundError } from '../utils/errors.js'
import type { FontDefinition } from '../types/index.js'

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EMBEDDED_FONTS_DIR = join(pkgRoot, 'fonts')

export async function loadFonts(
  fontNames: string[],
  customDir: string,
): Promise<FontDefinition[]> {
  const fonts: FontDefinition[] = []

  for (const name of fontNames) {
    const fileName = name.endsWith('.ttf') ? name : `${name}.ttf`

    const customPath = join(customDir, fileName)
    if (await fileExists(customPath)) {
      const data = await readFile(customPath)
      fonts.push({ name, data: data.buffer })
      continue
    }

    const embeddedPath = join(EMBEDDED_FONTS_DIR, fileName)
    if (await fileExists(embeddedPath)) {
      const data = await readFile(embeddedPath)
      fonts.push({ name, data: data.buffer })
      continue
    }

    throw new FontNotFoundError(name)
  }

  if (fonts.length === 0) {
    const data = await readFile(join(EMBEDDED_FONTS_DIR, 'Inter-Regular.ttf'))
    fonts.push({ name: 'Inter-Regular', data: data.buffer })
  }

  return fonts
}
