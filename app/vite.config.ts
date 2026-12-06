import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'esnext' },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
