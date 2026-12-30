import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['logo.png', 'icon-192.png', 'icon-512.png', 'fonts/NotoSans-Regular.ttf'],
      manifest: {
        name: 'LAAG - Travel together, settle simply',
        short_name: 'LAAG',
        description: 'Offline travel budgets and group expenses.',
        theme_color: '#176B55',
        background_color: '#F7F8F2',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: { clientsClaim: true, globPatterns: ['**/*.{js,css,html,png,woff2,ttf}'], maximumFileSizeToCacheInBytes: 5_000_000 },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'jsdom', setupFiles: ['src/tests/setup.ts'], include: ['src/**/*.test.{ts,tsx}'] },
})
