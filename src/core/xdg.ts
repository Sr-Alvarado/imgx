import { homedir } from 'node:os'
import { join } from 'node:path'

export const imgxDir = join(homedir(), '.config', 'imgx')
export const globalTemplatesDir = join(imgxDir, 'templates')
export const globalFontsDir = join(imgxDir, 'fonts')
export const globalBackgroundsDir = join(imgxDir, 'backgrounds')
