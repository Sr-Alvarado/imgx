import sharp from 'sharp'

const SVG_PREFIX = 'data:image/svg+xml;base64,'

function recolorSvg(svg: string, color: string): string {
  return svg
    .replace(/(?<=\s)(fill|stroke)=(["'])(?!none)[^"']*\2/g, `$1="${color}"`)
    .replace(/(?<![\w-])(fill|stroke)\s*:\s*(?!none)[^;}"']+/g, `$1:${color}`)
    .replace(/<svg\b(?![^>]*\sfill=)/, `<svg fill="${color}"`)
}

export async function recolor(image: string, color: string): Promise<string> {
  const buffer = Buffer.from(image.split(',')[1], 'base64')
  if (image.startsWith(SVG_PREFIX)) {
    return SVG_PREFIX + Buffer.from(recolorSvg(buffer.toString(), color)).toString('base64')
  }
  const { width, height } = await sharp(buffer).metadata()
  const painted = await sharp({ create: { width, height, channels: 4, background: color } })
    .composite([{ input: buffer, blend: 'dest-in' }]).png().toBuffer()
  return `data:image/png;base64,${painted.toString('base64')}`
}
