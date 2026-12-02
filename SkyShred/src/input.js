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
export const SENSOR = { BOARD: { dz: DZ, curve: CURVE, tau: 0.001 }, PHONE: { dz: 0.16, curve: 2.2, tau: 0.12 } };
const shape = (raw, S = SENSOR.BOARD) => { const m = Math.max(0, Math.abs(raw) - S.dz) / (1 - S.dz); return Math.sign(raw) * Math.min(1, Math.pow(m, S.curve)); };

export class Input {
  constructor(el) {
    this.keyL = false; this.keyR = false; this.keyU = false; this.keyD = false; this.keyLean = 0;
    this.drag = null; this.dragLean = 0; this.anyPress = false; this.sx = 0; this.sy = 0;
    this.sensor = (() => { try { return localStorage.getItem('skyshred.sensor') === 'phone' ? 'phone' : 'board'; } catch (e) { return 'board'; } })();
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
      const S = this.sensor === 'phone' ? SENSOR.PHONE : SENSOR.BOARD, k = 1 - Math.exp(-(dt || 0.016) / S.tau);
      this.sx += (sn.x - this.sx) * k; if (typeof sn.y === 'number') this.sy += (sn.y - this.sy) * k;
      x += shape(this.sx, S);
    }
    return Math.max(-1, Math.min(1, x));
  }
  /** forward lean (+) = nose down, back (-) = pull up. Only used by the nudge test mode. */
  readPitch() {
    let y = (this.keyU ? 1 : 0) - (this.keyD ? 1 : 0);
    const sn = window.__gbSensor;
    if (sn && typeof sn.y === 'number') y += shape(this.sy, this.sensor === 'phone' ? SENSOR.PHONE : SENSOR.BOARD);
    return Math.max(-1, Math.min(1, y));
  }
  setSensor(v) { this.sensor = v === 'phone' ? 'phone' : 'board'; try { localStorage.setItem('skyshred.sensor', this.sensor); } catch (e) {} }
  consumePress() { const p = this.anyPress; this.anyPress = false; return p; }
}
