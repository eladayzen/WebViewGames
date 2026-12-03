// Sound and music (added 2026-12-03).
//
// WebAudio only: each clip is decoded once and every trigger gets a fresh source
// node, so the same sound can overlap itself. No <audio> elements -- they stall
// in a mobile WebView and cut themselves off on a fast repeat.
//
// Everything is silent on failure. A missing clip, a blocked context or a
// restricted localStorage is a no-op; sound must never be able to stop a run.
//
// Two buses under one master: music and effects, switched separately from the
// settings panel (people want the feedback while they listen to their own music).
// The sea wash under the run is made here from filtered noise, not a file.
//
// The clips are reused from this repo's other games (Nova Vanguard, Skate Slice,
// Dawn Patrol, Half Shell Hustle); all were made with Kolbo. music.mp3 is
// optional: with no such file the game simply has no music bed.
const URLS = import.meta.glob('../assets/audio/*.mp3', { eager: true, query: '?url', import: 'default' });
const CLIP = {};
for (const p in URLS) CLIP[p.slice(p.lastIndexOf('/') + 1, -4)] = URLS[p];

const PREF_KEY = 'tmntwavesurf:audio';
const MUSIC_GAIN = 0.34, SFX_GAIN = 0.9, WASH_GAIN = 0.05;
// per-clip level, and the shortest gap between two plays of the same clip
const MIX = { pick: [0.55, 0.05], special: [0.7, 0.05], life: [0.8, 0], ooze: [0.9, 0], throw: [0.4, 0.07], throw_big: [0.55, 0.07],
  pellet: [0.16, 0.2], boss_hit: [0.5, 0.06], boss_ko: [1, 0], boss_in: [0.7, 0], boss_shot: [0.45, 0.1], hurt: [0.9, 0],
  wipeout: [0.9, 0], tick: [0.6, 0], go: [0.8, 0], win: [0.9, 0], fanfare: [0.9, 0], tap: [0.5, 0.05], bubble: [0.6, 0], whoosh: [0.5, 0], sting: [0.55, 0], launch: [0.4, 0.25], land: [0.45, 0.25] };
const ALIAS = { pellet: 'throw', bubble: 'pick', whoosh: 'launch', sting: 'boss_in' };

let ctx = null, master = null, musicBus = null, sfxBus = null;
let musicSrc = null, washOn = false, held = false;
const buffers = {}, lastAt = {}, played = {};
let musicOn = true, sfxOn = true;
try { const p = JSON.parse(window.localStorage.getItem(PREF_KEY) || '{}'); if (p.music === false) musicOn = false; if (p.sfx === false) sfxOn = false; } catch (e) { /* defaults */ }
const save = () => { try { window.localStorage.setItem(PREF_KEY, JSON.stringify({ music: musicOn, sfx: sfxOn })); } catch (e) { /* session only */ } };

// A browser keeps the context asleep until the first tap or key, and the game opens on the story frame
// with no gesture yet. So the last sound asked for while asleep is kept, and played on waking if it is
// still fresh (the frame or card it belongs to is still on screen).
let waiting = null;
function flush() {
  const w = waiting; waiting = null;
  if (w && ctx && ctx.state === 'running' && Date.now() - w.at < 8000) sfx(w.name, w.scale, w.rate);
}
const wake = () => { if (ctx && !held && ctx.state === 'suspended') ctx.resume().catch(() => {}); };

async function load(name) {
  try {
    const res = await fetch(CLIP[name]);
    if (!res.ok) return;
    buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch (e) { /* missing or undecodable: silent */ }
}

function startMusic() {
  if (!ctx || musicSrc || !buffers.music) return;
  try {
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = buffers.music; musicSrc.loop = true;
    musicSrc.connect(musicBus); musicSrc.start();
  } catch (e) { musicSrc = null; }
}

/** The sea under the run: looped brown noise through a low-pass that breathes slowly. */
function startWash() {
  if (!ctx || washOn) return;
  try {
    const n = ctx.sampleRate * 4, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let v = 0;
    for (let i = 0; i < n; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
    for (let i = 0; i < 2000; i++) { const k = i / 2000; d[i] = d[i] * k + d[n - 2000 + i] * (1 - k); }   // crossfade the loop point
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.loopEnd = (n - 2000) / ctx.sampleRate;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = 0.13; depth.gain.value = 320;
    lfo.connect(depth).connect(lp.frequency);
    const g = ctx.createGain(); g.gain.value = WASH_GAIN;
    src.connect(lp).connect(g).connect(sfxBus);
    src.start(); lfo.start(); washOn = true;
  } catch (e) { /* no wash */ }
}

export function initAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || ctx) return;
  try {
    ctx = new AC();
    master = ctx.createGain(); master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? MUSIC_GAIN : 0; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? SFX_GAIN : 0; sfxBus.connect(master);
  } catch (e) { ctx = null; return; }
  // A browser (and a WebView) keeps the context suspended until a real gesture.
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, wake, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') ctx.suspend().catch(() => {}); else wake();
  });
  ctx.onstatechange = flush;
  wake();   // where the host allows sound without a gesture (some WebViews do), start at once
  startWash();
  const names = Object.keys(CLIP).filter((n) => n !== 'music');
  Promise.all(names.map(load)).then(() => (CLIP.music ? load('music') : null)).then(startMusic);   // effects first, the big file last
}

/** Play a clip by name. `scale` multiplies its mix level; `rate` shifts its pitch. */
export function sfx(name, scale = 1, rate = 1) {
  // Not while the context is still waiting for its first gesture: sounds started on a suspended
  // context all play at once the moment it wakes.
  if (!ctx || !sfxOn || held) return;
  if (ctx.state !== 'running') { waiting = { name, scale, rate, at: Date.now() }; return; }   // keep only the latest; see flush()
  const m = MIX[name] || [0.7, 0], buf = buffers[ALIAS[name] || name];
  if (!buf) return;
  const now = ctx.currentTime;
  if (m[1] && now - (lastAt[name] || -9) < m[1]) return;
  lastAt[name] = now;
  try {
    const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = m[0] * scale;
    src.connect(g).connect(sfxBus); src.start();
    played[name] = (played[name] || 0) + 1;
  } catch (e) { /* never fatal */ }
}

/** Pause freezes everything, sound included. suspend() is always issued so it lands behind any pending resume. */
export function holdAudio(on) {
  held = !!on;
  if (!ctx) return;
  if (held) ctx.suspend().catch(() => {}); else if (document.visibilityState !== 'hidden') ctx.resume().catch(() => {});
}

export const isMusicOn = () => musicOn;
export const isSfxOn = () => sfxOn;
export function setMusicOn(next) {
  musicOn = !!next; save();
  if (musicBus) musicBus.gain.value = musicOn ? MUSIC_GAIN : 0;
  if (musicOn) wake();
}
export function setSfxOn(next) {
  sfxOn = !!next; save();
  if (sfxBus) sfxBus.gain.value = sfxOn ? SFX_GAIN : 0;
  if (sfxOn) wake();
}
/** For tests: what is loaded and what state the context is in. */
export const audioStats = () => ({ state: ctx ? ctx.state : 'none', time: ctx ? +ctx.currentTime.toFixed(2) : 0, clips: Object.keys(buffers).sort(), music: !!musicSrc, wash: washOn, musicOn, sfxOn, held, played: { ...played } });
