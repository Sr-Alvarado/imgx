import { resolve } from 'node:path'
import { readdir, readFile } from 'node:fs/promises'
import { createJiti } from 'jiti'
import * as zod from 'zod'
import * as kit from '../kit.js'
import { fileExists } from '../utils/paths.js'
import { TemplateNotFoundError, TemplateInvalidError } from '../utils/errors.js'
import type { CarouselTemplate, ImageTemplate, Template } from '../types/index.js'
import { canvaTemplate, CANVA_TEMPLATE_EXTENSION } from './canva-template.js'

const jiti = createJiti(import.meta.url, { virtualModules: { imgx: kit, zod } })

const slideOverrides = zod.z.record(zod.z.string().regex(/^[1-9]\d*$/, 'use slide numbers such as "4"'), zod.z.record(zod.z.string(), zod.z.unknown()))
  .optional().describe('Changes for single slides: { "4": { "cta": "…" } }; null hides a field')

export async function loadTemplate(
  name: string,
  templatesDir: string,
): Promise<Template> {
  const filePath = resolve(templatesDir, `${name}.tsx`)
  const canvaPath = resolve(templatesDir, `${name}${CANVA_TEMPLATE_EXTENSION}`)

  if (!(await fileExists(filePath))) {
    if (await fileExists(canvaPath)) return canvaTemplate(JSON.parse(await readFile(canvaPath, 'utf8')))
    throw new TemplateNotFoundError(name, templatesDir)
  }

  const mod = await jiti.import<Pick<ImageTemplate, 'schema' | 'config'> & { default?: ImageTemplate['Component']; slides?: CarouselTemplate['slides'] }>(filePath)

  const missing: string[] = []
  if (!mod.schema) missing.push('schema')
  if (!mod.config) missing.push('config')
  if (!mod.default && !mod.slides) missing.push('default')

  if (missing.length > 0) {
    throw new TemplateInvalidError(name, missing)
  }

  if (mod.slides) return { schema: mod.schema.safeExtend({ slides: slideOverrides }), config: mod.config, slides: mod.slides }
  return { schema: mod.schema, config: mod.config, Component: mod.default! }
}

export async function listTemplates(
  templatesDir: string,
): Promise<Array<{ name: string; description: string }>> {
  const templates: Array<{ name: string; description: string }> = []

  const resolvedDir = resolve(templatesDir)
  const files = await readdir(resolvedDir)
  for (const file of files) {
    const extension = ['.tsx', CANVA_TEMPLATE_EXTENSION].find(candidate => file.endsWith(candidate))
    if (!extension) continue
    const name = file.slice(0, -extension.length)
    try {
      const t = await loadTemplate(name, resolvedDir)
      templates.push({ name, description: t.config.description })
    } catch {
      continue
    }
  }

  return templates
}
