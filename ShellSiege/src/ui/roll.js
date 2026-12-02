// THE ROLL, drawn: a quick PIZZA WHEEL (or, every other box, a pick between two cards).
//
// All of the behaviour -- what was rolled, how long each part takes -- is in core/roll.js. This file puts the result on
// screen. The wheel has eight slices of different abilities; it spins for ROLL.spinS and stops with the rolled one under the
// pointer, then the result panel and Raphael's sheet show what it gave.
import { ABILITIES, offerable } from '../core/abilities.js';
import { ROLL } from '../core/roll.js';
import { BURN, lifeOf } from '../core/burn.js';
import { iconFor } from './icons.js';


const SLICES = 8;

export function createRollUi() {
  const root = document.getElementById('roll-overlay');
  const wheelBox = root?.querySelector('.roll-wheelbox');
  const spinEl = root?.querySelector('.wheel-spin');
  const icon = root?.querySelector('.rr-icon');
  const label = root?.querySelector('.rr-label');
  const blurb = root?.querySelector('.rr-blurb');
  const ribbon = root?.querySelector('.rr-ribbon');
  const invEl = document.getElementById('roll-inv');
  let beatTimer = 0;
  const choiceEl = document.getElementById('roll-choice');
  let pending = null;            // (kept for the call sites; the beat below uses shownKey)
  let shownKey = null;           // the ability on the result card right now
  let ctx = { build: null, bank: {}, burn: null };
  let cur = null;                // the roll waiting for a pick
  let hover = -1, dwell = 0, armedAt = 0, picked = false, winSlice = -1;
  const api = { onPick: null };

  /** Put a chosen (or rolled) ability on the result panel and on Raphael's sheet. */
  function fill(key, build, bank) {
    const a = ABILITIES[key];
    if (icon) icon.innerHTML = iconFor(key);
    if (label) label.textContent = a.label;
    if (blurb) blurb.textContent = a.blurb;
    if (ribbon) { ribbon.textContent = a.kind === 'perm' ? 'PERMANENT' : BURN.on ? `LASTS ${lifeOf(key)} ROOMS` : 'THIS LEVEL'; ribbon.dataset.kind = a.kind; }
    pending = null;
    shownKey = key;
  }

  /**
   * THE LAST BEAT (Direction 2, 30 Nov; designed in Figma page "Build stack beat"): the icon circle flies out of the card, the rest of the card
   * shrinks away, the WHOLE BUILD STACK arrives in the middle (weapons and skills, new style) and the new icon finds its socket in it with a
   * ring pulse. No small tray, no flames. `cardEl` is the card that is leaving, `iconEl` its icon circle.
   */
  const buildEl = document.createElement('div');
  buildEl.id = 'roll-build';
  root?.appendChild(buildEl);
  // rooms left on each weapon (core/burn.js); the one being handed over is shown full
  const pips = (k, key) => {
    if (!BURN.on || ABILITIES[k].kind !== 'temp') return '';
    const n = k === key ? lifeOf(k) : (ctx.burn && ctx.burn[k]) || 0;
    if (!(n > 0)) return '';
    return `<u class="pips">${Array.from({ length: Math.max(n, lifeOf(k)) }, (_, i) => `<s class="${i < n ? 'on' : ''}"></s>`).join('')}</u>`;
  };
  const stackHtml = (build, key) => {
    const after = { ...(build || {}), [key]: ((build || {})[key] || 0) + 1 };
    const fresh = !((build || {})[key] > 0);
    const group = (kind, title) => {
      const keys = Object.keys(ABILITIES).filter((k) => ABILITIES[k].kind === kind && after[k] > 0);
      if (!keys.length) return `<div class="rb-group ${kind}"><i>${title}</i><div class="rb-slots">${'<div class="slot none"></div>'.repeat(3)}</div></div>`;      // nothing held yet: three empty sockets, so the stack always has both rows
      return `<div class="rb-group ${kind}"><i>${title}</i><div class="rb-slots">` + keys.map((k) =>
        `<div class="slot ${kind}${k === key ? (fresh ? ' incoming' : ' bump') : ''}" data-key="${k}" title="${ABILITIES[k].label}">${iconFor(k)}${k === key && !fresh ? `<b>${after[k] - 1}</b>` : after[k] > 1 ? `<b>${after[k]}</b>` : ''}${pips(k, key)}</div>`).join('') + '</div></div>';
    };
    return `<div class="rb-card"><span class="rb-tag">YOUR BUILD</span>${group('temp', BURN.on ? 'WEAPONS  ·  EACH LASTS A FEW ROOMS' : 'WEAPONS  ·  THIS LEVEL')}${group('perm', 'SKILLS  ·  PERMANENT')}</div>`;
  };
  function beat(cardEl, iconEl, key) {
    if (!key || !iconEl) return;
    // the icon lifts out as a clone on top; the card shrinks and fades behind it
    const r = iconEl.getBoundingClientRect();
    const fly = iconEl.cloneNode(true);
    fly.classList.add('rb-fly');
    Object.assign(fly.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: '0', zIndex: '70', pointerEvents: 'none' });
    document.body.appendChild(fly);
    iconEl.style.visibility = 'hidden';
    cardEl?.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.72)' }], { duration: 420, easing: 'ease-in', fill: 'forwards' });
    fly.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)', offset: 0.55 }, { transform: 'scale(1.25)' }], { duration: 520, easing: 'ease-out', fill: 'forwards' });
    // then the whole build stack arrives
    setTimeout(() => {
      buildEl.innerHTML = stackHtml(ctx.build, key);
      buildEl.classList.add('on');
    }, 480);
    // and the new icon flies to its socket
    setTimeout(() => {
      const target = buildEl.querySelector('.slot.incoming') || buildEl.querySelector(`.slot[data-key="${key}"]`);
      if (!target || !fly.isConnected) { fly.remove(); return; }
      const a = fly.getBoundingClientRect(), b = target.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const k = b.width / Math.max(1, a.width / 1.25);
      const anim = fly.animate([{ transform: 'translate(0,0) scale(1.25)' }, { transform: `translate(${dx}px, ${dy}px) scale(${k})` }], { duration: 640, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
      anim.onfinish = () => {
        fly.remove();
        target.classList.remove('incoming', 'bump');
        target.classList.add('landed');
        const bdg = target.querySelector('b'); if (bdg) bdg.textContent = String(((ctx.build || {})[key] || 0) + 1);
      };
    }, 1150);
  }

  /** The wheel: the winner on a random slice, the others filled with different abilities. */
  function buildWheel(key, build) {
    if (!spinEl) return;
    const pool = offerable(build || {}).filter((k) => k !== key && !ABILITIES[k].locked);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    winSlice = Math.floor(Math.random() * SLICES);
    const keys = [];
    for (let i = 0; i < SLICES; i++) keys.push(i === winSlice ? key : (pool.length ? pool[i % pool.length] : key));
    const step = 360 / SLICES;
    spinEl.innerHTML = keys.map((k, i) => `<div class="wslice" data-i="${i}" style="--a:${(i * step + step / 2).toFixed(1)}deg"><span>${iconFor(k)}</span></div>`).join('');
    // the slice colours (Direction 2: a steel chrono dial; it was cheese and tomato), alternating, drawn as one conic gradient
    const cols = ['#2a3548', '#35405a'];
    spinEl.style.background = `conic-gradient(${keys.map((_, i) => `${cols[i % 2]} ${i * step}deg ${(i + 1) * step}deg`).join(',')})`;
    spinEl.style.transform = 'rotate(0deg)';
    // spin: a few turns, ending with the winner's slice under the pointer at the top (slice centres are clockwise from the top)
    const end = 360 * 3 - (winSlice * step + step / 2);
    spinEl.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${end}deg)` }], { duration: ROLL.spinS * 1000, easing: 'cubic-bezier(.12,.7,.15,1)', fill: 'forwards' });
  }

  const cardHtml = (k, i) => {
    const a = ABILITIES[k];
    return `<button type="button" class="choice-card ${a.kind}" data-i="${i}" data-key="${k}"><span class="choice-icon">${iconFor(k)}</span>` +
      `<b>${a.label}</b><em>${a.blurb}</em><i class="choice-rib">${a.kind === 'perm' ? 'PERMANENT' : BURN.on ? `LASTS ${lifeOf(k)} ROOMS` : 'THIS LEVEL'}</i><u class="choice-dwell"></u></button>`;
  };
  // BETWEEN THE TWO CARDS: a left and a right arrow only (lean that way, or tap a card) -- Elad, 26 Nov: no "?"
  // ABOVE AND BELOW: a headline that says what is being picked, and one line that says how
  const ARROW = (dir) => `<svg class="arr ${dir}" viewBox="0 0 32 32" aria-hidden="true"><path d="${dir === 'l' ? 'M24 4 8 16l16 12z' : 'M8 4l16 12L8 28z'}" fill="currentColor" stroke="#14210f" stroke-width="3" stroke-linejoin="round"/></svg>`;
  const MID = `<div class="choice-mid">${ARROW('l')}${ARROW('r')}</div>`;
  const headFor = (roll) => ABILITIES[roll.choices[0]]?.kind === 'perm' ? 'Select a permanent skill' : 'Select a weapon ability';
  const HINT = '<p class="choice-hint">Tilt right or left to select</p>';

  function pick(i) {
    if (!cur || cur.key) return;
    const k = cur.choices[i === 1 ? 1 : 0];
    cur = null; hover = -1; dwell = 0; picked = true;
    // the other card goes away and the chosen one is left centred; no wheel, no box
    choiceEl?.querySelectorAll('.choice-card').forEach((c, n) => c.classList.add(n === i ? 'chosen' : 'dropped'));
    choiceEl?.classList.add('after');
    api.onPick?.(i);
    fill(k, ctx.build, ctx.bank);
    root.dataset.phase = 'picked';
    // DIRECTION 2 (30 Nov): the chosen card stays BIG in the centre, in the new style, and fades out when the pick ends. It no longer turns into
    // a small icon, flies to a cream tray and burns in (Elad: "low and small makes no sense, big in the center, lose the burn effect").
    clearTimeout(beatTimer);
    pending = null;
    beatTimer = setTimeout(() => { const c = choiceEl?.querySelector('.choice-card.chosen'); beat(c, c?.querySelector('.choice-icon'), k); }, 500);
  }

  function showChoice(roll) {
    cur = roll; hover = -1; dwell = 0; armedAt = performance.now() + 450;       // not tappable for a moment: no accidental pick
    if (choiceEl) {
      choiceEl.innerHTML = `<h2 class="choice-head"><span>${headFor(roll)}</span></h2>` + cardHtml(roll.choices[0], 0) + MID + cardHtml(roll.choices[1], 1) + HINT;
      choiceEl.hidden = false;
    }
  }

  function open(roll, { black = false, build = null, bank = {}, burn = null } = {}) {
    if (!root) return;
    ctx = { build, bank, burn };
    pending = null; picked = false; clearTimeout(beatTimer);
    buildEl.classList.remove('on'); buildEl.innerHTML = '';
    root.querySelector('.roll-result')?.getAnimations().forEach((a) => a.cancel());      // the card is reused: forget last time's shrink
    root.classList.toggle('over-black', black);
    choiceEl?.classList.remove('after');
    if (roll.choices && !roll.key) {
      showChoice(roll);
      if (invEl) { invEl.innerHTML = ''; invEl.classList.remove('on'); }
      root.dataset.phase = 'choose';
      root.classList.remove('hidden');
      return;
    }
    if (choiceEl) choiceEl.hidden = true;
    fill(roll.key, build, bank);
    buildWheel(roll.key, build);
    root.dataset.phase = roll.phase;               // 'spin'
    root.classList.remove('hidden');
  }

  choiceEl?.addEventListener('click', (e) => {
    const c = e.target.closest('.choice-card');
    if (c && performance.now() >= armedAt) pick(Number(c.dataset.i));
  });
  addEventListener('keydown', (e) => {
    if (!cur || performance.now() < armedAt) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') setHover(0);
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') setHover(1);
    else if ((e.code === 'Enter' || e.code === 'Space') && hover >= 0) pick(hover);
  });
  function setHover(i) {
    if (i === hover) return;
    hover = i; dwell = 0;
    choiceEl?.querySelectorAll('.choice-card').forEach((c, n) => { c.classList.toggle('hover', n === i); c.style.setProperty('--dwell', '0'); });
    choiceEl?.classList.toggle('lean-l', i === 0); choiceEl?.classList.toggle('lean-r', i === 1);
  }

  /** Every frame. While a pick waits, LEANING highlights a card and HOLDING the lean for a second picks it. */
  function update(roll, lean = null, dt = 0) {
    if (!root) return;
    if (cur && roll === cur && !roll.key) {
      if (lean && performance.now() >= armedAt) {
        const side = lean.x < -0.55 ? 0 : lean.x > 0.55 ? 1 : -1;
        if (side >= 0) {
          if (side !== hover) setHover(side);
          dwell += dt;
          const c = choiceEl?.querySelectorAll('.choice-card')[side];
          if (c) c.style.setProperty('--dwell', String(Math.min(1, dwell / 1.0)));
          if (dwell >= 1.0) pick(side);
        } else if (hover >= 0 && dwell > 0) { dwell = 0; choiceEl?.querySelectorAll('.choice-card').forEach((c) => c.style.setProperty('--dwell', '0')); }
      }
      return;
    }
    if (picked) return;                       // a pick runs on its own timer
    if (root.dataset.phase !== roll.phase) {
      root.dataset.phase = roll.phase;
      if (roll.phase === 'reveal') {
        clearTimeout(beatTimer); pending = null;
        const k = shownKey;
        beatTimer = setTimeout(() => { const card = root.querySelector('.roll-result'); beat(card, card?.querySelector('.rr-icon'), k); }, 650);
      }
    }
  }

  function close() {
    if (!root) return;
    cur = null; picked = false; clearTimeout(beatTimer); if (choiceEl) choiceEl.hidden = true;
    buildEl.classList.remove('on'); buildEl.innerHTML = '';
    document.querySelectorAll('body > .rb-fly').forEach((n) => n.remove());
    document.querySelectorAll('body > .slot[style*="fixed"]').forEach((n) => n.remove());
    root.classList.add('hidden');
    root.dataset.phase = '';
    pending = null;
  }

  api.open = open; api.update = update; api.close = close;
  return api;
}
