import { initWasm, Resvg } from '@resvg/resvg-wasm'
import resvgWasm from '@resvg/resvg-wasm/index_bg.wasm?url'
import { MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, QUALITY, type DrawableImage, type Pixels, type Raster, type RasterOptions } from './types.js'

await initWasm(fetch(resvgWasm))

const EXIF = [0x45, 0x78, 0x69, 0x66]
const ORIENTATION_TAG = 0x0112

export async function loadPdfDocument() {
  const [pdfkit, ...fonts] = await Promise.all([
    import('pdfkit'),
    import('pdfkit/standard-fonts/Courier'),
    import('pdfkit/standard-fonts/CourierBold'),
    import('pdfkit/standard-fonts/CourierBoldOblique'),
    import('pdfkit/standard-fonts/CourierOblique'),
    import('pdfkit/standard-fonts/Helvetica'),
    import('pdfkit/standard-fonts/HelveticaBold'),
    import('pdfkit/standard-fonts/HelveticaBoldOblique'),
    import('pdfkit/standard-fonts/HelveticaOblique'),
    import('pdfkit/standard-fonts/TimesBold'),
    import('pdfkit/standard-fonts/TimesBoldItalic'),
    import('pdfkit/standard-fonts/TimesItalic'),
    import('pdfkit/standard-fonts/TimesRoman'),
  ])
  const { default: PDFDocument, registerStdFonts } = pdfkit as unknown as { default: PDFKit.PDFDocument; registerStdFonts: (...fonts: unknown[]) => void }
  registerStdFonts(...fonts.map(font => font.default))
  return PDFDocument
}

export function rasterize<Result>(svg: string, { scale = 1, crop }: RasterOptions, read: (raster: Raster) => Result): Result {
  const document = new Resvg(svg, { fitTo: { mode: 'zoom', value: scale }, crop })
  const raster = document.render()
  try {
    return read(raster)
  } finally {
    raster.free()
    document.free()
  }
}

export function imageSize(svg: string): { width: number; height: number } {
  const document = new Resvg(svg)
  const box = document.getBBox()!
  const { width, height } = box
  box.free()
  document.free()
  return { width, height }
}

export async function encode({ data, width, height }: Pixels, format: 'jpg' | 'webp'): Promise<Uint8Array> {
  const image = new ImageData(data, width, height)
  if (format === 'webp') return new Uint8Array(await (await import('@jsquash/webp/encode')).default(image, { quality: QUALITY }))
  const { default: encodeJpeg } = await import('@jsquash/jpeg/encode')
  return new Uint8Array(await encodeJpeg(image, { quality: QUALITY, baseline: true, progressive: false, quant_table: 0, auto_subsample: false }))
}

function isRotated(jpeg: Uint8Array): boolean {
  const view = new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength)
  for (let marker = 2; marker + 4 < jpeg.length && jpeg[marker] === 0xff && jpeg[marker + 1] !== 0xda; marker += 2 + view.getUint16(marker + 2)) {
    if (jpeg[marker + 1] !== 0xe1 || !EXIF.every((byte, index) => jpeg[marker + 4 + index] === byte)) continue
    const tiff = marker + 10
    const littleEndian = jpeg[tiff] === 0x49
    const directory = tiff + view.getUint32(tiff + 4, littleEndian)
    for (let entry = directory + 2; entry < directory + 2 + view.getUint16(directory, littleEndian) * 12; entry += 12) {
      if (view.getUint16(entry, littleEndian) === ORIENTATION_TAG) return view.getUint16(entry + 8, littleEndian) > 1
    }
  }
  return false
}

function detectMimeType(bytes: Uint8Array): DrawableImage['mimeType'] | undefined {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg'
  if (/^\s*<(\?xml|!--|!doctype|svg)/i.test(new TextDecoder().decode(bytes.subarray(0, 200)))) return 'image/svg+xml'
}

export async function toDrawable(bytes: Uint8Array<ArrayBuffer>): Promise<DrawableImage> {
  const mimeType = detectMimeType(bytes)
  if (mimeType === 'image/svg+xml') return { bytes, mimeType }

  const bitmap = await createImageBitmap(new Blob([bytes]))
  const isLarge = bytes.length > MAX_IMAGE_BYTES
  if (mimeType && !isLarge && !(mimeType === 'image/jpeg' && isRotated(bytes))) {
    bitmap.close()
    return { bytes, mimeType }
  }
  const scale = isLarge ? Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height)) : 1
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale))
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const drawnType = mimeType ?? 'image/png'
  const drawn = await canvas.convertToBlob({ type: drawnType, quality: QUALITY / 100 })
  return { bytes: new Uint8Array(await drawn.arrayBuffer()), mimeType: drawnType }
}
