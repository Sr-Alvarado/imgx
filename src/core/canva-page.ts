import { CanvaUnsupportedError } from '../utils/errors.js'
import type { CanvaDesign } from './canva-design.js'
import { canvaText, type CanvaTextStyle } from './canva-text.js'

const PIXELS_PER_CENTIMETER = 96 / 2.54
const FONT_WEIGHTS: Record<string, number> = { thin: 100, extralight: 200, light: 300, normal: 400, medium: 500, semibold: 600, bold: 700, ultrabold: 800, heavy: 900 }

export interface CanvaImageReference {
  field: string
  mediaId: string
  recolor: Record<string, string>
  description: string
}

export function canvaPage(design: CanvaDesign, page: any) {
  if (page.C.C !== 'A') throw new CanvaUnsupportedError(`page unit "${page.C.C}"`)

  const fonts = new Map<string, any>()
  const images: CanvaImageReference[] = []
  const variables = new Set<string>()

  const fontFamily = (style: CanvaTextStyle) => {
    const font = design.fonts.get(style.C.split(',')[0])
    const italic = style.K === 'italic'
    const weight = FONT_WEIGHTS[style.I ?? 'normal'] ?? 400
    const sameStyle = font.D.filter((variant: any) => variant.style.includes('ITALICS') === italic)
    const variant = (sameStyle.length ? sameStyle : font.D).reduce((best: any, candidate: any) =>
      Math.abs(candidate.weight - weight) < Math.abs(best.weight - weight) ? candidate : best)
    const name = `${font.C.replace(/\s+/g, '')}-${variant.style.toLowerCase().replace(/(^|_)(\w)/g, (_: string, __: string, letter: string) => letter.toUpperCase())}`
    fonts.set(name, variant.files.find((file: any) => file.format === 'OTF') ?? variant.files.find((file: any) => file.format === 'WOFF'))
    return name
  }

  const elementNode = (element: any) => {
    const box = {
      position: 'absolute',
      left: element.B,
      top: element.A,
      width: element.D,
      height: element.C,
      opacity: 1 - (element.F ?? 0),
      transform: `rotate(${element.E ?? 0}deg)`,
    }

    switch (element['A?']) {
      case 'J':
        return {
          type: 'svg',
          props: {
            viewBox: `0 0 ${element.a.D} ${element.a.C}`,
            preserveAspectRatio: 'none',
            width: element.D,
            height: element.C,
            style: box,
            children: element.b.map((path: any) => ({ type: 'path', props: { d: path.A, fill: path.B.C ?? 'none' } })),
          },
        }
      case 'U':
        return {
          type: 'svg',
          props: {
            viewBox: `0 0 ${element.D} ${element.C}`,
            width: element.D,
            height: element.C,
            style: box,
            children: {
              type: 'line',
              props: {
                x1: element.b.C.B - element.B,
                y1: element.b.C.A - element.A,
                x2: element.c.C.B - element.B,
                y2: element.c.C.A - element.A,
                stroke: element.d,
                strokeWidth: element.a,
                strokeDasharray: element.e.map((length: number) => length * element.a).join(' '),
              },
            },
          },
        }
      case 'I': {
        const field = `image${images.length + 1}`
        const crop = element.a.B.B
        images.push({
          field,
          mediaId: (element.a.B.I ?? element.a.B.A).A,
          recolor: element.a.B.C ?? {},
          description: `Canva image, ${Math.round(element.D)}x${Math.round(element.C)} at ${Math.round(element.B)},${Math.round(element.A)}`,
        })
        return {
          type: 'div',
          props: {
            style: { ...box, overflow: 'hidden' },
            children: {
              type: 'img',
              props: {
                src: `{{${field}}}`,
                style: { position: 'absolute', left: crop.B ?? 0, top: crop.A ?? 0, width: crop.D, height: crop.C, objectFit: 'cover' },
              },
            },
          },
        }
      }
      case 'K': {
        const text = canvaText(element, fontFamily)
        text.variables.forEach(variable => variables.add(variable))
        return {
          type: 'div',
          props: { variables: text.variables, style: { ...box, display: 'flex', flexDirection: 'column', justifyContent: 'center' }, children: text.paragraphs },
        }
      }
      default:
        throw new CanvaUnsupportedError(`element type "${element['A?']}"`)
    }
  }

  const children = page.E.map(elementNode)
  return {
    name: (page.B ?? '') as string,
    width: Math.round(page.C.A * PIXELS_PER_CENTIMETER),
    height: Math.round(page.C.B * PIXELS_PER_CENTIMETER),
    tree: {
      type: 'div',
      props: {
        style: { position: 'relative', overflow: 'hidden', width: '100%', height: '100%', backgroundColor: (page.D ?? page.w?.A[0])?.C ?? '#ffffff' },
        children,
      },
    },
    variables: [...variables],
    images,
    fonts,
  }
}
