// Live control tuner (pause > TUNE CONTROLS).  Every value changes the feel at once, is saved per device and per sensor kind
// (BOARD / PHONE), and shows as a short code so a setting that feels right can be read back and made the default.
import { TUNE_DEF, shapeT } from './input.js';

let MAXDEG = 12;          // the app's max angle (PREF_BOBO_MAX_ANGLE, default 12): raw 1.0 = this many degrees. Read from window.GoBalance when the host injects it
const KNOBS = [
  { k: 'dz',    name: 'DEAD ZONE',       min: 0,   max: 0.45, step: 0.01, f: (v) => v.toFixed(2), tip: 'lean ignored around the centre' },
  { k: 'curve', name: 'CURVE',           min: 0.5, max: 3.5,  step: 0.05, f: (v) => v.toFixed(2), tip: '1 = straight, higher = soft centre, strong edge' },
  { k: 'gain',  name: 'SENSITIVITY',     min: 0.4, max: 3,    step: 0.05, f: (v) => v.toFixed(2) + 'x', tip: 'how far you lean for full turn' },
  { k: 'max',   name: 'MAX TURN',        min: 0.3, max: 1,    step: 0.05, f: (v) => Math.round(v * 100) + '%', tip: 'cap on the strongest lean' },
  { k: 'tau',   name: 'SMOOTHING',       min: 0,   max: 400,  step: 10,   f: (v) => v + ' ms', tip: 'calms shaking, adds delay' },
  { k: 'steer', name: 'STEER SPEED',     min: 0.4, max: 2.5,  step: 0.05, f: (v) => Math.round(v * 100) + '%', tip: 'how fast he moves sideways' },
  { k: 'resp',  name: 'STEER RESPONSE',  min: 1.5, max: 20,   step: 0.5,  f: (v) => v.toFixed(1), tip: 'how quickly he follows the lean' },
];
const PRESETS = {
  CALM:   { dz: 0.18, curve: 2.2, gain: 1,   max: 0.85, tau: 120, steer: 0.8, resp: 4 },
  NORMAL: null,       // = this sensor's default
  SHARP:  { dz: 0.08, curve: 1.2, gain: 1.4, max: 1,    tau: 0,   steer: 1.3, resp: 10 },
  LINEAR: { dz: 0.05, curve: 1,   gain: 1,   max: 1,    tau: 30,  steer: 1,   resp: 6 },
  BOBO:   { dz: 0.04, curve: 1.4, gain: 1,   max: 1,    tau: 330, steer: 1,   resp: 6 },   // bobo_play host.js DEFAULT_TILT (shipped on hardware there; its max angle is 19 deg, ours 12)
};

export function tuneCode(t, kind) {
  return `${kind.toUpperCase()} dz${t.dz.toFixed(2)} c${t.curve.toFixed(2)} g${t.gain.toFixed(2)} m${t.max.toFixed(2)} s${t.tau} st${t.steer.toFixed(2)} r${t.resp.toFixed(1)}`
    + (t.ax ? ' axY' : '') + (t.inv ? ' flip' : '') + (t.cx || t.cy ? ` ctr${t.cx.toFixed(2)},${t.cy.toFixed(2)}` : '');
}

export function initTuner(input, $) {
  const root = $('tune'), list = $('tune-knobs'), meter = $('tmeter');
  const rows = {};
  for (const K of KNOBS) {
    const row = document.createElement('div'); row.className = 'tk';
    row.innerHTML = `<div class="tk-h"><b>${K.name}</b><em></em></div><div class="tk-c"><button data-d="-1">−</button><input type="range" min="${K.min}" max="${K.max}" step="${K.step}"><button data-d="1">+</button></div><small>${K.tip}</small>`;
    const inp = row.querySelector('input'), em = row.querySelector('em');
    const set = (v) => { v = Math.min(K.max, Math.max(K.min, Math.round(v / K.step) * K.step)); input.tune[K.k] = +v.toFixed(3); input.saveTune(); paint(); };
    inp.addEventListener('input', () => set(+inp.value));
    for (const b of row.querySelectorAll('button')) b.addEventListener('click', () => set(input.tune[K.k] + K.step * +b.dataset.d));
    rows[K.k] = { inp, em, K }; list.appendChild(row);
  }
  const slots = (() => { try { return JSON.parse(localStorage.getItem('skyshred.tune.slots') || '{}'); } catch (e) { return {}; } })();
  let saving = false;
  function paint() {
    const t = input.tune;
    for (const k in rows) { rows[k].inp.value = t[k]; rows[k].em.textContent = rows[k].K.f(t[k]); }
    $('tune-kind').textContent = input.sensor.toUpperCase();
    $('tune-inv').classList.toggle('on', !!t.inv);
    $('tune-ax').textContent = 'AXIS ' + (t.ax ? 'Y' : 'X'); $('tune-ax').classList.toggle('on', !!t.ax);
    $('tune-view').textContent = view === 'rec' ? 'REPLAY' : 'CURVE';
    $('tune-code').textContent = tuneCode(t, input.sensor);
    for (const b of root.querySelectorAll('[data-slot]')) { b.classList.toggle('on', saving); b.classList.toggle('full', !!slots[b.dataset.slot]); }
    $('tune-save').classList.toggle('on', saving);
    $('tune-meter').classList.toggle('on', meterOn);
  }
  for (const b of root.querySelectorAll('[data-preset]')) b.addEventListener('click', () => {
    const p = PRESETS[b.dataset.preset], t = input.tune; Object.assign(t, p || { ...TUNE_DEF[input.sensor], cx: t.cx, cy: t.cy, inv: t.inv }); input.saveTune(); paint();
  });
  for (const b of root.querySelectorAll('[data-slot]')) b.addEventListener('click', () => {
    const n = b.dataset.slot;
    if (saving) { slots[n] = { ...input.tune }; try { localStorage.setItem('skyshred.tune.slots', JSON.stringify(slots)); } catch (e) {} saving = false; }
    else if (slots[n]) { Object.assign(input.tune, slots[n]); input.saveTune(); }
    paint();
  });
  $('tune-save').addEventListener('click', () => { saving = !saving; paint(); });
  $('tune-centre').addEventListener('click', () => { input.setCentre(); paint(); });
  $('tune-inv').addEventListener('click', () => { input.tune.inv = input.tune.inv ? 0 : 1; input.saveTune(); paint(); });
  $('tune-ax').addEventListener('click', () => { input.tune.ax = input.tune.ax ? 0 : 1; input.tune.cx = input.tune.cy = 0; input.saveTune(); paint(); });
  let view = 'curve';
  $('tune-view').addEventListener('click', () => { view = view === 'rec' ? 'curve' : 'rec'; paint(); });
  $('tune-rec').addEventListener('click', () => { input.startRec(); view = 'rec'; paint(); });
  $('tune-reset').addEventListener('click', () => { input.resetTune(); paint(); });
  let meterOn = (() => { try { return localStorage.getItem('skyshred.tmeter') === '1'; } catch (e) { return false; } })();
  $('tune-meter').addEventListener('click', () => { meterOn = !meterOn; try { localStorage.setItem('skyshred.tmeter', meterOn ? '1' : '0'); } catch (e) {} paint(); });
  $('tune-open').addEventListener('click', () => { root.hidden = false; paint(); });
  $('tune-close').addEventListener('click', () => { root.hidden = true; });

  // the live graph: the response curve, with the raw lean (cyan) and what the game uses (yellow) on it
  const cv = $('tune-graph'), g = cv.getContext('2d');
  const bars = [$('tm-raw'), $('tm-out')], mtxt = $('tm-t');
  function drawRec(cnv, ctx) {
    const W = cnv.width, H = cnv.height, C = input.rec; ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '11px monospace';
    if (!C || !C.data.length) { ctx.fillText('RECORD 10 s, then move the sliders: the same lean replays', 8, 16); return; }
    const r = input.replay(), n = r.length, tot = C.data.reduce((a, d) => a + d[0], 0) || 1; let t = 0;
    for (const [col, i] of [['#5ff0ff', 0], ['#ffd24a', 1]]) {
      ctx.strokeStyle = col; ctx.lineWidth = i ? 2.5 : 1.5; ctx.beginPath(); t = 0;
      for (let j = 0; j < n; j++) { t += C.data[j][0]; const x = t / Math.max(tot, 10) * W, y = (1 - (Math.max(-1, Math.min(1, r[j][i])) + 1) / 2) * H; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
    ctx.fillText(C.on ? `RECORDING ${C.t.toFixed(1)} s…` : `${tot.toFixed(1)} s · cyan = raw · yellow = what the game uses`, 8, 14);
  }
  function draw(cnv, ctx) {
    const W = cnv.width, H = cnv.height, t = input.tune, R = input.raw;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i <= 80; i++) { const r = -1 + i / 40, o = shapeT(r, 0, t); const x = (r + 1) / 2 * W, y = (1 - (o + 1) / 2) * H; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    const rx = (Math.max(-1, Math.min(1, R.s - t.cx)) + 1) / 2 * W;
    ctx.fillStyle = '#5ff0ff'; ctx.fillRect(rx - 1.5, 0, 3, H);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rx, (1 - (input.out + 1) / 2) * H, 6, 0, 7); ctx.fill();
  }
  const fmt = (v) => (v >= 0 ? '+' : '') + v.toFixed(2);
  let last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, ((now || performance.now()) - last) / 1000); last = now || performance.now(); input.sample(dt);
    const R = input.raw, has = !!window.__gbSensor;
    if (!root.hidden) {
      if (view === 'rec' || (input.rec && input.rec.on)) drawRec(cv, g); else draw(cv, g);
      const deg = (v) => (v * MAXDEG).toFixed(1) + '°';
      $('tune-live').textContent = has ? `X ${fmt(R.x)}  Y ${fmt(R.y)}  BOTH ${R.mag.toFixed(2)} (${deg(R.mag)})  ·  USED ${fmt(input.out)}` : 'NO SENSOR (__gbSensor not set) — keys / drag only';
      $('tune-live2').textContent = has ? `UNITY ${R.hz.toFixed(0)}/s · GAME ${R.fps.toFixed(0)} fps · STILL NOISE ±${R.sd.toFixed(3)} (${deg(R.sd)})` : '';
    }
    meter.hidden = !meterOn;
    if (meterOn) {
      bars[0].style.left = bars[0].style.right = ''; const w = (v) => Math.min(50, Math.abs(v) * 50) + '%';
      for (const [b, v] of [[bars[0], R.s - input.tune.cx], [bars[1], input.out]]) { b.style.width = w(v); b.style.left = v < 0 ? (50 - Math.min(50, Math.abs(v) * 50)) + '%' : '50%'; }
      mtxt.textContent = `raw ${fmt(R.s)} → ${fmt(input.out)}  ${R.hz.toFixed(0)}/s`;
    }
  }
  // ── the app's max angle, over the host SDK (window.GoBalance, injected by GoBalance before our scripts).  Session = this game only and
  // restored by the app on exit; SET FOR ALL GAMES persists into Settings and every Unity game, so it is its own button.  Every reply's
  // value is what was really applied; a refusal (below 5 deg) arrives as a rejection and is shown, never swallowed.
  const GB = window.GoBalance, ma = { value: null, def: 12, min: 5, max: 45, before: null };
  const maMsg = (t, err) => { const m = $('ma-msg'); m.textContent = t; m.classList.toggle('err', !!err); };
  const maShow = (r) => { if (r && typeof r.value === 'number') { ma.value = r.value; MAXDEG = r.value; if (r.default) ma.def = r.default; if (r.min) ma.min = r.min; if (r.max) ma.max = r.max; }
    $('ma-v').textContent = ma.value == null ? '—' : ma.value + '°'; $('ma-measure').classList.toggle('on', ma.before != null); $('ma-all').disabled = ma.before != null; };
  const maCall = async (fn, v, note) => { if (!GB || !GB[fn]) { maMsg('no GoBalance bridge here: board settings unavailable', true); return; }
    try { const r = await GB[fn](v); maShow(r); maMsg(note || 'this game only, until it closes'); } catch (e) { maMsg('REFUSED: ' + (e && e.message || e), true); } };
  if (GB && GB.getMaxAngle) GB.getMaxAngle().then((r) => { maShow(r); maMsg('this game only, until it closes'); }).catch((e) => maMsg('no bridge: ' + (e && e.message || e), true));
  else maMsg('no GoBalance bridge here: board settings unavailable', true);
  $('ma-dn').addEventListener('click', () => ma.value != null && maCall('setMaxAngleSession', ma.value - 1));
  $('ma-up').addEventListener('click', () => ma.value != null && maCall('setMaxAngleSession', ma.value + 1));
  $('ma-def').addEventListener('click', () => maCall('setMaxAngleSession', ma.def));
  $('ma-measure').addEventListener('click', async () => {      // 45 deg: nothing saturates, so the degrees readout is exact; tap again to go back
    if (ma.before == null) { const b = ma.value; await maCall('setMaxAngleSession', 45, 'MEASURING at 45°: tap again to restore'); if (ma.value === 45) ma.before = b; }
    else { const b = ma.before; ma.before = null; await maCall('setMaxAngleSession', b); }
    maShow();
  });
  // never while MEASURING: persisting then would write 45 device-wide and the host drops its restore value ("a deliberate write wins")
  $('ma-all').addEventListener('click', () => { if (ma.before != null || ma.value == null || ma.value === 45 && ma.before != null) return; const v = Number($('ma-v').textContent.replace('°', '')); if (v >= 5) maCall('setMaxAngle', v, 'SAVED for ALL games: ' + v + '°'); });
  $('tune-close').addEventListener('click', () => { if (ma.before != null) $('ma-measure').click(); });   // never leave the game playing at 45
  tick(); paint();
  return { paint };
}
