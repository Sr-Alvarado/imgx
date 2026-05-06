import { cosmiconfig } from 'cosmiconfig'
import { globalTemplatesDir, globalFontsDir } from './xdg.js'
import type { ProjectConfig } from '../types/index.js'

const defaults: ProjectConfig = {
  templates: globalTemplatesDir,
  fonts: globalFontsDir,
  output: './output',
  defaultFormat: 'png',
  defaultWidth: 1200,
  defaultHeight: 630,
}

export async function loadConfig(cwd: string): Promise<ProjectConfig> {
  const explorer = cosmiconfig('imgx')
  const result = await explorer.search(cwd)

  if (!result || result.isEmpty) {
    return defaults
  }

  return {
    templates: result.config.templates ?? defaults.templates,
    fonts: result.config.fonts ?? defaults.fonts,
    output: result.config.output ?? defaults.output,
    defaultFormat: result.config.defaultFormat ?? defaults.defaultFormat,
    defaultWidth: result.config.defaultWidth ?? defaults.defaultWidth,
    defaultHeight: result.config.defaultHeight ?? defaults.defaultHeight,
  }
}