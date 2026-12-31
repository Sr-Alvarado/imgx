import { expect, it } from 'vitest'
import { z } from 'zod'
import { image } from '../../src/core/image-field'
import { validateData } from '../../src/core/schema-validator'
import { extractFields } from '../../src/utils/zod-introspect'

const schema = z.object({
  quote: z.string(),
  size: z.number().optional().default(3).describe('Size'),
  dark: z.boolean().optional(),
  items: z.array(z.object({ photo: image().optional().describe('Photo') })).optional(),
})

it('reads --set values with the type of their field', async () => {
  expect(await validateData(schema, undefined, ['quote=2026', 'size=4', 'dark=true'])).toEqual({ quote: '2026', size: 4, dark: true })
})

it('describes real types, defaults and nested fields', () => {
  const [quote, size, , items] = extractFields(schema)
  expect(quote).toMatchObject({ type: 'string', required: true })
  expect(size).toMatchObject({ type: 'number', required: false, description: 'Size', defaultValue: 3 })
  expect(items).toMatchObject({ type: 'array', fields: [{ name: 'photo', type: 'string', description: 'Photo' }] })
})
