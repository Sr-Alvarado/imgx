import { z } from 'zod'

export interface FieldInfo {
  name: string
  type: string
  required: boolean
  description: string
  defaultValue: unknown
}

export function extractFields(schema: z.ZodObject<any>): FieldInfo[] {
  const shape = schema.shape ?? {}
  const fields: FieldInfo[] = []

  for (const [name, zodType] of Object.entries(shape) as [string, any][]) {
    const isOptional = zodType._def?.type === 'optional' || zodType.isOptional?.()
    const innerType = zodType._def?.innerType ?? zodType
    const typeName = innerType._def?.type ?? zodType._def?.type ?? 'unknown'
    const description = zodType.description ?? innerType.description ?? name

    let defaultValue: unknown = undefined
    if (zodType._def?.defaultValue) {
      defaultValue = typeof zodType._def.defaultValue === 'function'
        ? zodType._def.defaultValue()
        : zodType._def.defaultValue
    }

    fields.push({
      name,
      type: typeName,
      required: !isOptional,
      description,
      defaultValue,
    })
  }

  return fields
}
