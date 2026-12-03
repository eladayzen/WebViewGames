// THE TIME JUMP BETWEEN ROOMS (Direction 2, 30 Nov): while the screen is black after a room, Raphael is carried to the next room through a
// tunnel of light. His portrait sits in a ring with one segment per room (the cleared ones lit, the new one lighting up as he arrives).
// It replaces the old map of doors and the walking turtle. The run still sends the same travelStart event: { level, from, to, rooms }.
import { levelMeta } from '../core/story.js';
import { play as sfx } from '../audio.js';

export function createTravel() {
  const root = document.getElementById('travel');
  let timers = [];
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  const ring = (e, arrived) => {
    const n = e.rooms, gap = 9, span = 360 / n, R = 46;
    const pt = (a) => `${(50 + R * Math.cos((a - 90) * Math.PI / 180)).toFixed(2)} ${(50 + R * Math.sin((a - 90) * Math.PI / 180)).toFixed(2)}`;
    let d = '';
    for (let i = 0; i < n; i++) {
      const st = i <= e.from ? 'done' : i === e.to ? (arrived ? 'now' : 'next') : 'todo';
      d += `<path class="seg ${st}" d="M ${pt(i * span + gap / 2)} A ${R} ${R} 0 0 1 ${pt((i + 1) * span - gap / 2)}"/>`;
    }
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${d}</svg>`;
  };

  /** `e` is the run's travelStart event: { level, from, to, rooms }. */
  function show(e) {
    if (!root) return;
    clear();
    const meta = levelMeta(e.level);
    root.innerHTML =
      `<div class="jump"><div class="jump-rays"></div><div class="jump-rings"><i></i><i></i><i></i><i></i></div>` +
      `<div class="jump-title"><span data-t="JUMPING">JUMPING</span></div>` +
      `<div class="jump-sub">ROOM ${e.from + 1} &#9656; ROOM ${e.to + 1} / ${e.rooms}</div>` +
      `<div class="jump-core"><div class="jump-ring">${ring(e, false)}</div><img src="ui/head-raph.png" alt=""></div>` +
      `<div class="jump-place">LV ${e.level} &middot; ${meta.name}</div></div>`;
    root.classList.remove('hidden');
    sfx('warp');
    // the new room lights up when he arrives
    timers.push(setTimeout(() => { const r = root.querySelector('.jump-ring'); if (r) r.innerHTML = ring(e, true); root.classList.add('arrived'); sfx('collect'); }, 1500));
    root.classList.remove('arrived');
  }

  function hide() { clear(); root?.classList.add('hidden'); root?.classList.remove('arrived'); }
  return { show, hide };
}
