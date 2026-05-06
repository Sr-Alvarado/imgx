import satori from 'satori'
import { Resvg } from '@resvg/resvg-js'
import sharp from 'sharp'
import type { FontDefinition } from '../types/index.js'

interface RenderInput {
  Component: (props: Record<string, any>) => any
  data: Record<string, unknown>
  width: number
  height: number
  fonts: FontDefinition[]
  format: 'png' | 'svg' | 'jpg' | 'webp'
  trim?: boolean
  scale?: number
}

export async function render(input: RenderInput): Promise<Buffer> {
  const { Component, data, width, height, fonts, format } = input

  const element = Component(data)

  const svg = await satori(element, {
    width,
    height,
    fonts: fonts.map(f => ({
      name: f.name,
      data: f.data,
      weight: f.weight ?? 400,
      style: f.style ?? 'normal',
    })),
  })

  if (format === 'svg') {
    return Buffer.from(svg)
  }

  const scale = input.scale ?? 1
  const resvg = new Resvg(svg, {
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
