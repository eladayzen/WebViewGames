// WHAT WALKS AT YOU, AND IN WHAT ORDER.
//
// The prototype had one enemy and a flat spawn rate: minute five played
// exactly like minute zero. That answers "can you read a threat" once and
// then says nothing, because a loop with no shape has nothing to learn.
//
// This file is the shape. Five breeds off ONE skeleton and ONE 22-bone
// retarget (tools/make-rival.mjs), and a timeline that introduces them one at
// a time while the pressure climbs.
//
// EVERY BREED IS ARMOURED, AND NOT ONE HAS AN ORGANIC FACE.
//
// That is a licensing decision before it is an art one. The pack's other
// fifteen characters are orcs, trolls, a pig butcher, a tentacled mutant,
// demons and a Medusa, and Elad's read is that Paramount is unlikely to
// approve a TMNT title whose enemies are fantasy monsters. The constructs
// avoid that -- and they do better than avoid it: THE FOOT CLAN ARE ROBOTS
// in the 2012 series. A wave of faceless machines reads as the Foot. A wave
// of orcs reads as a different game wearing a TMNT skin.
//
// EACH BREED HAS ITS OWN JOB, so a player can name what just arrived and knows
// what to do about it. Elad, 22 Nov: "Slayer is currently the relatively fast
// simple soldier" and the rest should be different. The behaviours live in
// core/behaviors.js; the numbers that tune them are the `job` on each breed below.
//
//   slayer     GRUNT    chases and swings. The baseline everything is read against.
//   evilgod    THROWER  low health; keeps its distance and throws a slow orb.
//                       Sidestep the orb, hide behind a pillar, or rush it.
//   mechgolem  CHARGER  locks a lane on the floor, then rushes down it. Lean
//                       sideways. Crashing into a pillar stuns it.
//   elemgolem  SLAMMER  stops near you; a ring fills on the floor, then the ground
//                       is struck. Walk out of the circle.
//   fortgolem  WARDEN   slowest and biggest; calls Slayers (twice, no more).
//                       Kill it first.
//
// SIZES (Elad, 22 Nov): Slayer -15%, Evil God +15%, Mechanical Golem +20%, and
// the Elemental and Fort Golems first +80% and then, after he saw them in play,
// CUT BACK TO +50% and slowed by about a quarter ("decrease the size of the
// giants, slow them down"). At +80% they stood 3.3 times Raphael's height at this
// camera pitch and hid half the room. They are also the two breeds marked
// `seeThrough`: a giant fades to 70% while it is standing between the camera and
// something the player needs to see (render/seethrough.js). Drawn height, hitbox radius and reach all
// move together (test/breeds.test.mjs pins that), or a giant would have a small
// hitbox and a small one a giant's.
//
// THE NUMBERS ARE FIRST GUESSES. The old table of kill-time-versus-walk-in
// margins is gone with the thing it measured: that arithmetic assumed every
// enemy simply walked up and swung. What a job costs the player is a matter of
// how readable its warning is and how fast he can lean, and only a board can say.
//
//   ?room=3        start in the third room, to look at it without clearing two
//   ?level=2       start on a later level (more enemies, and a bit tougher)
//   ?pool=curve    use the designed introduction order instead of everyone
//   ?breed=fortgolem   force every spawn to one breed

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const num = (k, d) => {
  const v = Number(QS.get(k));
  return Number.isFinite(v) && QS.get(k) !== null ? v : d;
};

export const BREEDS = {
  slayer: {
    label: 'Slayer', glb: 'models/rivals/Character_Slayer_01.glb', tex: 'tex/rivals.webp',
    mass: 1, hp: 75, speed: 165, damage: 13, push: 70, radius: 39, reach: 107,
    height: 1.87, windupS: 0.26, recoverS: 0.52, cost: 1,   // quick to start: the swing begins fast
    behavior: 'melee',
  },
  evilgod: {
    label: 'Evil God', glb: 'models/rivals/Character_EvilGod_01.glb', tex: 'tex/rivals.webp',
    mass: 0.8, hp: 30, speed: 230, damage: 9, push: 60, radius: 44, reach: 133,
    height: 2.36, windupS: 0.32, recoverS: 0.45, cost: 1,
    behavior: 'thrower',
    job: { keepMin: 380, keepMax: 520, throwEvery: 2.0, windupS: 0.50, shotSpeed: 360, shotRadius: 17, shotDamage: 9, shotLifeS: 2.8, push: 45,
      // THE THROW IS SYNCED TO THE CLIP. The attack clip's right hand is overhead at 17-20% of
      // its length and passes forward through the release at ~28% (measured by sampling
      // Hand_R, see render/foes.js). `release` is that fraction: the windup ends exactly on it,
      // so the orb leaves the hand on the frame the arm comes through. `muzzle` is where the
      // hand is then: 0.88 units ahead of the body, 1.3 up (the orb falls to flight height).
      release: 0.28, muzzle: { fwd: 88, h: 1.3 } },
  },
  mechgolem: {
    label: 'Mechanical Golem', glb: 'models/rivals/Character_MechanicalGolem_01.glb', tex: 'tex/rivals.webp',
    mass: 3, hp: 105, speed: 145, damage: 17, push: 140, radius: 65, reach: 168,
    height: 3.06, windupS: 0.50, recoverS: 0.62, cost: 2,
    behavior: 'charger',
    job: { chargeMin: 260, chargeMax: 650, dist: 780, speed: 1150, every: 3.0, windupS: 0.30, stunS: 1.6, hitDamage: 17, push: 340,
      // the quick second strike when you are still close after a charge
      quickS: 0.12, comboRange: 330, comboDist: 340, comboS: 2.2 },
  },
  elemgolem: {
    label: 'Elemental Golem', glb: 'models/rivals/Character_ElementalGolem_01.glb', tex: 'tex/rivals.webp',
    mass: 5, hp: 169, speed: 95, damage: 22, push: 160, radius: 87, reach: 219,
    height: 4.05, windupS: 0.55, recoverS: 0.66, cost: 3,
    seeThrough: true,
    behavior: 'slammer',
    job: { trigger: 300, radius: 320, every: 2.0, windupS: 0.90, damage: 22, push: 260 },
  },
  fortgolem: {
    label: 'Fort Golem', glb: 'models/rivals/Character_FortGolem_01.glb', tex: 'tex/rivals.webp',
    mass: 8, hp: 234, speed: 80, damage: 28, push: 210, radius: 96, reach: 233,
    height: 4.43, windupS: 0.62, recoverS: 0.72, cost: 4,
    seeThrough: true,
    behavior: 'summoner',
    job: { first: 2, every: 7, max: 2, count: 2, breed: 'slayer', windupS: 0.80 },
  },
};

/**
 * THE BREED EVERYTHING FALLS BACK TO, by key rather than by name written into
 * four other files. The roster has already been replaced once -- the whole
 * cast changed from fantasy monsters to constructs -- and the last time, the
 * fallback was the literal string 'skeleton' in core/foes.js and
 * render/foes.js, which would have silently become undefined.
 */
export const DEFAULT_BREED = 'slayer';

/**
 * WHAT A BREED COSTS TO SPAWN. It is the same number that used to be the XP a
 * kill paid, and it is the right unit for the job: an ork was worth three
 * skeletons because it took about four times as long to put down, which is
 * exactly what a room's budget has to account for. A room is a sum of these,
 * not a count of bodies.
 */
export const costOf = (key) => (BREEDS[key] || BREEDS[DEFAULT_BREED]).cost;

/**
 * THE SHAPE OF A LEVEL. Each level is a bundle of rooms in one place, ending
 * in a boss. `pools[i]` is who may appear in room i, and a new breed ENTERS
 * ALONGSIDE the old ones for two rooms before the weakest drop out -- swapping
 * the roster wholesale reads as the game changing the subject, overlapping
 * reads as something arriving.
 *
 * `boss` is a STAND-IN: the biggest breed, guaranteed in the last room. A real
 * boss -- its own model, its own attacks -- is phase 4.
 */
export const LEVELS = [
  // FIVE LEVELS, ONE PLACE EACH (30 Nov 2026, from Elad's flow: Donnie sends Raphael through the Technodrome's time-and-dimension machine).
  // A level is a place the machine drops him, with five rooms. Each has its own `name`/`place` (shown by the UI via core/story.js), its own
  // roster ladder (`pools`, one entry per room), its own `boss` stand-in and its own `looks` (which floor and which layout each room uses,
  // read by core/looks.js). The Technodrome levels (1, 4, 5) use the two Technodrome paintings in their grades; levels 2 and 3 use the
  // older paintings at night, until they get paintings of their own. Past the fifth level the list repeats
  // and the enemies keep growing (levelMul). Names after the first two are placeholders.
  {
    name: 'Technodrome Break-in', place: 'TECHNODROME', rooms: 5,
    // 3 Dec, Elad: the THROWER "really changes stuff", so it is in from room 2 and in almost every room after. Room 1 is Slayers only
    // and short (rooms.js ROOM.early). The charger comes a room later, so the two new things do not arrive together.
    pools: [['slayer'], ['slayer', 'evilgod'], ['slayer', 'evilgod', 'mechgolem'], ['slayer', 'evilgod', 'mechgolem'], ['mechgolem', 'slayer', 'evilgod']],
    boss: 'mechgolem',
    looks: [{ theme: 'tech', layout: 'open' }, { theme: 'chrono', layout: 'pillars' }, { theme: 'alert', layout: 'barricade' }, { theme: 'rift', layout: 'ruins' }, { theme: 'core', layout: 'cross' }],
  },
  {
    name: 'Feudal Japan', place: 'FEUDAL JAPAN, 1520', rooms: 5,
    pools: [['slayer', 'evilgod'], ['slayer', 'evilgod'], ['evilgod', 'elemgolem'], ['slayer', 'evilgod', 'elemgolem'], ['evilgod', 'elemgolem']],
    boss: 'elemgolem',
    looks: [{ theme: 'warm', layout: 'open' }, { theme: 'dusk', layout: 'ruins' }, { theme: 'roof', layout: 'pillars' }, { theme: 'sewer', layout: 'barricade' }, { theme: 'ember', layout: 'cross' }],
  },
  {
    name: 'The Lost Age', place: 'PLACEHOLDER', rooms: 5,
    pools: [['slayer', 'evilgod'], ['evilgod', 'mechgolem'], ['slayer', 'evilgod', 'mechgolem'], ['evilgod', 'mechgolem', 'elemgolem'], ['evilgod', 'mechgolem', 'elemgolem']],
    boss: 'fortgolem',
    looks: [{ theme: 'sewer', layout: 'open' }, { theme: 'roof', layout: 'ruins' }, { theme: 'warm', layout: 'pillars' }, { theme: 'dusk', layout: 'barricade' }, { theme: 'ember', layout: 'cross' }],
  },
  {
    name: 'Neon Future', place: 'PLACEHOLDER', rooms: 5,
    pools: [['slayer', 'evilgod', 'mechgolem'], ['evilgod', 'mechgolem', 'elemgolem'], ['slayer', 'evilgod', 'mechgolem', 'elemgolem'], ['evilgod', 'mechgolem', 'elemgolem'], ['evilgod', 'mechgolem', 'elemgolem', 'fortgolem']],
    boss: 'fortgolem',
    looks: [{ theme: 'roof', layout: 'open' }, { theme: 'rift', layout: 'pillars' }, { theme: 'tech', layout: 'barricade' }, { theme: 'alert', layout: 'ruins' }, { theme: 'chrono', layout: 'cross' }],
  },
  {
    name: 'The Core', place: 'PLACEHOLDER', rooms: 5,
    pools: [['slayer', 'evilgod', 'mechgolem'], ['evilgod', 'mechgolem', 'elemgolem'], ['evilgod', 'mechgolem', 'elemgolem', 'fortgolem'], ['evilgod', 'elemgolem', 'fortgolem'], ['evilgod', 'mechgolem', 'elemgolem', 'fortgolem']],
    boss: 'fortgolem',
    looks: [{ theme: 'chrono', layout: 'open' }, { theme: 'alert', layout: 'barricade' }, { theme: 'rift', layout: 'ruins' }, { theme: 'tech', layout: 'pillars' }, { theme: 'core', layout: 'cross' }],
  },
];

/**
 * SHOW EVERYTHING, FOR NOW. Elad, 22 Nov: "i want to see maximum enemies in
 * the prototype ... it's temporary so i can see everything we've got". So the
 * designed order above is IGNORED unless `?pool=curve` asks for it, and every
 * room draws from all five breeds.
 *
 * It is a constant with a name and not a deleted table because the designed
 * order is the real game and this is the stage in which it gets judged. Flip
 * the default here when the curve is wanted back.
 */
/** How many rooms along the roster each new level starts. */
export const POOL_SHIFT_PER_LEVEL = 1;

export const SHOW_EVERYTHING = QS.get('pool') === 'all';

/** Who may spawn in a room. `everything` is a parameter so a test can ask for the designed one. */
export function poolFor(levelIdx, roomIdx, everything = SHOW_EVERYTHING) {
  if (everything) return Object.keys(BREEDS);
  const def = LEVELS[levelIdx % LEVELS.length];
  // EACH LEVEL STARTS FURTHER ALONG THE INTRODUCTION: level 2's first room already holds
  // what level 1's third did, so the roster keeps growing instead of resetting to Slayers.
  const at = roomIdx + levelIdx * POOL_SHIFT_PER_LEVEL;
  return def.pools[Math.min(at, def.pools.length - 1)];
}

/** Rooms in a level -- one per entry in the pool list. */
export const roomsIn = (levelIdx) => { const d = LEVELS[levelIdx % LEVELS.length]; return d.rooms ?? d.pools.length; };

/** Every breed the build has to load -- the union of every level and room. */
export function usedBreeds() {
  const forced = QS.get('breed');
  if (forced && BREEDS[forced]) return [forced];
  if (SHOW_EVERYTHING) return Object.keys(BREEDS);
  return [...new Set(LEVELS.flatMap((l) => [...l.pools.flat(), l.boss]))];
}

/** `?room=N` (1-based) and `?level=N`: where a run begins, for looking at one thing. */
export const START = {
  level: Math.max(1, Math.round(num('level', 1))),
  room: Math.max(0, Math.round(num('room', 1)) - 1),
};
