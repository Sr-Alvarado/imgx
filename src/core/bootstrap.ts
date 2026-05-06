import { mkdir, cp } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fileExists } from '../utils/paths.js'
import { imgxDir, globalTemplatesDir, globalFontsDir } from './xdg.js'

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

export async function bootstrap(): Promise<void> {
  const needsTemplates = !(await fileExists(join(globalTemplatesDir, 'card.tsx')))
  const needsGuide = !(await fileExists(join(imgxDir, 'TEMPLATE_GUIDE.md')))

  if (!needsTemplates && !needsGuide) return

  await mkdir(globalTemplatesDir, { recursive: true })
  await mkdir(globalFontsDir, { recursive: true })

  const bundledTemplates = join(pkgRoot, 'templates')
  const bundledFonts = join(pkgRoot, 'fonts')

  if (needsTemplates) {
    for (const file of ['card.tsx', 'social-post.tsx']) {
      const from = join(bundledTemplates, file)
      const to = join(globalTemplatesDir, file)
      if (await fileExists(from)) await cp(from, to, { recursive: false, force: false })
    }

    for (const file of ['Inter-Regular.ttf', 'Inter-Bold.ttf']) {
      const from = join(bundledFonts, file)
      const to = join(globalFontsDir, file)
      if (await fileExists(from)) await cp(from, to, { recursive: false, force: false })
    }
  }

  if (needsGuide) {
    const guideFrom = join(pkgRoot, 'TEMPLATE_GUIDE.md')
    const guideTo = join(imgxDir, 'TEMPLATE_GUIDE.md')
    if (await fileExists(guideFrom)) await cp(guideFrom, guideTo, { recursive: false, force: false })
  }
}