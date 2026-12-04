import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { PdfToolMissingError, PdfUnreadableError } from '../utils/errors.js'

const run = promisify(execFile)

export function isPdf(buffer: Buffer): boolean {
  return buffer.subarray(0, 5).toString() === '%PDF-'
}

export async function pdfToSvg(buffer: Buffer, source: string): Promise<Buffer> {
  const conversion = run('pdftocairo', ['-svg', '-f', '1', '-l', '1', 'fd://0', '-'], {
    encoding: 'buffer',
    maxBuffer: Infinity,
  })
  conversion.child.stdin!.end(buffer)
  try {
    return (await conversion).stdout
  } catch (err: any) {
    if (err.code === 'ENOENT') throw new PdfToolMissingError()
    throw new PdfUnreadableError(source, err.stderr.toString().trim().split('\n')[0])
  }
}
