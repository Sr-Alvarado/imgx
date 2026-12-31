import react from '@astrojs/react'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://imgx.mrchasp.com',
  integrations: [react()],
  vite: {
    worker: { format: 'es', rolldownOptions: { output: { keepNames: true } } },
    build: { target: 'esnext' },
    server: { fs: { allow: ['..'] } },
  },
})
