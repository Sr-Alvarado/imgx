import { color, contrastColor, el, image, imageColor, recolor } from 'imgx'
import { z } from 'zod'

const MARGIN = 32
const SAMPLE = { width: 220, height: 120 }

export const watermarkSchema = z.object({
  image: image().describe('Imagen (mejor SVG o PNG sin fondo)'),
  height: z.number().optional().default(64).describe('Alto en píxeles'),
  color: color().nullable().optional().describe('Color; si falta, blanco o negro según el fondo; null = los colores de la imagen'),
}).strict().optional().describe('Marca arriba a la derecha')

export async function backgroundContrast({ bgImage, bgColor }: Record<string, any>, width: number, area: { left: number; top: number; width: number; height: number }) {
  if (bgImage) return contrastColor(await imageColor(bgImage, width, width, area))
  return bgColor && contrastColor(bgColor)
}

export async function watermarkNode(data: Record<string, any>, width: number, fallbackColor: string) {
  const { watermark } = data
  if (!watermark) return null
  const { image: src, height } = watermark
  const area = { left: width - MARGIN - SAMPLE.width, top: MARGIN, ...SAMPLE }
  const { color = await backgroundContrast(data, width, area) ?? fallbackColor } = watermark
  return el('div', { position: 'absolute', display: 'flex', top: MARGIN, right: MARGIN }, [
    color === null
      ? el('img', { height, opacity: 0.7 }, undefined, { src })
      : el('img', { height }, undefined, { src: await recolor(src, color) }),
  ])
}
