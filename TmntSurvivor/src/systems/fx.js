// JUICE.
//
// Everything in here is visual-only. The sim pushes plain events onto
// `w.fx` ({t:'kill'|'hit'|'slash'|'fire'|'gem'|'heart'|'hurt'|'levelup', ...})
// and this module drains them once per frame. Nothing here is ever read back
// by game rules, which is what lets the sim stay testable without a screen
// and lets the feel be tuned without touching balance.
//
// WHY SO MUCH. A survivor game is one verb -- stand somewhere -- so the whole
// reward loop is "a thing died, a gem appeared, I got stronger", and each of
// those has to LAND: a flash, a pop, a puff, a wobble, a sparkle. Without
// them a kill is a sprite blinking out. Every effect below answers one
// question the player has, in this order: did I hit it, did it die, what did
// it drop, did I pick it up, did it hurt me.
//
// BUDGET. One pooled sprite per particle (hard-capped), soft shared
// textures, additive blending only on the small bright ones, no filters and
// no masks. The earlier floor-zone masks cost half the frame rate; this is
// built so that cannot happen again.

import { Container, Sprite, Texture } from 'pixi.js';
import { makeEnemy, setFrame, pointAt, makePickup } from './sprites.js';

const MAX_PARTICLES = 640;
const MAX_GHOSTS = 28;

// ---- shared textures ------------------------------------------------------

function canvas(n, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  draw(c.getContext('2d'), n);
  return Texture.from(c);
}

let T = null;
function textures() {
  if (T) return T;
  T = {
    // soft round blob: smoke, flashes, glows
    puff: canvas(128, (g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)');
      r.addColorStop(0.45, 'rgba(255,255,255,0.7)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, n, n);
    }),
    // thin ring: shockwaves
    ring: canvas(128, (g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, n * 0.34, n / 2, n / 2, n / 2);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.6, 'rgba(255,255,255,0.95)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, n, n);
    }),
    // streak: sparks, stretched along their velocity
    spark: canvas(64, (g, n) => {
      const r = g.createLinearGradient(0, 0, n, 0);
      r.addColorStop(0, 'rgba(255,255,255,0)');
      r.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      r.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = r;
      g.beginPath();
      g.moveTo(0, n / 2); g.lineTo(n * 0.8, n * 0.28); g.lineTo(n, n / 2);
      g.lineTo(n * 0.8, n * 0.72); g.closePath(); g.fill();
    }),
    // four-point glint: sparkles and confetti
    star: canvas(64, (g, n) => {
      const c = n / 2;
      g.fillStyle = '#fff';
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        const rr = i % 2 === 0 ? c : c * 0.28;
        g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
      }
      g.closePath(); g.fill();
    }),
  };
  return T;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export class Fx {
  constructor(parent) {
    this.layer = new Container();
    parent.addChild(this.layer);
    this.layer.sortableChildren = false;
    this.live = [];
    this.free = [];
    this.ghosts = [];
    this.ghostFree = [];
    this.shake = 0;
    this.sx = 0;
    this.sy = 0;
    this.pendingBump = new Set();
    this.kills = document.getElementById('kills');
    this.badge = document.getElementById('level-badge');
    this.xpFill = document.getElementById('xp-fill');
    this.flash = document.createElement('div');
    this.flash.id = 'hurt-flash';
    document.body.appendChild(this.flash);
  }

  // ---- particles ----------------------------------------------------------

  _sprite() {
    let s = this.free.pop();
    if (!s) {
      s = new Sprite(Texture.WHITE);
      s.anchor.set(0.5);
      this.layer.addChild(s);
    }
    s.visible = true;
    return s;
  }

  /**
   * @param {object} o
   *  tex 'puff'|'ring'|'spark'|'star', x,y, vx,vy, life, s0,s1 (px size start
   *  and end), a0,a1 alpha, tint, rot, spin, drag, g (gravity px/s^2),
   *  stretch (align to velocity), add (additive blend)
   */
  emit(o) {
    if (this.live.length >= MAX_PARTICLES) return;
    const s = this._sprite();
    s.texture = textures()[o.tex];
    s.tint = o.tint ?? 0xffffff;
    s.blendMode = o.add ? 'add' : 'normal';
    s.rotation = o.rot ?? 0;
    this.live.push({
      s, x: o.x, y: o.y, vx: o.vx ?? 0, vy: o.vy ?? 0, t: 0, life: o.life ?? 0.4,
      s0: o.s0 ?? 30, s1: o.s1 ?? 30, a0: o.a0 ?? 1, a1: o.a1 ?? 0,
      spin: o.spin ?? 0, drag: o.drag ?? 0, g: o.g ?? 0, stretch: !!o.stretch,
      tex: o.tex, delay: o.delay ?? 0,
    });
    s.visible = !(o.delay > 0);
  }

  ring(x, y, tint, s0, s1, life, delay = 0) {
    this.emit({ tex: 'ring', x, y, tint, s0, s1, life, a0: 0.95, add: true, delay });
  }

  burst(x, y, n, o) {
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rnd(-o.spread, o.spread) : rnd(0, Math.PI * 2);
      const sp = rnd(o.speed[0], o.speed[1]);
      const j = o.jitter ?? 0;
      this.emit({
        tex: o.tex, x: x + rnd(-j, j), y: y + rnd(-j, j),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rnd(o.life[0], o.life[1]),
        s0: rnd(o.size[0], o.size[1]), s1: o.end ?? 0,
        a0: o.a0 ?? 1, a1: 0,
        tint: Array.isArray(o.tint) ? pick(o.tint) : o.tint,
        spin: o.spin ? rnd(-o.spin, o.spin) : 0, rot: rnd(0, 6.28),
        drag: o.drag ?? 0, g: o.g ?? 0, stretch: o.stretch, add: o.add,
      });
    }
  }

  // ---- death ghost: the enemy itself, popping --------------------------------

  _ghost(ev) {
    if (this.ghosts.length >= MAX_GHOSTS) return;
    const key = ev.kind === 'shooter' ? 'shooter' : 'grunt';
    let g = (this.ghostFree[key] ||= []).pop();
    if (!g) {
      g = makeEnemy(key);
      this.layer.addChild(g);
    }
    g.visible = true;
    g.tint = 0xffffff;
    g.alpha = 1;
    setFrame(g, 1, ev.y);
    g.x = ev.x;
    pointAt(g, ev.flip);
    this.ghosts.push({ s: g, key, x: ev.x, y: ev.y, flip: ev.flip, t: 0, life: 0.4 });
  }

  // ---- events -------------------------------------------------------------

  consume(w) {
    const q = w.fx;
    if (!q || q.length === 0) return;
    for (const ev of q) this._event(ev, w);
    q.length = 0;
  }

  _event(ev, w) {
    if (this.onEvent) this.onEvent(ev);   // sound hooks in here, see main.js
    const { x, y } = ev;
    switch (ev.t) {
      case 'kill': {
        const shooter = ev.kind === 'shooter';
        this._ghost(ev);
        // the flash, the shockwave, then the cloud that is left
        this.emit({ tex: 'puff', x, y: y - 24, s0: 50, s1: 190, life: 0.16, a0: 1, add: true });
        this.ring(x, y - 18, shooter ? 0xffd27a : 0xffffff, 30, 190, 0.32);
        this.burst(x, y - 10, 8, {
          tex: 'puff', speed: [70, 230], life: [0.45, 0.8], size: [46, 84], end: 130, a0: 0.85,
          tint: shooter ? [0xd9b277, 0xc79a55] : [0xc3cbd8, 0x9aa5b8], drag: 4, g: -45, jitter: 14,
        });
        this.burst(x, y - 20, 12, {
          tex: 'spark', speed: [320, 700], life: [0.28, 0.5], size: [34, 60], a0: 1,
          tint: [0xffe066, 0xff6b6b, 0xffffff, shooter ? 0xffa52b : 0xff4d5e],
          drag: 3.5, stretch: true, add: true,
        });
        this.burst(x, y - 30, 4, {
          tex: 'star', speed: [180, 420], life: [0.55, 0.85], size: [24, 38], end: 6,
          tint: [0xffe066, 0xfff2a8], spin: 9, g: 620, drag: 1.2, add: true, jitter: 6,
        });
        this.shake = Math.min(1, this.shake + 0.1);
        this.pendingBump.add('kills');
        break;
      }
      case 'hit': {
        const a = Math.atan2(ev.dy, ev.dx);
        this.emit({ tex: 'puff', x, y: y - 24, s0: 26, s1: 78, life: 0.11, a0: 0.95, add: true });
        this.burst(x, y - 24, 4, {
          tex: 'spark', angle: a, spread: 0.55, speed: [260, 520], life: [0.14, 0.26],
          size: [26, 44], tint: [0xffffff, 0xffe9a0], drag: 4, stretch: true, add: true,
        });
        break;
      }
      case 'slash': {
        const a = Math.atan2(ev.dy, ev.dx);
        this.emit({ tex: 'puff', x, y: y - 24, s0: 34, s1: 96, life: 0.12, a0: 1, tint: 0xcff6ff, add: true });
        this.burst(x, y - 24, 6, {
          tex: 'spark', angle: a, spread: 0.9, speed: [300, 620], life: [0.16, 0.3],
          size: [34, 58], tint: [0xcff6ff, 0xffffff], drag: 4, stretch: true, add: true,
        });
        break;
      }
      case 'fire': {
        this.emit({ tex: 'puff', x, y, s0: 22, s1: 72, life: 0.1, a0: 0.9, tint: 0xfff0b0, add: true });
        this.burst(x, y, 3, {
          tex: 'spark', angle: ev.a, spread: 0.28, speed: [380, 700], life: [0.08, 0.15],
          size: [22, 36], tint: [0xfff0b0, 0xffffff], drag: 6, stretch: true, add: true,
        });
        break;
      }
      case 'gem': {
        this.ring(x, y, 0x66d9ff, 18, 96, 0.26);
        this.burst(x, y, 6, {
          tex: 'star', speed: [110, 250], life: [0.3, 0.5], size: [20, 32], end: 4,
          tint: [0x9be8ff, 0xffffff], spin: 7, drag: 3, add: true,
        });
        this.pendingBump.add('xp');
        if (this.onGem) this.onGem(x, y);
        break;
      }
      case 'heart': {
        this.ring(x, y, 0xa8ff8a, 26, 190, 0.42);
        this.ring(x, y, 0xffffff, 16, 120, 0.3, 0.06);
        this.burst(x, y, 10, {
          tex: 'star', speed: [90, 260], life: [0.5, 0.9], size: [26, 44], end: 6,
          tint: [0xa8ff8a, 0xfff2a8, 0xffffff], spin: 6, g: -260, drag: 2, add: true,
        });
        this.emit({ tex: 'puff', x, y, s0: 50, s1: 200, life: 0.3, a0: 0.8, tint: 0x9dff7a, add: true });
        // the pizza itself, popping bigger and leaving
        this._pickupGhost('pizza', 58, x, y);
        break;
      }
      case 'hurt': {
        this.ring(x, y - 40, 0xff4d5e, 40, 260, 0.38);
        this.burst(x, y - 50, 12, {
          tex: 'spark', speed: [260, 620], life: [0.25, 0.45], size: [34, 58],
          tint: [0xff4d5e, 0xff8a8a, 0xffffff], drag: 3.5, stretch: true, add: true,
        });
        this.shake = 1;
        this.flash.classList.remove('on');
        void this.flash.offsetWidth;
        this.flash.classList.add('on');
        break;
      }
      case 'levelup': {
        const px = w.player.x, py = w.player.y - 40;
        this.ring(px, py, 0xffd166, 40, 420, 0.55);
        this.ring(px, py, 0xffffff, 30, 300, 0.42, 0.08);
        this.ring(px, py, 0xffd166, 20, 220, 0.4, 0.16);
        this.burst(px, py, 26, {
          tex: 'star', speed: [260, 700], life: [0.7, 1.2], size: [26, 50], end: 8,
          tint: [0xffd166, 0xfff2a8, 0xffffff, 0x7fe6ff], spin: 10, g: 520, drag: 1.5, add: true,
        });
        this.shake = Math.min(1, this.shake + 0.5);
        this.pendingBump.add('level');
        break;
      }
      default:
    }
  }

  _pickupGhost(key, h, x, y) {
    if (this.ghosts.length >= MAX_GHOSTS) return;
    const g = makePickup(key, h);
    this.layer.addChild(g);
    this.ghosts.push({ s: g, pickup: true, x, y, t: 0, life: 0.32, once: true });
  }

  // ---- per-frame ------------------------------------------------------------

  update(dt) {
    if (dt <= 0) return;

    // DOM bumps, at most once per frame however many things happened.
    for (const k of this.pendingBump) {
      const el = k === 'kills' ? this.kills : k === 'level' ? this.badge : this.xpFill;
      if (!el) continue;
      const cls = k === 'xp' ? 'gain' : 'bump';
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    }
    this.pendingBump.clear();

    // particles
    const live = this.live;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      if (p.delay > 0) {
        p.delay -= dt;
        if (p.delay > 0) continue;
        p.s.visible = true;
      }
      p.t += dt;
      if (p.t >= p.life) {
        p.s.visible = false;
        this.free.push(p.s);
        live[i] = live[live.length - 1];
        live.pop();
        continue;
      }
      const k = p.t / p.life;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vy *= damp;
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const s = p.s;
      s.position.set(p.x, p.y);
      let size = p.s0 + (p.s1 - p.s0) * k;
      if (size < 0) size = 0;
      if (p.stretch) {
        s.rotation = Math.atan2(p.vy, p.vx);
        const len = Math.min(2.4, 0.5 + Math.hypot(p.vx, p.vy) / 500);
        s.width = size * len;
        s.height = size * 0.34;
      } else {
        s.rotation += p.spin * dt;
        s.width = s.height = size;
      }
      // fade late, so the body of the effect stays readable
      s.alpha = p.a0 + (p.a1 - p.a0) * k * k;
    }

    // death ghosts
    const gs = this.ghosts;
    for (let i = gs.length - 1; i >= 0; i--) {
      const g = gs[i];
      g.t += dt;
      const k = g.t / g.life;
      const s = g.s;
      if (k >= 1) {
        s.visible = false;
        if (g.pickup) { s.destroy(); } else { this.ghostFree[g.key].push(s); }
        gs[i] = gs[gs.length - 1];
        gs.pop();
        continue;
      }
      if (g.pickup) {
        // pizza: swell up and out, fading
        const base = s.__b ?? (s.__b = s.scale.x);
        const e = 1 + k * 1.1;
        s.scale.set(base * e);
        s.position.set(g.x, g.y - k * 40);
        s.alpha = 1 - k * k;
        continue;
      }
      // enemy: squash wide, then collapse spinning and rising
      let sx, sy, rot = 0, rise = 0, a = 1;
      if (k < 0.22) {
        const u = k / 0.22;
        sx = 1 + 0.38 * u; sy = 1 - 0.28 * u;
      } else {
        const v = (k - 0.22) / 0.78;
        const sh = Math.pow(1 - v, 1.6);
        sx = 1.38 * sh + 0.001; sy = 0.72 * sh + 0.001;
        rot = g.flip * v * 0.9;
        rise = -v * 34;
        a = v > 0.45 ? 1 - (v - 0.45) / 0.55 : 1;
      }
      s.scale.x = Math.sign(s.scale.x) * s.__baseScale * sx;
      s.scale.y = s.__baseScale * sy;
      s.rotation = rot;
      s.y = g.y + rise;
      s.alpha = a;
      // a hit-white wash on the first beat: the "it connected" frame
      s.tint = k < 0.12 ? 0xff8a8a : 0xffffff;
    }

    // camera shake: decays fast, so it punctuates instead of rattling
    this.shake *= Math.exp(-9 * dt);
    if (this.shake < 0.01) this.shake = 0;
    const amp = this.shake * this.shake * 22 + this.shake * 4;
    const a = Math.random() * Math.PI * 2;
    this.sx = Math.cos(a) * amp;
    this.sy = Math.sin(a) * amp;
  }

  /** Camera offset for this frame (world px). */
  offset() {
    return { x: this.sx, y: this.sy };
  }
}
