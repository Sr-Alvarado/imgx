export const OUTPUT_FORMATS = ['png', 'svg', 'jpg', 'webp', 'pdf'] as const
export type OutputFormat = (typeof OUTPUT_FORMATS)[number]

export interface TemplateConfig {
  width: number
  height: number
  fonts: string[]
  name: string
  description: string
  trim?: boolean
  scale?: number
}

export interface Template {
  schema: import('zod').ZodObject<any>
  config: TemplateConfig
  Component: (props: Record<string, any>) => any
}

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
