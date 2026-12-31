import sharp from 'sharp'
import { expect, it } from 'vitest'
import { recolor } from '../../src/core/recolor'

const decode = (image: string) => Buffer.from(image.split(',')[1], 'base64')

it('paints an SVG, keeping what has no fill or stroke', async () => {
  const svg = '<svg viewBox="0 0 9 9"><style>.a{fill:#f00;stroke:none}</style><path fill="none" stroke="red" fill-rule="evenodd"/><path style="fill: blue"/></svg>'
  const painted = await recolor(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, '#ffffff')
  expect(decode(painted).toString()).toBe('<svg fill="#ffffff" viewBox="0 0 9 9"><style>.a{fill:#ffffff;stroke:none}</style><path fill="none" stroke="#ffffff" fill-rule="evenodd"/><path style="fill:#ffffff"/></svg>')
})

it('paints a bitmap, keeping its transparency', async () => {
  const pixels = Buffer.from([255, 0, 0, 255, 0, 0, 0, 0])
  const png = await sharp(pixels, { raw: { width: 2, height: 1, channels: 4 } }).png().toBuffer()
  const painted = decode(await recolor(`data:image/png;base64,${png.toString('base64')}`, '#ffffff'))
  const raw = await sharp(painted).ensureAlpha().raw().toBuffer()
  expect([...raw.subarray(0, 4), raw[7]]).toEqual([255, 255, 255, 255, 0])
})
