import opentype, { type Font } from '@shuding/opentype.js'
import { loadedFont } from './fonts.js'

const SAFETY = 0.99
const EMOJI = /\p{RGI_Emoji}/gv

export interface TextStyle {
  font: string
  size: number
  spacing?: number
}

export interface TextBlock extends TextStyle {
  width: number
}

const parsedFonts = new Map<string, Font>()

function parsedFont(name: string) {
  if (!parsedFonts.has(name)) parsedFonts.set(name, opentype.parse(loadedFont(name).data))
  return parsedFonts.get(name)!
}

export function measure(text: string, { font, size, spacing = 0 }: TextStyle): number {
  const letters = text.replace(EMOJI, '')
  const emojis = text.match(EMOJI)?.length ?? 0
  return parsedFont(font).getAdvanceWidth(letters, size, { kerning: false }) + size * emojis + spacing * ([...letters].length + emojis)
}

export function countLines(text: string, style: TextBlock): number {
  const max = style.width * SAFETY
  const space = measure(' ', style)
  let lines = 1
  let used = 0
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const width = measure(word, style)
    if (used && used + space + width <= max) {
      used += space + width
      continue
    }
    if (used) lines++
    used = width
    if (width > max) {
      used = 0
      for (const character of word) {
        const characterWidth = measure(character, style)
        if (used + characterWidth > max) {
          lines++
          used = 0
        }
        used += characterWidth
      }
    }
  }
  return lines
}

export function clampText(text: string, maxLines: number, style: TextBlock): string {
  if (countLines(text, style) <= maxLines) return text
  const fits = (candidate: string) => countLines(`${candidate}…`, style) <= maxLines
  const words = text.split(/\s+/)
  for (let count = words.length - 1; count > 0; count--) {
    const cut = words.slice(0, count).join(' ').replace(/[\s,;:.·–-]+$/, '')
    if (cut && fits(cut)) return `${cut}…`
  }
  let cut = [...words[0]]
  while (cut.length > 1 && !fits(cut.join(''))) cut = cut.slice(0, -1)
  return `${cut.join('')}…`
}
