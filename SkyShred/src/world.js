// Scenery for one leg -- all of it sky: giant flying carriers, floating base islands, the start / landing hover deck,
// boost rings.  Clouds are a separate persistent field (Clouds) so they survive the deck-to-deck re-base.
import * as THREE from 'three';
import { DECK_LEN, DECK_BACK, DECK_W, LAND_Z, LAT_MAX, TUBE_R } from './path.js';
import { Skate } from './skate.js';
import { mulberry32, clamp, smoothstep } from './util.js';

export function makeSkyTexture(stops = ['#6f78dc', '#b894dc', '#f0b0cf', '#f8d3c8', '#fbe4cf']) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  [0, 0.34, 0.58, 0.78, 1].forEach((p, i) => gr.addColorStop(p, stops[i]));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const GLOW = glowTexture();

function cloudTexture(seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); const rnd = mulberry32(seed);
  const puff = (x, y, r, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.55, `rgba(255,246,250,${a * 0.65})`); gr.addColorStop(1, 'rgba(255,240,248,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 9; i++) { const k = i / 8; puff(30 + k * 196 + (rnd() - 0.5) * 20, 74 - Math.sin(k * Math.PI) * 18 + (rnd() - 0.5) * 12, 22 + Math.sin(k * Math.PI) * 24 + rnd() * 8, 0.85); }
  for (let i = 0; i < 5; i++) puff(70 + rnd() * 120, 52 + rnd() * 10, 26 + rnd() * 14, 0.7);
  // a soft shaded belly
  const gr = g.createLinearGradient(0, 60, 0, 112); gr.addColorStop(0, 'rgba(210,170,215,0)'); gr.addColorStop(1, 'rgba(210,170,215,0.28)');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function deckTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#464b66'; g.fillRect(0, 0, 256, 1024);
  g.strokeStyle = '#2c3048'; g.lineWidth = 3;
  for (let y = 0; y <= 1024; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (let x = 0; x <= 256; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 1024); g.stroke(); }
  g.fillStyle = '#5b6182'; for (let y = 0; y < 1024; y += 128) for (let x = 0; x < 256; x += 128) g.fillRect(x + 8, y + 8, 112, 112);
  g.fillStyle = '#b3262e'; g.fillRect(104, 0, 48, 1024);                        // Foot Clan red stripe
  g.fillStyle = '#ffd24a'; for (let y = 40; y < 1024; y += 128) { g.beginPath(); g.moveTo(128, y); g.lineTo(150, y + 34); g.lineTo(128, y + 24); g.lineTo(106, y + 34); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function hazardTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#16171d'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#ffcf33';
  for (let x = -32; x < 288; x += 48) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 24, 32); g.lineTo(x + 56, 0); g.lineTo(x + 32, 0); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const L = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const B = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
const MAT = {
  hull: L(0x2b2e44), hull2: L(0x1f2133), steel: L(0x3a3d58), steel2: L(0x565b7a), crate: L(0x7b4d36), red: L(0xb3262e),
  cyan: B(0x5ff2ff), lampRed: B(0xff4b4b), lampGreen: B(0x6dff8a), win: B(0x9ff0ff),
  rock: L(0x8a4a56), rock2: L(0xa65a58), grass: L(0x9aa65f), grass2: L(0x7f9a58), sand: L(0xd8b985), white: L(0xe8d9c2), roof: L(0xc4413b),
  rotor: new THREE.MeshBasicMaterial({ color: 0xc9d2ee, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  glowCyan: new THREE.SpriteMaterial({ map: GLOW, color: 0x6fd8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  glowRed: new THREE.SpriteMaterial({ map: GLOW, color: 0xff4040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
};
const box = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
const glowAt = (parent, x, y, z, size, mat = MAT.glowCyan) => { const s = new THREE.Sprite(mat); s.scale.set(size, size, 1); s.position.set(x, y, z); parent.add(s); return s; };

// ── the hover deck: where a leg starts (and where the previous one lands) ──
export function buildHoverDeck({ pad = false } = {}) {
  const ship = new THREE.Group();
  const W = DECK_W, Zf = -DECK_LEN, Zb = DECK_BACK, len = Zb - Zf, zc = (Zb + Zf) / 2;
  const tex = deckTexture(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(W / 15, len / 60);
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, 2.2, len), [
    L(0x2c2f44), L(0x2c2f44), new THREE.MeshLambertMaterial({ map: tex }), L(0x1b1d2b), L(0x2c2f44), L(0x2c2f44),
  ]);
  top.position.set(0, -1.1, zc); ship.add(top);
  box(W - 5, 3.2, len - 10, MAT.hull2, 0, -3.8, zc + 2, ship);
  box(W - 9, 3, len - 30, MAT.hull, 0, -6.6, zc + 4, ship);
  for (const sx of [-1, 1]) {
    box(0.28, 0.16, len, MAT.cyan, sx * (W / 2 - 0.2), 0.08, zc, ship);
    box(0.4, 0.7, len, MAT.steel, sx * (W / 2 - 0.2), 0.3, zc, ship);
    for (let z = Zf + 6; z < Zb - 3; z += 12) {
      box(0.5, 1.7, 0.5, L(0x2c2f44), sx * (W / 2 - 0.2), 0.8, z, ship);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), MAT.lampRed); lamp.position.set(sx * (W / 2 - 0.2), 1.75, z); ship.add(lamp);
    }
  }
  const hz = hazardTexture(); hz.wrapS = THREE.RepeatWrapping; hz.repeat.set(5, 1);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, 1.4), new THREE.MeshBasicMaterial({ map: hz })); lip.position.set(0, 0.07, Zf + 0.8); ship.add(lip);
  for (const [x, z] of [[-5.2, -52], [5.4, -66], [-5.0, -78], [4.8, -40]]) { const cr = box(1.9, 1.7, 1.9, MAT.crate, x, 0.85, z, ship); cr.rotation.y = x * 0.2; }
  const thr = [];
  for (const [x, z] of [[-4, Zb - 6], [4, Zb - 6], [-4, zc], [4, zc], [-4, Zf + 10], [4, Zf + 10]]) thr.push(glowAt(ship, x, -8.6, z, 8));
  ship.userData.thrusters = thr;
  if (pad) {
    // touchdown marking where the glider lands
    const pz = -LAND_Z;
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.2, 6, 40), MAT.cyan); r1.rotation.x = Math.PI / 2; r1.position.set(0, 0.08, pz); ship.add(r1);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.16, 6, 32), B(0xffd24a)); r2.rotation.x = Math.PI / 2; r2.position.set(0, 0.08, pz); ship.add(r2);
    const beam = new THREE.MeshBasicMaterial({ color: 0x7ff6ff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (const x of [-6.6, 6.6]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 120, 10, 1, true), beam); b.position.set(x, 60, pz); ship.add(b); }
    glowAt(ship, 0, 22, pz, 30, new THREE.SpriteMaterial({ map: GLOW, color: 0xffe28a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
  }
  return ship;
}

// ── a giant flying carrier (Avengers-helicarrier energy): top deck at y = 0, long axis along Z ──
export function makeCarrier(hx, hl, rnd, low = false) {
  const g = new THREE.Group(), W = hx * 2, Ln = hl * 2;
  const tex = deckTexture(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(Math.max(1, W / 15), Ln / 60);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 2.4, Ln), [L(0x2c2f44), L(0x2c2f44), new THREE.MeshLambertMaterial({ map: tex }), L(0x1b1d2b), L(0x2c2f44), L(0x2c2f44)]);
  slab.position.y = -1.2; g.add(slab);
  box(W * 0.8, 6, Ln * 0.92, MAT.hull2, 0, -5.4, 0, g);
  box(W * 0.52, 5, Ln * 0.72, MAT.hull, 0, -10.9, Ln * 0.05, g);
  box(W * 0.26, 4, Ln * 0.5, MAT.steel, 0, -15, Ln * 0.08, g);
  for (const sx of [-1, 1]) {
    box(0.5, 0.2, Ln, MAT.cyan, sx * (hx - 0.3), 0.08, 0, g);
    box(0.5, 0.2, Ln * 0.85, MAT.cyan, sx * W * 0.4, -3.2, 0, g);
  }
  // bridge tower toward the rear
  const bz = hl * 0.55;
  if (!low) {
  box(W * 0.42, 9, 15, MAT.hull, 0, 4.5, bz, g);
  box(W * 0.43, 1.1, 15.2, MAT.win, 0, 7.2, bz, g);
  box(W * 0.28, 5, 9, MAT.steel, 0, 11.5, bz, g);
  box(W * 0.29, 0.9, 9.2, MAT.win, 0, 12.2, bz, g);
  box(0.5, 9, 0.5, MAT.steel2, W * 0.08, 18, bz, g);
  glowAt(g, W * 0.08, 22.8, bz, 5, MAT.glowRed);
  // Foot Clan banner
  box(0.5, 7, 4.5, MAT.red, -W * 0.22, 6, bz + 3, g).rotation.z = 0;
  }
  // hangars + crates along the deck
  for (let i = 0; i < Math.max(2, Math.round(hl / 18)); i++) {
    const z = -hl * 0.8 + rnd() * hl * 1.0, x = (rnd() - 0.5) * (W * 0.55);
    if (Math.abs(z - bz) < 14) continue;
    if (low) { box(1.6, 0.5, 1.6, MAT.steel2, x, 0.25, z, g); continue; }
    if (rnd() < 0.5) box(4 + rnd() * 4, 2.6, 5 + rnd() * 4, MAT.steel, x, 1.3, z, g); else box(2.2, 2, 2.2, MAT.crate, x, 1, z, g);
  }
  // outrigger rotors, four of them, spinning
  g.userData.rotors = [];
  for (const sx of [-1, 1]) for (const sz of [-0.62, 0.5]) {
    const ox = sx * (hx + 9), oz = sz * hl;
    box(10, 1.2, 3, MAT.steel, sx * (hx + 3), -1.2, oz, g);
    box(2.6, 2.2, 2.6, MAT.hull, ox, -0.4, oz, g);
    const rot = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 0.2, 24), MAT.rotor); rot.position.set(ox, 1.0, oz); g.add(rot);
    const blade = box(19, 0.18, 1.1, MAT.steel2, ox, 1.1, oz, g); g.userData.rotors.push(blade);
    const blade2 = box(1.1, 0.18, 19, MAT.steel2, ox, 1.1, oz, g); g.userData.rotors.push(blade2);
  }
  // thrusters under the hull
  g.userData.thrusters = [];
  for (const z of [-0.7, -0.25, 0.25, 0.7]) for (const sx of [-1, 1]) g.userData.thrusters.push(glowAt(g, sx * hx * 0.4, -17, z * hl, 17));
  // nav lights
  for (const z of [-0.95, 0, 0.95]) { glowAt(g, -hx + 0.4, 1.4, z * hl, 3.4, MAT.glowRed); box(0.9, 0.9, 0.9, MAT.lampGreen, hx - 0.4, 0.5, z * hl, g); }
  return g;
}

// ── a floating base island: top at y = 0 ──
export function makeIsland(r, rnd) {
  const g = new THREE.Group();
  const top = new THREE.CylinderGeometry(r, r * 0.93, 2.6, 10, 1);
  const pos = top.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); if (Math.hypot(x, z) > 0.1) { const k = 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.08; pos.setX(i, x * k); pos.setZ(i, z * k); } }
  top.translate(0, -1.3, 0);
  g.add(new THREE.Mesh(top, [MAT.rock2, rnd() < 0.5 ? MAT.grass : MAT.grass2, MAT.rock]));
  const body = new THREE.ConeGeometry(r * 0.93, r * (1.0 + rnd() * 0.7), 9, 3).rotateX(Math.PI);
  const bp = body.attributes.position, bh = r * 1.0;
  for (let i = 0; i < bp.count; i++) { const k = 1 + (Math.sin(i * 78.233) * 12345.678 % 1) * 0.22; bp.setX(i, bp.getX(i) * k); bp.setZ(i, bp.getZ(i) * k); bp.setY(i, bp.getY(i) + (Math.sin(i * 3.1) * 0.5) * 2); }
  body.computeBoundingBox(); body.translate(0, -2.6 - body.boundingBox.max.y, 0);
  g.add(new THREE.Mesh(body, MAT.rock));
  const bb = body.boundingBox, tipY = -2.6 + bb.min.y - bb.max.y;
  const crystal = new THREE.Mesh(new THREE.ConeGeometry(r * 0.1, r * 0.45, 5).rotateX(Math.PI), B(0x7ff0ff)); crystal.position.y = tipY - r * 0.1; g.add(crystal);
  glowAt(g, 0, tipY - r * 0.2, 0, r * 1.2);
  // trees
  const nTrees = Math.round(r / 3.2);
  for (let i = 0; i < nTrees; i++) {
    const a = rnd() * 6.28, d = Math.sqrt(rnd()) * r * 0.78, h = 2.4 + rnd() * 3.6;
    const t = new THREE.Mesh(new THREE.ConeGeometry(h * 0.36, h, 5), L(new THREE.Color().setHSL(0.22 + rnd() * 0.08, 0.42, 0.34 + rnd() * 0.1)));
    t.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d); g.add(t);
  }
  // a little Foot Clan outpost
  if (r > 20 || rnd() < 0.5) {
    const ox = (rnd() - 0.5) * r * 0.5, oz = (rnd() - 0.5) * r * 0.5;
    box(8, 4.2, 7, MAT.hull, ox, 2.1, oz, g); box(8.2, 0.9, 7.2, MAT.win, ox, 3.2, oz, g); box(8.8, 0.6, 7.8, MAT.steel2, ox, 4.5, oz, g);
    box(0.4, 8, 0.4, MAT.steel2, ox + 2.5, 8, oz, g); glowAt(g, ox + 2.5, 12.4, oz, 4.5, MAT.glowRed);
    const dish = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.0, 10, 1, true).rotateX(Math.PI * 0.8), MAT.steel2); dish.position.set(ox - 2, 5.6, oz + 1); g.add(dish);
    box(1.4, 8.0, 1.4, MAT.red, ox - 5.2, 4, oz - 3.6, g).scale.set(0.4, 1, 3.2);
  }
  for (let i = 0; i < Math.round(r / 9); i++) { const a = rnd() * 6.28, d = r * (0.3 + rnd() * 0.5), s = 1 + rnd() * 2.2; const rk = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), MAT.steel2); rk.position.set(Math.cos(a) * d, s * 0.4, Math.sin(a) * d); rk.rotation.set(rnd(), rnd(), rnd()); g.add(rk); }
  return g;
}

// ── a Foot Clan zeppelin: a long dark hull with a red belt and nose, tail fins, a gondola with engines, and the clan's claw symbol on both sides ──
const ZEPPELINS = false;   // parked 1 Dec: Elad liked the look and the symbol but not how it plays in the scene; code kept
let _footTex = null;
const CLAW = [[-0.005, -0.71], [-0.238, -0.031], [-0.311, 0.0], [-0.373, -0.114], [-0.378, -0.295], [-0.321, -0.461], [-0.549, -0.145], [-0.668, 0.207], [0, 0.71], [0.663, 0.202], [0.534, -0.166], [0.316, -0.461], [0.373, -0.295], [0.368, -0.114], [0.306, 0], [0.233, -0.031]];   // the symbol's claw, traced into code (ring radius = 1)
function footTexture() {
  if (_footTex) return _footTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), S = 120, X = (v) => 128 + v * S;
  g.fillStyle = 'rgba(14,10,18,0.55)'; g.beginPath(); g.arc(128, 128, S * 0.95, 0, 6.2832); g.fill();
  g.strokeStyle = '#d3141c'; g.lineWidth = S * 0.085; g.beginPath(); g.arc(128, 128, S * 0.93, 0, 6.2832); g.stroke();
  g.fillStyle = '#d3141c'; g.beginPath(); CLAW.forEach(([x, y], k) => (k ? g.lineTo(X(x), X(y)) : g.moveTo(X(x), X(y)))); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; _footTex = t; return t;
}
export function makeZeppelin(a, rnd) {            // a = half length, along local z
  const g = new THREE.Group(), b = a * 0.3;
  const geo = new THREE.SphereGeometry(1, 18, 10).toNonIndexed(); geo.scale(b, b, a);
  const pos = geo.attributes.position, col = [], hull = new THREE.Color(0x3a4052), hull2 = new THREE.Color(0x30364a), red = new THREE.Color(0xb3141c), dark = new THREE.Color(0x1d1f2b);
  for (let i = 0; i < pos.count; i += 3) {
    const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3 / a, x = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const belt = Math.abs(z + 0.28) < 0.07, nose = z < -0.82, k = Math.floor(((Math.atan2(y, x) / 6.2832 + 1) % 1) * 18);
    const c = belt || nose ? red : y < -b * 0.55 ? dark : (k % 2 ? hull2 : hull);
    for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  // symbol on both flanks
  const emb = new THREE.MeshBasicMaterial({ map: footTexture(), transparent: true, depthWrite: false });
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(b * 0.78, 28), emb); m.position.set(sx * (b * 0.93), b * 0.05, a * 0.12); m.rotation.y = sx * Math.PI / 2; g.add(m); }
  // tail fins (cross) and a gondola with engines
  const fz = a * 0.78;
  for (const [rx, ry, w, h] of [[0, 1, 0.5, b * 1.5], [0, -1, 0.5, b * 1.2], [1, 0, b * 1.5, 0.5], [-1, 0, b * 1.5, 0.5]]) { const f = box(w, h, a * 0.22, MAT.hull, rx * (w > 1 ? w * 0.55 : 0), ry * (h > 1 ? h * 0.55 : 0), fz, g); }
  box(b * 1.5, b * 0.2, a * 0.27, MAT.red, 0, b * 1.0, fz, g);
  const gy = -b * 1.12; box(b * 0.62, b * 0.34, a * 0.34, MAT.hull, 0, gy, -a * 0.1, g); box(b * 0.66, b * 0.12, a * 0.3, MAT.win, 0, gy + b * 0.05, -a * 0.1, g);
  g.userData.props = [];
  for (const sx of [-1, 1]) { box(0.5, 0.5, a * 0.1, MAT.steel2, sx * b * 0.55, gy, a * 0.1, g); const pr = box(b * 0.95, 0.12, 0.12, MAT.steel2, sx * b * 0.55, gy, a * 0.1 + a * 0.06, g); g.userData.props.push(pr); glowAt(g, sx * b * 0.55, gy, a * 0.1 - a * 0.07, b * 0.4, MAT.glowRed); }
  glowAt(g, 0, b * 0.5, -a * 1.0, b * 0.9, MAT.glowRed);
  return g;
}

const _t = {};
export class LegWorld {
  constructor(leg, scene, adoptShip = null) {
    this.leg = leg; this.scene = scene;
    this.group = new THREE.Group(); scene.add(this.group);
    this.rings = []; this.rotors = []; this.thrusters = []; this.cores = []; this.turrets = []; this.smalls = []; this.orbs = []; this.falling = [];
    // the start deck exists only for the very first leg; every later leg hands over in mid-air
    this.ship = null;
    if (!leg.air) { this.ship = adoptShip || buildHoverDeck({ pad: false }); this.group.add(this.ship); this.thrusters.push(...this.ship.userData.thrusters); }
    if (new URLSearchParams(location.search).get('ground') === '1') this._ground();
    this._structs(); this._rings(); this._orbs(); this._tube();
    this.skate = leg.sections.some((x) => x.skate) ? new Skate(leg, this.group, leg.index + 1) : null;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  }

  _structs() {
    const leg = this.leg;
    for (const st of leg.structs) {
      const rnd = mulberry32(st.seed || 7);
      let g;
      if (st.kind === 'ship') {
        g = makeCarrier(st.hx, st.hl, rnd, !!st.skim || !!st.raid);
        g.rotation.order = 'YXZ';
        g.position.set(st.x, st.ty0, st.z); g.rotation.y = st.yaw;
        if (st.kz) g.rotation.x = -Math.atan(st.kz);
        this.rotors.push(...g.userData.rotors); this.thrusters.push(...g.userData.thrusters);
        if (st.raid) this._raidKit(st, g, rnd);
        if (st.targets) this._deckTargets(st, g);
      } else {
        if (ZEPPELINS && (st.seed || 0) % 2 === 0) {     // (parked) half the floating islands are Foot Clan zeppelins instead
          const a = clamp(st.r * 1.5, 22, 36); g = makeZeppelin(a, rnd);
          let bs = 0, bd = 1e9; for (let q = 0; q < leg.L; q += 10) { leg.at(q, 0, _t); const d = Math.hypot(_t.x - st.x, _t.z - st.z); if (d < bd) { bd = d; bs = q; } }
          g.position.set(st.x, st.ty0 + a * 0.1, st.z); g.rotation.y = -leg.hdgAt(bs) + (rnd() - 0.5) * 0.9;          // lying along the path, so its flank (and the symbol) passes by
          (this.balloons || (this.balloons = [])).push({ g, y0: g.position.y, ph: rnd() * 6.28, spin: (rnd() - 0.5) * 0.03 });
        } else {
          g = makeIsland(st.r, rnd);
          g.position.set(st.x, st.ty0, st.z); g.rotation.y = rnd() * 6;
        }
      }
      st.group = g;
      this.group.add(g);
    }
  }

  /** the ground: only ever under the path (see Leg.groundAt) -- rolling land with canyon walls well off to the sides, trees and rocks */
  _ground() {
    const leg = this.leg, step = 11, rnd = mulberry32(leg.seed + 5);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < leg.gN; i++) { x0 = Math.min(x0, leg.gX[i]); x1 = Math.max(x1, leg.gX[i]); z0 = Math.min(z0, leg.gZ[i]); z1 = Math.max(z1, leg.gZ[i]); }
    const pad = 300; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
    const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
    const H = new Float32Array(nx * nz), D = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * step, z = z0 + j * step; H[j * nx + i] = leg.groundAt(x, z); D[j * nx + i] = leg.lastD; }
    const pos = [], col = [], c = new THREE.Color(), g1 = new THREE.Color(0x8fa65a), g2 = new THREE.Color(0xb9a867), rock = new THREE.Color(0x8a5a58), peak = new THREE.Color(0xd9b8a0);
    const vtx = (i, j) => { const k = j * nx + i; return [x0 + i * step, H[k], z0 + j * step, D[k]]; };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = vtx(i, j), b = vtx(i + 1, j), cc = vtx(i, j + 1), d = vtx(i + 1, j + 1);
      if (Math.min(a[3], b[3], cc[3], d[3]) > 300) continue;
      for (const tri of [[a, cc, b], [b, cc, d]]) {
        let dm = 0, ym = 0; for (const v of tri) { pos.push(v[0], v[1], v[2]); dm += v[3] / 3; ym += v[1] / 3; }
        const r = rnd(); c.copy(g1).lerp(g2, smoothstep(30, 90, dm) * 0.6 + r * 0.25).lerp(rock, smoothstep(95, 190, dm) * (0.6 + r * 0.4)).lerp(peak, smoothstep(40, 110, ym - tri[0][1] + 0) * 0);
        for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    this.ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    this.group.add(this.ground);
    // trees + rocks near the path, so the speed over the ground reads
    const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 700);
    const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8a5a58, flatShading: true }), 180);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), tc = new THREE.Color();
    let nt = 0, nr = 0;
    for (let tries = 0; tries < 6000 && (nt < 700 || nr < 180); tries++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), y = leg.groundAt(x, z), d = leg.lastD, s = leg.lastS;
      if (d > 200 || s < 90 || s > leg.L - 90) continue;
      if (nt < 700 && rnd() < 0.8) { const h = 2.4 + rnd() * 5, w = h * (0.34 + rnd() * 0.12); p.set(x, y, z); sc.set(w, h, w); q.setFromEuler(e.set(0, rnd() * 6, 0)); m.compose(p, q, sc); trees.setMatrixAt(nt, m); tc.setHSL(0.22 + rnd() * 0.08, 0.42, 0.34 + rnd() * 0.1); trees.setColorAt(nt, tc); nt++; }
      else if (nr < 180) { const r = 1 + rnd() * 3; p.set(x, y + r * 0.3, z); sc.set(r, r * (0.6 + rnd() * 0.5), r); q.setFromEuler(e.set(rnd(), rnd() * 6, rnd())); m.compose(p, q, sc); rocks.setMatrixAt(nr, m); tc.setHSL(0.02 + rnd() * 0.05, 0.28, 0.36 + rnd() * 0.12); rocks.setColorAt(nr, tc); nr++; }
    }
    trees.count = nt; rocks.count = nr; this.group.add(trees, rocks);
  }

  /** the tube's boundary, signalled lightly: two dashed rails along the edges and faint gate arcs ahead. They fade with distance
   *  and brighten as you slide toward a wall. */
  _tube() {
    const leg = this.leg, tmp = {};
    const mk = (dash) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uK: { value: 1 }, uS: { value: 0 }, uEdge: { value: 0 }, uBase: { value: dash ? 0.5 : 0.3 }, uDash: { value: dash ? 1 : 0 } },
      vertexShader: 'attribute float aS; varying float vA; varying float vS; uniform float uS, uEdge, uBase, uK; void main(){ float ds = aS - uS; vS = aS; vA = (1.0 - smoothstep(30.0, 360.0, ds)) * smoothstep(-25.0, 5.0, ds) * (uBase * 0.4 + uEdge * 0.75) * uK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; varying float vS; uniform float uDash; void main(){ float d = mix(1.0, step(0.4, fract(vS / 7.0)), uDash); gl_FragColor = vec4(0.45, 0.95, 1.0, vA * d); }',
    });
    // rails: one dashed strip per side
    this.tubeMats = [];
    for (const side of [-1, 1]) {
      const p2 = [], s2 = [], i2 = []; let n = 0;
      for (let s = leg.sMin + 20; s < leg.L + 60; s += 3) {
        for (const w of [-0.45, 0.45]) { leg.at(s, side * LAT_MAX + w, tmp); p2.push(tmp.x, leg.pathYAt(s) + leg.tubeY(side * LAT_MAX) + 0.2, tmp.z); s2.push(s); }
        if (n >= 2) i2.push(n - 2, n - 1, n, n - 1, n + 1, n);
        n += 2;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s2, 1)); g.setIndex(i2);
      const mat = mk(true); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; this.group.add(mesh); this.tubeMats.push(mat);
    }
    // gate arcs every 55 m: the tube's floor cross-section, edge to edge
    const gp = [], gs = [];
    for (let s = 40; s < leg.L + 40; s += 55) {
      let prev = null;
      for (let k = 0; k <= 20; k++) {
        const lat = -LAT_MAX + (2 * LAT_MAX * k) / 20; leg.at(s, lat, tmp); const pt = [tmp.x, leg.pathYAt(s) + leg.tubeY(lat) + 0.15, tmp.z];
        if (prev) { gp.push(...prev, ...pt); gs.push(s, s); }
        prev = pt;
      }
      for (const side of [-1, 1]) { leg.at(s, side * LAT_MAX, tmp); const y = leg.pathYAt(s) + leg.tubeY(side * LAT_MAX); gp.push(tmp.x, y, tmp.z, tmp.x, y + 5, tmp.z); gs.push(s, s); }
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('aS', new THREE.Float32BufferAttribute(gs, 1));
    const gm = mk(false); const gl = new THREE.LineSegments(gg, gm); gl.frustumCulled = false; gl.renderOrder = 3; this.group.add(gl); this.tubeMats.push(gm);
  }

  /** a raided gunship: a reactor core on a pylon (the big target) and a few turrets */
  _raidKit(st, g, rnd) {
    box(2.2, 8.6, 2.2, MAT.steel2, 0, 4.3, 0, g); box(4.2, 0.6, 4.2, MAT.hull, 0, 8.7, 0, g);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), B(0xff6a4a)); core.position.set(0, 9.8, 0); g.add(core); st.coreMesh = core;
    glowAt(g, 0, 9.8, 0, 10, MAT.glowRed);
    this.cores.push({ pos: new THREE.Vector3(st.x, st.ty0 + 9.8, st.z), s: st.s, st });
    const c = Math.cos(st.yaw), sn = Math.sin(st.yaw);
    for (const [lx, lz] of [[-st.hx * 0.55, -st.hl * 0.5]]) {
      box(1.8, 1.0, 1.8, MAT.hull, lx, 0.5, lz, g); box(0.35, 0.35, 2.4, MAT.steel2, lx, 1.3, lz - 1.0, g);
      this.turrets.push({ pos: new THREE.Vector3(st.x + lx * c + lz * sn, st.ty0 + 1.4, st.z - lx * sn + lz * c), ship: st, s: st.s - lz, cd: 3 + rnd() * 3, tele: 0 });
    }
  }

  /** targets spread across a deck (cargo / AA nests): line up your lane position and shoot them */
  _deckTargets(st, g) {
    const c = Math.cos(st.yaw), sn = Math.sin(st.yaw);
    for (const t of st.targets) {
      const dx = t.x - st.x, dz = t.z - st.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      box(3.0, 0.5, 3.0, MAT.red, lx, 0.35, lz, g); box(1.6, 1.3, 1.6, MAT.crate, lx, 1.1, lz, g);
      this.smalls.push({ pos: new THREE.Vector3(t.x, t.y + (st.skim ? 3.4 : 1.0), t.z), s: t.s, hp: t.hp, st });
    }
  }

  /** the core went down: the ship breaks away and falls out of the sky */
  sink(st) { st.dead = true; if (st.coreMesh) st.coreMesh.visible = false; this.falling.push({ st, t: 0 }); }

  _rings() {
    const leg = this.leg;
    const mat = new THREE.MeshBasicMaterial({ color: 0x66ffe6, transparent: true, opacity: 0.9 });
    this.gates = [];
    for (const gp of leg.gatePlan || []) {            // the skate ring: a big magenta / gold portal
      const g = new THREE.Group(), R = 18;
      g.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.9, 10, 44), new THREE.MeshBasicMaterial({ color: 0xffb04a })));
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(R * 0.82, 0.38, 8, 44), new THREE.MeshBasicMaterial({ color: 0xff4fd8 })); g.add(r2);
      g.add(new THREE.Mesh(new THREE.CircleGeometry(R * 0.8, 36), new THREE.MeshBasicMaterial({ color: 0xff8be8, transparent: true, opacity: 0.1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffa8e8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.28 })); halo.scale.set(R * 4, R * 4, 1); g.add(halo);
      leg.at(gp.s, 0, _t); g.position.set(_t.x, leg.pathYAt(gp.s) + leg.tubeY(0) + 0.2, _t.z); g.rotation.y = -leg.hdgAt(gp.s);
      this.group.add(g); this.gates.push({ s: gp.s, mesh: g, spin: r2, R, got: false });
    }
    for (const rp of leg.ringPlan) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(rp.r, 0.34, 6, 30), mat);
      leg.at(rp.s, rp.lat, _t); r.position.set(_t.x, leg.pathYAt(rp.s) + leg.tubeY(rp.lat) + 0.2 + rp.dy, _t.z); r.rotation.y = -leg.hdgAt(rp.s);
      this.group.add(r); this.rings.push({ s: rp.s, lat: rp.lat, mesh: r, got: false, r: rp.r });
    }
  }

  /** loop power-ups: a gold ring-in-a-ring with a halo, floating on the path in the chase sections */
  _orbs() {
    const leg = this.leg;
    for (const o of leg.orbs) {
      const g = new THREE.Group();
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.32, 8, 28), B(0xffd24a)), r2 = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.22, 8, 24), B(0xff8be8)); r2.rotation.y = Math.PI / 2;
      g.add(r1, r2, new THREE.Mesh(new THREE.SphereGeometry(0.8, 10, 8), B(0xffffff)));
      glowAt(g, 0, 0, 0, 12, new THREE.SpriteMaterial({ map: GLOW, color: 0xffd06a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
      leg.at(o.s, o.lat, _t); g.position.set(_t.x, leg.pathYAt(o.s) + leg.tubeY(o.lat) + 0.6, _t.z); g.rotation.y = -leg.hdgAt(o.s);
      this.group.add(g); this.orbs.push({ s: o.s, lat: o.lat, g, got: false });
    }
  }

  update(dt, t, s = 0, edge = 0) {
    if (this.tubeMats) for (const m of this.tubeMats) { m.uniforms.uS.value = s; m.uniforms.uEdge.value = edge; m.uniforms.uK.value = this.tubeK === undefined ? 1 : this.tubeK; }
    if (this.balloons) for (const b of this.balloons) { b.g.position.y = b.y0 + Math.sin(t * 0.5 + b.ph) * 1.1; b.g.rotation.y += dt * b.spin; for (const pr of b.g.userData.props) pr.rotation.z += dt * 30; }
    for (const th of this.thrusters) { const k = 1 + Math.sin(t * 17 + th.position.z * 0.7 + th.position.x) * 0.07; th.material.opacity = 0.85 + (k - 1) * 1.5; }
    for (const gt of this.gates || []) { gt.spin.rotation.z += dt * 1.6; gt.mesh.children[0].rotation.z -= dt * 0.5; }
    for (let i = 0; i < this.rotors.length; i++) this.rotors[i].rotation.y += dt * 11;
    for (const o of this.orbs) if (!o.got) { o.g.rotation.y += dt * 2.4; o.g.rotation.z += dt * 1.1; }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i]; f.t += dt; const g = f.st.group;
      g.position.y -= (4 + f.t * 26) * dt; g.rotation.z += dt * 0.55 * (f.st.x > 0 ? 1 : -1); g.rotation.x += dt * 0.22;
      if (f.t > 3.2) { g.visible = false; this.falling.splice(i, 1); }
    }
  }
}

// ── clouds: a persistent field around the glider, recycled ahead as he flies, shifted on every deck re-base ──
export class Clouds {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.texs = [cloudTexture(11), cloudTexture(23), cloudTexture(37), cloudTexture(51)];
    this.items = [];
    this.rnd = mulberry32(2024);
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.texs[i % 4], color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
      const sp = new THREE.Sprite(mat); this.group.add(sp);
      this.items.push({ sp, base: 0.3 + this.rnd() * 0.3 });
    }
  }
  _place(c, pos, spreadZ) {
    const r = this.rnd;
    const below = !this.noSea && r() < 0.4;                     // a sea of cloud under him (not over ground), scattered cloud around him
    const k = below ? 120 + r() * 160 : 40 + r() * 90;
    const sc = below ? k * 1.3 : k;
    c.sp.scale.set(sc * 1.9, sc * 0.78, 1);
    let x = pos.x + (r() - 0.5) * (below ? 900 : 640), y = pos.y + (below ? -(150 + r() * 200) : (r() - 0.62) * 150), z = pos.z - 60 - r() * spreadZ;
    if (this.radial) { const a = r() * 6.28, d = 150 + r() * 520; x = pos.x + Math.sin(a) * d; z = pos.z + Math.cos(a) * d; }
    else if (!below && Math.abs(x - pos.x) < 34 && Math.abs(y - pos.y) < 16) x += (x < pos.x ? -1 : 1) * 60;   // keep the lane clear
    c.sp.position.set(x, y, z);
    c.below = below;
  }
  reset(pos) { for (const c of this.items) this._place(c, pos, 900); }
  shift(o) { for (const c of this.items) c.sp.position.sub(o); }
  update(pos, camPos) {
    for (const c of this.items) {
      const p = c.sp.position;
      const far = this.radial ? Math.hypot(p.x - pos.x, p.z - pos.z) > 760 : p.z > pos.z + 70 || Math.abs(p.x - pos.x) > 560;
      if (far || Math.abs(p.y - pos.y) > 420) this._place(c, pos, 380 + 520 * this.rnd());
      const d = p.distanceTo(camPos), fade = smoothstep(c.below ? 60 : 38, c.below ? 160 : 100, d);
      c.sp.material.opacity = c.base * fade;
    }
  }
}
