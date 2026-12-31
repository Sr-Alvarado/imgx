export function el(type: string, style: Record<string, any>, children?: any, extra: Record<string, any> = {}) {
  return { type, props: { style, children, ...extra } }
}
