// THE STREET.
//
// What this replaces is a Graphics grid: lines every 240px plus a red
// rectangle for the world edge. That grid was never art, it was a coordinate
// readout -- it existed so that movement could be seen at all before there
// was anything to see. It also made the game unreadable in the one way that
// mattered: the Foot are drawn in near-black, and on a near-black field they
// were only visible by their red sashes.
//
// So the floor is now real illustrated art, per the house rule that
// environment surfaces are drawn, never generated procedurally in canvas --
// the Astro_Tunnel and TmntSewerSlide floors are the anti-pattern. One
// hand-inked asphalt tile, made to wrap by offsetting it half a tile and
// healing the seam (tools note: scripts/seamless.py), tiled across the whole
// 7680x4320 world by a single TilingSprite rather than by thousands of
// quads.
//
// On top of it go scattered decals -- manholes, lane paint, puddles, litter.
// They are not decoration. A uniform texture gives the eye nothing to track,
// so a player crossing it cannot tell how fast they are moving or whether
// they have been here before; the decals are the landmarks that make the
// world navigable. They are placed from a SEEDED generator so the same world
// comes back every run, which is what makes a bug in it reproducible.

import { Assets, Sprite, TilingSprite, Container, Texture } from 'pixi.js';
import { WORLD } from '../core/world.js';

const SRC = {
  road:    new URL('../../assets/road_tile.webp',    import.meta.url).href,
  manhole: new URL('../../assets/decal_manhole.webp', import.meta.url).href,
  paint:   new URL('../../assets/decal_paint.webp',   import.meta.url).href,
  puddle:  new URL('../../assets/decal_puddle.webp',  import.meta.url).href,
  litter:  new URL('../../assets/decal_litter.webp',  import.meta.url).href,
  water:   new URL('../../assets/arena_water.webp',   import.meta.url).href,
  kerb:    new URL('../../assets/arena_kerb.webp',    import.meta.url).href,
  plaza:   new URL('../../assets/floor_plaza.webp',   import.meta.url).href,
  wet:     new URL('../../assets/floor_wet.webp',     import.meta.url).href,
};

/** World px covered by one tile. Smaller repeats more; larger blurs. */
const TILE_PX = 560;

/**
 * One decal per cell of this size, jittered inside it.
 *
 * Poisson-ish by construction and far cheaper: a cell grid cannot clump, and
 * clumping is the only thing that would read as a mistake. 7680x4320 at 640
 * gives ~81 decals, which is enough to always have one in view and few enough
 * that they stay incidental.
 */
const CELL_PX = 640;

/**
 * FLOOR ZONES. One asphalt tile over 7680x4320 reads as a single place, so a
 * seeded handful of soft-edged patches of other floors (cracked plaza paving,
 * wet algae concrete) are laid over it. They are landmarks, like the decals:
 * the player can tell where they are by what they are standing on.
 */
export const ZONE_KINDS = ['plaza', 'wet'];

/** Pure placement, separate from the sprites so it can be tested. */
export function zonePlan(seed = 20261101) {
  const rand = rng(seed ^ 0x5bd1e995);
  const out = [];
  const COUNT = 16;
  for (let i = 0; i < COUNT; i++) {
    const w = 1100 + rand() * 1100;
    out.push({
      key: ZONE_KINDS[i % ZONE_KINDS.length],
      x: 300 + rand() * (WORLD.width - 600),
      y: 300 + rand() * (WORLD.height - 600),
      w,
      h: w * (0.55 + rand() * 0.45),
      rotation: rand() * Math.PI,
    });
  }
  return out;
}

/**
 * Bake one patch into a plain texture with its soft edge already in the alpha.
 *
 * THE FIRST VERSION MASKED A TILINGSPRITE WITH A SOFT SPRITE, per patch. That
 * looked right and cost about half the frame rate: every masked object is its
 * own off-screen render pass, and sixteen of them were being redrawn every
 * frame under a camera that never stops moving. A baked texture is one cheap
 * quad. Half resolution is enough -- the floor is held back and the edge is a
 * soft falloff anyway.
 */
const BAKE = 0.5;
function bakeZone(z) {
  const src = tex[z.key].source.resource;
  const w = Math.round(z.w * BAKE), h = Math.round(z.h * BAKE);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const pat = g.createPattern(src, 'repeat');
  pat.setTransform(new DOMMatrix().scale((TILE_PX * BAKE) / src.width));
  g.fillStyle = pat;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.translate(w / 2, h / 2);
  g.scale(w / 2, h / 2);
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  r.addColorStop(0, 'rgba(0,0,0,1)');
  r.addColorStop(0.55, 'rgba(0,0,0,0.95)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(-1, -1, 2, 2);
  return Texture.from(c);
}

/** Relative frequency. Litter is common, a manhole is an event. */
export const DECAL_KINDS = ['litter', 'paint', 'puddle', 'manhole'];

const MIX = [
  ['litter', 4],
  ['paint', 3],
  ['puddle', 2],
  ['manhole', 1],
];

const tex = {};

export async function loadGround() {
  const keys = Object.keys(SRC);
  const loaded = await Promise.all(keys.map((k) => Assets.load(SRC[k])));
  keys.forEach((k, i) => { tex[k] = loaded[i]; });
}

/**
 * A small deterministic generator (mulberry32).
 *
 * Math.random would re-scatter the street on every run, so a decal sitting
 * exactly where a player keeps dying could never be looked at twice. Seeded
 * means the world is a fixed place.
 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand) {
  const total = MIX.reduce((s, [, wgt]) => s + wgt, 0);
  let r = rand() * total;
  for (const [key, wgt] of MIX) {
    r -= wgt;
    if (r <= 0) return key;
  }
  return MIX[0][0];
}

/**
 * Where every decal goes, as plain data.
 *
 * SEPARATE FROM THE SPRITES ON PURPOSE. The claim this module makes is that
 * the street is the same street every run; a claim like that is worth a test,
 * and a test cannot be written against a tree of display objects. So the
 * placement is a pure function of the seed and the sprites are built from
 * what it returns.
 *
 * @param {number} seed same seed, same street.
 * @returns {Array<{key:string,x:number,y:number,rotation:number,scale:number,alpha:number}>}
 */
export function decalPlan(seed = 20261101) {
  const rand = rng(seed);
  const plan = [];
  for (let cy = 0; cy < Math.ceil(WORLD.height / CELL_PX); cy++) {
    for (let cx = 0; cx < Math.ceil(WORLD.width / CELL_PX); cx++) {
      const d = {
        key: pick(rand),
        // Jittered inside its own cell, which is what keeps them apart: a
        // cell grid cannot clump, and clumping is the only arrangement that
        // would read as a mistake.
        x: (cx + 0.12 + rand() * 0.76) * CELL_PX,
        y: (cy + 0.12 + rand() * 0.76) * CELL_PX,
        // Decals are the one thing here that IS seen from directly above, so
        // unlike the characters they may be rotated freely -- and must be, or
        // the lane paint all points the same way and the grid becomes visible.
        rotation: rand() * Math.PI * 2,
        scale: 0.75 + rand() * 0.6,
        // Held well back. A decal that competes with an enemy for attention
        // is worse than no decal: the horde has to stay the most legible
        // thing on the screen at all times.
        alpha: 0.3 + rand() * 0.22,
      };
      // THE GRID OVERRUNS THE WORLD. 4320 / 640 is 6.75, so the last row of
      // cells sits partly past the bottom edge, and a decal landing there is
      // drawn outside the kerb -- on ground the player can see but can never
      // reach. Drop those. Every random is still drawn first, so skipping
      // one does not shift the street.
      if (d.x <= WORLD.width && d.y <= WORLD.height) plan.push(d);
    }
  }
  return plan;
}

/**
 * Build the floor. Returns a container to drop in at the bottom of the world.
 *
 * @param {number} seed same seed, same street.
 */
export function createGround(seed = 20261101) {
  const root = new Container();

  const road = new TilingSprite({
    texture: tex.road,
    width: WORLD.width,
    height: WORLD.height,
  });
  road.tileScale.set(TILE_PX / tex.road.width);
  root.addChild(road);

  const zones = new Container();
  for (const z of zonePlan(seed)) {
    const sp = new Sprite(bakeZone(z));
    sp.anchor.set(0.5);
    sp.scale.set(1 / BAKE);
    sp.position.set(z.x, z.y);
    sp.rotation = z.rotation;
    zones.addChild(sp);
  }
  root.addChild(zones);

  const decals = new Container();
  for (const d of decalPlan(seed)) {
    const s = new Sprite(tex[d.key]);
    s.anchor.set(0.5);
    s.x = d.x;
    s.y = d.y;
    s.rotation = d.rotation;
    s.scale.set(d.scale);
    s.alpha = d.alpha;
    decals.addChild(s);
  }
  root.addChild(decals);

  // THE EDGE OF THE WORLD, which the player can walk into and must be able to
  // see coming. A concrete kerb with a hazard-striped face, and beyond it the
  // sewer canal, so the arena ends on something that looks like an edge
  // instead of a flat black void. The kerb is one strip, rotated onto each of
  // the four sides with the lip against the road and the water outside.
  // Illustrated art, not a drawn rectangle: see the look-pass brief.
  const MARGIN = 2400;                 // more than any screen can see past the kerb
  const water = new TilingSprite({
    texture: tex.water,
    width: WORLD.width + MARGIN * 2,
    height: WORLD.height + MARGIN * 2,
  });
  water.tileScale.set(1.1);
  water.position.set(-MARGIN, -MARGIN);
  root.addChildAt(water, 0);           // under the road

  const KS = 0.7;                      // kerb texture scale
  const KH = tex.kerb.height * KS;     // how far the kerb reaches outward
  const kerb = (len, x, y, rot) => {
    const t = new TilingSprite({ texture: tex.kerb, width: len, height: tex.kerb.height });
    t.tileScale.set(KS);
    t.height = KH;
    t.position.set(x, y);
    t.rotation = rot;
    root.addChild(t);
  };
  const L = WORLD.width + KH * 2;
  const Lv = WORLD.height + KH * 2;
  kerb(L, -KH, WORLD.height, 0);                       // bottom
  kerb(L, WORLD.width + KH, 0, Math.PI);               // top
  kerb(Lv, 0, -KH, Math.PI / 2);                       // left
  kerb(Lv, WORLD.width, WORLD.height + KH, -Math.PI / 2); // right

  // Free life: the canal drifts, slowly, so the edge is never a still picture.
  let clock = 0;
  root.tickGround = (dt) => {
    clock += dt;
    water.tilePosition.set(clock * 14, Math.sin(clock * 0.35) * 18);
  };

  return root;
}
