import type { CanvaTemplateDocument } from './canva-template.js'

export type TemplateSource = { code: string } | { document: CanvaTemplateDocument }

/** Where the engine reads what it draws. Images arrive ready to decode: a PDF is already an SVG. */
export interface Assets {
  template(name: string): Promise<TemplateSource>
  font(name: string): Promise<ArrayBuffer>
  image(path: string): Promise<Uint8Array<ArrayBuffer>>
}
