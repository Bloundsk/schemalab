import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Sur GitHub Pages l'appli est servie dans un sous-dossier (ex. /schemalab/).
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  define: {
    __VERSION__: JSON.stringify(new Date().toISOString().slice(0, process.env.VITE_ESSAI ? 23 : 16).replace('T', ' ')),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'SchémaLab',
        short_name: 'SchémaLab',
        description: 'Comprendre, créer, vérifier et dépanner des schémas industriels',
        lang: 'fr',
        display: 'standalone',
        start_url: base,
        scope: base,
        theme_color: '#1d4ed8',
        background_color: '#ffffff',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        // Moteurs de l'import (lecture des PDF et des DWG) : trop lourds pour être chargés d'avance,
        // gardés en mémoire après la première utilisation pour fonctionner ensuite sans réseau.
        runtimeCaching: [
          { urlPattern: /\.(?:wasm|mjs)$/, handler: 'CacheFirst', options: { cacheName: 'moteurs-import', expiration: { maxEntries: 6 }, cacheableResponse: { statuses: [0, 200] } } },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
} as Parameters<typeof defineConfig>[0])
