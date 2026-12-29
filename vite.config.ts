import { defineConfig } from 'vitest/config';
// VITE_CACHE lets several dev servers run side by side without sharing a dependency cache.
export default defineConfig({
  cacheDir: process.env.VITE_CACHE ?? 'node_modules/.vite',
  // FROZEN=1: ignore file changes, so automated playthroughs are not interrupted by edits.
  server: process.env.FROZEN ? { hmr: false, watch: null } : {},
  // Addresses the built game may be shared through (npm run preview behind a tunnel).
  preview: { allowedHosts: ['.trycloudflare.com', '.pinggy.link', '.pinggy-free.link'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
