import { defineConfig } from 'vite';
import fs from 'node:fs';

// GoBalance contract: base '/', normal multi-file ES-module output (GOBALANCE_SDK.md).
// Tales / Viacom art (Donnie head, key art, title art, transformation panels) lives in public/ui for local use ONLY. A build never ships it:
// this plugin removes dist/ui at the end of every build, and tools/verify-dist.mjs (run by `npm run build`) fails if any image or ui folder is left.
const stripInternalArt = { name: 'strip-internal-art', apply: 'build', closeBundle() { fs.rmSync('dist/ui', { recursive: true, force: true }); fs.rmSync('dist/env', { recursive: true, force: true }); } };

export default defineConfig({
  plugins: [stripInternalArt],
  base: '/',
  server: { host: '127.0.0.1', port: 8141 },
  preview: { host: '127.0.0.1', port: 8141 },
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
