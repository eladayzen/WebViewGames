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
