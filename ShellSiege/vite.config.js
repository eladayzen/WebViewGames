import { defineConfig } from 'vite';

// GoBalance hosts this over a real local HTTP server (see ../GOBALANCE_SDK.md),
// not file:// -- so this is a plain Vite build: default base, real ES modules,
// hashed assets. `public/` ships verbatim, which is what the glb and the floor
// art rely on: they are fetched by path at runtime, not imported.

// ABILITY SHOWCASE (dev server ONLY, never in the build): ?showcase=1 is a preset for showing the turtles and a modest build in a big room of
// Slayers, with nothing saved. It expands into the test-room switches before the game's modules read the URL.
const showcase = {
  name: 'showcase-preset',
  apply: 'serve',
  transformIndexHtml: () => [{ tag: 'script', injectTo: 'head-prepend', children:
    "var q=new URLSearchParams(location.search);if(q.get('showcase')&&!q.get('kit'))location.replace(location.pathname+'?showcase=1&kit=showcase&php=300&budget=70&fresh=1&level=1&room=1&choice=off');" }],
};

export default defineConfig({ plugins: [showcase] });
