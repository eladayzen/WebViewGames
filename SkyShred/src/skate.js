// SKATE mode: a skate-ring in the sky drops Donnie onto a long hover platform.  The wings fold away, a hoverboard unfolds under his
// feet, and he rides down the platform smashing things.  Two kinds of objects, easy to tell apart at a glance:
//   GOOD (gold / cyan, glowing)  -- orb trails, crates, standing bots: ride through them to smash them, points + combo
//   BAD  (red + white stripes)   -- barriers: avoid them.  With SK.HURT off (the default) they only bump you and break the combo.
// The platform ends in a kicker that launches him back into the sky (wings out) and the leg carries on.
import * as THREE from 'three';
import { GLOW } from './world.js';
import { clamp, mulberry32 } from './util.js';

export const SK = { W: 36, SPEED: 34, HURT: false, DROP: 14, KICK: 26, EMPTY: true };   // EMPTY: a clean plate, nothing on it (stall test)

// everything is shared (a few dozen geometries / materials instead of hundreds): fewer uploads on first sight, fewer draw-state changes
const _c = new Map(); const memo = (k, f) => { let v = _c.get(k); if (!v) { v = f(); _c.set(k, v); } return v; };
const mat = (c, e = 0) => memo('m' + c + '_' + e, () => new THREE.MeshLambertMaterial({ color: c, emissive: e, flatShading: true }));
const basic = (c, extra = {}) => memo('b' + c + JSON.stringify(extra), () => new THREE.MeshBasicMaterial({ color: c, ...extra }));
const box = (w, h, d) => memo(`bx${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const glowMat = (c, o, own) => { const mk = () => new THREE.SpriteMaterial({ map: GLOW, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: o }); return own ? mk() : memo('g' + c + o, mk); };
const glow = (c, s, o = 0.85, own = false) => { const sp = new THREE.Sprite(glowMat(c, o, own)); sp.scale.set(s, s, 1); return sp; };

function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#d8222a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#fff4ee';
  for (let x = -32; x < 160; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Skate {
  /** the platform + everything on it, built along the leg's own path in the 'skate' section (so no teleport: it is just more of the sky) */
  constructor(leg, parent, seed = 1) {
    this.leg = leg; this.group = new THREE.Group(); parent.add(this.group); this.items = []; this.t = 0; this.rnd = mulberry32(seed * 7919 + 17);
    const sec = leg.sections.find((x) => x.skate);
    this.s0 = sec.s0 + 30; this.s1 = sec.s1 - 70; this.kick = this.s1 - SK.KICK;
    this.tmp = {}; this._deck(); if (!SK.EMPTY) this._fill();
  }
  top(s) { return this.leg.pathYAt(s) - SK.DROP; }
  place(g, s, lat, yy = 0, yawExtra = 0) { this.leg.at(s, lat, this.tmp); g.position.set(this.tmp.x, this.top(s) + yy, this.tmp.z); g.rotation.y = -this.leg.hdgAt(s) + yawExtra; }

  _deck() {
    const leg = this.leg, g = this.group, W = SK.W, SEG = 17;
    const slabM = mat(0x4a5578, 0x10162a), topM = mat(0x2d3652, 0x0c1120), hullM = mat(0x39425f, 0x0a0e1c), railM = basic(0x66f0ff);
    const dashM = basic(0x9fb4e8, { transparent: true, opacity: 0.55 });
    const topG = memo('topG', () => new THREE.PlaneGeometry(W - 1.2, SEG + 0.4));
    this.thr = []; let k = 0;
    for (let s = this.s0 + SEG / 2; s < this.kick; s += SEG, k++) {
      const part = new THREE.Group(); this.place(part, s, 0); g.add(part);
      const slab = new THREE.Mesh(box(W, 1.6, SEG + 0.6), slabM); slab.position.y = -0.8; part.add(slab);
      const top = new THREE.Mesh(topG, topM); top.rotation.x = -Math.PI / 2; top.position.y = 0.02; part.add(top);
      for (const sx of [-1, 1]) { const r = new THREE.Mesh(box(0.5, 0.35, SEG + 0.6), railM); r.position.set(sx * (W / 2 - 0.4), 0.2, 0); part.add(r); }
      for (const lx of [-W / 6, W / 6]) { const d = new THREE.Mesh(box(0.3, 0.05, 5), dashM); d.position.set(lx, 0.05, 0); part.add(d); }
      const hull = new THREE.Mesh(box(W * 0.7, 3, SEG + 0.6), hullM); hull.position.y = -3; part.add(hull);
      if (k % 7 === 3) for (const sx of [-1, 1]) {
        const e = new THREE.Mesh(memo('engG', () => new THREE.CylinderGeometry(2.2, 2.8, 2, 10)), mat(0x2a3150, 0x0a0e1c)); e.position.set(sx * W * 0.3, -5, 0); part.add(e);
        const f = glow(0x66e6ff, 11, 0.8, true); f.position.set(sx * W * 0.3, -7.2, 0); part.add(f); this.thr.push(f);
      }
    }
    // the kicker: a ramp up and out
    const rp = new THREE.Group(); this.place(rp, this.kick + SK.KICK / 2, 0); g.add(rp);
    const ramp = new THREE.Mesh(box(W - 6, 0.8, SK.KICK), mat(0xffb23a, 0x4a3008)); ramp.rotation.x = 0.2; ramp.position.y = 2.2; rp.add(ramp);
    for (const sx of [-1, 1]) { const a = glow(0xffd24a, 14, 0.9); a.position.set(sx * (W / 2 - 4), 3.4, 6); rp.add(a); }
    rp.rotation.order = 'YXZ';
  }

  _fill() {
    const r = this.rnd, L = SK.W / 2 - 4, stripe = memo('stripe', stripeTexture);
    let s = this.s0 + 70;
    while (s < this.kick - 40) {
      const k = r(), hard = s > this.s0 + 190, x = (r() * 2 - 1) * L;
      if (k < 0.34) this._orbs(s, x, r);
      else if (k < 0.58) this._crates(s, x, r);
      else if (k < 0.78) this._bots(s, x, r);
      else if (hard) this._barrier(s, x, r, stripe);
      else this._orbs(s, x, r);
      s += 20 + r() * 12;
    }
  }
  _add(kind, g, lat, s, rad, yy, extra = {}, yawExtra = 0) {
    this.place(g, s, lat, yy, yawExtra); this.group.add(g);
    this.items.push({ kind, g, lat, s, rad, alive: true, ...extra });
  }
  _orbs(s, x, r) {
    const n = 7, a = (r() < 0.5 ? -1 : 1) * (4 + r() * 5), L = SK.W / 2 - 4;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(memo('orbG', () => new THREE.IcosahedronGeometry(0.62, 0)), mat(0xffd34a, 0x8a5a08))); g.add(glow(0xffc83a, 3.4));
      this._add('orb', g, clamp(x + Math.sin(i * 0.9) * a, -L, L), s + i * 4.6, 1.5, 1.5, { pts: 60 });
    }
  }
  _crates(s, x, r) {
    const n = 2 + Math.floor(r() * 3), L = SK.W / 2 - 4;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(box(2.2, 2.2, 2.2), mat(0xffb82e, 0x6a4206)));
      g.add(new THREE.Mesh(box(2.3, 0.5, 2.3), mat(0x2e2a24, 0x080808))); g.add(glow(0xffcf5a, 6.2, 0.7));
      this._add('crate', g, clamp(x + (i - (n - 1) / 2) * 4.4 + (r() - 0.5) * 2, -L, L), s + (r() - 0.5) * 6, 2.3, 1.15, { pts: 150 });
    }
  }
  _bots(s, x, r) {
    const n = 1 + Math.floor(r() * 2), L = SK.W / 2 - 4;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(box(1.5, 2.2, 1.1), mat(0x30c8e8, 0x0c3c4c)); body.position.y = 1.5; g.add(body);
      const head = new THREE.Mesh(memo('headG', () => new THREE.SphereGeometry(0.7, 10, 8)), mat(0xe9f6ff, 0x24343c)); head.position.y = 3.1; g.add(head);
      const visor = new THREE.Mesh(box(0.9, 0.28, 0.2), basic(0x66ffe6)); visor.position.set(0, 3.15, 0.62); g.add(visor);
      for (const sx of [-1, 1]) { const a = new THREE.Mesh(box(0.4, 1.6, 0.4), mat(0x2aa0bc, 0x0a2c38)); a.position.set(sx * 1.05, 1.5, 0); g.add(a); }
      const base = new THREE.Mesh(memo('baseG', () => new THREE.CylinderGeometry(0.9, 1.1, 0.5, 10)), mat(0x2b3b52, 0x080c14)); base.position.y = 0.25; g.add(base);
      g.add(glow(0x66f0ff, 7, 0.55));
      this._add('bot', g, clamp(x + (i ? 5 : 0) * (r() < 0.5 ? -1 : 1), -L, L), s, 1.9, 0, { pts: 250 }, Math.PI);
    }
  }
  _barrier(s, x, r, tex) {
    const w = 9 + r() * 5, L = SK.W / 2 - 4, cx = clamp(x, -L + w / 2 - 6, L - w / 2 + 6);
    const g = new THREE.Group();
    const bar = new THREE.Mesh(box(1, 1.7, 1.1), memo('barM', () => new THREE.MeshLambertMaterial({ map: tex, emissive: 0x551010, emissiveIntensity: 0.6 }))); bar.scale.x = w; bar.position.y = 1.0; g.add(bar);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(box(0.8, 3.0, 0.8), mat(0xc0181f, 0x500a0a)); p.position.set(sx * w / 2, 1.5, 0); g.add(p); const l = glow(0xff3a2a, 4.2, 0.95); l.position.set(sx * w / 2, 3.2, 0); g.add(l); }
    this._add('bad', g, cx, s, 0, 0, { hw: w / 2 + 0.6 });
  }

  /** s, lat = where the glider is.  onHit(item) for each thing he runs into */
  update(dt, s, lat, active, onHit) {
    this.t += dt;
    for (const f of this.thr) f.material.opacity = 0.7 + Math.sin(this.t * 14 + f.position.x) * 0.1;
    for (const it of this.items) {
      if (!it.alive) {
        if (it.fly) { const k = it.fly; k.t += dt; it.g.position.x += k.vx * dt; it.g.position.z += k.vz * dt; k.vy -= 30 * dt; it.g.position.y += k.vy * dt; it.g.rotation.x += 7 * dt; it.g.rotation.z += 5 * dt; if (k.t > 1.4) { it.g.visible = false; it.fly = null; } }
        continue;
      }
      if (it.kind === 'orb') { it.g.rotation.y += dt * 3; }
      if (it.kind === 'crate') it.g.rotation.y += dt * 0.5;
      if (!active) continue;
      const ds = it.s - s;
      if (ds > 6 || ds < -6) continue;
      if (it.kind === 'bad') { if (Math.abs(it.lat - lat) < it.hw + 0.9 && Math.abs(ds) < 1.5) { it.alive = false; it.fly = { vx: (lat < it.lat ? 1 : -1) * 6, vy: 9, vz: 4, t: 0 }; onHit(it); } }
      else if (Math.hypot(it.lat - lat, ds) < it.rad + 0.9) { it.alive = false; if (it.kind === 'bot') it.fly = { vx: (it.lat < lat ? -1 : 1) * (6 + Math.random() * 6), vy: 12 + Math.random() * 6, vz: -16, t: 0 }; else it.g.visible = false; onHit(it); }
    }
  }
}
