import { loadSlides, type LoadedSlide } from './carousel.js'
import { loadFonts } from './font-loader.js'
import { processImages } from './image-processor.js'
import type { ImageReader } from './image-reader.js'
import { render } from './renderer.js'
import { validateData } from './schema-validator.js'
import type { ImageTemplate, OutputFormat, Template } from '../types/index.js'

export interface RenderOptions {
  templatesDir: string
  fontsDir: string
  readImage: ImageReader
  set?: string[]
  only?: number[]
  fit: string[]
}

export type ReadyImage = Omit<LoadedSlide, 'number'> & { number?: number }

export function checkOptions(name: string, template: Template, { only, fit }: Pick<RenderOptions, 'only' | 'fit'>): void {
  if (only && !('slides' in template)) throw new Error(`Slides can only be chosen in carousel templates and "${name}" renders one image`)
  if (!fit.length) return
  const textVariables = 'slides' in template ? undefined : template.textVariables
  if (!textVariables) throw new Error(`Only Canva templates can fit text and "${name}" is not one`)
  const unknown = fit.find(variable => !textVariables.includes(variable))
  if (unknown) throw new Error(`Unknown variable to fit "${unknown}": use one of ${textVariables.join(', ')}`)
}

/** Validates the data and yields each image to draw, one for normal templates and one per slide for carousels. */
export async function* prepareImages(
  name: string,
  template: Template,
  data: Record<string, unknown>,
  { templatesDir, fontsDir, readImage, set, only }: RenderOptions,
): AsyncGenerator<ReadyImage> {
  if (!('slides' in template)) await loadFonts(template.config.fonts, fontsDir)
  const validated = await validateData(template.schema, data, set)
  const images: ReadyImage[] = 'slides' in template
    ? await loadSlides(template, validated, templatesDir, fontsDir, only)
    : [{ name, template, data: validated }]
  for (const image of images) yield { ...image, data: await processImages(image.data, readImage) }
}

export async function drawImage(
  { template: { Component, config }, data }: { template: ImageTemplate; data: Record<string, unknown> },
  format: OutputFormat,
  { fontsDir, fit }: Pick<RenderOptions, 'fontsDir' | 'fit'>,
): Promise<Buffer> {
  const { width, height, trim, scale } = config
  return render({ Component, data, width, height, trim, scale, format, fit, fonts: await loadFonts(config.fonts, fontsDir) })
}
