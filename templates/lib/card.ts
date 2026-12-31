import { color, el, image } from 'imgx'
import { z } from 'zod'
import { backgroundContrast, watermarkNode, watermarkSchema } from './watermark'

type Size = Pick<typeof cardConfig, 'width' | 'height'>

export const cardFields = {
  darkMode: z.boolean().optional().default(true).describe('Dark mode when the background does not decide it'),
  watermark: watermarkSchema,
  bgColor: color().optional().describe('Background color (hex)'),
  bgGradient: z.string().optional().describe('CSS gradient for background'),
  bgImage: image().optional().describe('Background image URL or path'),
  cardOpacity: z.number().min(0).max(1).optional().default(1).describe('Card opacity from 0 to 1'),
}

export const cardConfig = {
  width: 900,
  height: 900,
  fonts: ['Inter-Regular', 'Inter-Bold'],
  trim: false,
  scale: 2,
}

export async function isDarkCard(data: Record<string, any>, size: Size = cardConfig): Promise<boolean> {
  const area = { left: size.width * 0.15, top: size.height * 0.15, width: size.width * 0.7, height: size.height * 0.7 }
  const contrast = await backgroundContrast(data, size, area)
  return contrast ? contrast === '#000000' : data.darkMode
}

export function cardTheme(dark: boolean) {
  return {
    cardBorder: dark ? '#2f3336' : '#e1e8ed',
    text: dark ? '#e7e9ea' : '#0f1419',
    muted: dark ? '#a8b3bd' : '#536471',
    accent: dark ? '#6cbcff' : '#0b6bcb',
  }
}

export async function card(data: Record<string, any>, dark: boolean, children: any[], style: Record<string, any>, size: Size = cardConfig, logoMargin?: number) {
  const { bgImage, bgGradient, bgColor, darkMode, cardOpacity } = data
  const { cardBorder } = cardTheme(dark)
  const channel = dark ? 0 : 255
  return el('div', {
    position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
    width: '100%', height: '100%', fontFamily: 'Inter-Regular',
    ...(bgGradient ? { backgroundImage: bgGradient } : { backgroundColor: bgColor ?? (darkMode ? '#0f172a' : '#f1f5f9') }),
  }, [
    bgImage ? el('img', { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover' }, undefined, { src: bgImage }) : null,
    el('div', {
      position: 'relative', display: 'flex', flexDirection: 'column', width: '100%', maxWidth: '94%', boxSizing: 'border-box', margin: 24,
      backgroundColor: `rgba(${channel}, ${channel}, ${channel}, ${cardOpacity})`, borderRadius: 24, border: `1px solid ${cardBorder}`, ...style,
    }, children),
    await watermarkNode(data, size, dark ? '#ffffff' : '#000000', logoMargin),
  ].filter(Boolean))
}
