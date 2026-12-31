import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  base: '/flowspace/',
  build: { outDir: 'dist/space-min', emptyOutDir: true, rollupOptions: { input: 'index.space.html' } },
});
