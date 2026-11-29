// The one input: a TAP. Board centred = keep running; a tap to either side = flip.
//
// BOARD: window.__gbSensor is a plain global the host rewrites at ~60 Hz, polled
// once per frame. A tap is EDGE-triggered with hysteresis: it fires once when
// |x| crosses PRESS, and the next one is armed only after |x| falls back under
// RELEASE (near centre), plus a short cooldown so a wobble cannot double-fire.
// Lateral axis only -- forward/back is the hard axis on a balance board.
// Either side flips; the side is recorded (lastSide) in case a later design wants it.
//
// KEYS (e.code -- Unity's synthetic events set `code`): arrows, WASD, Space.
// Pointer: a press on the canvas.
//
// The Unity scene must set forwardSteeringKeys = false, or the host also
// synthesises ArrowLeft/Right from the lean and every board tap fires twice.
import { INPUT } from '../game/constants.js';

const FLIP = new Set(INPUT.FLIP_CODES);
let press = 0.35, release = 0.21;
let pending = 0;            // taps not yet consumed by the game
let armed = true, lastTap = -1e9;
export let lastSide = 0;

export function setSensitivity(pct) {
  const s = Math.min(1, Math.max(0, pct / 100));
  press = INPUT.PRESS_AT_MIN + (INPUT.PRESS_AT_MAX - INPUT.PRESS_AT_MIN) * s;
  release = press * INPUT.RELEASE_RATIO;
}
export const thresholds = () => ({ press, release });

function tap(side) {
  const now = performance.now();
  if (now - lastTap < INPUT.COOLDOWN_MS) return;
  lastTap = now; lastSide = side; pending++;
}

export function installInput(surface) {
  addEventListener('keydown', (e) => {
    if (!FLIP.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    const left = e.code === 'ArrowLeft' || e.code === 'KeyA';
    tap(left ? -1 : 1);
  });
  surface.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(0); });
}

/** Once per frame. Absent outside the app. */
export function pollBoard() {
  const s = window.__gbSensor;
  if (!s || typeof s.x !== 'number' || !isFinite(s.x)) { armed = true; return; }
  const ax = Math.abs(s.x);
  if (armed && ax > press) { armed = false; tap(Math.sign(s.x)); }
  else if (!armed && ax < release) armed = true;
}

/** True once per tap. */
export function consumeTap() { if (pending > 0) { pending = 0; return true; } return false; }
export function clearTaps() { pending = 0; }
