import { z } from 'zod'
import { fillVars } from './fill-vars.js'
import { image } from './image-field.js'
import type { ImageTemplate, TemplateConfig } from '../types/index.js'

export const CANVA_TEMPLATE_EXTENSION = '.canva.json'

export interface CanvaTemplateDocument {
  config: TemplateConfig
  variables: string[]
  images: Record<string, { source: string; description: string }>
  tree: unknown
}

export function canvaTemplate(document: CanvaTemplateDocument): ImageTemplate {
  const sources = Object.fromEntries(Object.entries(document.images).map(([name, { source }]) => [name, source]))
  return {
    config: document.config,
    textVariables: document.variables,
    schema: z.object({
      ...Object.fromEntries(document.variables.map(name => [name, z.string().describe('Canva text variable')])),
      ...Object.fromEntries(Object.entries(document.images).map(([name, { description }]) => [name, image().optional().describe(description)])),
    }).strict(),
    Component: data => fillVars(document.tree, { ...sources, ...data }),
  }
}
