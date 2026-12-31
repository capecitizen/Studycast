import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [react(), tailwindcss(), VitePWA({
    registerType: 'autoUpdate', injectRegister: 'auto',
    manifest: { name: 'StudyCast', short_name: 'StudyCast', description: 'Upload PDF. Get Podcast. Study Smarter.', theme_color: '#6C2BD9', background_color: '#ffffff', display: 'standalone', start_url: '/',
      icons: [192, 512].map(n => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })) },
    workbox: { globPatterns: ['**/*.{js,mjs,css,html,png}'], maximumFileSizeToCacheInBytes: 5 * 1024 * 1024 },
  })],
})
