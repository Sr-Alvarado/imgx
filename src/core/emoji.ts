import { dataUri } from './base64.js'
import type { Assets } from './assets.js'

const VARIATION = 'fe0f'

const withoutVariation = (codes: string[]) => codes.filter(code => code !== VARIATION).join('-')

/** The name of an emoji: its code points, without the mark that asks for color. */
export const emojiCode = (emoji: string) => withoutVariation([...emoji].map(character => character.codePointAt(0)!.toString(16)))

export const emojiCodeOfFile = (file: string) => withoutVariation(file.replace('.svg', '').split('-'))

/** Satori asks for the characters that the fonts of a template do not have. */
export const missingGlyphs = (assets: Assets) => async (kind: string, characters: string) => {
  const svg = kind === 'emoji' ? await assets.emoji(emojiCode(characters)) : undefined
  return svg ? dataUri('image/svg+xml', svg) : []
}
