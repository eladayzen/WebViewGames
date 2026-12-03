// SkyShred sound: every sound is synthesised with WebAudio, so there are no audio files, no licences and nothing to download.
// Two beds run all the time (wind from the flight speed, the engine from rider.engine) and one-shots fire on game events.
// Mobile WebViews start audio suspended: it resumes on the first touch / key, and is tried once at start in case the host allows autoplay.
// SOUND ON/OFF in the pause menu, saved per device.

let ctx = null, out = null, noise = null, wind = null, eng = null, on = true;
try { on = localStorage.getItem('skyshred.sound') !== 'off'; } catch (e) {}
const last = {};
const gate = (k, ms) => { const t = performance.now(); if (last[k] && t - last[k] < ms) return false; last[k] = t; return true; };

function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  try { ctx = new AC(); } catch (e) { return false; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
  out = ctx.createGain(); out.gain.value = on ? 0.7 : 0; out.connect(comp);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noise = buf;
  // wind bed: band-passed noise, louder and brighter with speed
  { const src = loopNoise(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.value = 500; g.gain.value = 0;
    src.connect(bp).connect(g).connect(out); wind = { bp, g }; }
  // engine bed: two detuned saws + rumble noise through a low-pass that opens with thrust
  { const a = ctx.createOscillator(), b = ctx.createOscillator(), n = loopNoise(), lp = ctx.createBiquadFilter(), nl = ctx.createBiquadFilter(), g = ctx.createGain(), ng = ctx.createGain();
    a.type = b.type = 'sawtooth'; a.frequency.value = 52; b.frequency.value = 78.5; lp.type = 'lowpass'; lp.frequency.value = 300; nl.type = 'lowpass'; nl.frequency.value = 500; ng.gain.value = 0.6; g.gain.value = 0;
    a.connect(lp); b.connect(lp); n.connect(nl).connect(ng).connect(lp); lp.connect(g).connect(out); a.start(); b.start(); eng = { a, b, lp, g }; }
  return true;
}
function loopNoise() { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random() * 1.5); return s; }
export function unlock() { if (!init()) return; if (ctx.state !== 'running') ctx.resume().catch(() => {}); }
for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (on) ctx.resume().catch(() => {}); });

export function setSound(v) { on = !!v; try { localStorage.setItem('skyshred.sound', on ? 'on' : 'off'); } catch (e) {} if (ctx) out.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.05); }
export const soundOn = () => on;
const live = () => ctx && on && ctx.state === 'running';

/** every frame: speed in m/s, engine 0..1, paused -> beds fade out */
export function beds(speed, engine, paused) {
  if (!live()) return; const t = ctx.currentTime, k = paused ? 0 : 1, sp = Math.max(0, Math.min(1, (speed - 20) / 100));
  wind.g.gain.setTargetAtTime(k * (0.05 + 0.4 * sp * sp), t, 0.15); wind.bp.frequency.setTargetAtTime(380 + 1500 * sp, t, 0.2);
  const e = Math.max(0, Math.min(1, engine || 0));
  eng.g.gain.setTargetAtTime(k * 0.16 * e, t, 0.08); eng.lp.frequency.setTargetAtTime(250 + 1300 * e, t, 0.1);
  eng.a.frequency.setTargetAtTime(48 + 26 * e, t, 0.15); eng.b.frequency.setTargetAtTime(72 + 40 * e, t, 0.15);
}

// ── one-shot building blocks ──
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(type, f0, f1, dur, peak, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, 0.005, peak, dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(ftype, f0, f1, dur, peak, q = 1, delay = 0) {
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = ftype; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  env(g, t, 0.01, peak, dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

export const sfx = {
  shot() { if (!live() || !gate('shot', 65)) return; tone('square', 1400, 420, 0.045, 0.035); hiss('highpass', 3000, 2000, 0.03, 0.03); },
  boom(big) { if (!live() || !gate('boom', 60)) return; hiss('lowpass', big ? 2400 : 1800, 90, big ? 0.9 : 0.6, big ? 0.55 : 0.4, 0.8); tone('sine', 110, 38, big ? 0.6 : 0.4, big ? 0.5 : 0.35); },
  missile() { if (!live()) return; hiss('bandpass', 600, 2600, 0.55, 0.22, 2); tone('sawtooth', 260, 900, 0.5, 0.06); },
  ring() { if (!live() || !gate('ring', 120)) return; tone('triangle', 1318.5, 1318.5, 0.18, 0.16); tone('triangle', 1975.5, 1975.5, 0.3, 0.13, 0.07); },
  hurt() { if (!live() || !gate('hurt', 150)) return; tone('square', 150, 70, 0.22, 0.14); hiss('lowpass', 1200, 200, 0.25, 0.25); },
  scrape() { if (!live() || !gate('scrape', 200)) return; hiss('highpass', 2600, 1600, 0.32, 0.22, 0.9); tone('sawtooth', 220, 160, 0.25, 0.04); },
  jump() { if (!live()) return; hiss('bandpass', 300, 2200, 0.6, 0.3, 1.2); tone('sine', 220, 520, 0.35, 0.08); },
  ignite() { if (!live()) return; hiss('lowpass', 400, 3000, 0.5, 0.45, 0.7); tone('sawtooth', 40, 120, 0.7, 0.12); },
  boost() { if (!live()) return; hiss('bandpass', 500, 3500, 0.8, 0.35, 1); tone('triangle', 330, 990, 0.6, 0.08); },
  transform() { if (!live()) return; for (let i = 0; i < 3; i++) tone('square', 900 - i * 180, 600 - i * 120, 0.05, 0.06, i * 0.09); hiss('bandpass', 2400, 400, 0.6, 0.25, 1.4, 0.25); },
  smash() { if (!live() || !gate('smash', 80)) return; hiss('lowpass', 3000, 200, 0.35, 0.45, 0.8); tone('square', 180, 60, 0.18, 0.12); },
  pickup() { if (!live() || !gate('pickup', 40)) return; tone('sine', 880 + Math.random() * 200, 1760, 0.08, 0.07); },
  click() { if (!live() || !gate('click', 40)) return; tone('square', 1800, 1200, 0.03, 0.04); },
};

/** test probe: the output level (RMS) right now, and how often each one-shot fired */
const fired = {};
for (const k of Object.keys(sfx)) { const f = sfx[k]; sfx[k] = (...a) => { fired[k] = (fired[k] || 0) + 1; return f(...a); }; }
let an = null;
export function probe() { if (!ctx) return { state: 'none' }; if (!an) { an = ctx.createAnalyser(); an.fftSize = 2048; out.connect(an); }
  const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let r = 0; for (const v of d) r += v * v; return { state: ctx.state, rms: Math.sqrt(r / d.length), fired: { ...fired } }; }
