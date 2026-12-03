// Lean input. ONE axis is all the player ever needs: left / right, a number in [-1, 1] (positive = right).
//   - GoBalance board: window.__gbSensor.x (analog). Only X is read for steering (forward/back is the hard axis).
//   - Keyboard: arrows / A-D with a quick ramp.   - Pointer drag (touch / mouse), relative to where it started.
// The optional second axis (only used by the "nudge" altitude test mode): W/S, ArrowUp/Down or sensor.y.
// Forward lean (+) = nose down, same sign as the board (__gbSensor.y is Unity-convention, positive = forward).
const DZ = 0.12, CURVE = 1.5;     // the board dead zone + curve, from Sewer Shred's "medium" preset
// The same __gbSensor also carries the PHONE's tilt when the app runs without a board (the app's accelerometer mode, neutral = phone lying flat, screen up).
// The SDK does not say which one is driving, so the player picks: BOARD (default, exactly the feel it had: no smoothing added) or PHONE
// (gentler around the centre and more smoothing, because a 12-degree flick of a hand-held phone is already full deflection; the app clamps at 12 degrees,
// so a lower gain would only cap the lean -- the softer curve keeps full lean at full tilt).  Pause menu, saved per device.
// The live tuner (pause > TUNE CONTROLS) edits these per sensor kind, saved per device.  gain and centre act on the raw value first,
// then dead zone + curve, then max.  steer / resp scale the city's sideways speed and how fast it follows the lean.
// ax: which __gbSensor axis steers (0 = x, 1 = y).  Unity swaps x and y for the current boards (boboS / boboZ / GoBalance) but not
// when no board is connected (phone mode), per the gobalance source read on 3 Dec 2026 -- unverified on a device, so it is a switch to test.
export const TUNE_DEF = {
  board: { dz: DZ, curve: CURVE, gain: 1, tau: 0, max: 1, cx: 0, cy: 0, inv: 0, ax: 0, steer: 1, resp: 6 },
  phone: { dz: 0.16, curve: 2.2, gain: 1, tau: 120, max: 1, cx: 0, cy: 0, inv: 0, ax: 0, steer: 1, resp: 6 },
};
const loadTune = (k) => { try { return { ...TUNE_DEF[k], ...JSON.parse(localStorage.getItem('skyshred.tune.' + k) || '{}') }; } catch (e) { return { ...TUNE_DEF[k] }; } };
const shapeT = (raw, c, P) => { const v = (raw - c) * P.gain * (P.inv ? -1 : 1), a = Math.min(1, Math.abs(v)); const m = Math.max(0, a - P.dz) / Math.max(0.01, 1 - P.dz); return Math.sign(v) * Math.min(1, Math.pow(m, P.curve)) * P.max; };
export { shapeT };

export class Input {
  constructor(el) {
    this.keyL = false; this.keyR = false; this.keyU = false; this.keyD = false; this.keyLean = 0;
    this.drag = null; this.dragLean = 0; this.anyPress = false; this.sx = 0; this.sy = 0;
    this.sensor = (() => { try { return localStorage.getItem('skyshred.sensor') === 'phone' ? 'phone' : 'board'; } catch (e) { return 'board'; } })();
    this.tunes = { board: loadTune('board'), phone: loadTune('phone') };
    this.raw = { x: 0, y: 0, s: 0, p: 0, mag: 0, sd: 0, hz: 0, fps: 0, n: 0, t0: performance.now(), lx: NaN, ly: NaN, has: false }; this.out = 0; this.outY = 0;
    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyL = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyR = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keyU = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keyD = true;
      if (e.code === 'Space' || e.code === 'Enter') this.anyPress = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyL = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyR = false;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.keyU = false;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.keyD = false;
    });
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; this.drag = { x: e.clientX }; this.anyPress = true; });
    window.addEventListener('pointermove', (e) => { if (this.drag) this.dragLean = Math.max(-1, Math.min(1, (e.clientX - this.drag.x) / (window.innerWidth * 0.18))); });
    const end = () => { this.drag = null; this.dragLean = 0; };
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  read(dt) {
    const want = (this.keyR ? 1 : 0) - (this.keyL ? 1 : 0);
    this.keyLean += (want - this.keyLean) * Math.min(1, dt * (want === 0 ? 9 : 5.5));
    let x = this.keyLean + this.dragLean;
    const sn = window.__gbSensor;
    if (sn && typeof sn.x === 'number') {
      const P = this.tune, sR = P.ax ? sn.y : sn.x, pR = P.ax ? sn.x : sn.y;
      const k = P.tau > 0 ? 1 - Math.exp(-(dt || 0.016) / (P.tau / 1000)) : 1;
      this.sx += (sR - this.sx) * k; if (typeof pR === 'number') this.sy += (pR - this.sy) * k;
      this.out = shapeT(this.sx, P.cx, P); this.outY = shapeT(this.sy, P.cy, { ...P, inv: 0 });
      x += this.out;
    }
    return Math.max(-1, Math.min(1, x));
  }
  /** forward lean (+) = nose down, back (-) = pull up. Only used by the nudge test mode. */
  readPitch() {
    let y = (this.keyU ? 1 : 0) - (this.keyD ? 1 : 0);
    const sn = window.__gbSensor;
    if (sn && typeof sn.y === 'number') y += this.outY;
    return Math.max(-1, Math.min(1, y));
  }
  /** the tuner's measurements, called every animation frame (also while paused): raw axes, how often Unity sends a new value, and still-noise */
  sample(dt) {
    const sn = window.__gbSensor, R = this.raw, now = performance.now();
    R.has = !!(sn && typeof sn.x === 'number'); if (!R.has) return;
    R.x = sn.x; R.y = typeof sn.y === 'number' ? sn.y : 0; R.mag = Math.hypot(R.x, R.y);
    const P = this.tune; R.s = (P.ax ? R.y : R.x); R.p = (P.ax ? R.x : R.y);
    if (R.x !== R.lx || R.y !== R.ly) { R.n++; R.lx = R.x; R.ly = R.y; }
    R.f = (R.f || 0) + 1;
    if (now - R.t0 > 1000) { R.hz = R.n * 1000 / (now - R.t0); R.fps = R.f * 1000 / (now - R.t0); R.n = 0; R.f = 0; R.t0 = now; }
    const H = R.hist || (R.hist = []); H.push([now, R.s]); while (H.length && now - H[0][0] > 2000) H.shift();
    const m = H.reduce((a, h) => a + h[1], 0) / H.length; R.sd = Math.sqrt(H.reduce((a, h) => a + (h[1] - m) ** 2, 0) / H.length);
    const C = this.rec; if (C && C.on) { C.data.push([dt, R.x, R.y]); C.t += dt; if (C.t >= 10) C.on = false; }
  }
  startRec() { this.rec = { on: true, t: 0, data: [] }; }
  /** run a recording through the CURRENT settings: [{raw steer, used}] per sample */
  replay() {
    const C = this.rec; if (!C || !C.data.length) return null; const P = this.tune; let s = C.data[0][P.ax ? 2 : 1]; const out = [];
    for (const [dt, x, y] of C.data) { const r = P.ax ? y : x, k = P.tau > 0 ? 1 - Math.exp(-(dt || 0.016) / (P.tau / 1000)) : 1; s += (r - s) * k; out.push([r - P.cx, shapeT(s, P.cx, P)]); }
    return out;
  }
  /** a threshold on the lean, kept at the same PHYSICAL lean whatever the dead zone / curve / gain (so tuning the feel doesn't move it) */
  thr(t) { return this.raw.has ? Math.abs(shapeT(t, 0, { ...this.tune, inv: 0 })) : t; }
  get tune() { return this.tunes[this.sensor]; }
  saveTune() { try { localStorage.setItem('skyshred.tune.' + this.sensor, JSON.stringify(this.tune)); } catch (e) {} }
  resetTune() { this.tunes[this.sensor] = { ...TUNE_DEF[this.sensor] }; this.saveTune(); }
  setCentre() { const t = this.tune, R = this.raw; t.cx = R.s; t.cy = R.p; this.sx = R.s; this.sy = R.p; this.saveTune(); }
  setSensor(v) { this.sensor = v === 'phone' ? 'phone' : 'board'; try { localStorage.setItem('skyshred.sensor', this.sensor); } catch (e) {} }
  consumePress() { const p = this.anyPress; this.anyPress = false; return p; }
}
