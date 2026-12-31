export interface Failure {
  status: 404 | 422
  error: { code: string; message: string; fields?: Array<{ path: string; message: string }> }
}

const INPUT_ERRORS = ['VALIDATION_ERROR', 'IMAGE_NOT_FOUND', 'IMAGE_CORRUPT', 'PDF_UNREADABLE', 'CANVA_PAGE_UNREADABLE', 'CANVA_UNSUPPORTED', 'CANVA_DOWNLOAD_FAILED', 'CANVA_PAGE_NOT_FOUND']

export function requestFailure(err: any): Failure | undefined {
  if (err.code === 'TEMPLATE_NOT_FOUND') return { status: 404, error: { code: err.code, message: 'Template not found' } }
  if (err.code === 'FONT_NOT_FOUND') return { status: 404, error: { code: err.code, message: err.message } }
  if (INPUT_ERRORS.includes(err.code)) return { status: 422, error: { code: err.code, message: err.message, fields: err.errors } }
}
