import { color, contrastColor, el, image, imageColor, recolor } from 'imgx'
import { z } from 'zod'

const SAMPLE = { width: 220, height: 120 }

interface Size {
  width: number
  height: number
}

export const watermarkSchema = z.object({
  image: image().describe('Imagen (mejor SVG o PNG sin fondo)'),
  height: z.number().optional().default(64).describe('Alto en píxeles'),
  color: color().nullable().optional().describe('Color; si falta, blanco o negro según el fondo; null = los colores de la imagen'),
}).strict().optional().describe('Marca arriba a la derecha')

export async function backgroundContrast({ bgImage, bgColor }: Record<string, any>, { width, height }: Size, area: Size & { left: number; top: number }) {
  if (bgImage) return contrastColor(await imageColor(bgImage, width, height, area))
  return bgColor && contrastColor(bgColor)
}

export async function watermarkNode(data: Record<string, any>, size: Size, fallbackColor: string, margin = 32) {
  const { watermark } = data
  if (!watermark) return null
  const { image: src, height } = watermark
  const area = { left: size.width - margin - SAMPLE.width, top: margin, ...SAMPLE }
  const { color = await backgroundContrast(data, size, area) ?? fallbackColor } = watermark
  return el('div', { position: 'absolute', display: 'flex', top: margin, right: margin }, [
    color === null
      ? el('img', { height, opacity: 0.7 }, undefined, { src })
      : el('img', { height }, undefined, { src: await recolor(src, color) }),
  ])
}
