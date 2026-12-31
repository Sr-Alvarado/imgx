import pc from 'picocolors'
import type { FieldInfo } from './zod-introspect.js'

export function printFields(fields: FieldInfo[], indent = '  '): void {
  const maxLen = Math.max(...fields.map(field => field.name.length))
  for (const { name, type, required, description, defaultValue, fields: nested } of fields) {
    const need = required ? pc.red('required') : pc.green('optional')
    const def = defaultValue != null ? ` (default: ${JSON.stringify(defaultValue)})` : ''
    console.log(`${indent}${name.padEnd(maxLen + 2)}${type.padEnd(10)}${need}   ${description}${def}`)
    if (nested) printFields(nested, `${indent}    `)
  }
}
