// Where does the (high-road) bot fall?  SEG=tiers node tools/fallscan.mjs [seed]
import { createWorld } from '../src/game/world.js';
import { createRunner, botWantsTap } from '../src/game/runner.js';
const seed = +(process.argv[2] || 1);
const world = createWorld(seed); if (process.env.SEG) world.forced = process.env.SEG;
let n = 0;
const run = createRunner(world, { onFall(r, p) { if (n++ > 2) return; const s = world.segAt(p.x);
  console.log('fall x', p.x.toFixed(1), 'y', p.y.toFixed(1), 'roofY', p.roofY.toFixed(1), 'onPad', p.onPad, 'seg', s && s.kind, s && `[${s.x0.toFixed(0)}-${s.x1.toFixed(0)}]`);
  console.log(' roofs', world.roofs.filter((q) => q.x1 > p.x - 30 && q.x0 < p.x + 20).map((q) => `${q.x0.toFixed(0)}-${q.x1.toFixed(0)}@${q.y.toFixed(1)}`).join(' '));
  console.log(' pads ', world.pads.filter((q) => q.x1 > p.x - 14 && q.x0 < p.x + 6).map((q) => `${q.x0.toFixed(0)}-${q.x1.toFixed(0)}@${q.y.toFixed(1)}${q.mv ? 'm' : ''}`).join(' ')); } });
for (let t = 0; t < 150; t += 1 / 60) run.frame(1 / 60, botWantsTap(run, world, true), true, false);
