import { DOMParser, XMLSerializer } from '@xmldom/xmldom'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const XLINK_NAMESPACE = 'http://www.w3.org/1999/xlink'
const SVG_DATA_URI = /^data:image\/svg\+xml;(base64|utf8),/
const IMAGE_VIEWPORT_ATTRIBUTES = ['x', 'y', 'width', 'height', 'preserveAspectRatio']
const ROOT_VIEWPORT_ATTRIBUTES = ['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'version']

const parseSvg = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement!

export function inlineSvgImages(svg: string): string {
  if (!svg.includes('data:image/svg+xml;')) return svg
  const root = parseSvg(svg)
  const document = root.ownerDocument!

  Array.from(root.getElementsByTagName('image')).forEach((image, index) => {
    const href = image.getAttribute('href') ?? image.getAttributeNS(XLINK_NAMESPACE, 'href')!
    const dataUri = href.match(SVG_DATA_URI)
    if (!dataUri) return

    const payload = href.slice(dataUri[0].length)
    const nestedSvg = dataUri[1] === 'base64' ? new TextDecoder().decode(Uint8Array.fromBase64(payload)) : decodeURIComponent(payload)
    const nestedRoot = parseSvg(inlineSvgImages(nestedSvg))
    const nestedElements = [nestedRoot, ...Array.from(nestedRoot.getElementsByTagName('*'))]
    const ids = new Set(nestedElements.map(element => element.getAttribute('id')))
    const prefix = `imgx${index}-`
    for (const attribute of nestedElements.flatMap(element => Array.from(element.attributes))) {
      attribute.value = attribute.name === 'id'
        ? prefix + attribute.value
        : attribute.value
          .replace(/url\(['"]?#([^'")]+)['"]?\)/g, (reference, id) => (ids.has(id) ? `url(#${prefix}${id})` : reference))
          .replace(/^#(.+)$/, (reference, id) => (attribute.localName === 'href' && ids.has(id) ? `#${prefix}${id}` : reference))
    }

    const wrapper = document.createElementNS(SVG_NAMESPACE, 'g')
    const viewport = document.createElementNS(SVG_NAMESPACE, 'svg')
    const content = document.createElementNS(SVG_NAMESPACE, 'g')
    for (const attribute of Array.from(image.attributes)) {
      const target = IMAGE_VIEWPORT_ATTRIBUTES.includes(attribute.name) ? viewport : wrapper
      if (attribute.localName !== 'href') target.setAttribute(attribute.name, attribute.value)
    }
    viewport.setAttribute('viewBox', nestedRoot.getAttribute('viewBox')
      ?? `0 0 ${parseFloat(nestedRoot.getAttribute('width')!)} ${parseFloat(nestedRoot.getAttribute('height')!)}`)
    for (const attribute of Array.from(nestedRoot.attributes)) {
      if (!ROOT_VIEWPORT_ATTRIBUTES.includes(attribute.name) && !attribute.name.startsWith('xmlns')) {
        content.setAttribute(attribute.name, attribute.value)
      }
    }
    for (const child of Array.from(nestedRoot.childNodes)) content.appendChild(document.importNode(child, true))

    viewport.appendChild(content)
    wrapper.appendChild(viewport)
    image.parentNode!.replaceChild(wrapper, image)
  })

  root.setAttribute('xmlns:xlink', XLINK_NAMESPACE)
  return new XMLSerializer().serializeToString(document)
}
