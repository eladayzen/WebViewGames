// WHERE THE LEVELS ARE: the names come from the level definitions (core/breeds.js LEVELS), which also hold each level's roster, boss
// and room looks. Story, 30 Nov 2026: Donnie sends Raphael through the Technodrome's time-and-dimension machine; every level is one place
// the machine drops him, with five rooms to clear. Levels past the last defined one repeat the list with a numeral.
import { LEVELS } from './breeds.js';

const NUM = ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
export const levelMeta = (l) => {
  const d = LEVELS[(l - 1) % LEVELS.length];
  const lap = Math.floor((l - 1) / LEVELS.length);
  return { name: d.name.toUpperCase() + (lap ? ' ' + NUM[Math.min(lap, NUM.length - 1)] : ''), place: d.place };
};
