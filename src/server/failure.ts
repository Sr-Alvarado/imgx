import { STATUS_CODES } from 'node:http'

export interface Failure {
  status: 400 | 401 | 403 | 404 | 409 | 422 | 500
  code: string
  detail: string
  errors?: Array<{ pointer: string; detail: string }>
}

const INPUT_ERRORS = ['VALIDATION_ERROR', 'IMAGE_NOT_FOUND', 'IMAGE_CORRUPT', 'PDF_UNREADABLE', 'CANVA_PAGE_UNREADABLE', 'CANVA_UNSUPPORTED', 'CANVA_DOWNLOAD_FAILED', 'CANVA_PAGE_NOT_FOUND']

/** The error body of RFC 9457. */
export const problem = (failure: Failure) => ({ type: 'about:blank', title: STATUS_CODES[failure.status], ...failure })

/** A JSON Pointer (RFC 6901) written as a URI fragment. */
export const pointerTo = (path: PropertyKey[]) => `#${path.map(key => `/${encodeURIComponent(String(key).replaceAll('~', '~0').replaceAll('/', '~1'))}`).join('')}`

export function requestFailure(err: any): Failure | undefined {
  if (err.code === 'TEMPLATE_NOT_FOUND') return { status: 404, code: err.code, detail: 'Template not found' }
  if (err.code === 'FONT_NOT_FOUND') return { status: 404, code: err.code, detail: err.message }
  if (INPUT_ERRORS.includes(err.code)) return { status: 422, code: err.code, detail: err.message, errors: err.errors?.map(({ path, message }: { path: string; message: string }) => ({ pointer: pointerTo(path ? path.split('.') : []), detail: message })) }
}
