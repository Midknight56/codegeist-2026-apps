import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Builds the Custom UI into static/desk/build (what manifest.yml points at).
// `vite build --mode mock` builds a copy with a built in fake backend into static/desk/build-mock, for pictures made with no Jira.
export default defineConfig(({ mode }) => ({
  root: fileURLToPath(new URL('./static/desk', import.meta.url)),
  base: './',
  plugins: [react()],
  define: { 'import.meta.env.VITE_MOCK': JSON.stringify(mode === 'mock' ? '1' : '') },
  build: { outDir: mode === 'mock' ? 'build-mock' : 'build', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 900 },
}));
