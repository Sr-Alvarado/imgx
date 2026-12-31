import { readdir, readFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { FontNotFoundError, ImageNotFoundError, TemplateNotFoundError } from '../utils/errors.js'
import { fileExists } from '../utils/paths.js'
import type { Assets, TemplateSource } from './assets.js'
import { CANVA_TEMPLATE_EXTENSION } from './canva-template.js'
import { emojiCodeOfFile } from './emoji.js'
import { isPdf, pdfToSvg } from './pdf-input.js'
import { openTemplate, TEMPLATE_MODULES } from './template.js'
import { globalBackgroundsDir, globalFontsDir, globalTemplatesDir } from './xdg.js'

const EMBEDDED_FONTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts')
const EMOJIS_DIR = join(dirname(fileURLToPath(import.meta.resolve('@discordapp/twemoji/package.json'))), 'dist', 'svg')
const REMOTE = /^(https?:\/\/|data:)/
const TIMEOUT_MS = 10000

async function compile(file: string): Promise<string> {
  const { outputFiles } = await build({
    entryPoints: [file],
    bundle: true,
    minify: true,
    write: false,
    format: 'cjs',
    target: 'es2022',
    external: Object.keys(TEMPLATE_MODULES),
  })
  return outputFiles[0].text
}

async function fetchImage(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => undefined)
  if (!response?.ok) throw new ImageNotFoundError(url.slice(0, 200))
  return response.bytes()
}

export const anyFile = (cwd: string) => (path: string) => [resolve(cwd, path), resolve(globalBackgroundsDir, path)]

export function onlyBackgrounds(path: string): string[] {
  const file = resolve(globalBackgroundsDir, path)
  const inside = relative(globalBackgroundsDir, file)
  return inside.startsWith('..') || isAbsolute(inside) ? [] : [file]
}

export function localAssets(imageFiles: (path: string) => string[], templatesDir = globalTemplatesDir, fontsDir = globalFontsDir): Assets {
  const templates = new Map<string, Promise<TemplateSource>>()
  let emojiFiles: Promise<Map<string, string>> | undefined

  async function readTemplate(name: string): Promise<TemplateSource> {
    const file = resolve(templatesDir, `${name}.tsx`)
    const exampleFile = resolve(templatesDir, `${name}.example.json`)
    const example = await fileExists(exampleFile) ? JSON.parse(await readFile(exampleFile, 'utf8')) : undefined
    if (await fileExists(file)) return { code: await compile(file), example }
    const canvaFile = resolve(templatesDir, `${name}${CANVA_TEMPLATE_EXTENSION}`)
    if (await fileExists(canvaFile)) return { document: JSON.parse(await readFile(canvaFile, 'utf8')), example }
    throw new TemplateNotFoundError(name, templatesDir)
  }

  return {
    template(name) {
      const source = templates.get(name) ?? readTemplate(name)
      templates.set(name, source)
      source.catch(() => templates.delete(name))
      return source
    },
    async font(name) {
      const fileName = name.endsWith('.ttf') ? name : `${name}.ttf`
      for (const file of [join(fontsDir, fileName), join(EMBEDDED_FONTS_DIR, fileName)]) {
        if (await fileExists(file)) return new Uint8Array(await readFile(file)).buffer
      }
      throw new FontNotFoundError(name)
    },
    async emoji(code) {
      emojiFiles ??= readdir(EMOJIS_DIR).then(files => new Map(files.map(file => [emojiCodeOfFile(file), join(EMOJIS_DIR, file)])))
      const file = (await emojiFiles).get(code)
      return file ? readFile(file) : undefined
    },
    async image(path) {
      if (REMOTE.test(path)) return pdfAsSvg(await fetchImage(path), path)
      for (const file of imageFiles(path)) {
        if (await fileExists(file)) return pdfAsSvg(new Uint8Array(await readFile(file)), path)
      }
      throw new ImageNotFoundError(path.slice(0, 200))
    },
  }
}

const pdfAsSvg = async (bytes: Uint8Array<ArrayBuffer>, path: string) => isPdf(bytes) ? pdfToSvg(bytes, path.slice(0, 200)) : bytes

export interface TemplateListing {
  name: string
  title: string
  description: string
  fonts: string[]
  isCarousel: boolean
}

export async function listTemplates(assets: Assets, templatesDir = globalTemplatesDir): Promise<TemplateListing[]> {
  const names = (await readdir(templatesDir))
    .map(file => ['.tsx', CANVA_TEMPLATE_EXTENSION].flatMap(extension => file.endsWith(extension) ? file.slice(0, -extension.length) : [])[0])
    .filter(Boolean)
  const templates = await Promise.all(names.map(async (name) => {
    try {
      const template = openTemplate(name, await assets.template(name))
      const { config } = template
      return [{ name, title: config.title ?? name, description: config.description, fonts: 'fonts' in config ? config.fonts : [], isCarousel: 'slides' in template }]
    } catch {
      return []
    }
  }))
  return templates.flat()
}
