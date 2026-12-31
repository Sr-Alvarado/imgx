import satori, { type SatoriOptions } from 'satori'
import { encode, rasterize } from '#platform'
import type { FontDefinition, ImageTemplate, OutputFormat } from '../types/index.js'
import { rasterizeTrimmed, straightPixels } from './raster.js'
import { inlineSvgImages } from './svg-inline.js'
import { fitText } from './text-fit.js'
import { warning } from '../utils/logger.js'

interface RenderInput {
  Component: ImageTemplate['Component']
  data: Record<string, unknown>
  width: number
  height: number
  fonts: FontDefinition[]
  loadAdditionalAsset: SatoriOptions['loadAdditionalAsset']
  format: OutputFormat
  trim?: boolean
  scale?: number
  fit: string[]
}

export async function render(input: RenderInput): Promise<Uint8Array> {
  const { Component, data, width, height, fonts, format } = input

  const text = {
    fonts: fonts.map(f => ({
      name: f.name,
      data: f.data,
      weight: f.weight ?? 400,
      style: f.style ?? 'normal',
    })),
    loadAdditionalAsset: input.loadAdditionalAsset,
  }
  const tree = await Component(data)
  const element = input.fit.length ? await fitText(tree, input.fit, text) : tree

  const svg = await satori(element, {
    width,
    height,
    ...text,
  })

  const inlinedSvg = inlineSvgImages(svg)

  if (format === 'svg') {
    return new TextEncoder().encode(inlinedSvg)
  }

  if (format === 'pdf') {
    if (svg.includes('<filter')) {
      warning('PDF output: shadows and CSS filters cannot be drawn in PDF and are left out')
    }
    const { svgToPdf } = await import('./pdf-output.js')
    return svgToPdf(inlinedSvg, width, height)
  }

  const draw = input.trim === false ? rasterize : rasterizeTrimmed
  return format === 'png'
    ? draw(inlinedSvg, { scale: input.scale }, raster => raster.asPng())
    : encode(draw(inlinedSvg, { scale: input.scale }, straightPixels), format)
}
