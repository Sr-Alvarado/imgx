export const OUTPUT_FORMATS = ['png', 'svg', 'jpg', 'webp', 'pdf'] as const
export type OutputFormat = (typeof OUTPUT_FORMATS)[number]

export interface TemplateConfig {
  width: number
  height: number
  fonts: string[]
  name: string
  title?: string
  description: string
  trim?: boolean
  scale?: number
}

export interface ImageTemplate {
  schema: import('zod').ZodObject<any>
  config: TemplateConfig
  Component: (props: Record<string, any>) => any
  textVariables?: string[]
  fonts?: FontDefinition[]
}

export interface Slide {
  template: string
  data: Record<string, unknown>
  shared?: Record<string, unknown>
  vars?: Record<string, unknown>
}

/** Turns one data object into several images, each drawn by another template. */
export interface CarouselTemplate {
  schema: import('zod').ZodObject<any>
  config: Pick<TemplateConfig, 'name' | 'title' | 'description'>
  slides: (data: Record<string, any>) => Slide[]
}

export type Template = ImageTemplate | CarouselTemplate

export interface RenderOptions {
  template: string
  data?: string
  output?: string
  format?: OutputFormat
  set?: string[]
  interactive?: boolean
  preview?: boolean
  dryRun?: boolean
  verbose?: boolean
  quiet?: boolean
  noOverwrite?: boolean
  json?: boolean
}

export interface RenderResult {
  success: boolean
  template: string
  output: string
  format: string
  resolution: { width: number; height: number }
  duration: number
  size?: number
}

export interface ProjectConfig {
  templates: string
  fonts: string
  output: string
  defaultFormat: OutputFormat
  defaultWidth: number
  defaultHeight: number
}

export interface FontDefinition {
  name: string
  data: ArrayBuffer
  weight?: import('satori').FontWeight
  style?: 'normal' | 'italic'
}

export interface ProcessedImage {
  field: string
  originalPath: string
  base64: string
  mimeType: string
}
