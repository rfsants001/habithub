import { VitePWA } from 'vite-plugin-pwa';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      injectRegister: false,
      registerType: 'autoUpdate',
      manifest: {
        name: 'HabitHub Pulse',
        short_name: 'HabitHub',
        lang: 'pt-BR',
        display: 'standalone',
        background_color: '#10110f',
        theme_color: '#10110f',
        start_url: '/',
        icons: [192, 512].map((size) => ({
          src: '/pulse-' + size + '.png',
          type: 'image/png',
          sizes: size + 'x' + size,
        })),
      },
      workbox: {
        clientsClaim: true,
        skipWaiting: true,
        globPatterns: ['**/*.{html,js,css,woff2,woff,svg}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.PORT ?? 3000}`,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
