import { defineCommand } from 'citty'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { describeTemplate } from '../core/describe-template.js'
import { anyFile, localAssets } from '../core/local-assets.js'
import { loadTemplate } from '../core/template.js'
import { error } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'
import { extractFields } from '../utils/zod-introspect.js'
import { printFields } from '../utils/print-fields.js'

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
      const template = await loadTemplate(args.template, localAssets(anyFile(cwd), templatesDir))

      if (args.json) {
        console.log(JSON.stringify(describeTemplate(template), null, 2))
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
        printFields(extractFields(template.schema))
      }
    } catch (err: any) {
      error(err.message)
      process.exit(1)
    }
  },
})
