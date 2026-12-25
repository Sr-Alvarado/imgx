import { defineCommand } from 'citty'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { loadTemplate } from '../core/template-loader.js'
import { error } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'
import { extractFields } from '../utils/zod-introspect.js'

export default defineCommand({
  meta: {
    name: 'info',
    description: 'Show template details',
  },
  args: {
    template: {
      type: 'positional',
      description: 'Template name',
      required: true,
    },
    json: {
      type: 'boolean',
      description: 'JSON output mode',
    },
  },
  async run({ args }) {
    try {
      const cwd = process.cwd()
      const config = await loadConfig(cwd)
      const templatesDir = resolvePath(cwd, config.templates)
      const template = await loadTemplate(args.template, templatesDir)

      const fields = extractFields(template.schema)

      if (args.json) {
        console.log(JSON.stringify({
          name: template.config.name,
          description: template.config.description,
          ...('slides' in template ? { carousel: true } : {
            resolution: { width: template.config.width, height: template.config.height },
            fonts: template.config.fonts,
          }),
          fields,
        }, null, 2))
      } else {
        console.log(`${pc.cyan('Template')}: ${template.config.name}`)
        console.log(`${pc.cyan('Description')}: ${template.config.description}`)
        if ('slides' in template) {
          console.log(`${pc.cyan('Output')}: carousel, one image per slide`)
        } else {
          console.log(`${pc.cyan('Resolution')}: ${template.config.width} x ${template.config.height}`)
          console.log(`${pc.cyan('Fonts')}: ${template.config.fonts.join(', ')}`)
        }
        console.log('')
        console.log(pc.cyan('Fields:'))
        const maxLen = Math.max(...fields.map(f => f.name.length))
        for (const f of fields) {
          const req = f.required ? pc.red('required') : pc.green('optional')
          const def = f.defaultValue !== null && f.defaultValue !== undefined ? ` (default: ${JSON.stringify(f.defaultValue)})` : ''
          console.log(`  ${f.name.padEnd(maxLen + 2)}${f.type.padEnd(10)}${req}   ${f.description}${def}`)
        }
      }
    } catch (err: any) {
      error(err.message)
      process.exit(1)
    }
  },
})
