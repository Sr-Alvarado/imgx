import type { ApiFailure } from '../api'

const MESSAGES: Record<string, string> = {
  IMAGE_NOT_FOUND: 'No se pudo abrir la imagen',
  IMAGE_CORRUPT: 'La imagen está dañada o no es una imagen',
  PDF_UNREADABLE: 'No se pudo leer el PDF',
  TEMPLATE_NOT_FOUND: 'La plantilla ya no existe',
  TEMPLATE_EXISTS: 'Ya hay una plantilla con ese nombre',
  CANVA_PAGE_UNREADABLE: 'No se encontró el diseño. Compártelo con cualquiera que tenga el enlace',
  CANVA_PAGE_NOT_FOUND: 'El diseño no tiene esa página',
  CANVA_UNSUPPORTED: 'El diseño usa algo de Canva que todavía no se puede importar',
  CANVA_DOWNLOAD_FAILED: 'Canva no dejó descargar una imagen o fuente del diseño',
  INVALID_REQUEST: 'Revisa el nombre (minúsculas, números y guiones) y el enlace de Canva',
  UNAUTHORIZED: 'Tu sesión terminó. Vuelve a entrar',
  INTERNAL: 'Falló el servidor. Inténtalo de nuevo',
}

const DETAILED = ['IMAGE_NOT_FOUND', 'IMAGE_CORRUPT', 'PDF_UNREADABLE', 'CANVA_UNSUPPORTED']

export function describeError({ code, message }: Pick<ApiFailure, 'code' | 'message'>): string {
  const text = MESSAGES[code]
  if (!text) return message
  return DETAILED.includes(code) ? `${text} (${message.slice(message.indexOf(':') + 1).trim()})` : text
}
