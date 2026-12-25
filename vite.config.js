import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Keep the browser's Host header. The API compares it with Origin to block other websites.
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } },
  },
});
