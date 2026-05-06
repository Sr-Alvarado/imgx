export function parseSetString(input: string): string[] {
  const pairs: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    const next = input[i + 1]

    if (ch === '\\' && next === '"' && inQuotes) {
      current += '"'
      i++
      continue
    }
    if (ch === '"') {
      inQuotes = !inQuotes
      continue
    }
    if (ch === ',' && !inQuotes) {
      if (current.trim()) pairs.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  if (current.trim()) pairs.push(current.trim())

  return pairs
}