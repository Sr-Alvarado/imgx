import pc from 'picocolors'

type LoggerOptions = {
  verbose?: boolean
  quiet?: boolean
}

let options: LoggerOptions = {}

export function setLoggerOptions(opts: LoggerOptions) {
  options = opts
}

export function success(message: string) {
  if (options.quiet) return
  console.log(`${pc.green('✔')} ${message}`)
}

export function error(message: string) {
  console.error(`${pc.red('✖')} ${message}`)
}

export function warning(message: string) {
  if (options.quiet) return
  console.warn(`${pc.yellow('⚠')} ${message}`)
}

export function info(message: string) {
  if (options.quiet) return
  console.log(`${pc.blue('ℹ')} ${message}`)
}

export function verbose(message: string) {
  if (!options.verbose) return
  console.log(`${pc.gray('→')} ${pc.gray(message)}`)
}
