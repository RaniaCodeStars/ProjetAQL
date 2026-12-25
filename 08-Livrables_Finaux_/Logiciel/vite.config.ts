import { defineConfig } from 'vite';

// Relative base so the built page also loads from file:// inside Electron.
export default defineConfig({ base: './', build: { outDir: 'dist', chunkSizeWarningLimit: 900 } });
