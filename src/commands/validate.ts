import { defineCommand } from 'citty'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { loadTemplate } from '../core/template-loader.js'
import { validateData } from '../core/schema-validator.js'
import { loadFonts } from '../core/font-loader.js'
import { loadSlides } from '../core/carousel.js'
import { success, error } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'
import { readJson } from '../utils/json.js'

export default defineCommand({
  meta: {
    name: 'validate',
    description: 'Validate data against template schema',
  },
  args: {
    template: {
      type: 'positional',
      description: 'Template name',
      required: true,
    },
    data: {
      type: 'string',
      alias: 'd',
      description: 'Path to JSON data file',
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
      const fontsDir = resolvePath(cwd, config.fonts)
      const template = await loadTemplate(args.template, templatesDir)
      if (!('slides' in template)) await loadFonts(template.config.fonts, fontsDir)

      let rawData: Record<string, unknown> | undefined
      if (args.data) {
        rawData = await readJson(resolvePath(cwd, args.data))
      }

      const data = await validateData(template.schema, rawData)
      if ('slides' in template) await loadSlides(template, data, templatesDir, fontsDir)

      if (args.json) {
        console.log(JSON.stringify({ valid: true, template: args.template }))
      } else {
        success(`Data valid for template "${args.template}"`)
      }
    } catch (err: any) {
      if (args.json) {
        console.log(JSON.stringify({ valid: false, error: err.message, code: err.code }))
      } else {
        error(err.message)
      }
      process.exit(1)
    }
  },
})
