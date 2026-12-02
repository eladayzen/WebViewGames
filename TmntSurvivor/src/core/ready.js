// THE RUN WAITS FOR A CENTRED LEAN BEFORE IT STARTS.
//
// Added 2 Dec for PHONE-ALONE play. With no board, the app feeds the phone's
// own tilt into the game, and its neutral is the phone lying FLAT, screen up.
// Held upright in the hand the forward/back axis reads a permanent full lean,
// and because this game uses both axes for free movement, the player would
// walk up the screen from the first frame and never stop.
//
// This is not a phone detector -- the SDK cannot say what is driving the game
// and nothing here guesses. It is a rule that is right for every input: a
// run starts from rest. On a board that is a rider standing in the middle
// (they already are -- it passes in a third of a second); on the keyboard it
// is no keys held; on a phone it is the phone lying flat. Only when the input
// is NOT at rest for a moment does the hint appear, and it names both fixes.

export const READY = {
  // How close to centre counts as "at rest", on the deadzoned -1..1 input.
  band: 0.3,
  // How long it must stay there. Short: a centred rider should barely notice.
  holdS: 0.35,
  // Nothing is shown unless the wait has gone on this long, so a normal start
  // never flashes a hint.
  hintAfterS: 0.8,
};

export function createReady() {
  return { okS: 0, waitS: 0, done: false };
}

/** Advance; true once the run may start (and from then on). */
export function updateReady(r, input, dt) {
  if (r.done) return true;
  r.waitS += dt;
  const centred = Math.abs(input.x) < READY.band && Math.abs(input.y) < READY.band;
  r.okS = centred ? r.okS + dt : 0;
  if (r.okS >= READY.holdS) r.done = true;
  return r.done;
}

/** Should the "get to the middle / lay the phone flat" hint be on screen? */
export function showReadyHint(r) {
  return !r.done && r.waitS >= READY.hintAfterS;
}
