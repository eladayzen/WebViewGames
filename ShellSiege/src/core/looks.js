// WHAT EACH ROOM LOOKS LIKE AND HOW IT PLAYS: a theme (the floor and the mood)
// and a layout (what you cannot walk through).
//
// Elad, 22 Nov: "every time I finish and start a new one it feels underwhelming
// ... always the same". The enemies change from room to room, but the PLACE did
// not, and the place is most of the screen.
//
// A THEME IS THE FLOOR PAINTING PLUS A GRADE. The plaza floor is one painted
// image with its medallion baked in, so a room cannot have a tiled variant of
// it; it has a different painting. Two paintings exist. Tinting the floor's
// material multiplies it, which is free in memory and enough to make the same
// stone read as dusk, ember or moss. Real new paintings slot into this table
// later without touching anything else.
//
// A LAYOUT IS A SET OF OBSTACLES (core/obstacles.js), authored RELATIVE TO THE
// CENTRE so the same shapes survive a change of arena size. Every one leaves the
// centre clear -- that is where you start -- and leaves gaps wide enough for the
// BIGGEST enemy, because a layout a giant cannot cross is a room it cannot
// reach you in. test/looks.test.mjs proves that with a flood fill rather than
// asking anyone to trust the numbers.
//
//   ?theme=dusk  ?layout=pillars   force one, to look at it without clearing rooms
import { ARENA } from './world.js';
import { LEVELS } from './breeds.js';

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);

/**
 * `floor` names a painting in render/floors.js. `tint` multiplies it. `fog` is
 * also the background colour, so it sets the value of every pixel the floor
 * does not cover. `props` colours the colonnade, the kerb and the obstacles.
 * `ring` is the live glow on the painted rune ring, or null for a floor that
 * has none.
 */
// THE NIGHT GRADE (Direction 2 look pass, 2 Dec). The UI is ink navy with a cyan and a magenta edge, so the rooms are too: the fog and
// the surround are near-black blue, the walls are dark steel, and each room has an `accent` (the light strips on its walls, the glow at
// their feet, the motes in the air) and a second, rarer `accent2`. The floor is now drawn UNLIT, so `tint` is the whole grade of the
// painting: the two Technodrome paintings were made dark and are used as they are, the four older daylight paintings are pulled down to
// night by their tint.
export const THEMES = {
  // the Technodrome: two new paintings (deck, chrono), each also used in a second grade
  tech:   { label: 'Technodrome deck',   floor: 'deck',   tint: 0xa6b4dc, fog: 0x070b18, apron: 0x39425c, props: 0x2a3350, accent: 0x35e0ff, accent2: 0xe800a6, ring: { color: 0x35e0ff } },
  chrono: { label: 'Chrono chamber',     floor: 'chrono', tint: 0xb0b8e6, fog: 0x080a1c, apron: 0x3a3f66, props: 0x2c3157, accent: 0x35e0ff, accent2: 0xe800a6, ring: { color: 0x7ff0ff } },
  alert:  { label: 'Deck on alert',      floor: 'deck',   tint: 0xffb9c4, fog: 0x14060f, apron: 0x4a3040, props: 0x3a2638, accent: 0xff3a6a, accent2: 0xffd400, ring: { color: 0xff3a6a } },
  rift:   { label: 'Rift chamber',       floor: 'chrono', tint: 0xe2b8ff, fog: 0x0f071c, apron: 0x45305e, props: 0x33264f, accent: 0xe800a6, accent2: 0x35e0ff, ring: { color: 0xff7ad9 } },
  core:   { label: 'The core',           floor: 'chrono', tint: 0xffd9a8, fog: 0x120a0a, apron: 0x54402e, props: 0x3a2c28, accent: 0xffd400, accent2: 0xff3a6a, ring: { color: 0xffd400 } },
  // the older paintings, at night
  warm:  { label: 'Plaza at night',  floor: 'warm',  tint: 0x6c78bc, fog: 0x0a0d1e, apron: 0x2c3050, props: 0x343a5c, accent: 0xffb14a, accent2: 0x35e0ff, ring: { color: 0x3ce6a0 } },
  dusk:  { label: 'Plaza at dusk',   floor: 'warm',  tint: 0x9a6fb8, fog: 0x130a1e, apron: 0x3a2850, props: 0x40305c, accent: 0xe800a6, accent2: 0xffb14a, ring: { color: 0xff7ad9 } },
  ember: { label: 'Plaza in embers', floor: 'warm',  tint: 0xb07a78, fog: 0x160a0a, apron: 0x4a2c2a, props: 0x4a3030, accent: 0xff5a2a, accent2: 0xffd400, ring: { color: 0xff7a3a } },
  sewer: { label: 'Sewer',           floor: 'sewer', tint: 0x4d7286, fog: 0x06120f, apron: 0x24403c, props: 0x2a4444, accent: 0x3ce6a0, accent2: 0x35e0ff, ring: null },
  roof:  { label: 'Rooftop',         floor: 'roof',  tint: 0x5f6fb0, fog: 0x0a1026, apron: 0x2a3458, props: 0x333d60, accent: 0xe800a6, accent2: 0x35e0ff, ring: null },
  // KEPT FOR LATER AND IN NO ROOM'S ROTATION. Its painted steps are the thing
  // Elad rejected ("we should not do anything with height depth"); it is here
  // only so ?theme=stone can still show it.
  stone: { label: 'Grey dais (not used)', floor: 'stone', tint: 0x8088b8, fog: 0x0a0d1e, apron: 0x2c3050, props: 0x343a5c, accent: 0x3ce6a0, accent2: 0x35e0ff, ring: { color: 0x3ce6a0 } },
};

// Offsets from the arena centre, in sim pixels. Player radius is 42 and the
// biggest enemy 115, so every gap is at least 300 wide.
const PILLAR = (x, y, r = 70) => ({ kind: 'circle', x, y, r, tall: true });
const WALL = (x, y, hw, hh) => ({ kind: 'rect', x, y, hw, hh, tall: true });

export const LAYOUTS = {
  open: { label: 'Open floor', shapes: [] },
  pillars: {
    label: 'Pillars',
    shapes: [
      PILLAR(-640, -640, 72), PILLAR(640, -640, 72), PILLAR(-640, 640, 72), PILLAR(640, 640, 72),
      PILLAR(0, -1050, 62), PILLAR(0, 1050, 62), PILLAR(-1050, 0, 62), PILLAR(1050, 0, 62),
    ],
  },
  barricade: {
    label: 'Barricades',
    shapes: [WALL(0, -560, 760, 46), WALL(0, 560, 760, 46)],
  },
  // BROKEN WALLS, not rubble (Elad: the loose stones "dont look good"): short wall stubs scattered
  // about, leaving every gap wide enough for the biggest enemy.
  ruins: {
    label: 'Ruins',
    shapes: [
      WALL(-900, -300, 40, 150), WALL(980, 260, 40, 150), WALL(-560, 760, 150, 40),
      WALL(420, -880, 150, 40), WALL(740, 760, 120, 40), WALL(-1000, -980, 120, 40),
    ],
  },
  cross: {
    label: 'The cross',
    shapes: [WALL(-860, 0, 330, 44), WALL(860, 0, 330, 44), WALL(0, -860, 44, 330), WALL(0, 860, 44, 330)],
  },
};

/** The obstacles of a layout, in absolute arena coordinates. */
export function layoutObstacles(key) {
  const l = LAYOUTS[key] || LAYOUTS.open;
  const cx = ARENA.width / 2, cy = ARENA.height / 2;
  return l.shapes.map((s) => ({ ...s, x: s.x + cx, y: s.y + cy }));
}

// Five distinct looks, so within any five rooms no two are alike. On level one
// the LAST room is the cross on the tech floor: the most closed-in, for the boss.
// Four paintings serve five rooms: the plaza is used twice, once graded to dusk.
// NOTHING HERE MAY USE THE GREY DAIS (see the note on THEMES.stone).
const SEQUENCE = [
  { theme: 'tech',   layout: 'open' },
  { theme: 'chrono', layout: 'pillars' },
  { theme: 'alert',  layout: 'ruins' },
  { theme: 'rift',   layout: 'barricade' },
  { theme: 'core',   layout: 'cross' },
];

/**
 * Every floor painting the build has to load: those the rooms use, plus the one
 * a `?theme=` override asks for. Loading only these keeps the grey dais -- which
 * no room uses -- out of memory.
 */
export function usedFloors() {
  const keys = new Set([...SEQUENCE, ...LEVELS.flatMap((l) => l.looks || [])].map((s) => THEMES[s.theme].floor));
  const forced = THEMES[QS.get('theme')];
  if (forced) keys.add(forced.floor);
  return [...keys];
}

/**
 * The look of room `roomIdx` (0-based) on `level` (1-based).
 *
 * LATER LEVELS START PARTWAY ROUND, two steps on, so level two does not open
 * on the same plaza level one did. Consecutive rooms are always different
 * because the sequence is five distinct entries.
 */
export function lookFor(level, roomIdx) {
  // THE LEVEL SAYS WHAT ITS ROOMS LOOK LIKE (core/breeds.js LEVELS[].looks); past the last defined level the list repeats.
  const def = LEVELS[(level - 1) % LEVELS.length];
  const looks = def.looks || SEQUENCE;
  const base = looks[roomIdx % looks.length];
  const theme = THEMES[QS.get('theme')] ? QS.get('theme') : base.theme;
  const layout = LAYOUTS[QS.get('layout')] ? QS.get('layout') : base.layout;
  return { theme, layout };
}
