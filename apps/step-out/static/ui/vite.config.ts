import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

// Mode "mock" builds the same screens with a stand-in for @forge/bridge, so a headless browser can photograph them
// on the real engine's numbers. The real build uses the real bridge.
export default defineConfig(({ mode }) => ({
  root: here,
  base: './',
  plugins: [react()],
  resolve: {
    alias: mode === 'mock' ? { '@forge/bridge': resolve(here, 'src/bridge-mock.ts') } : mode === 'live' ? { '@forge/bridge': resolve(here, 'src/bridge-live.ts') } : {},
  },
  build: {
    outDir: mode === 'mock' ? resolve(here, 'build-mock') : mode === 'live' ? resolve(here, 'build-live') : resolve(here, 'build'),
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
}));
