import * as zod from 'zod'
import * as kit from '../kit.js'
import { TemplateInvalidError } from '../utils/errors.js'
import type { CarouselTemplate, ImageTemplate, Template } from '../types/index.js'
import type { Assets, TemplateSource } from './assets.js'
import { canvaTemplate } from './canva-template.js'

type TemplateModule = Pick<ImageTemplate, 'schema' | 'config'> & { default?: ImageTemplate['Component']; slides?: CarouselTemplate['slides'] }

export const TEMPLATE_MODULES: Record<string, unknown> = { imgx: kit, zod }

const slideOverrides = zod.z.record(zod.z.string().regex(/^[1-9]\d*$/, 'use slide numbers such as "4"'), zod.z.record(zod.z.string(), zod.z.unknown()))
  .optional().describe('Changes for single slides: { "4": { "cta": "…" } }; null hides a field')

function evaluate(code: string): Partial<TemplateModule> {
  const module = { exports: {} }
  new Function('module', 'require', code)(module, (name: string) => TEMPLATE_MODULES[name])
  return module.exports
}

export function openTemplate(name: string, source: TemplateSource): Template {
  if ('document' in source) return canvaTemplate(source.document)
  const { schema, config, slides, default: Component } = evaluate(source.code)
  if (!schema || !config || (!Component && !slides)) {
    throw new TemplateInvalidError(name, [!schema && 'schema', !config && 'config', !Component && !slides && 'default'].filter(part => part !== false))
  }
  return slides ? { schema: schema.safeExtend({ slides: slideOverrides }), config, slides } : { schema, config, Component: Component! }
}

export const loadTemplate = async (name: string, assets: Assets): Promise<Template> => openTemplate(name, await assets.template(name))
