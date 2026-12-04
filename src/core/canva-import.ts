import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ensureDir, fileExists } from '../utils/paths.js'
import { CanvaDownloadError } from '../utils/errors.js'
import type { CanvaDesign } from './canva-design.js'
import { canvaPage } from './canva-page.js'
import type { CanvaTemplateDocument } from './canva-template.js'

const PRINT_SCALE = 300 / 96

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url)
  if (!response.ok) throw new CanvaDownloadError(url, response.status)
  return Buffer.from(await response.arrayBuffer())
}

export async function importCanvaPage(design: CanvaDesign, pageIndex: number, name: string, fontsDir: string): Promise<CanvaTemplateDocument> {
  const page = canvaPage(design, design.pages[pageIndex])

  await ensureDir(fontsDir)
  for (const [fontName, file] of page.fonts) {
    const path = join(fontsDir, `${fontName}.ttf`)
    if (!(await fileExists(path))) await writeFile(path, await download(file.url))
  }

  const images: CanvaTemplateDocument['images'] = {}
  for (const image of page.images) {
    const files: any[] = design.media.get(image.mediaId).files
    const file = files.find(candidate => candidate.mimeType === 'image/svg+xml')
      ?? files.reduce((best, candidate) => (candidate.width * candidate.height > best.width * best.height ? candidate : best))
    let data = await download(file.url)
    if (file.mimeType === 'image/svg+xml') {
      data = Buffer.from(Object.entries(image.recolor).reduce((svg, [from, to]) => svg.replaceAll(new RegExp(from, 'gi'), to), data.toString()))
    }
    images[image.field] = { source: `data:${file.mimeType};base64,${data.toString('base64')}`, description: image.description }
  }

  return {
    config: {
      name,
      description: `Canva: ${design.title} – ${page.name}`,
      width: page.width,
      height: page.height,
      fonts: [...page.fonts.keys()],
      trim: false,
      scale: PRINT_SCALE,
    },
    variables: page.variables,
    images,
    tree: page.tree,
  }
}
