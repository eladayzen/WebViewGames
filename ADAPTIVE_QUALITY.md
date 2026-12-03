# Adaptive quality — keep the look on good phones, survive on weak ones

*First built for ShellSiege, 3 Dec 2026. Any game in this repo can use it: one file, no dependencies.*

A game watches its **own frame rate during real play** and, only if a phone can't keep up, steps down a
ladder of quality levels that **the game itself defines**. A good phone never loses anything. The level a
phone settles on is remembered, so the next launch starts there.

Read [`PERF_FINDINGS.md`](PERF_FINDINGS.md) first. It is the measured study this builds on. Its two
lessons decide what belongs on a ladder:

- **Triangles were the killer** (Skateboard VS: 229k triangles, 8.6 fps).
- **Draw calls were not** (RoboRun: 7x the draw calls of Skateboard VS, 5x the frame rate).
- **A pixel budget helps some games and not others.** Put pixels on the ladder, but not first, unless you
  have measured that your game is limited by pixels.

## Why measure, and not detect the device

The GoBalance SDK doesn't tell a game what device it is on, and the Unity session (the gobalance master)
has asked games **not** to sniff the user agent or GPU string. Lists like that are wrong on the first
phone nobody tested. A slow frame is true on every device. This module reacts to how fast the game
actually runs, never to what the device is.

## Use it

Copy `ShellSiege/src/systems/quality.js` into your game. It has no imports and no game knowledge.

```js
import { createQuality } from './systems/quality.js';

const quality = createQuality({
  key: 'mygame.quality.v1',   // storage key: bump it when the ladder changes meaning
  levels: 3,                  // steps below full quality
  apply(level) {              // make the game look like `level` (0 = full). Called at start and on every step.
    effects.heavy = level < 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio, level >= 2 ? 1.0 : 1.25));
    // ...resize after a pixel-ratio change
  },
});

// every frame, with the UNCLAMPED frame time in seconds, and whether this frame is real gameplay
quality.sample((now - last) / 1000, isPlaying && !paused && !inMenu);
```

`quality.fps`, `quality.level` and `quality.auto` are there for a readout.

### The rules it follows (each prevents a real mistake)

| Rule | Why |
|---|---|
| Only frames you mark as gameplay count | Menus and overlays run light and make a slow phone look fast |
| The first 3 s of gameplay are ignored | Shader compiles and texture uploads land there, not the steady state |
| Frames over 250 ms are dropped | A hidden tab or a hitch is not a measurement |
| Steps down when the average over 2.5 s is slower than 22 ms (~45 fps) | Averages, not single frames, so one GC pause never costs quality |
| Waits 2 s after a step before judging again | Lets each step show its effect before the next is taken |
| **Never steps back up in a session** | Flapping between levels looks worse than either level |
| Remembers the level per device | The next launch doesn't re-learn it through seconds of stutter |
| `?q=N` forces level N, watching off; `?q=auto` ignores the stored level | Testing on a desktop |

All thresholds are options of `createQuality` (`slowMs`, `windowS`, `warmupS`, `settleS`, `maxDtS`).

## Designing your ladder

1. **First, give up whatever costs the most and shows the least.** Look at triangles first (`renderer.info.render.triangles`);
   on this hardware they matter more than draw calls.
2. **Never make level 1 change what the game is about.** In ShellSiege the turtles' ink outline *is* the look, so the turtles
   keep it at every level; only the enemies' outline changes.
3. **Prefer swaps to removals.** ShellSiege does not just drop the enemy outline; it swaps it for a free in-shader edge, so
   the enemies still read as inked.
4. **Pixel ratio comes after.** It helps some games a lot and others not at all (see `PERF_FINDINGS.md`).
5. **Put the level in your readout** and give testers a way to open that readout inside the app (next section).

## ShellSiege's ladder, as an example

| Level | Change | What it saves |
|---|---|---|
| 0 | Everything (default) | — |
| 1 | Enemies lose the ink **shell** (a second, inflated copy of each body) and get an in-shader silhouette edge. **Turtles keep theirs.** | About **half the triangles** in a full room (166k → 84k measured with 16 enemies) |
| 2 | Pixel ratio 1.25 → 1.0 | 36% fewer pixels |
| 3 | Pixel ratio 0.8 | Another 36% |

Code: `ShellSiege/src/main.js` (`createQuality` call), `src/render/toon.js` (`INK.foesOff`, `EDGE`), `src/render/view.js` (`setDprCap`).

## Reading it on a real phone

Inside the app the page loads with no query string, so a `?dev=1` panel can never be opened. ShellSiege solves it with
**three quick taps in the top-left corner** (over the portrait), which toggle the readout. It shows `NN fps · qN`
(`(fixed)` when `?q=` forced it). Copy the idea: any hidden gesture that a child is unlikely to make by accident.

## Free wins to take before you need a ladder (ShellSiege, 3 Dec, all lossless)

Done once, on the assets, with no change in what is drawn:

- **Index your GLB meshes.** The Synty "Rivals" characters shipped *non-indexed*: every triangle stored its own three corners,
  so the GPU skinned shared corners up to six times. Welding **byte-identical** vertices with glTF Transform cut the vertices to
  skin by about 30% and the files by 25–50% (3.3 MB → 2.0 MB for five characters), with every triangle corner verified identical.
- **Drop vertex attributes your materials never read** (extra UV sets, vertex colours, when your code replaces the materials anyway).
- **Strip animation tracks for bones the model doesn't have.** ShellSiege's `clips.json` animated Ring and Pinky fingers on
  three-fingered turtles: 566 KB → 440 KB, and a page of console warnings gone.
- **Fetch shared data once.** Three modules each fetched and parsed the same 0.5 MB animation file.

The optimiser is `ShellSiege/tools/optimize-glb.mjs` (glTF Transform 4: `dedup → weld → prune`; its header says how to run
it). It compares every triangle corner of every kept attribute against the original and refuses to write if one differs.
