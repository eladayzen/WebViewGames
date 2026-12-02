// BIG CALL-OUTS, in the Sewer Shred / Wagon Rampage voice: one or two words,
// Bangers, ink outline, slammed in and gone. They are for the moments a child
// standing back from the screen should notice without reading anything --
// the run starting, the last heart -- and they never block input.
//
// One at a time. A queue, not a stack: two call-outs on top of each other are
// two things nobody can read.

let el = null;
const queue = [];
let busyUntil = 0;

/**
 * @param {string} text   the word(s), shown big
 * @param {object} [o]
 * @param {string} [o.sub]   a smaller line under it
 * @param {'go'|'warn'|'info'} [o.kind]  colour
 * @param {number} [o.ms]    how long it stays, including the slam in/out
 */
export function banner(text, o = {}) {
  queue.push({ text, sub: o.sub || '', kind: o.kind || 'info', ms: o.ms || 1300 });
  pump();
}

export function clearBanners() {
  queue.length = 0;
  busyUntil = 0;
  if (el) el.className = '';
}

function pump() {
  if (!el) el = document.getElementById('banner');
  if (!el || !queue.length) return;
  const now = performance.now();
  if (now < busyUntil) { setTimeout(pump, busyUntil - now + 10); return; }
  const b = queue.shift();
  el.innerHTML = `<b>${b.text}</b>${b.sub ? `<small>${b.sub}</small>` : ''}`;
  el.style.setProperty('--ms', `${b.ms}ms`);
  el.className = '';
  void el.offsetWidth;                       // restart the animation
  el.className = `on ${b.kind}`;
  busyUntil = now + b.ms;
  if (queue.length) setTimeout(pump, b.ms + 10);
}
