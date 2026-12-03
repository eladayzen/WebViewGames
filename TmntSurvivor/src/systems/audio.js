// SOUND AND MUSIC (3 Dec, Elad: "lets do quick audio and music work").
//
// Eleven Kolbo clips (elevenlabs-sfx-v3) and one Suno v6 loop, in
// assets/audio/. Everything is best-effort: a clip that fails to load, or a
// browser that will not make a context, is silence -- never an error.
//
// WebAudio rather than <audio>: a fresh BufferSource per play, so two kills in
// the same frame both sound instead of one restarting the other.
//
// AUTOPLAY. Browsers and WebViews hold audio until a real gesture. The context
// is resumed on the first pointer/touch/key, and also tried at boot -- a
// WebView that allows autoplay (the board player may never touch the screen)
// then starts the music without waiting for a tap that may never come.
//
// The SETTINGS switches (ui/settings.js) are read live: music off stops the
// bed at once, sfx off silences new clips.

import { isOn, volume, onSettingChange } from '../ui/settings.js';

const url = (f) => new URL(`../../assets/audio/${f}`, import.meta.url).href;

// gap = minimum seconds between plays of the same clip, so a horde dying in
// one frame is one "poof", not forty stacked into a roar. rate = random pitch
// spread, so repeats do not sound like a loop.
const CLIPS = {
  slash:    { file: 'sfx_slash.mp3',    vol: 0.45, gap: 0.09, rate: 0.10 },
  fire:     { file: 'sfx_throw.mp3',    vol: 0.30, gap: 0.10, rate: 0.12 },
  hit:      { file: 'sfx_hit.mp3',      vol: 0.40, gap: 0.07, rate: 0.15 },
  kill:     { file: 'sfx_kill.mp3',     vol: 0.55, gap: 0.06, rate: 0.12 },
  gem:      { file: 'sfx_gem.mp3',      vol: 0.40, gap: 0.05, rate: 0.08 },
  heart:    { file: 'sfx_heart.mp3',    vol: 0.75, gap: 0.30, rate: 0 },
  hurt:     { file: 'sfx_hurt.mp3',     vol: 0.85, gap: 0.30, rate: 0.04 },
  levelup:  { file: 'sfx_levelup.mp3',  vol: 0.80, gap: 0.50, rate: 0 },
  pick:     { file: 'sfx_pick.mp3',     vol: 0.80, gap: 0.30, rate: 0 },
  gameover: { file: 'sfx_gameover.mp3', vol: 0.85, gap: 1.00, rate: 0 },
  tap:      { file: 'sfx_tap.mp3',      vol: 0.55, gap: 0.05, rate: 0.05 },
};
const MUSIC_FILE = 'music.m4a';
// Gains at 100% on the settings sliders. Music is kept under the effects:
// the default 70% lands at 0.35, about where the first pass sat.
const MUSIC_MAX = 0.5;
const SFX_MAX = 0.9;
const DUCK = 0.33;               // music x this while paused / on a menu

let ctx = null, sfxBus = null, musicBus = null;
const buffers = {}, last = {};
let musicBuf = null, musicSrc = null, wantMusic = false, ducked = false, musicEnd = 0;

/** Seconds to the last sample that is still music, ignoring a silent tail. */
function audibleEnd(buf) {
  const ch = buf.getChannelData(0);
  let i = ch.length - 1;
  while (i > 0 && Math.abs(ch[i]) < 0.02) i--;
  return Math.max(1, i / buf.sampleRate);
}

function getCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_MAX * volume('sfx'); sfxBus.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(ctx.destination);
    ctx.onstatechange = () => { if (ctx.state === 'running') syncMusic(); };
    loadAll();
  } catch { ctx = null; }
  return ctx;
}

async function decode(file) {
  const res = await fetch(url(file));
  return ctx.decodeAudioData(await res.arrayBuffer());
}

async function loadAll() {
  // Music first: it is the one a player notices missing.
  try {
    musicBuf = await decode(MUSIC_FILE);
    musicEnd = audibleEnd(musicBuf);
    syncMusic();
  } catch { /* silent */ }
  await Promise.all(Object.entries(CLIPS).map(async ([k, c]) => {
    try { buffers[k] = await decode(c.file); } catch { /* silent */ }
  }));
}

function resume() {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

/** Play a named effect. Cheap to call every frame: it is rate-limited per clip. */
export function play(name) {
  if (!isOn('sfx') || !ctx || ctx.state !== 'running') return;
  const c = CLIPS[name], buf = buffers[name];
  if (!c || !buf) return;
  const t = ctx.currentTime;
  if (t - (last[name] ?? -9) < c.gap) return;
  last[name] = t;
  try {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * c.rate;
    const g = ctx.createGain();
    g.gain.value = c.vol;
    src.connect(g); g.connect(sfxBus); src.start();
  } catch { /* silent */ }
}

function musicTarget() { return MUSIC_MAX * volume('music') * (ducked ? DUCK : 1); }

function syncMusic() {
  if (!ctx || !musicBuf || ctx.state !== 'running') return;
  const should = wantMusic && isOn('music');
  const t = ctx.currentTime;
  if (should && !musicSrc) {
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = musicBuf;
    musicSrc.loop = true;
    // The Suno take ends in ~0.5 s of silence (measured 3 Dec); looping the
    // whole buffer would leave a hole every 89 s. Loop to the last sound.
    musicSrc.loopStart = 0;
    musicSrc.loopEnd = musicEnd;
    musicSrc.connect(musicBus);
    musicSrc.start();
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(0, t);
    musicBus.gain.linearRampToValueAtTime(musicTarget(), t + 1.2);
  } else if (!should && musicSrc) {
    const s = musicSrc; musicSrc = null;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(0, t + 0.4);
    try { s.stop(t + 0.45); } catch { /* already stopped */ }
  } else if (musicSrc) {
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setValueAtTime(musicBus.gain.value, t);
    musicBus.gain.linearRampToValueAtTime(musicTarget(), t + 0.3);
  }
}

/** The bed plays while a run is on; off on the game-over card. */
export function setMusicPlaying(on) { wantMusic = !!on; getCtx(); syncMusic(); }

/** Quieter under the pause / settings / quit cards, full again on resume. */
export function duckMusic(on) { ducked = !!on; syncMusic(); }

if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) {
    window.addEventListener(ev, resume, { passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') ctx.suspend().catch(() => {});
    else resume();
  });
  // Every button in the game taps, without each one being wired.
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('button')) play('tap');
  }, true);
  onSettingChange((name) => {
    if (name === 'music' || name === 'musicVol') syncMusic();
    if (name === 'sfxVol' && sfxBus) sfxBus.gain.setTargetAtTime(SFX_MAX * volume('sfx'), ctx.currentTime, 0.03);
  });
  resume();   // a WebView that allows autoplay starts here, no tap needed
}
