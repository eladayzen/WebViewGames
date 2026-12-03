import { defineConfig } from 'vite';

// Served by the GoBalance host over a real local HTTP server, never file:// --
// so a plain Vite build: default base ('/'), ES-module output, hashed assets.
// assetsInlineLimit 0 keeps every sprite a real .webp file in dist/assets
// rather than a base64 string inside the JS bundle. (three.js is gone since
// 2026-12-03; the bundle is ~95 kB, so the default chunk warning is fine again.)
export default defineConfig({
  build: { assetsInlineLimit: 0 },
});
