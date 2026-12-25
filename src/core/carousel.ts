import { extname } from 'node:path'
import { loadTemplate } from './template-loader.js'
import { validateData } from './schema-validator.js'
import type { CarouselTemplate, ImageTemplate } from '../types/index.js'

export interface LoadedSlide {
  number: number
  name: string
  template: ImageTemplate
  data: Record<string, unknown>
}

/** Loads the template of each slide and validates its data. `only` keeps those slide numbers. */
export async function loadSlides(
  carousel: CarouselTemplate,
  data: Record<string, unknown>,
  templatesDir: string,
  only?: number[],
): Promise<LoadedSlide[]> {
  const slides = carousel.slides(data)
  const unknown = only?.find(number => number > slides.length)
  if (unknown !== undefined) throw new Error(`Slide ${unknown} not found: the carousel has slides 1 to ${slides.length}`)

  const loaded: LoadedSlide[] = []
  for (const [i, slide] of slides.entries()) {
    const number = i + 1
    if (only && !only.includes(number)) continue
    try {
      const template = await loadTemplate(slide.template, templatesDir)
      if ('slides' in template) throw new Error('a carousel cannot contain another carousel')
      loaded.push({ number, name: slide.template, template, data: await validateData(template.schema, slide.data) })
    } catch (err) {
      if (err instanceof Error) err.message = `Slide ${number} (${slide.template}): ${err.message}`
      throw err
    }
  }
  return loaded
}

/** out/post.png → out/post-2.png */
export function slideOutput(output: string, number: number): string {
  const extension = extname(output)
  return `${output.slice(0, output.length - extension.length)}-${number}${extension}`
}

/** "2,4" → [2, 4] */
export function parseSlideNumbers(value: string): number[] {
  return value.split(',').map((part) => {
    const number = Number(part)
    if (!Number.isInteger(number) || number < 1) throw new Error(`Invalid --only "${value}": use slide numbers such as 2,4`)
    return number
  })
}
