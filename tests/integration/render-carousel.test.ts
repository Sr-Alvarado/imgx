import { execFile } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { afterAll, beforeAll, expect, it } from 'vitest'

const exec = promisify(execFile)
let cwd: string

function run(...args: string[]) {
  return exec(process.execPath, ['--import', import.meta.resolve('tsx'), resolve('src/cli.ts'), ...args], {
    cwd, env: { ...process.env, HOME: cwd },
  })
}

beforeAll(async () => {
  cwd = await mkdtemp(join(tmpdir(), 'imgx-carousel-'))
  await writeFile(join(cwd, '.imgxrc.json'), JSON.stringify({ templates: resolve('tests/fixtures/templates'), fonts: resolve('fonts') }))
  await sharp({ create: { width: 20, height: 30, channels: 3, background: 'red' } }).png().toFile(join(cwd, 'input.png'))
  await writeFile(join(cwd, 'data.jsonc'), `{
    // comments, "quoted // text" and trailing commas are fine
    "titles": ["One // ,]", "Two", "Three",],
    "image": "input.png", /* resolved by each slide */
  }`)
  await writeFile(join(cwd, 'bad.json'), JSON.stringify({ titles: ['One', 'Two'], image: 'input.png', extra: 'x' }))
  await writeFile(join(cwd, 'broken.json'), '{ "titles": [')
})

afterAll(() => rm(cwd, { recursive: true, force: true }))

it('writes one numbered image per slide, matching individual rendering', async () => {
  await run('render', 'pair', '--data', 'data.jsonc')
  expect((await readdir(join(cwd, 'output'))).sort()).toEqual(['pair-1.png', 'pair-2.png', 'pair-3.png'])

  await writeFile(join(cwd, 'one.json'), JSON.stringify({ title: 'One // ,]', image: 'input.png' }))
  await run('render', 'frame', '--data', 'one.json', '-o', 'single.png')
  const first = await readFile(join(cwd, 'output/pair-1.png'))
  expect(first.equals(await readFile(join(cwd, 'single.png')))).toBe(true)
  expect(first.equals(await readFile(join(cwd, 'output/pair-2.png')))).toBe(false)
}, 30000)

it('numbers the given output path and renders only the chosen slides', async () => {
  const { stdout } = await run('render', 'pair', '-d', 'data.jsonc', '-o', 'a.b/post.jpg', '--only', '1,3', '--dryRun', '--json')
  const lines = stdout.trim().split('\n').map(line => JSON.parse(line))
  expect(lines.map(line => line.output)).toEqual([join(cwd, 'a.b/post-1.jpg'), join(cwd, 'a.b/post-3.jpg')])
  expect(lines[0]).toMatchObject({ template: 'frame', format: 'jpg' })
}, 30000)

it('explains invalid input', async () => {
  await Promise.all([
    expect(run('render', 'pair', '-d', 'bad.json')).rejects.toThrow(/Slide 1 \(frame\).*[\s\S]*extra/),
    expect(run('validate', 'pair', '-d', 'bad.json')).rejects.toThrow(/Slide 1 \(frame\)/),
    expect(run('render', 'pair', '-d', 'data.jsonc', '--only', '4')).rejects.toThrow(/slides 1 to 3/),
    expect(run('render', 'pair', '-d', 'data.jsonc', '--only', 'x')).rejects.toThrow(/Invalid --only/),
    expect(run('render', 'frame', '-d', 'data.jsonc', '--only', '1')).rejects.toThrow(/--only needs a carousel/),
    expect(run('render', 'pair', '-d', 'broken.json')).rejects.toThrow(/Invalid JSON in/),
  ])
}, 30000)

it('shares fields, fills variables and changes single slides', async () => {
  const story = async (data: object, ...args: string[]) => {
    await writeFile(join(cwd, 'story.json'), JSON.stringify({ name: 'Ana', image: 'input.png', ...data }))
    return run('render', 'story', '-d', 'story.json', '--dryRun', ...args)
  }
  const titles = async (data: object) => {
    const { stdout } = await story(data, '--json')
    return stdout.trim().split('\n').map(line => JSON.parse(line).data.title)
  }
  expect(await titles({})).toEqual(['Hola Ana', 'Chau Ana'])
  expect(await titles({ slides: { 2: { title: 'Fin, {{name}}' } } })).toEqual(['Hola Ana', 'Fin, Ana'])
  await expect(story({ slides: { 3: { title: 'x' } } })).rejects.toThrow(/slides 1 to 2/)
  await expect(story({ slides: { 1: { title: '{{nobody}}' } } })).rejects.toThrow(/Slide 1 \(frame\): {{nobody}}/)
}, 30000)

it('rejects --fit outside Canva templates', async () => {
  await expect(run('render', 'frame', '-d', 'one.json', '--fit', 'title')).rejects.toThrow(/--fit needs a Canva template/)
}, 30000)

it('describes a carousel', async () => {
  const { stdout } = await run('info', 'pair')
  expect(stdout).toMatch(/one image per slide/)
}, 30000)
