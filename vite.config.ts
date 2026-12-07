/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Il sito viene pubblicato su GitHub Pages in https://<utente>.github.io/Biblioteca/
const base = process.env.BASE_PATH ?? '/Biblioteca/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        name: 'Biblioteca',
        short_name: 'Biblioteca',
        description: 'La libreria di casa in tasca: cataloga, ritrova e sistema i tuoi libri.',
        lang: 'it',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FAF6EE',
        theme_color: '#FAF6EE',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Il lettore di scritte (circa 17 MB) non si scarica all'installazione: solo la prima volta che serve.
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: { cacheName: 'lettore-scritte-2', expiration: { maxEntries: 10 } },
          },
          {
            // Il lettore dei codici a barre: si scarica la prima volta che si inquadra un libro.
            urlPattern: ({ url }) => url.pathname.includes('/assets/zxing'),
            handler: 'CacheFirst',
            options: { cacheName: 'lettore-codici', expiration: { maxEntries: 2 } },
          },
        ],
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
