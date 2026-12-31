export const VARIABLE_PATTERN = /\{\{\s*([\p{L}\p{N}_]+)\s*\}\}/gu

export function fillVars(value: any, vars: Record<string, unknown>, keep: string[] = [], using: string[] = []): any {
  if (Array.isArray(value)) return value.map(entry => fillVars(entry, vars, keep, using))
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, fillVars(entry, vars, keep, using)]))
  }
  if (typeof value !== 'string') return value
  return value.replace(VARIABLE_PATTERN, (match, name: string) => {
    if (keep.includes(name)) return match
    if (using.includes(name)) throw new Error(`{{${name}}} uses itself`)
    const variable = vars[name]
    if (variable == null || typeof variable === 'object') throw new Error(`{{${name}}} does not exist or is not a text or number`)
    return fillVars(String(variable), vars, keep, [...using, name])
  })
}
