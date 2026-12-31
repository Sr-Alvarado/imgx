import { beforeAll, expect, it } from 'vitest'
import { loadFonts } from '../../src/core/font-loader'
import { clampText, countLines, measure } from '../../src/core/text-measure'

const style = { font: 'Inter-Regular', size: 28, width: 300 }

beforeAll(() => loadFonts(['Inter-Regular', 'Inter-Bold'], 'fonts'))

it('measures with the real font and spacing', () => {
  expect(measure('Hola', { ...style, font: 'Inter-Bold' })).toBeGreaterThan(measure('Hola', style))
  expect(measure('Hola', { ...style, spacing: 2 })).toBeCloseTo(measure('Hola', style) + 8)
})

it('counts lines, splitting words wider than the line', () => {
  expect(countLines('Hola', style)).toBe(1)
  expect(countLines('Publique todo su trabajo de hoy', style)).toBe(2)
  expect(countLines('a'.repeat(40), style)).toBeGreaterThan(1)
})

it('cuts whole words until the text fits', () => {
  const cut = clampText('Publique todo su trabajo, cada día y sin excepciones', 1, style)
  expect(cut).toMatch(/^Publique todo.*[^,]…$/)
  expect(countLines(cut, style)).toBe(1)
  expect(clampText('Hola', 1, style)).toBe('Hola')
})
