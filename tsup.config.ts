import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { cli: 'src/cli.ts', server: 'src/server/index.ts', worker: 'src/server/worker.ts' },
  format: ['esm'],
  target: 'node25',
  clean: true,
  dts: false,
  splitting: false,
  sourcemap: true,
  external: ['sharp', '@resvg/resvg-js', 'esbuild'],
})
