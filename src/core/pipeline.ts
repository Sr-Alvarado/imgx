import { loadSlides, type LoadedSlide } from './carousel.js'
import type { Assets } from './assets.js'
import { missingGlyphs } from './emoji.js'
import { loadFonts } from './fonts.js'
import { processImages } from './image-processor.js'
import { render } from './renderer.js'
import { validateData } from './schema-validator.js'
import type { ImageTemplate, OutputFormat, Template } from '../types/index.js'

export interface RenderOptions {
  assets: Assets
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

export async function planImages(
  name: string,
  template: Template,
  data: Record<string, unknown>,
  { assets, set, only }: Omit<RenderOptions, 'fit'>,
): Promise<ReadyImage[]> {
  if (!('slides' in template)) await loadFonts(template, assets)
  const validated = validateData(template.schema, data, set)
  return 'slides' in template ? loadSlides(template, validated, assets, only) : [{ name, template, data: validated }]
}

export async function* prepareImages(name: string, template: Template, data: Record<string, unknown>, options: RenderOptions): AsyncGenerator<ReadyImage> {
  for (const image of await planImages(name, template, data, options)) yield { ...image, data: await processImages(image.data, options.assets) }
}

export async function drawImage(
  { template, data }: { template: ImageTemplate; data: Record<string, unknown> },
  format: OutputFormat,
  { assets, fit }: Pick<RenderOptions, 'assets' | 'fit'>,
): Promise<Uint8Array> {
  const { Component, config: { width, height, trim, scale } } = template
  return render({ Component, data, width, height, trim, scale, format, fit, fonts: await loadFonts(template, assets), loadAdditionalAsset: missingGlyphs(assets) })
}
