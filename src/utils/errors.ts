export class TemplateNotFoundError extends Error {
  code = 'TEMPLATE_NOT_FOUND'
  constructor(name: string, searchedDir: string) {
    super(`Template "${name}" not found in ${searchedDir}`)
  }
}

export class TemplateInvalidError extends Error {
  code = 'TEMPLATE_INVALID'
  constructor(name: string, missing: string[]) {
    super(`Template "${name}" invalid: missing export ${missing.join(', ')}`)
  }
}

export class ValidationError extends Error {
  code = 'VALIDATION_ERROR'
  errors: Array<{ path: string; message: string }>
  constructor(errors: Array<{ path: string; message: string }>) {
    const formatted = errors.map(e => `  - ${e.path}: ${e.message}`).join('\n')
    super(`Validation error:\n${formatted}`)
    this.errors = errors
  }
}

export class ImageNotFoundError extends Error {
  code = 'IMAGE_NOT_FOUND'
  constructor(path: string) {
    super(`Image not found: ${path}`)
  }
}

export class ImageCorruptError extends Error {
  code = 'IMAGE_CORRUPT'
  constructor(path: string) {
    super(`Corrupt image: ${path}`)
  }
}

export class PdfToolMissingError extends Error {
  code = 'PDF_TOOL_MISSING'
  constructor() {
    super('PDF images need pdftocairo (install poppler-utils)')
  }
}

export class PdfUnreadableError extends Error {
  code = 'PDF_UNREADABLE'
  constructor(path: string, detail: string) {
    super(`Cannot read PDF ${path}: ${detail}`)
  }
}

export class FontNotFoundError extends Error {
  code = 'FONT_NOT_FOUND'
  constructor(name: string) {
    super(`Font "${name}" not found in fonts directory`)
  }
}

export class OutputExistsError extends Error {
  code = 'OUTPUT_EXISTS'
  constructor(path: string) {
    super(`File already exists: ${path} (use --no-overwrite to prevent)`)
  }
}

export class NoTTYError extends Error {
  code = 'NO_TTY'
  constructor() {
    super('Interactive mode requires TTY terminal')
  }
}

export class StdinEmptyError extends Error {
  code = 'STDIN_EMPTY'
  constructor() {
    super('stdin empty: expected JSON data')
  }
}

export class StdinTimeoutError extends Error {
  code = 'STDIN_TIMEOUT'
  constructor() {
    super('Timeout waiting for stdin data (5s)')
  }
}

export class CanvaPageUnreadableError extends Error {
  code = 'CANVA_PAGE_UNREADABLE'
  constructor() {
    super('No Canva design found: the link must be shared so anyone with it can view or edit')
  }
}

export class CanvaUnsupportedError extends Error {
  code = 'CANVA_UNSUPPORTED'
  constructor(feature: string) {
    super(`Canva ${feature} is not supported yet`)
  }
}

export class CanvaDownloadError extends Error {
  code = 'CANVA_DOWNLOAD_FAILED'
  constructor(url: string, status: number) {
    super(`Canva asset download failed (${status}): ${url}`)
  }
}

export class CanvaPageNotFoundError extends Error {
  code = 'CANVA_PAGE_NOT_FOUND'
  constructor(page: string, pageCount: number) {
    super(`Page "${page}" not found: the design has pages 1 to ${pageCount}`)
  }
}
