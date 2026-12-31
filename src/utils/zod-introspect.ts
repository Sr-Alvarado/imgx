import { z } from 'zod'

export interface FieldInfo {
  name: string
  type: string
  required: boolean
  description: string
  defaultValue: unknown
  fields?: FieldInfo[]
}

const innerType = (type: any): any => type.def.innerType ?? type.def.in

function wrappers(type: any): any[] {
  return innerType(type) ? [type, ...wrappers(innerType(type))] : [type]
}

export const baseType = (type: any): any => wrappers(type).at(-1)

export function extractFields(schema: z.ZodObject<any>): FieldInfo[] {
  return Object.entries(schema.shape).map(([name, type]: [string, any]) => {
    const layers = wrappers(type)
    const base = baseType(type)
    const nested = base.def.type === 'array' ? baseType(base.def.element) : base
    return {
      name,
      type: base.def.type,
      required: !type.isOptional(),
      description: layers.find(layer => layer.description)?.description ?? name,
      defaultValue: layers.find(layer => layer.def.defaultValue !== undefined)?.def.defaultValue,
      ...(nested.def.type === 'object' && { fields: extractFields(nested) }),
    }
  })
}
