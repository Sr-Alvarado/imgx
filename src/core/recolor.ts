import { imageSize, rasterize } from '#platform'
import { dataUri, dataUriBytes } from './base64.js'

const SVG_MIME_TYPE = 'image/svg+xml'

function recolorSvg(svg: string, color: string): string {
  return svg
    .replace(/(?<=\s)(fill|stroke)=(["'])(?!none)[^"']*\2/g, `$1="${color}"`)
    .replace(/(?<![\w-])(fill|stroke)\s*:\s*(?!none)[^;}"']+/g, `$1:${color}`)
    .replace(/<svg\b(?![^>]*\sfill=)/, `<svg fill="${color}"`)
}

export function recolor(image: string, color: string): string {
  if (image.startsWith(`data:${SVG_MIME_TYPE};base64,`)) {
    return dataUri(SVG_MIME_TYPE, new TextEncoder().encode(recolorSvg(new TextDecoder().decode(dataUriBytes(image)), color)))
  }
  const { width, height } = imageSize(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><image href="${image}"/></svg>`)
  const painted = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <filter id="paint" color-interpolation-filters="sRGB" x="0" y="0" width="1" height="1"><feFlood flood-color="${color}"/><feComposite in2="SourceAlpha" operator="in"/></filter>
    <image href="${image}" width="${width}" height="${height}" filter="url(#paint)"/></svg>`
  return dataUri('image/png', rasterize(painted, {}, raster => raster.asPng()))
}
