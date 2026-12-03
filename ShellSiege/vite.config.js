import { defineConfig } from 'vite';

// GoBalance hosts this over a real local HTTP server (see ../GOBALANCE_SDK.md),
// not file:// -- so this is a plain Vite build: default base, real ES modules,
// hashed assets. `public/` ships verbatim, which is what the glb and the floor
// art rely on: they are fetched by path at runtime, not imported.

// ABILITY SHOWCASE (dev server ONLY, never in the build): ?showcase=1 is a preset for showing the turtles and a modest build in a big room,
// with nothing saved. It expands into the test-room switches before the game's modules read the URL.
// 3 Dec, Elad: "a bit easier but with more types of enemies". It was 70 budget of level 1 room 1, which is Slayers only now. It is an EXACT
// mix of all five (core/rooms.js ?mix=): mostly Slayers, a few throwers, two chargers, two slammers and ONE Fort Golem -- a random draw
// gave six of those, which is the hardest room in the game -- and 500 health (was 300).
const showcase = {
  name: 'showcase-preset',
  apply: 'serve',
  transformIndexHtml: () => [{ tag: 'script', injectTo: 'head-prepend', children:
    "var q=new URLSearchParams(location.search);if(q.get('showcase')&&!q.get('kit'))location.replace(location.pathname+'?showcase=1&kit=showcase&php=500&mix=slayer:16,evilgod:4,mechgolem:2,elemgolem:2,fortgolem:1&fresh=1&level=1&room=1&choice=off');" }],
};

export default defineConfig({ plugins: [showcase] });
