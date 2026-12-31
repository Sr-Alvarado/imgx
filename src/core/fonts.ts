import type { FontDefinition, ImageTemplate } from '../types/index.js'
import type { Assets } from './assets.js'

export const DEFAULT_FONT = 'Inter-Regular'

const loadedFonts = new Map<string, FontDefinition>()

export const loadedFont = (name: string) => loadedFonts.get(name)!

export async function loadFonts({ config, fonts }: ImageTemplate, assets: Assets): Promise<FontDefinition[]> {
  if (fonts) return fonts
  const names = config.fonts.length ? config.fonts : [DEFAULT_FONT]
  await Promise.all(names.map(async (name) => {
    if (!loadedFonts.has(name)) loadedFonts.set(name, { name, data: await assets.font(name) })
  }))
  return names.map(loadedFont)
}
