import { writeFile, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { exec } from 'node:child_process'
import { ensureDir, fileExists } from '../utils/paths.js'
import { OutputExistsError } from '../utils/errors.js'

interface WriteOptions {
  noOverwrite?: boolean
  preview?: boolean
}

interface WriteResult {
  path: string
  size: number
}

export async function writeOutput(
  bytes: Uint8Array,
  outputPath: string,
  options: WriteOptions = {},
): Promise<WriteResult> {
  const dir = dirname(outputPath)
  await ensureDir(dir)

  if (options.noOverwrite && (await fileExists(outputPath))) {
    throw new OutputExistsError(outputPath)
  }

  await writeFile(outputPath, bytes)

  const stats = await stat(outputPath)

  if (options.preview) {
    const cmd =
      process.platform === 'darwin'
        ? `open "${outputPath}"`
        : process.platform === 'win32'
          ? `start "" "${outputPath}"`
          : `xdg-open "${outputPath}"`
    exec(cmd)
  }

  return { path: outputPath, size: stats.size }
}
