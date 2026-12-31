import { z } from 'zod'
import { intro, select, text, confirm, outro, isCancel } from '@clack/prompts'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { anyFile, listTemplates, localAssets } from '../core/local-assets.js'
import { loadTemplate } from '../core/template.js'
import { resolvePath } from '../utils/paths.js'
import { NoTTYError } from '../utils/errors.js'
import { extractFields } from '../utils/zod-introspect.js'
import type { Template } from '../types/index.js'

export async function interactiveFillTemplate(template: Template): Promise<Record<string, unknown>> {
  const fields = extractFields(template.schema)
  const data: Record<string, unknown> = {}

  for (const field of fields) {
    const label = field.required
      ? `${field.description} ${pc.red('(required)')}`
      : `${field.description} ${pc.gray('(optional)')}`

    if (field.type === 'boolean') {
      const value = await confirm({
        message: label,
        initialValue: field.defaultValue as boolean ?? false,
      })
      if (isCancel(value)) {
        outro(pc.yellow('Cancelled'))
        process.exit(0)
      }
      data[field.name] = value
    } else {
      const placeholder = field.defaultValue !== undefined
        ? String(field.defaultValue)
        : field.required ? '' : '(skip)'

      const value = await text({
        message: label,
        placeholder,
        defaultValue: field.defaultValue !== undefined ? String(field.defaultValue) : undefined,
          validate: (input) => {
          if (field.required && !input?.trim()) {
            return `${field.name} is required`
          }
        },
      })

      if (isCancel(value)) {
        outro(pc.yellow('Cancelled'))
        process.exit(0)
      }

      if (value && value.trim()) {
        if (field.type === 'number') {
          const num = Number(value)
          if (!isNaN(num)) {
            data[field.name] = num
          } else {
            data[field.name] = value
          }
        } else {
          data[field.name] = value
        }
      }
    }
  }

  return data
}

export async function interactiveRender(): Promise<{
  templateName: string
  data: Record<string, unknown>
}> {
  if (!process.stdin.isTTY) {
    throw new NoTTYError()
  }

  intro(pc.cyan('imgx — Interactive mode'))

  const cwd = process.cwd()
  const config = await loadConfig(cwd)
  const templatesDir = resolvePath(cwd, config.templates)

  const assets = localAssets(anyFile(cwd), templatesDir)
  const templates = await listTemplates(assets, templatesDir)
  if (templates.length === 0) {
    outro(pc.red('No templates found'))
    process.exit(1)
  }

  const templateName = await select({
    message: 'Select a template',
    options: templates.map(t => ({
      value: t.name,
      label: `${t.name} — ${t.description}`,
    })),
  })

  if (isCancel(templateName)) {
    outro(pc.yellow('Cancelled'))
    process.exit(0)
  }

  const template = await loadTemplate(templateName as string, assets)
  const data = await interactiveFillTemplate(template)

  outro(pc.green('Data collected'))

  return {
    templateName: templateName as string,
    data,
  }
}
