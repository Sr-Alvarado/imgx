import { defineConfig } from 'tsup'

export default defineConfig({
  entry: { cli: 'src/cli.ts', server: 'src/server/index.ts', worker: 'src/server/worker.ts' },
  format: ['esm'],
  target: 'node22',
  clean: true,
  dts: false,
  splitting: false,
  sourcemap: true,
  external: ['react', 'sharp', '@resvg/resvg-js'],
})
