import sharp from 'sharp'
import { expect, it } from 'vitest'
import { contrastColor, imageColor } from '../../src/core/contrast'

it('picks the readable color over a background', () => {
  expect(['#fff', '#000000', '#1e1b4b', '#ffd166'].map(contrastColor)).toEqual(['#000000', '#ffffff', '#ffffff', '#000000'])
})

it('reads only the given area of an image', async () => {
  const corner = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const png = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#000000' } })
    .composite([{ input: corner, left: 50, top: 0 }]).png().toBuffer()
  const image = `data:image/png;base64,${png.toString('base64')}`
  expect(await imageColor(image, 100, 100, { left: 60, top: 10, width: 30, height: 30 })).toBe('#ffffff')
  expect(await imageColor(image, 100, 100, { left: 10, top: 60, width: 30, height: 30 })).toBe('#000000')
})
