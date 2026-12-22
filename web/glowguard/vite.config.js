import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,

    allowedHosts: [
      'dedicate-daycare-comprised.ngrok-free.dev'
    ],

    proxy: {
      '/api': {
        target: 'http://localhost/GlowSem1/glowguard-backend',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})