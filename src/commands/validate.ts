import { defineCommand } from 'citty'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { anyFile, localAssets } from '../core/local-assets.js'
import { planImages } from '../core/pipeline.js'
import { loadTemplate } from '../core/template.js'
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
      const assets = localAssets(anyFile(cwd), resolvePath(cwd, config.templates), resolvePath(cwd, config.fonts))
      const template = await loadTemplate(args.template, assets)

      let rawData: Record<string, unknown> | undefined
      if (args.data) {
        rawData = await readJson(resolvePath(cwd, args.data))
      }

      await planImages(args.template, template, rawData ?? {}, { assets })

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
