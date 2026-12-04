import { defineCommand } from 'citty'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import pc from 'picocolors'
import { loadConfig } from '../core/config.js'
import { fetchCanvaDesign } from '../core/canva-design.js'
import { canvaPage } from '../core/canva-page.js'
import { importCanvaPage } from '../core/canva-import.js'
import { CANVA_TEMPLATE_EXTENSION } from '../core/canva-template.js'
import { error, info, success } from '../utils/logger.js'
import { resolvePath } from '../utils/paths.js'
import { CanvaPageNotFoundError } from '../utils/errors.js'

export default defineCommand({
  meta: {
    name: 'canva',
    description: 'Import a page of a Canva design as a template',
  },
  args: {
    source: {
      type: 'positional',
      description: 'Canva design link',
      required: true,
    },
    page: {
      type: 'string',
      alias: 'p',
      description: 'Page number to import (lists the pages when omitted)',
    },
    name: {
      type: 'string',
      alias: 'n',
      description: 'Template name (default: design and page names)',
    },
  },
  async run({ args }) {
    try {
      const cwd = process.cwd()
      const config = await loadConfig(cwd)
      const design = await fetchCanvaDesign(args.source)

      if (!args.page) {
        console.log(`${pc.cyan('Design')}: ${design.title}`)
        design.pages.forEach((page, index) => {
          const { name, width, height, variables, images } = canvaPage(design, page)
          console.log(`  ${index + 1}. ${name}  ${width}x${height}  ${pc.gray(`variables: ${variables.join(', ') || 'none'} · images: ${images.length}`)}`)
        })
        info(`Import a page with: imgx canva ${args.source} --page <number>`)
        return
      }

      const pageIndex = Number(args.page) - 1
      if (!design.pages[pageIndex]) throw new CanvaPageNotFoundError(args.page, design.pages.length)
      const name = args.name ?? `${design.title} ${design.pages[pageIndex].B ?? args.page}`
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')

      const document = await importCanvaPage(design, pageIndex, name, resolvePath(cwd, config.fonts))
      await writeFile(join(resolvePath(cwd, config.templates), `${name}${CANVA_TEMPLATE_EXTENSION}`), JSON.stringify(document))

      success(`Imported "${name}" (${document.config.width}x${document.config.height})`)
      console.log(`${pc.cyan('Variables')}: ${document.variables.join(', ') || 'none'}`)
      console.log(`${pc.cyan('Images')}: ${Object.keys(document.images).join(', ') || 'none'}`)
      console.log(`${pc.cyan('Render')}: imgx render ${name} ${document.variables.map(variable => `-s ${variable}=...`).join(' ')} -o ${name}.pdf`)
    } catch (err: any) {
      error(err.message)
      process.exit(1)
    }
  },
})
