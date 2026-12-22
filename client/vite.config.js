import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Forwards /api calls to the Express server during development.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
})
