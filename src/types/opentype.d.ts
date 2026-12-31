declare module '@shuding/opentype.js' {
  export interface Font {
    getAdvanceWidth(text: string, fontSize: number, options?: { kerning?: boolean }): number
  }
  const opentype: { parse(data: ArrayBuffer): Font }
  export default opentype
}
