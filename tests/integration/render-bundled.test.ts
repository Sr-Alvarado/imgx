import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { expect, it } from 'vitest'

const exec = promisify(execFile)

it('draws the social-post card over its background image', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'imgx-bundled-'))
  try {
    await writeFile(join(cwd, '.imgxrc.json'), JSON.stringify({ templates: resolve('templates'), fonts: resolve('fonts') }))
    await sharp({ create: { width: 90, height: 90, channels: 3, background: '#ff0000' } }).png().toFile(join(cwd, 'red.png'))
    const data = { avatar: 'red.png', platformLogo: 'red.png', name: 'Ana', handle: 'ana', text: 'Hola', darkMode: true, bgImage: 'red.png' }
    await writeFile(join(cwd, 'post.json'), JSON.stringify(data))
    await exec(process.execPath, ['--import', import.meta.resolve('tsx'), resolve('src/cli.ts'), 'render', 'social-post', '-d', 'post.json', '-o', 'post.png'], {
      cwd, env: { ...process.env, HOME: cwd },
    })
    const pixel = (left: number, top: number) => sharp(join(cwd, 'post.png')).extract({ left, top, width: 1, height: 1 }).removeAlpha().raw().toBuffer()
    expect([...await pixel(900, 20)]).toEqual([255, 0, 0])
    expect([...await pixel(1200, 900)]).not.toEqual([255, 0, 0])
  } finally {
    await rm(cwd, { recursive: true, force: true })
  }
}, 30000)
