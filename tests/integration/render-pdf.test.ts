import { execFile } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { finished } from 'node:stream/promises'
import { promisify } from 'node:util'
import { Resvg } from '@resvg/resvg-js'
import PDFDocument from 'pdfkit'
import pixelmatch from 'pixelmatch'
import sharp from 'sharp'
import { afterAll, beforeAll, expect, it } from 'vitest'

const exec = promisify(execFile)
let cwd: string

function render(output: string) {
  return exec(process.execPath, [
    '--import', import.meta.resolve('tsx'), resolve('src/cli.ts'),
    'render', 'frame', '-s', 'title=PDF', '-s', 'image=page.pdf', '-o', output,
  ], { cwd, env: { ...process.env, HOME: cwd } })
}

async function pixels(image: Buffer | string) {
  return sharp(image).flatten({ background: '#fff' }).ensureAlpha().raw().toBuffer()
}

beforeAll(async () => {
  cwd = await mkdtemp(join(tmpdir(), 'imgx-pdf-'))
  await writeFile(join(cwd, '.imgxrc.json'), JSON.stringify({ templates: resolve('tests/fixtures/templates'), fonts: resolve('fonts') }))
  const page = new PDFDocument({ size: [400, 240], margin: 0 })
  const written = finished(page.pipe(createWriteStream(join(cwd, 'page.pdf'))))
  page.rect(0, 0, 400, 240).fill('#2193b0')
  page.fontSize(32).fillColor('#fff').text('Vector', 20, 20)
  page.image(await sharp({ create: { width: 10, height: 10, channels: 3, background: '#00ff00' } }).png().toBuffer(), 200, 100, { width: 100 })
  page.end()
  await written
})

afterAll(() => rm(cwd, { recursive: true, force: true }))

it('draws a PDF image, with the bitmaps inside it, the same in every output format', async () => {
  await Promise.all(['out.png', 'out.svg', 'out.pdf'].map(render))
  const png = await pixels(join(cwd, 'out.png'))
  const { data: [red, green, blue] } = await sharp(join(cwd, 'out.png')).extract({ left: 250, top: 150, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
  expect([red, green, blue]).toEqual([0, 255, 0])

  const svg = await pixels(new Resvg(await readFile(join(cwd, 'out.svg'))).render().asPng())
  expect(svg.equals(png)).toBe(true)

  await exec('pdftocairo', ['-png', '-singlefile', '-r', '72', 'out.pdf', 'from-pdf'], { cwd })
  const pdf = await pixels(join(cwd, 'from-pdf.png'))
  expect(pixelmatch(pdf, png, null, 400, 300, { threshold: 0.1 })).toBeLessThan(400 * 300 * 0.001)
}, 30000)
