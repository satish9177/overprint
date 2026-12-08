// Standalone preview build (no Reddit server): npx vite build --config scripts/preview.vite.config.ts
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  root: fileURLToPath(new URL('../src/client', import.meta.url)),
  base: './',
  plugins: [react(), tailwind()],
  define: { 'import.meta.env.VITE_PREVIEW': JSON.stringify('1') },
  build: {
    outDir: fileURLToPath(new URL('../dist-preview', import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: { input: { game: fileURLToPath(new URL('../src/client/game.html', import.meta.url)), splash: fileURLToPath(new URL('../src/client/splash.html', import.meta.url)) } },
  },
});
