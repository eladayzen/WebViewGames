// THE ROLL, drawn: a TIME JUMP (or, where a pick is asked for, two cards).
//
// All of the behaviour -- what was rolled, how long each part takes -- is in core/roll.js. This file puts the result on
// screen. Elad, 3 Dec, on the wheel it replaces: "out of the language and out of the theme ... maybe some kind of faster time
// machine effect ... maybe like a slot machine", and the screen after it was "super buggy, I can't see the image and it's too
// big" (the icon flying out of the card was a big empty disc at phone size). So:
//   spin    a time-warp tunnel streams out of the centre; ONE slot-machine window races through abilities and slams onto
//           the rolled one (ROLL.spinS)
//   reveal  a flash in the window, the head says what kind of thing it is, the card slides out beside the window
//   beat    the window and card fade, YOUR BUILD arrives and the new one pops into its socket. Nothing flies across the screen.
import { ABILITIES, offerable } from '../core/abilities.js';
import { ROLL, ALLY_KEYS } from '../core/roll.js';
import { play as sfx } from '../audio.js';
import { BURN, lifeOf } from '../core/burn.js';
import { iconFor } from './icons.js';

/** How many icons race past before the winner. More is faster-looking for the same ROLL.spinS. */
const REEL = 18;
/** After the reveal, how long the card is read before YOUR BUILD replaces it (ms). The rest of ROLL.holdS is the build. */
const READ_MS = 1250;

export function createRollUi() {
  const root = document.getElementById('roll-overlay');
  const tjEl = root?.querySelector('.tj');
  const reelEl = root?.querySelector('.tj-reel');
  const stripEl = root?.querySelector('.tj-strip');
  const headEl = root?.querySelector('.tj-head > span');
  const icon = null;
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

  /** What the head of the reveal says. */
  const dropHead = (key) => ABILITIES[key]?.kind === 'perm' ? 'NEW SKILL' : ALLY_KEYS.includes(key) ? 'NEW ALLY' : 'NEW WEAPON';

  /**
   * THE LAST BEAT: whatever is on screen (the time jump, or the chosen card) fades, the WHOLE BUILD STACK arrives in the middle and the new
   * one pops into its socket with a ring pulse. (3 Dec: it used to clone the icon and fly it across; at phone size that clone was a huge
   * empty disc over the card, so nothing flies any more.)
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
  function beat(cardEl, key) {
    if (!key) return;
    cardEl?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { duration: 340, easing: 'ease-in', fill: 'forwards' });
    beatTimer = setTimeout(() => {
      buildEl.innerHTML = stackHtml(ctx.build, key);
      buildEl.classList.add('on');
      const target = buildEl.querySelector('.slot.incoming') || buildEl.querySelector(`.slot[data-key="${key}"]`);
      beatTimer = setTimeout(() => {
        if (!target) return;
        target.classList.remove('incoming', 'bump');
        target.classList.add('landed'); sfx('collect');
        const bdg = target.querySelector('b'); if (bdg) bdg.textContent = String(((ctx.build || {})[key] || 0) + 1);
      }, 420);
    }, 300);
  }

  /** Speed the warp tunnel's running CSS animations up or down IN PLACE (a playback rate keeps each ring where it is; a new duration would jump it). */
  const warpRate = (r) => root?.querySelectorAll('.tj-warp i, .tj-warp b').forEach((e) => e.getAnimations().forEach((a) => a.updatePlaybackRate(r)));

  /** The slot reel: REEL different abilities race past and the strip stops on the rolled one. The overlay must be visible (it is measured). */
  function spinReel(key, build) {
    if (!stripEl || !reelEl) return;
    const pool = offerable(build || {}).filter((k) => k !== key && !ABILITIES[k].locked);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const keys = [];
    for (let i = 0; i < REEL; i++) keys.push(pool.length ? pool[i % pool.length] : key);
    keys.push(key, pool[0] || key);                  // the winner, and one more so the overshoot has something to show below it
    stripEl.innerHTML = keys.map((k) => `<div class="tj-cell">${iconFor(k)}</div>`).join('');
    stripEl.getAnimations().forEach((a) => a.cancel());
    const h = reelEl.getBoundingClientRect().height || 1;
    const ms = ROLL.spinS * 1000;
    sfx('reel');
    // fast at once, a long slow-down, and a small kick past the winner and back: the slam of a reel stopping
    stripEl.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-REEL * h}px)` }], { duration: ms, easing: 'cubic-bezier(.18,.72,.26,1.06)', fill: 'forwards' });
    // (no motion blur any more: an animated blur on a strip ~20 icons tall, each with a glow, repainted all of it every frame and the
    // phone stuttered -- Elad, 3 Dec. The strip now only MOVES, which the GPU does without repainting.)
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
    beatTimer = setTimeout(() => beat(choiceEl?.querySelector('.choice-card.chosen'), k), 900);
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
    tjEl?.getAnimations().forEach((a) => a.cancel());      // reused: forget last time's fade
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
    if (headEl) headEl.textContent = 'TIME DROP';
    root.dataset.phase = roll.phase;               // 'spin'
    root.classList.remove('hidden');
    warpRate(1);
    spinReel(roll.key, build);                     // after it is shown: the reel is measured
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
        if (headEl) headEl.textContent = dropHead(k);
        sfx('reveal');
        warpRate(0.35);                       // the rings ease off (was a CSS duration change, which made them jump)
        beatTimer = setTimeout(() => beat(tjEl, k), READ_MS);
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
