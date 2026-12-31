import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { PdfToolMissingError, PdfUnreadableError } from '../utils/errors.js'

const run = promisify(execFile)

export const isPdf = (bytes: Uint8Array) => Buffer.from(bytes.subarray(0, 5)).toString() === '%PDF-'

export async function pdfToSvg(bytes: Uint8Array, source: string): Promise<Uint8Array<ArrayBuffer>> {
  const conversion = run('pdftocairo', ['-svg', '-f', '1', '-l', '1', 'fd://0', '-'], {
    encoding: 'buffer',
    maxBuffer: Infinity,
  })
  conversion.child.stdin!.end(bytes)
  try {
    return new Uint8Array((await conversion).stdout)
  } catch (err: any) {
    if (err.code === 'ENOENT') throw new PdfToolMissingError()
    throw new PdfUnreadableError(source, err.stderr.toString().trim().split('\n')[0])
  }
}
