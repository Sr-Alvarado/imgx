import { z } from 'zod'
import { VARIABLE_PATTERN } from './canva-text.js'
import type { ImageTemplate, TemplateConfig } from '../types/index.js'

export const CANVA_TEMPLATE_EXTENSION = '.canva.json'

export interface CanvaTemplateDocument {
  config: TemplateConfig
  variables: string[]
  images: Record<string, { source: string; description: string }>
  tree: unknown
}

export function canvaTemplate(document: CanvaTemplateDocument): ImageTemplate {
  const tree = JSON.stringify(document.tree)
  return {
    config: document.config,
    schema: z.object({
      ...Object.fromEntries(document.variables.map(name => [name, z.string().describe('Canva text variable')])),
      ...Object.fromEntries(Object.entries(document.images).map(([name, image]) => [name, z.string().optional().describe(image.description)])),
    }).strict(),
    Component: data => JSON.parse(tree.replace(VARIABLE_PATTERN, (_, name: string) =>
      JSON.stringify(data[name] ?? document.images[name].source).slice(1, -1))),
  }
}
