import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'
import type { FontDefinition, ImageTemplate, OutputFormat } from '../types/index.js'
import { inlineSvgImages } from './svg-inline.js'
import { svgToPdf } from './pdf-output.js'
import { fitText } from './text-fit.js'
import { warning } from '../utils/logger.js'

interface RenderInput {
  Component: ImageTemplate['Component']
  data: Record<string, unknown>
  width: number
  height: number
  fonts: FontDefinition[]
  format: OutputFormat
  trim?: boolean
  scale?: number
  fit: string[]
}

export async function render(input: RenderInput): Promise<Buffer> {
  const { Component, data, width, height, fonts, format } = input

  const satoriFonts = fonts.map(f => ({
    name: f.name,
    data: f.data,
    weight: f.weight ?? 400,
    style: f.style ?? 'normal',
  }))
  const tree = await Component(data)
  const element = input.fit.length ? await fitText(tree, input.fit, satoriFonts) : tree

  const svg = await satori(element, {
    width,
    height,
    fonts: satoriFonts,
  })

  const inlinedSvg = inlineSvgImages(svg)

  if (format === 'svg') {
    return Buffer.from(inlinedSvg)
  }

  if (format === 'pdf') {
    if (svg.includes('<filter')) {
      warning('PDF output: shadows and CSS filters cannot be drawn in PDF and are left out')
    }
    return svgToPdf(inlinedSvg, width, height)
  }

  const scale = input.scale ?? 1
  const resvg = new Resvg(inlinedSvg, {
    fitTo: {
      mode: 'zoom',
      value: scale,
    },
  })
  let buffer = resvg.render().asPng()

  if (input.trim !== false) {
    try {
      buffer = await sharp(buffer).trim().toBuffer()
    } catch {
      // trim failed (e.g. no solid background to trim), use original
    }
  }

  if (format === 'png') {
    return buffer
  }

  if (format === 'jpg') {
    return sharp(buffer).jpeg({ quality: 90 }).toBuffer()
  }

  if (format === 'webp') {
    return sharp(buffer).webp({ quality: 90 }).toBuffer()
  }

  return buffer
}
