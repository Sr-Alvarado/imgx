import { extractFields } from '../utils/zod-introspect.js'
import type { Template } from '../types/index.js'

export function describeTemplate(template: Template) {
  return {
    name: template.config.name,
    description: template.config.description,
    ...('slides' in template ? { carousel: true } : {
      resolution: { width: template.config.width, height: template.config.height },
      fonts: template.config.fonts,
    }),
    fields: extractFields(template.schema),
  }
}
