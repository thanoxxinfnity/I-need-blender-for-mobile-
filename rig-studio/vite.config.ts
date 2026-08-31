import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Rig Studio — 3D Bone Rigging',
        short_name: 'Rig Studio',
        description: 'Add bones, joints and fingers to your 3D models and export a rigged GLB, right on your phone.',
        theme_color: '#14151a',
        background_color: '#14151a',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Large 3D assets (sample glb) shouldn't block the precache install step.
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/models\/.*\.(glb|gltf)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'model-cache' },
          },
        ],
      },
    }),
  ],
})
