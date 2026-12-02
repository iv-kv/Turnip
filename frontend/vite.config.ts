import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Forward /api/* to the backend, so the browser talks to one origin (no CORS).
    // In Docker the backend is "backend:8000"; running `npm run dev` locally it's localhost.
    proxy: {
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:8000',
    },
    // Docker on Windows doesn't forward file-change events, so poll instead.
    watch: process.env.VITE_USE_POLLING === 'true' ? { usePolling: true } : undefined,
  },
})
