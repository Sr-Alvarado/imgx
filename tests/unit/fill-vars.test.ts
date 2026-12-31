import { expect, it } from 'vitest'
import { fillVars } from '../../src/core/fill-vars'

it('fills nested texts, following variables that use other variables', () => {
  const vars = { person: 'Ana', kicker: 'Hoy {{person}}' }
  expect(fillVars({ items: ['{{ kicker }}', 3] }, vars)).toEqual({ items: ['Hoy Ana', 3] })
})

it('keeps the names completed later and rejects the rest', () => {
  expect(fillVars('{{names}} y {{person}}', { person: 'Ana' }, ['names'])).toBe('{{names}} y Ana')
  expect(() => fillVars('{{nobody}}', {})).toThrow(/{{nobody}} does not exist/)
  expect(() => fillVars('{{a}}', { a: '{{b}}', b: '{{a}}' })).toThrow(/{{a}} uses itself/)
})
