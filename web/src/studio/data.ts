import type { ImagePack } from './pack'

type SchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null'

export interface FieldSchema {
  type?: SchemaType | SchemaType[]
  format?: string
  title?: string
  labels?: Record<string, string>
  description?: string
  default?: unknown
  enum?: Array<string | null>
  properties?: Record<string, FieldSchema>
  required?: string[]
  items?: FieldSchema | false
  prefixItems?: FieldSchema[]
  minItems?: number
  maxItems?: number
  anyOf?: FieldSchema[]
}

/** What the form holds: texts at the leaves, a pack where an image changes by row, null where the person removed a field. */
export type FormValue = string | null | undefined | ImagePack | FormValue[] | { [name: string]: FormValue }
export type FormObject = { [name: string]: FormValue }

export type Row = Record<string, string>

export interface Table {
  columns: string[]
  rows: Row[]
}

export type FieldKind = 'text' | 'number' | 'boolean' | 'enum' | 'image' | 'color' | 'object' | 'list' | 'tuple' | 'json'

const BOOLEANS: Record<string, boolean> = { true: true, sí: true, si: true, '1': true, false: false, no: false, '0': false }

export function unwrap(schema: FieldSchema): { schema: FieldSchema; nullable: boolean } {
  if (Array.isArray(schema.type) && schema.type.includes('null')) {
    const types = schema.type.filter(type => type !== 'null')
    return { schema: { ...schema, type: types.length === 1 ? types[0] : types, enum: schema.enum?.filter(option => option !== null) }, nullable: true }
  }
  const options = schema.anyOf?.filter(option => option.type !== 'null')
  return options?.length === 1
    ? { schema: { ...options[0], ...schema, anyOf: undefined }, nullable: true }
    : { schema, nullable: false }
}

export function fieldKind({ type, format, enum: options, properties, items, prefixItems }: FieldSchema): FieldKind {
  if (type === 'object') return properties ? 'object' : 'json'
  if (type === 'array') return prefixItems ? 'tuple' : items ? 'list' : 'json'
  if (type === 'number' || type === 'integer') return 'number'
  if (type === 'boolean') return 'boolean'
  if (options) return 'enum'
  if (type !== 'string') return 'json'
  return format === 'image' || format === 'color' ? format : 'text'
}

function readLeaf(kind: FieldKind, text: string): unknown {
  if (kind === 'number') return Number.isNaN(Number(text.replace(',', '.'))) ? text : Number(text.replace(',', '.'))
  if (kind === 'boolean') return BOOLEANS[text.trim().toLowerCase()] ?? text
  if (kind !== 'json' || !/^\s*[[{]/.test(text)) return text
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function buildValue(field: FieldSchema, value: FormValue, isRequired: boolean): unknown {
  if (value === null) return null
  const { schema } = unwrap(field)
  const kind = fieldKind(schema)
  if (kind === 'object') {
    const built = buildData(schema, (value ?? {}) as FormObject)
    return Object.keys(built).length ? built : undefined
  }
  if (kind === 'list') {
    const entries = (value ?? []) as FormValue[]
    const item = schema.items as FieldSchema
    if (!entries.length) return isRequired ? [] : undefined
    return entries.map(entry => buildValue(item, entry, true) ?? (unwrap(item).nullable ? null : fieldKind(item) === 'object' ? {} : ''))
  }
  if (kind === 'tuple') return schema.prefixItems!.map((item, index) => buildValue(item, (value as FormValue[] | undefined)?.[index], true) ?? '')
  return value ? readLeaf(kind, value as string) : undefined
}

export function buildData(schema: FieldSchema, form: FormObject): Record<string, unknown> {
  return Object.fromEntries(Object.entries(schema.properties!)
    .map(([name, field]) => [name, buildValue(field, form[name], schema.required?.includes(name) ?? false)])
    .filter(([, value]) => value !== undefined))
}

export const isLeaf = (field: FieldSchema) => !['object', 'list', 'tuple'].includes(fieldKind(unwrap(field).schema))

/** Turns ready data, such as the example of a template, into what the form holds. */
export function toForm(field: FieldSchema, value: any): FormValue {
  if (value == null) return value
  const { schema } = unwrap(field)
  const kind = fieldKind(schema)
  if (kind === 'object') return Object.fromEntries(Object.entries(schema.properties!).map(([name, child]) => [name, toForm(child, value[name])]))
  if (kind === 'list') return value.map((entry: unknown) => toForm(schema.items as FieldSchema, entry))
  if (kind === 'tuple') return value.map((entry: unknown, index: number) => toForm(schema.prefixItems![index], entry))
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

export const isEmpty = (value: FormValue): boolean =>
  value === undefined || value === '' || (value !== null && typeof value === 'object' && Object.values(value).every(isEmpty))

export function labelOf(name: string, { title }: FieldSchema): string {
  const words = name.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase()
  return title ?? words.charAt(0).toUpperCase() + words.slice(1)
}
