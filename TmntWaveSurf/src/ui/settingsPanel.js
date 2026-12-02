// Player settings (gear button, top-right chrome row).
//
// TEMPLATE FILE, like devUnlock.js. Every GoBalance web game should carry the
// same separation: a GEAR that players are meant to open, and a WRENCH that is
// unlocked by gesture and holds only developer tools. Mixing them is how a
// player ends up one tap from invincibility, and how a developer ends up
// hunting for sensitivity behind a secret.
//
// WHAT BELONGS HERE: anything a player could reasonably want to change about
// how the game plays for them. Sensitivity is the one every board game shares,
// because the right lean for an adult is not the right lean for a child.
//
// WHAT DOES NOT: anything that skips content, removes a failure condition or
// only makes sense to someone reading the source. Those go in the dev panel.
//
// SENSITIVITY IS THE HOST'S, not ours. `GoBalance.setSensitivity(0..100)` --
// higher reacts to a smaller lean -- is applied on the Unity side to the board
// reading itself, before the page ever sees it. A game must not also scale the
// sensor value, or the two compound and the setting stops meaning what it says.

const PREF_KEY = 'gobalance:settings';
const DEFAULT_SENSITIVITY = 55;

function loadPrefs() {
  try {
    const raw = window.localStorage.getItem(PREF_KEY);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch (err) {
    return {};
  }
}

function savePrefs(p) {
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch (err) {
    /* restricted WebView: the session still behaves correctly */
  }
}

const GEAR = '&#9881;';

/**
 * @param {Document} doc
 * @param {object} opts
 *   @param {(percent:number)=>void} [opts.onSensitivity] extra hook for a game
 *          that wants to know; the host call is made here regardless.
 *   @param {object} [opts.audio] the game's audio layer, if it has one:
 *          `{ isMusicOn, setMusicOn, isSfxOn, setSfxOn }`. Supplying it adds a
 *          SOUND section; omitting it leaves a sensitivity-only panel. Optional
 *          precisely so this file stays a template — a game with no audio is
 *          not a game with a broken settings panel.
 */
export function createSettingsPanel(doc, opts = {}) {
  const prefs = loadPrefs();
  // Sections register a repaint here, so opening the panel always shows the
  // truth no matter who changed it last -- the game, a hotkey, or the host.
  const repaintHooks = [];
  let sensitivity =
    typeof prefs.sensitivity === 'number' ? prefs.sensitivity : DEFAULT_SENSITIVITY;

  const btn = doc.createElement('button');
  btn.id = 'settings-button';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Settings');
  btn.innerHTML = GEAR;

  const panel = doc.createElement('div');
  panel.id = 'settings-panel';
  panel.className = 'hidden';

  const title = doc.createElement('div');
  title.className = 'settings-section';
  title.textContent = 'BOARD SENSITIVITY';
  panel.appendChild(title);

  const note = doc.createElement('div');
  note.className = 'settings-note';
  note.textContent = 'Higher reacts to a smaller lean.';
  panel.appendChild(note);

  // 2026-12-02: the app can also play with the phone alone (its accelerometer mode).
  // That mode reads the phone lying flat as centre, and a phone reaches full lean
  // with a much smaller tilt than a board, so say both here.
  const phone = doc.createElement('div');
  phone.className = 'settings-note';
  phone.textContent = 'No board? Lay the phone flat, screen up, and tilt it. Too jumpy? Lower the number.';
  panel.appendChild(phone);

  const row = doc.createElement('div');
  row.className = 'settings-row';
  const minus = doc.createElement('button');
  minus.type = 'button';
  minus.className = 'settings-step';
  minus.textContent = '−';
  const value = doc.createElement('span');
  value.className = 'settings-value';
  const plus = doc.createElement('button');
  plus.type = 'button';
  plus.className = 'settings-step';
  plus.textContent = '+';
  row.appendChild(minus);
  row.appendChild(value);
  row.appendChild(plus);
  panel.appendChild(row);

  function apply(next, persist) {
    // Steps of 5 across 10..100. A slider would be finer and much worse here:
    // this is set while standing on a board, often by a parent, and a coarse
    // control you can hit is better than a precise one you cannot.
    sensitivity = Math.max(10, Math.min(100, Math.round(next / 5) * 5));
    value.textContent = String(sensitivity);
    if (window.GoBalance && typeof window.GoBalance.setSensitivity === 'function') {
      window.GoBalance.setSensitivity(sensitivity);
    } else if (window.Unity) {
      // Legacy path, still supported by the host and still used by older games.
      window.Unity.call('gb:sensitivity:' + sensitivity);
    }
    if (opts.onSensitivity) opts.onSensitivity(sensitivity);
    if (persist) savePrefs({ ...loadPrefs(), sensitivity });
  }

  minus.addEventListener('click', (e) => { e.stopPropagation(); apply(sensitivity - 5, true); });
  plus.addEventListener('click', (e) => { e.stopPropagation(); apply(sensitivity + 5, true); });

  function setOpen(open) {
    if (open) repaintHooks.forEach((fn) => fn());
    panel.classList.toggle('hidden', !open);
    btn.classList.toggle('on', open);
  }
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(panel.classList.contains('hidden'));
  });
  doc.addEventListener('click', () => setOpen(false));

  // ---- CONTROLS, when the game offers a choice (e.g. which lean axis) -------
  // opts.controls = { title, options: [{ id, label, icon (svg path) }], get(), set(id) }
  if (opts.controls) {
    const c = opts.controls;
    const ct = doc.createElement('div');
    ct.className = 'settings-section settings-section-later';
    ct.textContent = c.title || 'CONTROLS';
    panel.appendChild(ct);
    const box = doc.createElement('div');
    box.className = 'settings-choice';
    const btns = c.options.map((o) => {
      const b = doc.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', o.label); b.title = o.label;
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${o.icon}"/></svg>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); c.set(o.id); paintC(); });
      box.appendChild(b);
      return [o.id, b];
    });
    const paintC = () => btns.forEach(([id, b]) => b.classList.toggle('on', c.get() === id));
    paintC();
    panel.appendChild(box);
    repaintHooks.push(paintC);
  }

  // ---- SOUND, when the game passes its audio layer in ---------------------
  //
  // MOVED HERE FROM ITS OWN BUTTON (Amit: "we have the audio button which opens
  // the audio settings and we have the settings button... remove the audio
  // button and insert the audio settings into the settings panel"). Two buttons
  // that both open a panel of player preferences are really one button and a
  // longer panel, and the chrome row is the most expensive space on a screen a
  // child plays standing up.
  //
  // MUSIC AND EFFECTS STAY SEPARATE ROWS. They are separately wanted -- people
  // want the game's feedback while listening to their own music -- and a game
  // offering only all-or-nothing gets silenced entirely by anyone who dislikes
  // its soundtrack.
  if (opts.audio) {
    const a = opts.audio;
    const soundTitle = doc.createElement('div');
    soundTitle.className = 'settings-section settings-section-later';
    soundTitle.textContent = 'SOUND';
    panel.appendChild(soundTitle);

    const painters = [];
    const rows = [
      { label: 'Music', get: a.isMusicOn, set: a.setMusicOn },
      { label: 'Sound effects', get: a.isSfxOn, set: a.setSfxOn },
    ];
    for (const r of rows) {
      if (typeof r.get !== 'function' || typeof r.set !== 'function') continue;
      const row = doc.createElement('button');
      row.type = 'button';
      row.className = 'sound-row';
      const label = doc.createElement('span');
      label.className = 'sound-label';
      label.textContent = r.label;
      const state = doc.createElement('span');
      state.className = 'sound-state';
      row.appendChild(label);
      row.appendChild(state);
      const paint = () => {
        const on = !!r.get();
        state.textContent = on ? 'On' : 'Off';
        row.classList.toggle('on', on);
        row.setAttribute('aria-pressed', on ? 'true' : 'false');
      };
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        r.set(!r.get());
        painters.forEach((fn) => fn());
      });
      painters.push(paint);
      paint();
      panel.appendChild(row);
    }
    repaintHooks.push(() => painters.forEach((fn) => fn()));
  }

  // Push the stored value to the host on boot, so a setting made last session
  // is in force before the first lean rather than after the first adjustment.
  apply(sensitivity, false);

  return { button: btn, panel, close: () => setOpen(false) };
}
