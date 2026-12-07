import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      workbox: { importScripts: ['push-sw.js'], navigateFallbackDenylist: [/^\/api\//] },
      manifest: {
        name: 'MetaFit',
        short_name: 'MetaFit',
        description: 'Nutrição, treinos e metas do casal',
        lang: 'pt-BR',
        theme_color: '#262626',
        background_color: '#262626',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
