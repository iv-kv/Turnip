import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// VITE_HTTPS=true serves the dev server over HTTPS with a self-signed
// certificate. Phones need it: their browsers only allow the camera (QR
// scanning) on HTTPS pages, and only localhost counts as safe over plain http.
const https = process.env.VITE_HTTPS === 'true'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), ...(https ? [basicSsl()] : [])],
  server: {
    // Forward /api/* to the backend, so the browser talks to one origin (no CORS).
    // In Docker the backend is "backend:8000"; running `npm run dev` locally it's localhost.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:8000',
        // Send X-Forwarded-Proto/Host, so the backend knows the page was https
        // and builds QR links the phone can open.
        xfwd: true,
      },
    },
    // Docker on Windows doesn't forward file-change events, so poll instead.
    watch: process.env.VITE_USE_POLLING === 'true' ? { usePolling: true } : undefined,
  },
})
