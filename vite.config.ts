import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import { localDataPlugin } from './local-data.ts'

// Fixed port: the browser stores your closet per address, so a changing port would look like an empty closet.
const local = { port: 5180, strictPort: true, host: '127.0.0.1' }
/** The page may only talk to itself, Open-Meteo and Gemini. Development needs two extra allowances for live reload. */
const csp = (dev: boolean): Plugin => ({ name: 'csp', transformIndexHtml: { order: 'post', handler: (html) => html.replace('__DEV_SCRIPT__', dev ? "'unsafe-inline'" : '').replace('__DEV_CONNECT__', dev ? 'ws://127.0.0.1:5180' : '') } })
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss(), csp(command === 'serve'), localDataPlugin()],
  server: local,
  preview: local,
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 900 },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 60_000 },
}))
