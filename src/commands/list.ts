import { defineCommand } from 'citty'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { anyFile, listTemplates, localAssets } from '../core/local-assets.js'
import { error } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'

export default defineCommand({
  meta: {
    name: 'list',
    description: 'List available templates',
  },
  args: {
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
      const templates = await listTemplates(localAssets(anyFile(cwd), templatesDir), templatesDir)

      if (templates.length === 0) {
        console.log(pc.yellow('No templates found'))
        return
      }

      if (args.json) {
        console.log(JSON.stringify(templates, null, 2))
      } else {
        const maxLen = Math.max(...templates.map(t => t.name.length))
        for (const t of templates) {
          console.log(`  ${pc.cyan(t.name.padEnd(maxLen + 2))}${t.description}`)
        }
      }
    } catch (err: any) {
      error(err.message)
      process.exit(1)
    }
  },
})
