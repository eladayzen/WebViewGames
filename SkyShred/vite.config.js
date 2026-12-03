import { defineConfig } from 'vite';
import fs from 'node:fs';
import { CLIPS_USED } from './src/clipset.js';

// GoBalance contract: base '/', normal multi-file ES-module output (GOBALANCE_SDK.md).
// Tales art in public/ui ships with the build since 3 Dec 2026 (Elad: Paramount clearance, partner demos); tools/verify-dist.mjs checks it is all there.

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
  plugins: [pruneClips],
  base: '/',
  server: { host: '127.0.0.1', port: 8141 },
  preview: { host: '127.0.0.1', port: 8141 },
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
});
