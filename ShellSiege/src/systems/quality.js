// AUTOMATIC QUALITY: THE GAME WATCHES ITS OWN FRAME RATE AND STEPS DOWN ONLY WHEN IT HAS TO.
//
// Self-contained on purpose (no imports, no game knowledge), so any game in this repo can copy this one file. The game supplies the
// LADDER -- what each step gives up -- and this module decides WHEN. Documentation for other games: /docs/ADAPTIVE_QUALITY.md at the
// repo root.
//
// Why measure and not detect: the GoBalance SDK does not tell a game what device it runs on, and guessing from the user agent or the
// GPU string is a list that is wrong on the first phone nobody tested. A slow frame is the one fact that is true on every device.
//
// The rules, each one there because the naive version gets it wrong:
//   - Only frames the game says are GAMEPLAY count (`sample(dt, true)`). Menus, the giveaway and pauses run light and would make a slow
//     phone look fast.
//   - The first `warmupS` of gameplay is ignored: shader compiles and texture uploads land there and are not the steady state.
//   - A frame longer than `maxDtS` is a hitch or a hidden tab, not a measurement, and is dropped.
//   - It steps down when the AVERAGE frame over `windowS` seconds is slower than `slowMs`, then waits `settleS` before judging again,
//     so one step has time to show its effect before the next is taken.
//   - It never steps back UP within a session. Up-and-down flapping is worse to look at than either level.
//   - The level reached is remembered on the device (localStorage, guarded), so the next launch starts there instead of re-learning it
//     through a few seconds of stutter. A new build version (`key`) forgets it.
//   - `?q=N` forces level N and turns the watching off (N = 0 is full quality). `?q=auto` ignores the remembered level for this launch.

export function createQuality({
  key = 'game.quality.v1',  // storage key; change it when the ladder changes meaning
  levels = 3,               // how many steps down exist (0 = full quality .. levels)
  apply = () => {},         // (level) => void: make the game look like `level`. Called once at start and on every step.
  slowMs = 22,              // an average frame slower than this (about 45 fps) is too slow
  windowS = 2.5,            // averaged over this much gameplay
  warmupS = 3,              // gameplay ignored at the start (compiles, uploads)
  settleS = 2,              // after a step, wait this long before judging again
  maxDtS = 0.25,            // longer frames are hitches, not measurements
} = {}) {
  const qs = typeof location === 'undefined' ? new URLSearchParams('') : new URLSearchParams(location.search);
  const forced = qs.get('q');
  const store = {
    get() { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } },
    set(v) { try { localStorage.setItem(key, String(v)); } catch { /* no storage: it re-learns next launch */ } },
  };

  let level = 0;
  let auto = true;
  if (forced !== null && forced !== 'auto' && Number.isFinite(Number(forced))) { level = clamp(Number(forced)); auto = false; }
  else if (forced !== 'auto') level = clamp(store.get());

  let wait = warmupS, acc = 0, n = 0;
  // frames per second of the last second of ALL frames (for the readout), and the last measured average
  let fpsT = 0, fpsN = 0, fps = 0, lastAvgMs = 0;

  function clamp(v) { return Math.max(0, Math.min(levels, Math.round(v))); }

  function step() {
    if (level >= levels) return;
    level += 1;
    store.set(level);
    apply(level);
    wait = settleS; acc = 0; n = 0;
  }

  /** Every frame. `dt` in seconds; `gameplay` true only while the real game is running (not a menu, a pause or an overlay). */
  function sample(dt, gameplay) {
    if (!(dt > 0)) return;
    fpsT += dt; fpsN++;
    if (fpsT >= 1) { fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
    if (!auto || !gameplay || dt > maxDtS) return;
    if (wait > 0) { wait -= dt; return; }
    acc += dt; n++;
    if (acc >= windowS) {
      lastAvgMs = (acc / n) * 1000;
      if (lastAvgMs > slowMs) step();
      else { acc = 0; n = 0; }
    }
  }

  apply(level);
  return {
    sample,
    get level() { return level; },
    get auto() { return auto; },
    get fps() { return fps; },
    get avgMs() { return lastAvgMs; },
    /** Back to full quality and forget the remembered level (a settings "reset", or a test). */
    reset() { level = 0; store.set(0); apply(0); wait = warmupS; acc = 0; n = 0; },
  };
}
