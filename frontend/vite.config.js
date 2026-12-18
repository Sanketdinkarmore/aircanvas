import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Keep CSS processing self-contained. This stops Vite from picking up
  // unrelated postcss.config files that live above the project folder.
  css: {
    postcss: {
      plugins: [],
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
});
