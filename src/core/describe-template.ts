import { z } from 'zod'
import type { Template } from '../types/index.js'

/** What a person can send, as JSON Schema 2020-12. */
export const inputSchema = ({ schema }: Pick<Template, 'schema'>) => z.toJSONSchema(schema.strict(), { io: 'input', unrepresentable: 'any' })

export function describeTemplate(template: Template) {
  return {
    name: template.config.name,
    description: template.config.description,
    ...('slides' in template ? { carousel: true } : {
      resolution: { width: template.config.width, height: template.config.height },
      fonts: template.config.fonts,
    }),
    schema: inputSchema(template),
  }
}
