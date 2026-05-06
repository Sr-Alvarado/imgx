import { defineCommand } from 'citty'
import { readFile } from 'node:fs/promises'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { loadTemplate } from '../core/template-loader.js'
import { validateData } from '../core/schema-validator.js'
import { success, error } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'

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
      const template = await loadTemplate(args.template, templatesDir)

      let rawData: Record<string, unknown> | undefined
      if (args.data) {
        const dataPath = resolvePath(cwd, args.data)
        const content = await readFile(dataPath, 'utf-8')
        rawData = JSON.parse(content)
      }

      await validateData(template.schema, rawData)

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
