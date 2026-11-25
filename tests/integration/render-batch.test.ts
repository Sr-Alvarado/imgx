import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { afterAll, beforeAll, expect, it } from 'vitest'

const exec = promisify(execFile)
let cwd: string
const data = { title: 'First', image: 'input.png' }

function run(...args: string[]) {
  return exec(process.execPath, ['--import', import.meta.resolve('tsx'), resolve('src/cli.ts'), 'render', 'card', ...args], {
    cwd, env: { ...process.env, HOME: cwd },
  })
}

beforeAll(async () => {
  cwd = await mkdtemp(join(tmpdir(), 'imgx-batch-'))
  await writeFile(join(cwd, '.imgxrc.json'), JSON.stringify({ templates: resolve('templates'), fonts: resolve('fonts') }))
  await sharp({ create: { width: 20, height: 30, channels: 3, background: 'red' } }).png().toFile(join(cwd, 'input.png'))
})

afterAll(() => rm(cwd, { recursive: true, force: true }))

it('renders each entry to its own output, matching individual rendering', async () => {
  await writeFile(join(cwd, 'one.json'), JSON.stringify(data))
  await run('--data', 'one.json', '--output', 'single.png')
  await writeFile(join(cwd, 'batch.jsonl'), [
    { data, output: 'first.png' },
    { data: { ...data, title: 'Second' }, output: 'second.png' },
  ].map(entry => JSON.stringify(entry)).join('\n'))
  const preview = await run('--batch', 'batch.jsonl', '--dryRun', '--json')
  expect(preview.stdout.trim().split('\n').map(line => JSON.parse(line).output))
    .toEqual(['first.png', 'second.png'].map(name => join(cwd, name)))
  await run('--batch', 'batch.jsonl')
  const first = await readFile(join(cwd, 'first.png'))
  expect(first.equals(await readFile(join(cwd, 'single.png')))).toBe(true)
  expect(first.equals(await readFile(join(cwd, 'second.png')))).toBe(false)
}, 30000)

it('requires an output path on each batch line', async () => {
  await writeFile(join(cwd, 'invalid.jsonl'), JSON.stringify({ data }))
  await expect(run('--batch', 'invalid.jsonl')).rejects.toThrow(/invalid\.jsonl:1:/)
})
