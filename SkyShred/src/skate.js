// SKATE mode: a skate-ring in the sky drops Donnie onto a long hover platform.  The wings fold away, a hoverboard unfolds under his
// feet, and he rides down the platform smashing things.  Two kinds of objects, easy to tell apart at a glance:
//   GOOD (gold / cyan, glowing)  -- orb trails, crates, standing bots: ride through them to smash them, points + combo
//   BAD  (red + white stripes)   -- barriers: avoid them.  With SK.HURT off (the default) they only bump you and break the combo.
// The platform ends in a kicker that launches him back into the sky (wings out) and the leg carries on.
import * as THREE from 'three';
import { GLOW } from './world.js';
import { clamp, mulberry32 } from './util.js';

export const SK = { LEN: 640, W: 38, SPEED: 34, HURT: false, START: 24 };

const mat = (c, e = 0, extra = {}) => new THREE.MeshLambertMaterial({ color: c, emissive: e, flatShading: true, ...extra });
const glow = (c, s, o = 0.85) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: o })); sp.scale.set(s, s, 1); return sp; };

function stripeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#d8222a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#fff4ee';
  for (let x = -32; x < 160; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class SkateWorld {
  constructor(scene, seed = 1) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.items = []; this.t = 0; this.rnd = mulberry32(seed * 7919 + 17);
    this._deck(); this._fill();
  }
  dispose() { this.scene.remove(this.group); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }

  _deck() {
    const { LEN, W, START } = SK, g = this.group, zc = -(LEN - START) / 2, len = LEN + START;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 1.6, len), mat(0x4a5578, 0x10162a)); slab.position.set(0, -0.8, zc); g.add(slab);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.2, len - 1), mat(0x2d3652, 0x0c1120)); top.rotation.x = -Math.PI / 2; top.position.set(0, 0.02, zc); g.add(top);
    // glowing edge rails + dashed centre lanes
    const rail = new THREE.MeshBasicMaterial({ color: 0x66f0ff });
    for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, len), rail); r.position.set(sx * (W / 2 - 0.4), 0.2, zc); g.add(r); }
    const dash = new THREE.MeshBasicMaterial({ color: 0x9fb4e8, transparent: true, opacity: 0.55 });
    for (const lx of [-W / 6, W / 6]) for (let z = START - 4; z > -LEN; z -= 9) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 4), dash); d.position.set(lx, 0.05, z); g.add(d); }
    // hull underneath + engines, so it reads as a flying deck
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 3, len * 0.92), mat(0x39425f, 0x0a0e1c)); hull.position.set(0, -3, zc); g.add(hull);
    this.thr = [];
    for (let z = START - 30; z > -LEN; z -= 120) for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 2, 10), mat(0x2a3150, 0x0a0e1c)); e.position.set(sx * W * 0.3, -5, z); g.add(e);
      const f = glow(0x66e6ff, 11, 0.8); f.position.set(sx * W * 0.3, -7.2, z); g.add(f); this.thr.push(f);
    }
    // the kicker at the end: a ramp up and out
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(W - 6, 0.8, 26), mat(0xffb23a, 0x4a3008)); ramp.position.set(0, 2.2, -LEN + 13); ramp.rotation.x = 0.2; g.add(ramp);
    for (const sx of [-1, 1]) { const a = glow(0xffd24a, 14, 0.9); a.position.set(sx * (W / 2 - 4), 3.4, -LEN + 6); g.add(a); }
  }

  _fill() {
    const r = this.rnd, { LEN, W } = SK, L = W / 2 - 4;
    const stripe = stripeTexture();
    let s = 60;
    while (s < LEN - 70) {
      const k = r(), hard = s > 150;
      const x = (r() * 2 - 1) * L;
      if (k < 0.34) this._orbs(s, x, r);
      else if (k < 0.58) this._crates(s, x, r);
      else if (k < 0.78) this._bots(s, x, r);
      else if (hard) this._barrier(s, x, r, stripe);
      else this._orbs(s, x, r);
      s += 20 + r() * 12;
    }
  }
  _add(kind, g, x, s, rad, extra = {}) {
    g.position.set(x, g.position.y, -s); this.group.add(g);
    this.items.push({ kind, g, x, z: -s, rad, alive: true, ...extra });
  }
  _orbs(s, x, r) {                          // a snaking trail of little gold orbs: follow it for a combo
    const n = 7, a = (r() < 0.5 ? -1 : 1) * (4 + r() * 5), L = SK.W / 2 - 4;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(); g.position.y = 1.5;
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), mat(0xffd34a, 0x8a5a08))); g.add(glow(0xffc83a, 3.4));
      this._add('orb', g, clamp(x + Math.sin(i * 0.9) * a, -L, L), s + i * 4.6, 1.5, { pts: 60 });
    }
  }
  _crates(s, x, r) {                        // gold crates with a glowing core, in a loose cluster
    const n = 2 + Math.floor(r() * 3), L = SK.W / 2 - 4;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(); g.position.y = 1.15;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), mat(0xffb82e, 0x6a4206)));
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.5, 2.3), mat(0x2e2a24, 0x080808)); g.add(band);
      g.add(glow(0xffcf5a, 6.2, 0.7));
      this._add('crate', g, clamp(x + (i - (n - 1) / 2) * 4.4 + (r() - 0.5) * 2, -L, L), s + (r() - 0.5) * 6, 2.3, { pts: 150 });
    }
  }
  _bots(s, x, r) {                          // standing robots: ride into them and they go flying
    const n = 1 + Math.floor(r() * 2), L = SK.W / 2 - 4;
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.2, 1.1), mat(0x30c8e8, 0x0c3c4c)); body.position.y = 1.5; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), mat(0xe9f6ff, 0x24343c)); head.position.y = 3.1; g.add(head);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.2), new THREE.MeshBasicMaterial({ color: 0x66ffe6 })); visor.position.set(0, 3.15, 0.62); g.add(visor);
      for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.6, 0.4), mat(0x2aa0bc, 0x0a2c38)); a.position.set(sx * 1.05, 1.5, 0); g.add(a); }
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 10), mat(0x2b3b52, 0x080c14)); base.position.y = 0.25; g.add(base);
      g.add(glow(0x66f0ff, 7, 0.55)); g.rotation.y = Math.PI;
      this._add('bot', g, clamp(x + (i ? 5 : 0) * (r() < 0.5 ? -1 : 1), -L, L), s, 1.9, { pts: 250 });
    }
  }
  _barrier(s, x, r, tex) {                  // AVOID: a red-and-white striped wall across part of the lane, with a clear gap
    const w = 9 + r() * 5, L = SK.W / 2 - 4, cx = clamp(x, -L + w / 2 - 6, L - w / 2 + 6);
    const g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 1.7, 1.1), new THREE.MeshLambertMaterial({ map: tex, emissive: 0x551010, emissiveIntensity: 0.6 })); bar.position.y = 1.0; g.add(bar);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.0, 0.8), mat(0xc0181f, 0x500a0a)); p.position.set(sx * w / 2, 1.5, 0); g.add(p); const l = glow(0xff3a2a, 4.2, 0.95); l.position.set(sx * w / 2, 3.2, 0); g.add(l); }
    this._add('bad', g, cx, s, 0, { hw: w / 2 + 0.6 });
  }

  /** advance effects; returns nothing -- hits are reported through onHit(item) as the rider passes */
  update(dt, px, pz, onHit) {
    this.t += dt;
    for (const f of this.thr) f.material.opacity = 0.7 + Math.sin(this.t * 14 + f.position.z) * 0.1;
    for (const it of this.items) {
      if (!it.alive) {
        if (it.fly) { it.fly.t += dt; const k = it.fly; it.g.position.x += k.vx * dt; it.g.position.z += k.vz * dt; k.vy -= 30 * dt; it.g.position.y += k.vy * dt; it.g.rotation.x += 7 * dt; it.g.rotation.z += 5 * dt; if (k.t > 1.4) { it.g.visible = false; it.fly = null; } }
        continue;
      }
      if (it.kind === 'orb') { it.g.rotation.y += dt * 3; it.g.position.y = 1.5 + Math.sin(this.t * 4 + it.z) * 0.2; }
      if (it.kind === 'crate') it.g.rotation.y += dt * 0.5;
      const dz = it.z - pz;
      if (dz > 8 || dz < -8) continue;
      if (it.kind === 'bad') { if (Math.abs(it.x - px) < it.hw + 0.9 && Math.abs(dz) < 1.5) { it.alive = false; it.fly = { vx: (px < it.x ? 1 : -1) * 6, vy: 9, vz: 4, t: 0 }; onHit(it); } }
      else if (Math.hypot(it.x - px, dz) < it.rad + 0.9) { it.alive = false; if (it.kind === 'bot') it.fly = { vx: (it.x < px ? -1 : 1) * (6 + Math.random() * 6), vy: 12 + Math.random() * 6, vz: -16, t: 0 }; else it.g.visible = false; onHit(it); }
    }
  }
}
