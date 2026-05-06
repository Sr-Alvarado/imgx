import { join, resolve } from 'node:path'
import { readdir } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { fileExists } from '../utils/paths.js'
import { TemplateNotFoundError, TemplateInvalidError } from '../utils/errors.js'
import type { Template } from '../types/index.js'

export async function loadTemplate(
  name: string,
  templatesDir: string,
): Promise<Template> {
  const filePath = resolve(templatesDir, `${name}.tsx`)

  if (!(await fileExists(filePath))) {
    throw new TemplateNotFoundError(name, templatesDir)
  }

  const fileUrl = pathToFileURL(filePath).href
  const mod = await import(fileUrl)

  const missing: string[] = []
  if (!mod.schema) missing.push('schema')
  if (!mod.config) missing.push('config')
  if (!mod.default) missing.push('default')

  if (missing.length > 0) {
    throw new TemplateInvalidError(name, missing)
  }

  return {
    schema: mod.schema,
    config: mod.config,
    Component: mod.default,
  }
}

export async function listTemplates(
  templatesDir: string,
): Promise<Array<{ name: string; description: string }>> {
  const templates: Array<{ name: string; description: string }> = []

  const resolvedDir = resolve(templatesDir)
  const files = await readdir(resolvedDir)
  for (const file of files) {
    if (!file.endsWith('.tsx')) continue
    const name = file.replace('.tsx', '')
    try {
      const t = await loadTemplate(name, resolvedDir)
      templates.push({ name, description: t.config.description })
    } catch {
      continue
    }
  }

  return templates
}
