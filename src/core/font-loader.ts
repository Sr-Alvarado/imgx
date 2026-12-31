import { readFile } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fileExists } from '../utils/paths.js'
import { FontNotFoundError } from '../utils/errors.js'
import type { FontDefinition, ImageTemplate } from '../types/index.js'

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EMBEDDED_FONTS_DIR = join(pkgRoot, 'fonts')
const DEFAULT_FONT = 'Inter-Regular'

const loadedFonts = new Map<string, FontDefinition>()

export const loadedFont = (name: string) => loadedFonts.get(name)!

async function loadFont(name: string, customDir: string): Promise<FontDefinition> {
  const fileName = name.endsWith('.ttf') ? name : `${name}.ttf`
  for (const path of [join(customDir, fileName), join(EMBEDDED_FONTS_DIR, fileName)]) {
    if (await fileExists(path)) return { name, data: (await readFile(path)).buffer as ArrayBuffer }
  }
  throw new FontNotFoundError(name)
}

export async function loadFonts({ config, fonts }: ImageTemplate, customDir: string): Promise<FontDefinition[]> {
  if (fonts) return fonts
  const names = config.fonts.length ? config.fonts : [DEFAULT_FONT]
  for (const name of names) {
    if (!loadedFonts.has(name)) loadedFonts.set(name, await loadFont(name, customDir))
  }
  return names.map(loadedFont)
}
