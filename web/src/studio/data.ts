import { VARIABLE_PATTERN } from '../../../src/core/fill-vars'

export interface FieldSchema {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null'
  format?: string
  description?: string
  default?: unknown
  enum?: string[]
  vars?: string[]
  properties?: Record<string, FieldSchema>
  required?: string[]
  items?: FieldSchema | false
  prefixItems?: FieldSchema[]
  minItems?: number
  maxItems?: number
  anyOf?: FieldSchema[]
}

/** What the form holds: texts at the leaves, null where the person removed a field. */
export type FormValue = string | null | undefined | FormValue[] | { [name: string]: FormValue }
export type FormObject = { [name: string]: FormValue }

export type Row = Record<string, string>

export interface Table {
  columns: string[]
  rows: Row[]
}

export type FieldKind = 'text' | 'number' | 'boolean' | 'enum' | 'image' | 'color' | 'object' | 'list' | 'tuple' | 'json'

const BOOLEANS: Record<string, boolean> = { true: true, sí: true, si: true, '1': true, false: false, no: false, '0': false }

export function unwrap(schema: FieldSchema): { schema: FieldSchema; nullable: boolean } {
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

export const variable = (column: string) => `{{${column}}}`

export const usedVariables = (value: unknown) => [...new Set([...JSON.stringify(value).matchAll(VARIABLE_PATTERN)].map(match => match[1]))]

/** Puts the row's cells in the texts; a name that is not a column belongs to the template and stays. */
export function fillRow<Value>(value: Value, row: Row): Value {
  const fill = (entry: any): any => {
    if (Array.isArray(entry)) return entry.map(fill)
    if (entry && typeof entry === 'object') return Object.fromEntries(Object.entries(entry).map(([key, child]) => [key, fill(child)]))
    return typeof entry === 'string' ? entry.replace(VARIABLE_PATTERN, (match, name: string) => row[name] ?? match) : entry
  }
  return fill(value)
}
