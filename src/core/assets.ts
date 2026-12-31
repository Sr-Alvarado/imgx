import type { CanvaTemplateDocument } from './canva-template.js'

/** The example fills the template in previews. */
export type TemplateSource = ({ code: string } | { document: CanvaTemplateDocument }) & { example?: Record<string, unknown> }

/** Where the engine reads what it draws. Images arrive ready to decode: a PDF is already an SVG. */
export interface Assets {
  template(name: string): Promise<TemplateSource>
  font(name: string): Promise<ArrayBuffer>
  /** Undefined when nobody has drawn that emoji. */
  emoji(code: string): Promise<Uint8Array | undefined>
  image(path: string): Promise<Uint8Array<ArrayBuffer>>
}
