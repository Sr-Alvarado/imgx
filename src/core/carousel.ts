import { extname } from 'node:path'
import { fillVars } from './fill-vars.js'
import { loadFonts } from './font-loader.js'
import { loadTemplate } from './template-loader.js'
import { validateData } from './schema-validator.js'
import type { CarouselTemplate, ImageTemplate, Slide } from '../types/index.js'

export interface LoadedSlide {
  number: number
  name: string
  template: ImageTemplate
  data: Record<string, unknown>
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function merge(...layers: Array<Record<string, unknown>>): Record<string, unknown> {
  const merged: Record<string, unknown> = {}
  for (const [key, value] of layers.flatMap(layer => Object.entries(layer))) {
    const previous = merged[key]
    merged[key] = isObject(value) && isObject(previous) ? { ...previous, ...value } : value
  }
  return merged
}

function slideData({ data, shared = {}, vars }: Slide, overrides: Record<string, unknown>, { shape }: ImageTemplate['schema']) {
  const accepted = Object.entries(shared).filter(([key]) => key in shape)
  const merged = merge(Object.fromEntries(accepted), data, overrides)
  return Object.fromEntries(Object.entries(merged)
    .filter(([key, value]) => value !== null || !(key in shape) || shape[key].safeParse(null).success)
    .map(([key, value]) => [key, vars ? fillVars(value, { ...vars, ...merged }, shape[key]?.meta()?.vars, [key]) : value]))
}

export async function loadSlides(
  carousel: CarouselTemplate,
  { slides: overrides = {}, ...data }: Record<string, any>,
  templatesDir: string,
  fontsDir: string,
  only?: number[],
): Promise<LoadedSlide[]> {
  const slides = carousel.slides(data)
  const unknown = [...only ?? [], ...Object.keys(overrides).map(Number)].find(number => number > slides.length)
  if (unknown !== undefined) throw new Error(`Slide ${unknown} not found: the carousel has slides 1 to ${slides.length}`)

  const loaded: LoadedSlide[] = []
  for (const [i, slide] of slides.entries()) {
    const number = i + 1
    if (only && !only.includes(number)) continue
    try {
      const template = await loadTemplate(slide.template, templatesDir)
      if ('slides' in template) throw new Error('a carousel cannot contain another carousel')
      await loadFonts(template.config.fonts, fontsDir)
      const filled = slideData(slide, overrides[number] ?? {}, template.schema)
      loaded.push({ number, name: slide.template, template, data: await validateData(template.schema, filled) })
    } catch (err) {
      if (err instanceof Error) err.message = `Slide ${number} (${slide.template}): ${err.message}`
      throw err
    }
  }
  return loaded
}

export function slideOutput(output: string, number: number): string {
  const extension = extname(output)
  return `${output.slice(0, output.length - extension.length)}-${number}${extension}`
}

export function parseSlideNumbers(value: string): number[] {
  return value.split(',').map((part) => {
    const number = Number(part)
    if (!Number.isInteger(number) || number < 1) throw new Error(`Invalid --only "${value}": use slide numbers such as 2,4`)
    return number
  })
}
