import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // The browser only talks to Vite (port 5173). Vite forwards /api requests
    // to FastAPI, so both look like the same website and we need no CORS setup.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        ws: true, // also forward the live-auction WebSocket
      },
    },
  },
})
