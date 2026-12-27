import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The result goes to public/admin and is committed, so running the chatbot
// never needs a build step. File names carry no hash to keep the diff small.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: '../public/admin',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: { entryFileNames: 'assets/app.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' },
    },
  },
  // `npm run dev` here talks to a chatbot server running on its usual port.
  server: { proxy: { '/api': 'http://localhost:8787', '/widget.js': 'http://localhost:8787' } },
});
