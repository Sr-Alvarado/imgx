import { z } from 'zod'
import { ValidationError } from '../utils/errors.js'

function parseSetArgs(setArgs: string[]): Record<string, string> {
  const result: Record<string, string> = {}
  for (const arg of setArgs) {
    const eqIndex = arg.indexOf('=')
    if (eqIndex === -1) {
      throw new Error(`Invalid --set format: "${arg}" (expected key=value)`)
    }
    const key = arg.slice(0, eqIndex)
    const value = arg.slice(eqIndex + 1)
    result[key] = value
  }
  return result
}

function unescapeString(value: string): string {
  return value.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\')
}

function inferType(value: string): unknown {
  if (value === 'true') return true
  if (value === 'false') return false
  if (value === 'null') return null
  if (value === 'undefined') return undefined
  const num = Number(value)
  if (!isNaN(num) && value.trim() !== '') return num
  return unescapeString(value)
}

export async function validateData(
  schema: z.ZodObject<any>,
  rawData: Record<string, unknown> | undefined,
  overrides?: string[],
): Promise<Record<string, unknown>> {
  let data = { ...(rawData ?? {}) }

  if (overrides && overrides.length > 0) {
    const parsed = parseSetArgs(overrides)
    for (const [key, value] of Object.entries(parsed)) {
      data[key] = inferType(value)
    }
  }

  const strictSchema = schema.strict()
  const result = strictSchema.safeParse(data)

  if (!result.success) {
    const issues = result.error.issues ?? result.error.errors ?? []
    const errors = issues.map(e => ({
      path: e.path.join('.'),
      message: e.message,
    }))
    throw new ValidationError(errors)
  }

  return result.data
}
