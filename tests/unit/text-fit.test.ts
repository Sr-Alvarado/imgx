import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { fitText } from '../../src/core/text-fit'

const fonts = [{ name: 'Inter', data: readFileSync('fonts/Inter-Regular.ttf'), weight: 400 as const, style: 'normal' as const }]
const box = (text: string) => ({
  type: 'div',
  props: {
    variables: ['nombre'],
    style: { display: 'flex', flexDirection: 'column', width: 400, height: 40 },
    children: [{ type: 'div', props: { style: { fontFamily: 'Inter', fontSize: 32 }, children: text } }],
  },
})
const fontSize = (tree: any) => tree.props.children[0].props.style.fontSize

it('shrinks only the boxes of the given variables, only as much as needed', async () => {
  const long = box('ANGELA YODALIS CUSQUISIBAN CABRERA')
  expect(fontSize(await fitText(long, ['nombre'], fonts))).toBeLessThan(32)
  expect(fontSize(await fitText(long, ['FECHA'], fonts))).toBe(32)
  expect(fontSize(await fitText(box('ANA TORRES'), ['nombre'], fonts))).toBe(32)
})
