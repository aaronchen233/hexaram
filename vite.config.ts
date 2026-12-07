import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const ROOT = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(ROOT, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 8650,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 8650,
    strictPort: false,
  },
})
