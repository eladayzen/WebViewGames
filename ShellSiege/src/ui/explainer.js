// THE FIGHT EXPLAINER (Direction 2 screen 10, 30 Nov): shown ONCE, over the first room of a new game, in four steps. It waits for GOT IT
// (the world is paused behind it). "Seen" is remembered on the device (localStorage, guarded: where it is unavailable it just shows again).
const KEY = 'shellsiege.explained';
export const seenExplainer = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

const STEPS = [
  // No board: the app feeds the phone's tilt in instead, and its rest position is FLAT (a phone held upright reads as a full lean).
  ['LEAN TO MOVE', 'Tilt the board, or lay the phone flat and tilt it. Raph runs where you lean.'],
  ['RAPH THROWS BY HIMSELF', 'He aims at the nearest enemy. Just keep moving.'],
  ["GRAB DONNIE'S DROPS", 'Weapons are temporary, a small boost.'],
  ['CLEAR THE ROOM', 'Defeat every hostile to open the next jump.'],
];

export function showExplainer() {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'explainer';
    el.innerHTML = `<div class="ex-head"><span>HOW TO FIGHT</span></div><div class="ex-grid">` +
      STEPS.map(([t, s], i) => `<div class="ex-step"><i>${i + 1}</i><b>${t}</b><span>${s}</span></div>`).join('') +
      `</div><button type="button" class="ex-go">GOT IT</button>`;
    document.body.appendChild(el);
    const done = () => { try { localStorage.setItem(KEY, '1'); } catch { /* no storage: it will show again */ } el.remove(); resolve(); };
    el.querySelector('.ex-go').addEventListener('click', done);
  });
}
