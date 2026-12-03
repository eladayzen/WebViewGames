// SkyShred sound: every sound and the music are synthesised with WebAudio, so there are no audio files and nothing to download.
// Two channels, each with its own switch in SETTINGS (next to pause), saved per device:
//   SFX   = the beds (wind from flight speed, engine from rider.engine) + one-shots on game events
//   MUSIC = a looping synthwave track (drums, bass, arp, pads, lead), sequenced live, 112 BPM, A minor
// Mobile WebViews may start audio suspended: it resumes on the first touch / key, and is tried once at start (the GoBalance WebView allows autoplay).

let ctx = null, sfxOut = null, musOut = null, noise = null, wind = null, eng = null, road = null;
const pref = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v !== 'off'; } catch (e) { return d; } };
const legacy = pref('skyshred.sound', true);          // the old single SOUND switch: OFF there means both off
let sfxOnV = pref('skyshred.sfx', legacy), musOnV = pref('skyshred.music', legacy);
const num = (k, d) => { try { const v = parseFloat(localStorage.getItem(k)); return isFinite(v) ? Math.max(0, Math.min(1, v)) : d; } catch (e) { return d; } };
// volume sliders in SETTINGS (0..1).  Music defaults to 40% (Elad, 3 Dec: "too loud"); full slider = the old level.
const VOL = { music: num('skyshred.vol.music', 0.4), sfx: num('skyshred.vol.sfx', 1) };
const MUS_FULL = 0.32, SFX_FULL = 0.7;
const musG = () => (musOnV ? MUS_FULL * VOL.music : 0), sfxG = () => (sfxOnV ? SFX_FULL * VOL.sfx : 0);
const last = {}, fired = {};
const gate = (k, ms) => { const t = performance.now(); if (last[k] && t - last[k] < ms) return false; last[k] = t; return true; };

function init() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
  try { ctx = new AC(); } catch (e) { return false; }
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
  sfxOut = ctx.createGain(); sfxOut.gain.value = sfxG(); sfxOut.connect(comp);
  musOut = ctx.createGain(); musOut.gain.value = musG(); musOut.connect(comp);
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noise = buf;
  // wind bed: band-passed noise, louder and brighter with speed
  { const src = loopNoise(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.value = 500; g.gain.value = 0;
    src.connect(bp).connect(g).connect(sfxOut); wind = { bp, g }; }
  // engine bed: two detuned saws + rumble noise through a low-pass that opens with thrust
  { const a = ctx.createOscillator(), b = ctx.createOscillator(), n = loopNoise(), lp = ctx.createBiquadFilter(), nl = ctx.createBiquadFilter(), g = ctx.createGain(), ng = ctx.createGain();
    a.type = b.type = 'sawtooth'; a.frequency.value = 52; b.frequency.value = 78.5; lp.type = 'lowpass'; lp.frequency.value = 300; nl.type = 'lowpass'; nl.frequency.value = 500; ng.gain.value = 0.6; g.gain.value = 0;
    a.connect(lp); b.connect(lp); n.connect(nl).connect(ng).connect(lp); lp.connect(g).connect(sfxOut); a.start(); b.start(); eng = { a, b, lp, g }; }
  // ROAD (the car chase): hoverboard turbine whine + road rumble + a far-off siren wailing behind, all silent until the road run
  { const a = ctx.createOscillator(), b = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), bp = ctx.createBiquadFilter(), tg = ctx.createGain();
    a.type = 'sawtooth'; b.type = 'square'; a.frequency.value = 220; b.frequency.value = 331; lfo.frequency.value = 7; lg.gain.value = 6; lfo.connect(lg); lg.connect(a.frequency); lg.connect(b.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2; tg.gain.value = 0; a.connect(bp); b.connect(bp); bp.connect(tg).connect(sfxOut); a.start(); b.start(); lfo.start();
    const n = loopNoise(), lp = ctx.createBiquadFilter(), rg = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 160; rg.gain.value = 0; n.connect(lp).connect(rg).connect(sfxOut);
    const sr = ctx.createOscillator(), sl = ctx.createOscillator(), slg = ctx.createGain(), sf = ctx.createBiquadFilter(), sg = ctx.createGain(), sp = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    sr.type = 'triangle'; sr.frequency.value = 760; sl.type = 'sine'; sl.frequency.value = 0.55; slg.gain.value = 170; sl.connect(slg).connect(sr.frequency);
    sf.type = 'lowpass'; sf.frequency.value = 1400; sg.gain.value = 0; if (sp.pan) sp.pan.value = -0.35; sr.connect(sf).connect(sg).connect(sp).connect(sfxOut); sr.start(); sl.start();
    road = { a, b, bp, tg, rg, lp, sg }; }
  startMusic();
  return true;
}
function loopNoise() { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.start(0, Math.random() * 1.5); return s; }
export function unlock() { if (!init()) return; if (ctx.state !== 'running') ctx.resume().catch(() => {}); }
for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });

const save = (k, v) => { try { localStorage.setItem(k, v ? 'on' : 'off'); } catch (e) {} };
export function setSfx(v) { sfxOnV = !!v; save('skyshred.sfx', sfxOnV); if (ctx) sfxOut.gain.setTargetAtTime(sfxG(), ctx.currentTime, 0.05); }
export function setMusic(v) { musOnV = !!v; save('skyshred.music', musOnV); if (ctx) musOut.gain.setTargetAtTime(musG(), ctx.currentTime, 0.1); }
/** volume slider: kind 'music' | 'sfx', v 0..1, saved per device */
export function setVol(kind, v) { VOL[kind] = Math.max(0, Math.min(1, +v)); try { localStorage.setItem('skyshred.vol.' + kind, String(VOL[kind])); } catch (e) {}
  if (ctx) (kind === 'music' ? musOut : sfxOut).gain.setTargetAtTime(kind === 'music' ? musG() : sfxG(), ctx.currentTime, 0.05); }
export const vol = (kind) => VOL[kind];
export const sfxOn = () => sfxOnV, musicOn = () => musOnV;
const live = () => ctx && sfxOnV && ctx.state === 'running';

/** every frame: speed in m/s, engine 0..1, paused -> beds fade out and the music drops back */
export function beds(speed, engine, paused) {
  if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, k = paused ? 0 : 1, sp = Math.max(0, Math.min(1, (speed - 20) / 100));
  pauseMusic(!!paused);
  if (!sfxOnV) return;
  wind.g.gain.setTargetAtTime(k * (0.05 + 0.4 * sp * sp), t, 0.15); wind.bp.frequency.setTargetAtTime(380 + 1500 * sp, t, 0.2);
  const e = Math.max(0, Math.min(1, engine || 0));
  eng.g.gain.setTargetAtTime(k * 0.16 * e, t, 0.08); eng.lp.frequency.setTargetAtTime(250 + 1300 * e, t, 0.1);
  eng.a.frequency.setTargetAtTime(48 + 26 * e, t, 0.15); eng.b.frequency.setTargetAtTime(72 + 40 * e, t, 0.15);
}

/** every frame in the road run: on (riding the road), speed m/s, swerve 0..1 (sideways speed) -- the chase bed */
export function roadBed(on, speed, swerve) {
  if (!live() || !road) return; const t = ctx.currentTime, k = on ? 1 : 0, sp = Math.max(0, Math.min(1, (speed - 20) / 30));
  road.tg.gain.setTargetAtTime(k * (0.05 + 0.05 * sp), t, on ? 0.12 : 0.3); road.bp.frequency.setTargetAtTime(700 + 900 * sp + 500 * swerve, t, 0.1);
  road.a.frequency.setTargetAtTime(200 + 90 * sp + 60 * swerve, t, 0.15); road.b.frequency.setTargetAtTime(301 + 135 * sp + 90 * swerve, t, 0.15);
  road.rg.gain.setTargetAtTime(k * 0.22, t, 0.2); road.lp.frequency.setTargetAtTime(140 + 120 * sp, t, 0.2);
  road.sg.gain.setTargetAtTime(k * 0.03, t, 0.6);
}
function panned(pan) { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); if (p.pan) p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(sfxOut); return p; }
function ptone(dest, type, f0, f1, t, dur, peak, a = 0.01) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
function pnoise(dest, type, f0, f1, t, dur, peak, q = 1, a = 0.01) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05); }
export const chase = {
  /** a car flies past: engine note drops (Doppler), air whoosh; pan -1 left .. 1 right, close 0..1, big = truck */
  pass(pan, close, big) { if (!live() || !gate('pass', 90)) return; const t = ctx.currentTime, d = panned(pan), pk = 0.08 + 0.22 * close, f = (big ? 150 : 240) * (0.85 + Math.random() * 0.3);
    ptone(d, 'sawtooth', f * 1.35, f * 0.7, t, 0.55, pk * 0.5, 0.06); ptone(d, 'square', f * 2.02, f * 1.02, t, 0.5, pk * 0.18, 0.06);
    pnoise(d, 'bandpass', 2400, 500, t, 0.6, pk, 1.1, 0.12); if (close > 0.7) pnoise(d, 'highpass', 5000, 2500, t, 0.25, 0.12, 0.7, 0.02); },
  /** a truck ahead in your lane leans on its horn: two notes, a little out of tune */
  horn(pan) { if (!live() || !gate('horn', 700)) return; const t = ctx.currentTime, d = panned(pan), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800; f.connect(d);
    for (const [hz, det] of [[311, 0], [392, 4]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = det;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.03); g.gain.setValueAtTime(0.09, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62); o.connect(g).connect(f); o.start(t); o.stop(t + 0.7); } },
  /** hard swerve: tyre squeal */
  screech(pan) { if (!live() || !gate('screech', 1400)) return; const t = ctx.currentTime, d = panned(pan); { const f = 2200 + Math.random() * 900; pnoise(d, 'bandpass', f, f * 0.72, t, 0.35 + Math.random() * 0.2, 0.16, 9, 0.03); ptone(d, 'sine', f * 0.73, f * 0.57, t, 0.4, 0.04, 0.03); } },
  /** crashing into a car: metal crunch, a thud and glass */
  crash(pan) { if (!live() || !gate('crash', 200)) return; const t = ctx.currentTime, d = panned(pan);
    ptone(d, 'sine', 100 + Math.random() * 40, 35, t, 0.5, 0.6); pnoise(d, 'lowpass', 2400 + Math.random() * 1600, 150, t, 0.5 + Math.random() * 0.2, 0.55, 0.8, 0.005);
    for (const hz of [430, 667, 1013]) { const h = hz * (0.8 + Math.random() * 0.4); ptone(d, 'square', h, h * 0.8, t + Math.random() * 0.04, 0.2 + Math.random() * 0.25, 0.05, 0.002); }
    for (let i = 0; i < 6; i++) pnoise(d, 'highpass', 6000 + Math.random() * 3000, 5000, t + 0.05 + Math.random() * 0.25, 0.06, 0.08, 1, 0.002); },
  /** smashing a Foot racer: a bigger wreck with a tumbling clatter */
  wreck(pan) { if (!live() || !gate('wreck', 120)) return; const t = ctx.currentTime, d = panned(pan); this.crash(pan); last.crash = 0;
    pnoise(d, 'lowpass', 2000, 80, t, 1.0, 0.45, 0.7, 0.01); for (let i = 0; i < 5; i++) ptone(d, 'square', 300 + Math.random() * 400, 120, t + 0.15 + i * 0.09, 0.08, 0.05, 0.002); },
  /** landing on the road: an impact hit with a rising sweep -- the chase starts */
  start() { if (!live()) return; const t = ctx.currentTime, d = panned(0); ptone(d, 'sine', 90, 30, t, 0.9, 0.7); pnoise(d, 'lowpass', 4000, 100, t, 0.9, 0.5, 0.7, 0.004);
    pnoise(d, 'bandpass', 300, 3200, t + 0.1, 0.8, 0.18, 1.5, 0.3); ptone(d, 'sawtooth', 55, 110, t, 1.2, 0.12, 0.05); },
};
for (const k of Object.keys(chase)) { const f = chase[k]; chase[k] = function (...a) { fired['chase.' + k] = (fired['chase.' + k] || 0) + 1; return f.apply(chase, a); }; }

// ── music: real tracks (Elad, 3 Dec 2026: the coded loop was not good enough; "take musics from the action game and tube rush").
//    action-theme = TurtlesActionGame / ShellSiege's theme; tuberush-* = Tube Rush's three tracks (byte-identical copies).
//    One track per screen: the lobby, then a different one each leg; looped, crossfaded on a change, decoded on first use. ──
const TRACKS = ['/audio/tuberush-music2.mp3', '/audio/action-theme.mp3', '/audio/tuberush-music.mp3', '/audio/tuberush-music3.mp3'];
const buffers = {}, loading = {}; let cur = null, want = 0, step = 0, mPaused = false;
function load(i) { const url = TRACKS[i]; if (buffers[url] || loading[url]) return loading[url];
  return (loading[url] = fetch(url).then((r) => r.arrayBuffer()).then((ab) => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no))).then((buf) => (buffers[url] = buf)).catch(() => null)); }
function startMusic() { playIdx(want); }
// one looping source from a position (s), fading in over `fade` seconds
function srcAt(buf, pos, fade) { const t = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buf; src.loop = true;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + fade); src.connect(g).connect(musOut); src.start(t, pos % buf.duration); return { src, g, t0: t - pos }; }
function stopSrc(o, fade) { const t = ctx.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(Math.max(0.0001, o.g.gain.value), t); o.g.gain.exponentialRampToValueAtTime(0.0001, t + fade); try { o.src.stop(t + fade + 0.02); } catch (e) {} }
async function playIdx(i) {
  if (!ctx) return; const url = TRACKS[i], buf = buffers[url] || (await load(i)); if (!buf || want !== i || (cur && cur.i === i)) return;
  if (cur && cur.src) { const o = cur; stopSrc(o, 1.0); }
  cur = mPaused ? { i, buf, pos: 0 } : { i, buf, ...srcAt(buf, 0, 1.2) };       // paused: it starts from the top on unpause
  step++; load((i + 1) % TRACKS.length);           // decode the next one while this plays
}
// PAUSE stops the music where it is; unpause carries on from the same spot (Elad, 3 Dec 2026)
function pauseMusic(on) {
  if (on === mPaused || !ctx) return; mPaused = on; if (!cur) return;
  if (on) { if (cur.src) { cur.pos = (ctx.currentTime - cur.t0) % cur.buf.duration; stopSrc(cur, 0.08); cur.src = null; } }
  else if (!cur.src) Object.assign(cur, srcAt(cur.buf, cur.pos || 0, 0.15));
}
/** pick the music: 'lobby' or a leg index 0,1,2 */
export function music(which) { want = which === 'lobby' ? 0 : 1 + (which % (TRACKS.length - 1)); if (ctx) playIdx(want); }

// ── one-shot building blocks ──
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(type, f0, f1, dur, peak, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  env(g, t, 0.005, peak, dur); o.connect(g).connect(sfxOut); o.start(t); o.stop(t + dur + 0.05);
}
function hiss(ftype, f0, f1, dur, peak, q = 1, delay = 0) {
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = ftype; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  env(g, t, 0.01, peak, dur); s.connect(f).connect(g).connect(sfxOut); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}

// every play is a little different (Elad, 3 Dec: "monotonic sounds are terrible"): rv() jitters pitch, length and level on each call, shots rotate variants,
// explosions are layered (sub thump + crack + debris rumble + crackle) and random each time.
const rv = (x, pct) => x * (1 + (Math.random() * 2 - 1) * pct);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let shotN = 0;
export const sfx = {
  shot() { if (!live() || !gate('shot', 55)) return; const v = shotN++ % 3, p = rv(1, 0.12);
    // three blaster voices in rotation, each jittered: a zap, a thump-zap, a bright pew
    if (v === 0) { tone('sawtooth', 1700 * p, 320 * p, rv(0.07, 0.2), 0.24); tone('square', 850 * p, 200 * p, 0.06, 0.135); }
    else if (v === 1) { tone('square', 1300 * p, 260 * p, rv(0.08, 0.2), 0.21); tone('sine', 180 * p, 60, 0.07, 0.33); }
    else { tone('triangle', 2400 * p, 600 * p, rv(0.06, 0.2), 0.27); tone('sawtooth', 1200 * p, 300 * p, 0.05, 0.12, 0.008); }
    hiss('highpass', rv(4200, 0.2), 2200, rv(0.05, 0.3), 0.18, 0.8); },
  boom(big) { if (!live() || !gate('boom', 45)) return; const k = big ? 1 : 0.75, p = rv(1, 0.15), d = rv(big ? 1.3 : 0.8, 0.2);
    tone('sine', 95 * p, 28, d * 0.8, 0.95 * k);                                      // sub thump
    tone('triangle', 60 * p, 32, d * 0.6, 0.5 * k, 0.01);
    hiss('lowpass', rv(5000, 0.2), 120, rv(0.18, 0.3), 0.9 * k, 0.6);                 // the crack
    hiss('lowpass', rv(1400, 0.25), 70, d, 0.75 * k, 0.9, 0.03);                      // debris rumble
    hiss('bandpass', rv(700, 0.3), 150, d * 0.7, 0.35 * k, 1.5, 0.08);
    const n = big ? 7 : 4; for (let i = 0; i < n; i++) hiss('highpass', rv(3500, 0.4), 1800, rv(0.04, 0.5), rv(0.16, 0.4) * k, 1, 0.06 + Math.random() * d * 0.5); },   // crackle
  missile() { if (!live()) return; const p = rv(1, 0.1); hiss('bandpass', 500 * p, 3000 * p, rv(0.6, 0.15), 0.35, 2); tone('sawtooth', 220 * p, 1000 * p, 0.55, 0.09); hiss('lowpass', 800, 200, 0.3, 0.3, 0.7); },
  ring() { if (!live() || !gate('ring', 120)) return; const r = pick([1, 1.122, 1.26]); tone('triangle', 1318.5 * r, 1318.5 * r, 0.18, 0.16); tone('triangle', 1975.5 * r, 1975.5 * r, 0.3, 0.13, 0.07); },
  hurt() { if (!live() || !gate('hurt', 150)) return; const p = rv(1, 0.15); tone('sine', 160 * p, 50, 0.25, 0.5); hiss('lowpass', rv(1800, 0.2), 180, rv(0.3, 0.2), 0.45, 0.8); tone('sawtooth', 320 * p, 120, 0.12, 0.08); },
  scrape() { if (!live() || !gate('scrape', 200)) return; hiss('bandpass', rv(3000, 0.2), rv(1500, 0.2), rv(0.35, 0.2), 0.3, 3); hiss('highpass', 5000, 3000, 0.25, 0.12, 0.8); },
  jump() { if (!live()) return; hiss('bandpass', rv(300, 0.2), rv(2400, 0.15), 0.6, 0.35, 1.2); tone('sine', rv(160, 0.1), 60, 0.3, 0.35); },
  ignite() { if (!live()) return; hiss('lowpass', 400, rv(3500, 0.1), 0.6, 0.6, 0.7); tone('sawtooth', 40, 130, 0.7, 0.15); tone('sine', 70, 35, 0.5, 0.5); },
  boost() { if (!live()) return; hiss('bandpass', 500, rv(4000, 0.1), 0.9, 0.45, 1); tone('sine', 80, 40, 0.5, 0.45); hiss('highpass', 3000, 6000, 0.5, 0.15, 0.7, 0.2); },
  transform() { if (!live()) return; for (let i = 0; i < 3; i++) tone('square', rv(900 - i * 180, 0.06), rv(600 - i * 120, 0.06), 0.05, 0.07, i * 0.09); hiss('bandpass', 2400, 400, 0.6, 0.3, 1.4, 0.25); tone('sine', 120, 50, 0.3, 0.3, 0.3); },
  smash() { if (!live() || !gate('smash', 70)) return; const p = rv(1, 0.15); hiss('lowpass', rv(4000, 0.2), 200, rv(0.4, 0.2), 0.6, 0.8); tone('sine', 140 * p, 45, 0.3, 0.5);
    for (let i = 0; i < 3; i++) tone('square', rv(500, 0.4), 150, 0.06, 0.05, 0.04 + Math.random() * 0.15); },
  pickup() { if (!live() || !gate('pickup', 40)) return; const n = pick([880, 988, 1047, 1175, 1319]); tone('sine', n, n * 2, 0.08, 0.08); },
  click() { if (!live() || !gate('click', 40)) return; tone('square', rv(1800, 0.05), 1200, 0.03, 0.04); },
};

/** test probe: the output level (RMS) right now, and how often each one-shot fired */
for (const k of Object.keys(sfx)) { const f = sfx[k]; sfx[k] = (...a) => { fired[k] = (fired[k] || 0) + 1; return f(...a); }; }
let an = null;
export function probe() { if (!ctx) return { state: 'none' }; if (!an) { an = ctx.createAnalyser(); an.fftSize = 2048; sfxOut.connect(an); musOut.connect(an); }
  const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let r = 0; for (const v of d) r += v * v; return { state: ctx.state, rms: Math.sqrt(r / d.length), fired: { ...fired }, musicStep: step, sfx: sfxOnV, music: musOnV, musicPos: cur ? +(cur.src ? (ctx.currentTime - cur.t0) % cur.buf.duration : cur.pos || 0).toFixed(2) : null, musicPaused: mPaused }; }
