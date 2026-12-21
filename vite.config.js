import { defineConfig } from 'vite'
// relative base, so the build works at any GitHub Pages path
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 }, worker: { format: 'es' } })
