// THE BURN: A WEAPON LASTS A FEW ROOMS, THEN IT IS GONE.
//
// Company playtest, 2 Dec: a run "gets out of control because you have so many abilities ... you don't even need to move". Weapons
// (every temporary ability, the turtles included) only ever piled up, so by the fourth room the build played the game by itself.
//
// Now each weapon carries a number of ROOMS. Every room you clear burns one off every weapon you hold; at zero the weapon is gone, whole.
// Being handed the same weapon again adds a level AND fills it back up, so luck can keep a favourite alive but nothing is kept by default.
// One weapon arrives per room and each lasts BURN.rooms, so a build settles at about that many weapons instead of growing all level.
//
// Permanent skills never burn. The burn table lives on the RUN (run.burn), beside the build and not inside it, so a build stays a flat
// map of counts for the save file, the bank and everything else that reads it.
//
//   ?burn=0   no burn (the old rule: weapons last until you die)        ?burn=5   weapons last five rooms
import { ABILITIES } from './abilities.js';

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const q = QS.get('burn');
const n = Number(q);

export const BURN = {
  on: q === null ? true : n > 0,
  rooms: q !== null && n > 0 ? Math.round(n) : 3,
};

/** How many rooms a weapon lasts from the moment it is handed over. An ability can carry its own `burn`. */
export const lifeOf = (key) => ABILITIES[key]?.burn ?? BURN.rooms;

const burns = (key) => BURN.on && ABILITIES[key] && ABILITIES[key].kind === 'temp';

/** A weapon was just handed over (new, or another level of one already held): it is full again. */
export function kindle(burn, key) {
  if (burns(key)) burn[key] = lifeOf(key);
  return burn;
}

/** Make the table agree with the build: a held weapon with no entry (an old save) is full, an entry for nothing held is dropped. */
export function syncBurn(build, burn) {
  for (const k of Object.keys(burn)) if (!(build[k] > 0) || !burns(k)) delete burn[k];
  for (const k of Object.keys(ABILITIES)) if (burns(k) && build[k] > 0 && !(burn[k] > 0)) burn[k] = lifeOf(k);
  return burn;
}

/**
 * A room was cleared: every held weapon loses a room. Returns the keys that burned out, already removed from the build.
 * A weapon that only upgrades another one (STAR FLURRY needs NINJA STARS) goes with the one it needs.
 */
export function tickBurn(build, burn) {
  const out = [];
  if (!BURN.on) return out;
  syncBurn(build, burn);
  for (const k of Object.keys(burn)) {
    burn[k] -= 1;
    if (burn[k] <= 0) { build[k] = 0; delete burn[k]; out.push(k); }
  }
  for (const k of Object.keys(ABILITIES)) {
    const need = ABILITIES[k].requires;
    if (need && build[k] > 0 && !(build[need] > 0)) { build[k] = 0; delete burn[k]; out.push(k); }
  }
  return out;
}
