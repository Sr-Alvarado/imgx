import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es', rolldownOptions: { output: { keepNames: true } } },
  build: { target: 'esnext' },
  server: { fs: { allow: ['..'] } },
})
