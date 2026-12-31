import { CanvaPageUnreadableError } from '../utils/errors.js'

const BOOTSTRAP_JSON = /<script type="application\/json" id="__bootstrap_json__">([\s\S]*?)<\/script>/

export interface CanvaDesign {
  title: string
  pages: any[]
  fonts: Map<string, any>
  media: Map<string, any>
}

function collectMedia(node: any, media: Map<string, any>): Map<string, any> {
  if (Array.isArray(node)) node.forEach(child => collectMedia(child, media))
  else if (node && typeof node === 'object') {
    if ((node.type === 'RASTER' || node.type === 'VECTOR') && node.files) media.set(node.id, node)
    Object.values(node).forEach(child => collectMedia(child, media))
  }
  return media
}

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  'Accept-Language': 'es,en;q=0.9',
}

export async function fetchCanvaDesign(link: string): Promise<CanvaDesign> {
  const designUrl = new URL((await fetch(link, { method: 'HEAD', headers: BROWSER_HEADERS })).url)
  designUrl.pathname = designUrl.pathname.replace(/\/[^/]+\/?$/, '/view')
  designUrl.search = ''
  return readCanvaDesign(await (await fetch(designUrl, { headers: BROWSER_HEADERS })).text())
}

export function readCanvaDesign(html: string): CanvaDesign {
  const json = html.match(BOOTSTRAP_JSON)?.[1]
  if (!json) throw new CanvaPageUnreadableError()
  const editor = JSON.parse(json).page?.Pm
  if (!editor?.E?.draft) throw new CanvaPageUnreadableError()

  return {
    title: editor.E.draft.content.D,
    pages: editor.E.draft.content.A,
    fonts: new Map(editor.N.C.map((font: any) => [font.A, font])),
    media: collectMedia(editor, new Map()),
  }
}
