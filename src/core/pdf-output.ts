import PDFDocument from 'pdfkit'
import SVGtoPDF from 'svg-to-pdfkit'
import { DOMParser, XMLSerializer } from '@xmldom/xmldom'
import { buffer } from 'node:stream/consumers'
import { warning } from '../utils/logger.js'

export async function svgToPdf(svg: string, width: number, height: number): Promise<Buffer> {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const clipPaths = new Map(Array.from(document.getElementsByTagName('clipPath'), clipPath => [`url(#${clipPath.getAttribute('id')})`, clipPath]))
  for (const element of Array.from(document.getElementsByTagName('*'))) {
    if (!element.hasAttribute('clip-path') || element.localName === 'clipPath') continue
    const clipGroup = document.createElementNS(element.namespaceURI, 'g')
    for (const name of ['transform', 'clip-path']) {
      if (!element.hasAttribute(name)) continue
      clipGroup.setAttribute(name, element.getAttribute(name)!)
      element.removeAttribute(name)
    }
    element.parentNode!.replaceChild(clipGroup, element)
    let innermostGroup = clipGroup
    for (let clip = clipPaths.get(clipGroup.getAttribute('clip-path')!)?.getAttribute('clip-path'); clip; clip = clipPaths.get(clip)?.getAttribute('clip-path')) {
      const nestedClipGroup = document.createElementNS(element.namespaceURI, 'g')
      nestedClipGroup.setAttribute('clip-path', clip)
      innermostGroup.appendChild(nestedClipGroup)
      innermostGroup = nestedClipGroup
    }
    innermostGroup.appendChild(element)
  }
  clipPaths.forEach(clipPath => clipPath.removeAttribute('clip-path'))

  const pdf = new PDFDocument({ size: [width, height], margin: 0, info: { Creator: 'imgx' } })
  SVGtoPDF(pdf, new XMLSerializer().serializeToString(document), 0, 0, {
    width,
    height,
    assumePt: true,
    preserveAspectRatio: 'none',
    warningCallback: message => warning(`PDF output: ${message}`),
  })
  pdf.end()
  return buffer(pdf)
}
