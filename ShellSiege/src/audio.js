// SOUND EFFECTS: a small WebAudio layer (Elad, 29 Nov: "lets feel it with gameplay"). Pilot set of six clips in public/sfx/.
// Everything is best-effort: a clip that fails to load, or a browser that will not make a context, is silence, never an error.
// Browsers (and the Unity WebView) hold audio until a real touch, so the context is created and resumed on the first one.
// ?sfx=0 turns it off for a session; localStorage 'ss:sfx' = '0' turns it off for the device.
const CLIPS = {
  throw:      { file: 'throw',      vol: 0.55, gap: 0.07, rate: 0.12 },   // gap = min seconds between plays; rate = random pitch spread
  hit:        { file: 'hit',        vol: 0.5,  gap: 0.06, rate: 0.14 },
  defeated:   { file: 'defeated',   vol: 0.7,  gap: 0.05, rate: 0.10 },
  hurt:       { file: 'hurt',       vol: 0.85, gap: 0.25, rate: 0.04 },
  roomClear:  { file: 'room-clear', vol: 0.8,  gap: 1.0,  rate: 0 },
  tap:        { file: 'button-tap', vol: 0.6,  gap: 0.05, rate: 0.05 },
  // THE UI SCENES (Elad, 3 Dec: "all ui scenes should have audio"). Kolbo ElevenLabs SFX v3, about 1 credit each.
  warp:       { file: 'warp',        vol: 0.6,  gap: 0.8, rate: 0 },    // the time jump between rooms and levels
  reel:       { file: 'reel',        vol: 0.5,  gap: 0.8, rate: 0 },    // the giveaway's slot reel spinning
  reveal:     { file: 'reveal',      vol: 0.75, gap: 0.5, rate: 0 },    // ...and slamming on the ability
  collect:    { file: 'collect',     vol: 0.6,  gap: 0.2, rate: 0.04 }, // the ability lands in its slot; a room lights up on the jump ring
  levelClear: { file: 'level-clear', vol: 0.75, gap: 2.0, rate: 0 },
  gameOver:   { file: 'game-over',   vol: 0.75, gap: 2.0, rate: 0 },
  start:      { file: 'start',       vol: 0.7,  gap: 1.0, rate: 0 },    // the title's start button
  banner:     { file: 'banner',      vol: 0.5,  gap: 0.4, rate: 0 },    // "ROOM n" sliding in
};

let ctx = null, master = null;
const buffers = {}, last = {};
let on = true;
try { on = !/[?&]sfx=0/.test(location.search) && localStorage.getItem('ss:sfx') !== '0'; } catch (e) {}

function getCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    loadAll();
  } catch (e) { ctx = null; }
  return ctx;
}

async function loadAll() {
  for (const [k, c] of Object.entries(CLIPS)) {
    try {
      const res = await fetch(`/sfx/${c.file}.mp3`);
      buffers[k] = await ctx.decodeAudioData(await res.arrayBuffer());
    } catch (e) { /* silent */ }
  }
}

function unlock() {
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') unlock(); });
  // every button in the game gets the tap sound (the quit X, pause, cards...), without each one being wired
  document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('button, .choice-card, .sl-card')) play('tap'); }, true);
}

/** Play a named clip. Cheap to call every frame: it is rate-limited per clip. */
export function play(name) {
  if (!on || !ctx || ctx.state !== 'running') return;
  const c = CLIPS[name], buf = buffers[name];
  if (!c || !buf) return;
  const t = ctx.currentTime;
  if (t - (last[name] || -9) < c.gap) return;
  last[name] = t;
  try {
    const src = ctx.createBufferSource(); src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * c.rate;
    const g = ctx.createGain(); g.gain.value = c.vol;
    src.connect(g); g.connect(master); src.start();
  } catch (e) { /* silent */ }
}

export function setSfxOn(v) { on = !!v; try { localStorage.setItem('ss:sfx', on ? '1' : '0'); } catch (e) {} }
export function sfxOn() { return on; }

// MUSIC (Elad, 3 Dec: "settings button ... music on/off, sfx on/off"). Two Kolbo/Suno tracks in rotation (Elad: "great music. you
// should have another one, a bit less upbeat, in that vibe, to rotate with it"): the funky theme, then the chill one, then the theme...
// STREAMED through one <audio> element, not decoded: a decoded two-minute track is ~40 MB of floats, too much for a cheap phone.
// The element feeds a gain node so switching music off is a fade. Starts on the first touch. localStorage 'ss:music' = '0' is off.
// Both Suno takes of each track are kept in art-candidates/music/ (not shipped); the first take of each is the one in public/music/.
const QS_A = typeof location === 'undefined' ? '' : location.search;
const MUSIC = { tracks: ['/music/theme.mp3', '/music/chill.mp3'], vol: 0.32, fade: 0.6 };
let musicOn = true, musicGain = null, musicEl = null, trackIdx = 0;
let musicHeld = false;      // the PAUSE button holds the music (Elad, 3 Dec: "pause should pause music, unpause should unpause it")
try { musicOn = !/[?&]music=0/.test(QS_A) && localStorage.getItem('ss:music') !== '0'; } catch (e) {}

function startMusic() {
  const c = getCtx();
  if (!c || !musicOn || musicHeld) return;
  if (!musicEl) {
    try {
      musicEl = new Audio(); musicEl.preload = 'auto'; musicEl.src = MUSIC.tracks[trackIdx];
      musicEl.addEventListener('ended', () => { trackIdx = (trackIdx + 1) % MUSIC.tracks.length; musicEl.src = MUSIC.tracks[trackIdx]; if (musicOn && !musicHeld) musicEl.play().catch(() => {}); });
      try {
        musicGain = c.createGain(); musicGain.gain.value = 0; musicGain.connect(c.destination);
        c.createMediaElementSource(musicEl).connect(musicGain);
      } catch (e) { musicGain = null; musicEl.volume = MUSIC.vol; }      // no WebAudio routing: plain element volume (no fade)
    } catch (e) { musicEl = null; return; }
  }
  if (musicEl.paused) musicEl.play().catch(() => {});
  fadeMusic();
}
function fadeMusic() {
  if (!musicEl) return;
  const audible = musicOn && !musicHeld;
  if (!musicGain || !ctx) { if (!audible) musicEl.pause(); return; }
  const t = ctx.currentTime, g = musicGain.gain;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(audible ? MUSIC.vol : 0, t + (musicHeld ? 0.25 : MUSIC.fade));
  clearTimeout(fadeMusic.t);
  if (!audible) fadeMusic.t = setTimeout(() => { if (!musicOn || musicHeld) musicEl.pause(); }, (musicHeld ? 0.25 : MUSIC.fade) * 1000 + 50);      // off means stopped, not playing silently
}
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'touchstart', 'keydown']) window.addEventListener(ev, () => { unlock(); startMusic(); }, { passive: true });

export function setMusicOn(v) {
  musicOn = !!v;
  try { localStorage.setItem('ss:music', musicOn ? '1' : '0'); } catch (e) {}
  if (musicOn) startMusic();
  fadeMusic();
}
export function musicIsOn() { return musicOn; }
/** Pause / resume the music where it is (the pause button). Resuming picks up at the same point in the track. */
export function holdMusic(v) {
  musicHeld = !!v;
  if (!musicHeld) startMusic(); else fadeMusic();
}
