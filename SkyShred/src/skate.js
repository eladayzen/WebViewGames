// SKATE mode: a skate-ring in the sky drops Donnie onto a long hover platform.  The wings fold away, a hoverboard unfolds under his
// feet, and he rides down the platform smashing things.  Two kinds of objects, easy to tell apart at a glance:
//   GOOD (gold / cyan, glowing)  -- orb trails, crates, standing bots: ride through them to smash them, points + combo
//   BAD  (red + white stripes)   -- barriers: avoid them.  With SK.HURT off (the default) they only bump you and break the combo.
// The platform ends in a kicker that launches him back into the sky (wings out) and the leg carries on.
import * as THREE from 'three';
import { GLOW } from './world.js';
import { clamp, mulberry32, OPT } from './util.js';

export const SK = { W: 36, SPEED: 34, DIVE: 62, HURT: false, DROP: 14, KICK: 26, EMPTY: false };   // EMPTY: a clean plate, nothing on it (stall test)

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

// The road run's vehicles are the Wagon Rampage models: the Foot truck is the obstacle, the Foot racer is the enemy you smash.  Loaded once at boot (loadRoadModels).
const CARS = {};
export async function loadRoadModels() {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), L = new GLTFLoader();
  for (const [k, file, len] of [['truck', 'foot_truck', 6.6], ['racer', 'foot_racer', 4.6]]) {
    try { const g = (await L.loadAsync('/models/' + file + '.glb')).scene, bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new THREE.Vector3()), sc = len / Math.max(sz.x, sz.z);
      const h = new THREE.Group(); g.scale.setScalar(sc); g.position.y = -bb.min.y * sc; if (sz.x > sz.z) g.rotation.y = Math.PI / 2; h.add(g); h.traverse((o) => { if (o.isMesh) o.frustumCulled = true; }); CARS[k] = h; } catch (e) { /* boxes are used if a model is missing */ }
  }
}
export class Skate {
  /** the platform + everything on it, built along the leg's own path in the 'skate' section (so no teleport: it is just more of the sky) */
  constructor(leg, parent, seed = 1) {
    this.leg = leg; this.group = new THREE.Group(); parent.add(this.group); this.items = []; this.t = 0; this.rnd = mulberry32(seed * 7919 + 17);
    const sec = leg.sections.find((x) => x.skate);
    this.s0 = sec.s0 + 12; this.s1 = sec.s1 - 70; this.kick = this.s1 - SK.KICK;
    this.tmp = {}; this.scrap = 0; this.city = OPT.env === 'city';
    if (this.city) { this._road(); this._debrisPool(); this._traffic(); } else { this._deck(); this._debrisPool(); if (!SK.EMPTY) this._stuff(); }
  }
  /** a car model clone, listed so the game can stop drawing the cars (about 20k triangles each) while the road is far ahead */
  _car(src) { const c = src.clone(); (this.cars || (this.cars = [])).push(c); return c; }
  top(s) { return this.leg.pathYAt(s) - SK.DROP; }
  place(g, s, lat, yy = 0, yawExtra = 0) { this.leg.at(s, lat, this.tmp); g.position.set(this.tmp.x, this.top(s) + yy, this.tmp.z); g.rotation.y = -this.leg.hdgAt(s) + yawExtra; }

  _deck() {
    const leg = this.leg, g = this.group, W = SK.W, SEG = 17;
    const slabM = mat(0x7885b6, 0x1a2140), topM = mat(0x8e9bc6, 0x232c52), hullM = mat(0x56628c, 0x10162a), railM = basic(0x66f0ff);      // a light deck: Donnie stands out against it
    const dashM = basic(0xf2f6ff, { transparent: true, opacity: 0.8 });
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

  // ── THE ROAD RUN (city): the deck is the street itself.  Cars drive ahead of him in four lanes (hit one: lose energy and speed), energy cells sit in the gaps;
  //    two glowing kerb lines mark the part of the street he can use; at the end the wings come out and he takes off on the engines. ──
  _road() {
    const g = this.group, W = SK.W, SEG = 20, kerb = basic(0x66f0ff), dash = basic(0xf2f6ff, { transparent: true, opacity: 0.85 });
    this.thr = [];
    for (let s = this.s0 + SEG / 2; s < this.kick; s += SEG) {
      const part = new THREE.Group(); this.place(part, s, 0); g.add(part);
      for (const sx of [-1, 1]) { const r = new THREE.Mesh(box(0.45, 0.16, SEG + 0.4), kerb); r.position.set(sx * (W / 2 - 0.3), 0.1, 0); part.add(r); }
      for (const lx of [-9, 0, 9]) { const d = new THREE.Mesh(box(0.28, 0.04, 6), dash); d.position.set(lx, 0.05, 0); part.add(d); }
    }
    // no ramp at the end: the wings come out and the engines lift him off the street (main.js, the 'ign' state)
  }
  _traffic() {
    const r = this.rnd, LANES = [-13.5, -4.5, 4.5, 13.5], COLS = [0xf2c21a, 0xf2c21a, 0xf2c21a, 0xe8e8e8, 0x2a2a30, 0xa02a2a, 0x2a4a8a];
    const car = (lat, s, taxi) => {
      const g = new THREE.Group(), c = taxi ? 0xf2c21a : COLS[Math.floor(r() * COLS.length)];
      if (CARS.truck) { g.add(this._car(CARS.truck)); const gl = glow(0xff4a3a, 5.5, 0.7); gl.position.set(0, 1.2, 3.4); g.add(gl); this._add('car', g, lat, s, 0, 0, { hw: 2.0, v: 13 + r() * 6, col: 0x5b4a78 }, 0); return; }
      g.add(this._m(box(2.2, 0.9, 4.8), mat(c, 0x221a04), 0, 0.85, 0)); g.add(this._m(box(1.9, 0.75, 2.5), mat(0x1c2230, 0x06080c), 0, 1.65, -0.2));
      g.add(this._m(box(1.9, 0.22, 0.12), basic(0xff3a3a), 0, 0.95, 2.42)); g.add(this._m(box(1.9, 0.22, 0.12), basic(0xfff2c8), 0, 0.95, -2.42));
      if (c === 0xf2c21a) g.add(this._m(box(0.7, 0.22, 0.4), basic(0xfff6c0), 0, 2.13, -0.2));
      const gl = glow(0xff4a3a, 4.4, 0.75); gl.position.set(0, 1.0, 2.6); g.add(gl);
      this._add('car', g, lat, s, 0, 0, { hw: 1.75, v: 13 + r() * 6, col: c }, 0);
    };
    const cell = (lat, s) => {
      const g = new THREE.Group(); g.add(this._m(memo('cellG', () => new THREE.OctahedronGeometry(0.75, 0)), basic(0x8ffcff), 0, 0, 0)); g.add(glow(0x4fe6ff, 4.6, 0.9));
      this._add('cell', g, lat, s, 2.3, 1.5, { pts: 40 });
    };
    // rows of cars: he closes on them at about 35 m/s, so rows 30 m apart arrive under a second apart.  Never more than two of the four lanes blocked.
    let prevFree = 1;
    for (let s = this.s0 + 90, k = 0; s < this.kick - 210; s += 27 + r() * 8, k++) {
      const n = k < 2 ? 1 : (r() < 0.45 ? 2 : 1), a = Math.floor(r() * 4); let b = (a + 1 + Math.floor(r() * 3)) % 4;
      const blocked = n === 2 ? [a, b] : [a]; for (const i of blocked) car(LANES[i], s + (r() - 0.5) * 3, r() < 0.55);
      const free = [0, 1, 2, 3].filter((i) => !blocked.includes(i)), f = free.includes(prevFree) ? prevFree : free[Math.floor(r() * free.length)]; prevFree = f;
      if (k % 2 === 1) {            // a Foot biker in a free lane, a little behind the row: ride into him and Donnie swings
        const g = new THREE.Group(), dk = mat(0x1c1a22, 0x06060a), pr = mat(0x5a2a8a, 0x1a0a2a);
        if (CARS.racer) { g.add(this._car(CARS.racer)); const gl = glow(0xe800a6, 6.5, 0.8); gl.position.set(0, 1.2, 0); g.add(gl); this._add('stuff', g, LANES[free[Math.floor(r() * free.length)]], s + 13, 2.4, 0, { pts: 300, col: 0x8a3ad0, big: true, wind: false, chain: -1, v: 15 + r() * 4, biker: true }, 0); continue; }
        g.add(this._m(box(0.5, 0.7, 2.6), dk, 0, 0.75, 0)); for (const z of [-1.15, 1.15]) { const w = this._m(memo('whG', () => new THREE.CylinderGeometry(0.55, 0.55, 0.3, 10)), dk, 0, 0.55, z); w.rotation.z = Math.PI / 2; g.add(w); }
        g.add(this._m(box(0.8, 1.0, 0.6), pr, 0, 1.7, 0.2)); g.add(this._m(box(0.55, 0.5, 0.55), dk, 0, 2.45, 0.15)); g.add(this._m(box(0.6, 0.14, 0.2), basic(0xff3a4a), 0, 2.5, -0.14)); g.add(this._m(box(0.9, 0.2, 0.1), basic(0xff3a3a), 0, 0.95, 1.32));
        const gl = glow(0xe800a6, 5.2, 0.8); gl.position.set(0, 1.6, 0); g.add(gl);
        this._add('stuff', g, LANES[free[Math.floor(r() * free.length)]], s + 13, 2.0, 0, { pts: 300, col: 0x8a3ad0, big: false, wind: false, chain: -1, v: 15 + r() * 4, biker: true }, 0);
      }
      this._cellPlan = this._cellPlan || []; this._cellPlan.push([f, k]);
    }
    // energy: a trail down the deck, weaving between lanes (static, so he reads it early)
    for (let s = this.s0 + 55, i = 0; s < this.kick - 20; s += 11, i++) { const lane = Math.round(1.5 + 1.5 * Math.sin(i * 0.33 + 1)); cell(LANES[clamp(lane, 0, 3)] * 0.98, s); }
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
  // ── SHIP STUFF: the only things on the deck.  Donnie attacks each one as he reaches it; it blasts into scrap that magnets into his bag,
  //    and the blast sets off its neighbours and knocks hull plating loose (mayhem). All geometry / materials are shared and the debris pool is fixed. ──
  _stuff() {
    const r = this.rnd, L = SK.W / 2 - 5, kinds = ['crate', 'gen', 'mast', 'console', 'turret'];
    let s = this.s0 + 60, side = r() < 0.5 ? -1 : 1;
    while (s < this.kick - 45) {
      side = -side; const n = 2 + Math.floor(r() * 3), x0 = side * (3 + r() * 7);      // a loose cluster, alternating sides: easy to steer into
      for (let i = 0; i < n; i++) this._thing(kinds[Math.floor(r() * kinds.length)], s + (r() - 0.5) * 9, clamp(x0 + (i - (n - 1) / 2) * 5.2 + (r() - 0.5) * 2, -L, L));
      s += 46 + r() * 16;                                                              // wide gaps: time to line up the next cluster
    }
  }
  _thing(kind, s, lat) {
    const g = new THREE.Group(); let pts = 200, rad = 2, col = 0xffb82e;
    if (kind === 'crate') { g.add(this._m(box(2.4, 2.4, 2.4), mat(0xffb82e, 0x6a4206), 0, 1.2, 0)); g.add(this._m(box(2.5, 0.5, 2.5), mat(0x2e2a24, 0x080808), 0, 1.2, 0)); pts = 150; }
    else if (kind === 'gen') { g.add(this._m(memo('genG', () => new THREE.CylinderGeometry(1.5, 1.8, 3, 10)), mat(0x30c8e8, 0x0c3c4c), 0, 1.5, 0)); g.add(this._m(memo('genC', () => new THREE.CylinderGeometry(0.9, 0.9, 0.6, 10)), basic(0x9ffcff), 0, 3.2, 0)); col = 0x66f0ff; pts = 250; rad = 2.3; }
    else if (kind === 'mast') { g.add(this._m(box(1.6, 0.8, 1.6), mat(0x2b3b52, 0x080c14), 0, 0.4, 0)); g.add(this._m(box(0.5, 8, 0.5), mat(0xd7deef, 0x303848), 0, 4.6, 0)); g.add(this._m(box(1.8, 0.35, 0.35), mat(0xd7deef, 0x303848), 0, 7, 0)); g.add(this._m(box(0.7, 0.7, 0.7), basic(0xff4a3a), 0, 8.8, 0)); col = 0xd7deef; pts = 200; rad = 1.6; }
    else if (kind === 'console') { g.add(this._m(box(3.4, 1.8, 1.6), mat(0x3a4a6a, 0x0c1424), 0, 0.9, 0)); g.add(this._m(box(2.8, 0.9, 0.2), basic(0x66ffe6), 0, 1.5, 0.82)); g.add(this._m(box(3.4, 0.3, 1.0), mat(0xe8344a, 0x3a0a10), 0, 2.0, -0.2)); col = 0x66ffe6; pts = 200; rad = 2.4; }
    else { g.add(this._m(memo('turB', () => new THREE.CylinderGeometry(1.5, 1.9, 1.2, 10)), mat(0x2b3b52, 0x080c14), 0, 0.6, 0)); g.add(this._m(box(1.6, 1.1, 1.8), mat(0xe8344a, 0x3a0a10), 0, 1.7, 0)); g.add(this._m(box(0.45, 0.45, 3.0), mat(0x1a2030, 0x06080c), 0, 1.8, 1.9)); col = 0xff4a5a; pts = 300; rad = 2.2; }
    this._add('stuff', g, lat, s, rad, 0, { pts, col, big: kind === 'turret' || kind === 'gen', wind: false, chain: -1 }, Math.PI);
  }
  _m(geo, m, x, y, z) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); return o; }
  _debrisPool() {
    this.debris = []; const g = memo('debG', () => new THREE.BoxGeometry(0.55, 0.55, 0.55)), hg = memo('hullG', () => new THREE.BoxGeometry(2.4, 0.45, 1.8));
    const cols = [0xffb82e, 0x30c8e8, 0xd7deef, 0xe8344a, 0x66ffe6];
    for (let i = 0; i < 96; i++) { const m = new THREE.Mesh(g, mat(cols[i % 5], 0x181818)); m.visible = true; m.position.set(0, -500, 0); this.group.add(m); this.debris.push({ m, on: false, ph: 0, t: 0, v: new THREE.Vector3() }); }
    this.chunks = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(hg, mat(0x4a5578, 0x10162a)); m.visible = true; m.position.set(0, -500, 0); this.group.add(m); this.chunks.push({ m, on: false, t: 0, v: new THREE.Vector3(), w: new THREE.Vector3() }); }
  }
  afterWarm() { for (const d of this.debris) d.m.visible = false; for (const c of this.chunks) c.m.visible = false; }
  _blast(it, bag) {
    it.alive = false; it.g.visible = false; const p = it.g.position, n = it.big ? 20 : 12, col = it.col;
    let k = 0; for (const d of this.debris) { if (k >= n) break; if (d.on) continue; k++;
      d.on = true; d.ph = 0; d.t = 0; d.m.visible = true; d.m.position.set(p.x, p.y + 1.4, p.z); d.m.scale.setScalar(0.6 + Math.random() * 1.1); d.m.material = mat(col, 0x181818);
      d.v.set((Math.random() - 0.5) * 16, 5 + Math.random() * 9, (Math.random() - 0.5) * 16); }
    let c = 0; for (const h of this.chunks) { if (c >= (it.big ? 3 : 1)) break; if (h.on) continue; c++;       // hull plating knocked loose: flies off the side and falls away
      h.on = true; h.t = 0; h.m.visible = true; h.m.position.set(p.x, p.y + 0.4, p.z); const sd = it.lat >= 0 ? 1 : -1; h.v.set(this.tmp.hx !== undefined ? 0 : 0, 0, 0);
      this.leg.at(it.s, it.lat + sd * 5, this.tmp); h.v.set((this.tmp.x - p.x) * 2.2 + (Math.random() - 0.5) * 4, 6 + Math.random() * 5, (this.tmp.z - p.z) * 2.2 + (Math.random() - 0.5) * 4); h.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); }
    for (const o of this.items) if (o.alive && o.kind === 'stuff' && o !== it && o.chain < 0 && Math.hypot(o.lat - it.lat, o.s - it.s) < (it.big ? 13 : 9)) o.chain = 0.14 + Math.hypot(o.lat - it.lat, o.s - it.s) * 0.025;   // mayhem: the blast sets off its neighbours
  }
  _debris(dt, bag, onScrap) {
    for (const d of this.debris) {
      if (!d.on) continue; d.t += dt; const m = d.m;
      if (d.ph === 0) { d.v.y -= 26 * dt; m.position.addScaledVector(d.v, dt); m.rotation.x += 9 * dt; m.rotation.y += 7 * dt; if (d.t > 0.42) d.ph = 1; }
      else { const to = this.tmp2 || (this.tmp2 = new THREE.Vector3()); to.subVectors(bag, m.position); const dist = to.length(), sp = 22 + (d.t - 0.42) * 70; m.position.addScaledVector(to.normalize(), Math.min(dist, sp * dt)); m.scale.multiplyScalar(1 - Math.min(0.9, dt * 2)); m.rotation.x += 11 * dt;
        if (dist < 0.9 || d.t > 2.2) { d.on = false; m.visible = false; this.scrap++; onScrap && onScrap(); } }
    }
    for (const h of this.chunks) { if (!h.on) continue; h.t += dt; h.v.y -= 26 * dt; h.m.position.addScaledVector(h.v, dt); h.m.rotation.x += h.w.x * dt; h.m.rotation.z += h.w.z * dt; if (h.t > 1.8) { h.on = false; h.m.visible = false; } }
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
  update(dt, s, lat, active, onHit, onWind, bag, onScrap) {
    this.t += dt; if (bag) this._debris(dt, bag, onScrap);
    for (const f of this.thr) f.material.opacity = 0.7 + Math.sin(this.t * 14 + f.position.x) * 0.1;
    for (const it of this.items) {
      if (!it.alive) {
        if (it.fly) { const k = it.fly; k.t += dt; it.g.position.x += k.vx * dt; it.g.position.z += k.vz * dt; k.vy -= 30 * dt; it.g.position.y += k.vy * dt; it.g.rotation.x += 7 * dt; it.g.rotation.z += 5 * dt; if (k.t > 1.4) { it.g.visible = false; it.fly = null; } }
        continue;
      }
      if (it.kind === 'car') {
        if (active) { it.s += it.v * dt; this.place(it.g, it.s, it.lat, 0, 0); if (it.s > this.kick - 8) { it.alive = false; it.g.visible = false; continue; }
          if (Math.abs(it.lat - lat) < it.hw && Math.abs(it.s - s) < 3.3) { it.alive = false; it.fly = { vx: (lat < it.lat ? 1 : -1) * 9, vy: 11, vz: -14, t: 0 }; onHit(it); } }
        continue;
      }
      if (it.kind === 'cell') {
        it.g.rotation.y += dt * 3; if (active && Math.hypot(it.lat - lat, it.s - s) < it.rad * (SK.MAGNET || 1)) { it.alive = false; it.g.visible = false; onHit(it); }
        continue;
      }
      if (it.kind === 'stuff') {
        if (it.alive && it.v && active) { it.s += it.v * dt; this.place(it.g, it.s, it.lat, 0, 0); if (it.s > this.kick - 8) { it.alive = false; it.g.visible = false; continue; } }
        if (it.alive && it.chain >= 0) { it.chain -= dt; if (it.chain < 0) { this._blast(it, bag); onHit(it, true); continue; } }
        if (!it.alive) continue;
        if (active) { const ds2 = it.s - s, near = Math.abs(it.lat - lat) < it.rad + 3;
          if (near && ds2 < 9 && ds2 > 0 && !it.wind) { it.wind = true; onWind && onWind(it); }            // he sees it and swings
          if (near && ds2 < 2.6 && ds2 > -3) { this._blast(it, bag); onHit(it, false); continue; } }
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
