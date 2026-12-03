// The animation clips the game actually plays.  The files in public/models keep every clip (for later use); the build ships only these
// (vite.config.js prunes dist/models/*.json), so a clip used in code MUST be listed here or it is missing in the app.
// attack clips (attacks.json, numbered 1..10) with the cut points tuned in Sewer Shred
export const ATTACKS = { 1: { start: 0.4, speed: 1.3 }, 5: { start: 0.15, speed: 1.5 }, 8: { start: 0, speed: 1.4 } };
export const THROW = { clip: 7, start: 0.45, release: 0.8, end: 1.35, speed: 1.8, fadeIn: 0.07, fadeOut: 0.12, weight: 12 };
export const RUN_CLIPS = { run: 'run', idle: 'idle2', air: 'jump_loop', roll: 'roll' };     // clips_run.json
export const RIDE_CLIP = 'ride';                                                             // clips.json
export const CLIPS_USED = {
  'clips_run.json': Object.values(RUN_CLIPS),
  'clips.json': [RIDE_CLIP],
  // attacks.json is an ARRAY read as list[n - 1]: unused entries become null and the length stays 10.  Never compact it -- every index would
  // shift and melee would silently play the wrong clip, with no error.
  'attacks.json': [...new Set([...Object.keys(ATTACKS).map((n) => n - 1), THROW.clip - 1])],
};
