import { defineConfig } from 'vite';
import fs from 'node:fs';
import { CLIPS_USED } from './src/clipset.js';

// GoBalance contract: base '/', normal multi-file ES-module output (GOBALANCE_SDK.md).
// Tales / Viacom art (Donnie head, key art, title art, transformation panels) lives in public/ui for local use ONLY. A build never ships it:
// this plugin removes dist/ui at the end of every build, and tools/verify-dist.mjs (run by `npm run build`) fails if any image or ui folder is left.
const stripInternalArt = { name: 'strip-internal-art', apply: 'build', closeBundle() { fs.rmSync('dist/ui', { recursive: true, force: true }); fs.rmSync('dist/env', { recursive: true, force: true }); } };

// Ship only the animation clips the game plays (src/clipset.js): the source files keep every clip.  Clip data is copied unchanged.
const pruneClips = { name: 'prune-clips', apply: 'build', closeBundle() {
  for (const [file, keep] of Object.entries(CLIPS_USED)) {
    const p = 'dist/models/' + file, j = JSON.parse(fs.readFileSync(p, 'utf8'));
    const out = Array.isArray(j) ? j.map((c, i) => (keep.includes(i) ? c : null)) : Object.fromEntries(keep.map((k) => { if (!j[k]) throw new Error(`clip ${k} missing in ${file}`); return [k, j[k]]; }));
    if (Array.isArray(j)) for (const i of keep) if (!j[i]) throw new Error(`clip #${i} missing in ${file}`);
    fs.writeFileSync(p, JSON.stringify(out));
  }
} };

export default defineConfig({
  plugins: [stripInternalArt, pruneClips],
  base: '/',
  server: { host: '127.0.0.1', port: 8141 },
  preview: { host: '127.0.0.1', port: 8141 },
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
