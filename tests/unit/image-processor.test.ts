import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import { processImages } from '../../src/core/image-processor'
import { ImageSource } from '../../src/core/image-field'

it.each([
  ['jpeg', 30, 'jpeg', 30],
  ['tiff', 30, 'png', 30],
  ['webp', 30, 'png', 30],
  ['gif', 30, 'png', 30],
  ['png', 1900, 'png', 2000],
] as const)('identifies the final format when processing %s', async (format, side, expectedFormat, width) => {
  const cwd = await mkdtemp(join(tmpdir(), 'imgx-image-'))
  try {
    const image = `input.${format}`
    await sharp(randomBytes(side * side * 3), { raw: { width: side, height: side, channels: 3 } })
      .toFormat(format).toFile(join(cwd, image))
    const result = await processImages({ image: new ImageSource(image) }, cwd)
    const [header, encoded] = String(result.image).split(',')
    expect(header).toBe(`data:image/${expectedFormat};base64`)
    expect(await sharp(Buffer.from(encoded, 'base64')).metadata()).toMatchObject({ format: expectedFormat, width })
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
})
