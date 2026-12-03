// PLAYER SETTINGS: music on/off, sounds on/off, and a volume for each.
//
// systems/audio.js reads these live: `isOn('music')` / `isOn('sfx')` and
// `volume('music')` / `volume('sfx')` (0..1). Music starts at 70% (Elad,
// 3 Dec); sounds at full.
//
// Remembered per device in localStorage. Every access is guarded: a WebView
// with storage blocked, or a private window, must still play -- it just
// forgets the choice next time.

const KEY = 'tmntSurvivor.settings.v1';
const DEFAULTS = { music: true, sfx: true, musicVol: 0.7, sfxVol: 1 };

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : {};
    return { ...DEFAULTS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch { return { ...DEFAULTS }; }
}

const state = load();
const listeners = new Set();

export function isOn(name) { return !!state[name]; }

/** 0..1 for 'music' or 'sfx'. */
export function volume(name) {
  const v = Number(state[`${name}Vol`]);
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : DEFAULTS[`${name}Vol`];
}

export function setVolume(name, v) {
  const key = `${name}Vol`;
  if (!(key in DEFAULTS)) return;
  state[key] = Math.min(1, Math.max(0, Number(v) || 0));
  save();
  listeners.forEach((fn) => fn(key, state[key]));
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* forgets next time, plays now */ }
}

export function setSetting(name, on) {
  if (!(name in DEFAULTS)) return;
  state[name] = !!on;
  save();
  listeners.forEach((fn) => fn(name, state[name]));
}

export function toggleSetting(name) { setSetting(name, !isOn(name)); }

/** Audio code subscribes here to react the moment a switch is flipped. */
export function onSettingChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
