// The New York city for ?env=city.  GRID FIRST: the world is a Manhattan street grid of blocks and lots that runs past the fog in every direction (no edge), and the flight route
// (path.js, axis-aligned straights joined by 90-degree corners) is carved out of it: any lot inside the route's corridor is clipped flush to the street line or dropped.
// Three levels of detail by distance from the route: full kit (cornices, fire escapes, signs, roof gear), simple lots, and two or three masses per block far away.
// Merged per 700 m chunk (2 draw calls each, frustum culled).  Walls use ONE shader (lit windows, shopfronts, sun on glass); Tales-style facade art is a later swap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, clamp, smoothstep } from './util.js';

const CHUNK = 700, BX = 78, SX = 22, BZ = 170, SZ = 22, PX = BX + SX, PZ = BZ + SZ, FAR = 2350;
export const SUN = new THREE.Vector3(-0.62, 0.38, -0.68).normalize();
const BRICK = [0xb5593f, 0xa4513a, 0xc77a55, 0x93503c, 0xb8694a, 0x9a4f45], STONE = [0xd8cdb4, 0xcbbf9f, 0xe0d6c0, 0xc9c0ae], GLASS = [0x86b2cc, 0x6e9cba, 0x95bccd, 0x5f8aa8, 0x7fa6b8], DARKG = [0x4a6a86, 0x3f5a78, 0x57708a], CONC = [0xb0aaa4, 0x9a9490, 0xa8a29a];
const AWN = [0xc02a32, 0x2a7d4f, 0x2a5fb0, 0xe0a82a, 0x8a2a8a], NEON = [0xff4fd8, 0x4fe6ff, 0xff9a3a, 0xfff0a0, 0xff3a5a];
const pick = (a, r) => a[Math.floor(r() * a.length)];
const tint = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return c; };

// ── the wall shader: lit windows, shopfronts, brick courses, a darker foot, sky on the glass ──
function wallMaterial(groundY) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGround = { value: groundY }; sh.uniforms.uTime = { value: 0 }; sh.uniforms.uSun = { value: SUN }; m.userData.sh = sh;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; attribute float aSeed; varying float vKind; varying float vSeed; varying vec3 vWN; varying vec2 vM;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind; vSeed = aSeed; vWN = normal; vM = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vKind; varying float vSeed; varying vec3 vWN; varying vec2 vM; uniform float uGround; uniform float uTime; uniform vec3 uSun; float vLit = 0.0; vec3 vLitCol = vec3(0.0);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float k = floor(vKind + 0.5);
  if (k < 2.5 && abs(vWN.y) < 0.5) {
    vec2 cell = k < 0.5 ? vec2(3.1, 3.7) : (k < 1.5 ? vec2(2.5, 3.9) : vec2(3.7, 4.2));
    float vy = vM.y;                                   // metres above the street
    bool shop = vy < 4.8;
    if (shop) cell = vec2(5.2, 4.8);
    vec2 g = vec2(vM.x, vy) / cell; vec2 id = floor(g); vec2 f = fract(g);
    float r = h21(id + vSeed * 0.131);
    vec2 lo = k < 0.5 ? vec2(0.24, 0.20) : (k < 1.5 ? vec2(0.03, 0.07) : vec2(0.30, 0.10));
    if (shop) lo = vec2(0.10, 0.12);
    vec2 hi = 1.0 - lo;
    float win = step(lo.x, f.x) * step(f.x, hi.x) * step(lo.y, f.y) * step(f.y, hi.y);
    float litChance = shop ? 0.82 : 0.30;
    float lit = step(1.0 - litChance, r);
    float warm = step(0.72, h21(id * 1.7 + vSeed));
    vec3 sky = mix(vec3(0.20, 0.27, 0.40), vec3(0.62, 0.72, 0.86), clamp(vy / 220.0, 0.0, 1.0));
    vec3 glass = k > 0.5 && k < 1.5 ? sky * (0.8 + 0.3 * r) : vec3(0.12, 0.17, 0.26);
    vLitCol = mix(vec3(1.0, 0.76, 0.42), vec3(0.74, 0.86, 1.0), warm);
    vLit = win * lit * (shop ? 1.0 : 0.85);
    float sunF = max(dot(normalize(vWN), uSun), 0.0);
    glass = mix(glass, vec3(1.0, 0.62, 0.34), sunF * (k > 0.5 && k < 1.5 ? 0.6 : 0.35));                 // the low sun in the glass
    float glint = step(0.62, h21(id * 2.3 + vSeed * 0.7)) * sunF * (shop ? 0.0 : 1.0);
    vLitCol = mix(vLitCol, vec3(1.0, 0.6, 0.3), step(0.01, glint) * (1.0 - lit));
    vLit = max(vLit, win * glint * 0.9);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(glass, vLitCol * 0.55, max(lit, glint)), win);
    if (k < 0.5 && !shop) diffuseColor.rgb *= mix(0.88, 1.0, step(0.14, fract(vy / 0.36)));     // brick courses
    if (k > 1.5) diffuseColor.rgb *= 0.9 + 0.1 * step(0.5, fract(vM.x / 1.8));                      // deco piers
  }
  diffuseColor.rgb *= mix(0.74, 1.0, smoothstep(0.0, 60.0, vM.y));                                  // dirt and shade at the foot of the street canyon
}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLitCol * vLit * 1.15;');
  };
  return m;
}

// ── geometry helpers: a box in a building's local frame (x across, away from the lane for side=+1; z along the path), world transform applied at the end ──
const _M = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
class Builder {
  constructor() { this.lit = []; this.neon = []; this.M = new THREE.Matrix4(); this.seed = 1; this.off = 0; }
  frame(cx, cy, cz, yaw, seed) { _q.setFromEuler(_e.set(0, yaw, 0)); this.M.compose(_c.set(cx, cy, cz), _q, _one); this.seed = seed; this.off = (seed % 97) * 0.73; }
  _fin(g, color, kind, lx, ly, lz, list, withKind) {
    const n = g.attributes.position.count, col = new Uint8Array(n * 3), r = Math.round(clamp(color.r, 0, 1) * 255), gg = Math.round(clamp(color.g, 0, 1) * 255), b = Math.round(clamp(color.b, 0, 1) * 255);
    for (let i = 0; i < n; i++) { col[i * 3] = r; col[i * 3 + 1] = gg; col[i * 3 + 2] = b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    if (withKind) { g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1)); g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n).fill(this.seed), 1)); }
    g.translate(lx, ly, lz); g.applyMatrix4(this.M); list.push(g);
  }
  /** a box centred at local (lx, ly, lz); ly is metres above the street. kind: 0 brick, 1 glass, 2 deco, 3 plain trim */
  box(lx, ly, lz, sx, sy, sz, color, kind = 3) {
    const g = new THREE.BoxGeometry(sx, sy, sz), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const f = Math.floor(i / 4);
      if (f === 0 || f === 1) uv.setXY(i, p.getZ(i) + lz + this.off, p.getY(i) + ly);        // +x / -x faces
      else if (f === 4 || f === 5) uv.setXY(i, p.getX(i) + lx + this.off, p.getY(i) + ly);   // +z / -z faces
      else uv.setXY(i, p.getX(i) + lx, p.getZ(i) + lz);
    }
    this._fin(g, color, kind, lx, ly, lz, this.lit, true);
  }
  cyl(lx, ly, lz, r0, r1, h, color, seg = 8) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); this._fin(g, color, 3, lx, ly, lz, this.lit, true); }
  cone(lx, ly, lz, r, h, color, seg = 8) { const g = new THREE.ConeGeometry(r, h, seg); this._fin(g, color, 3, lx, ly, lz, this.lit, true); }
  glow(lx, ly, lz, sx, sy, sz, color) { const g = new THREE.BoxGeometry(sx, sy, sz); this._fin(g, color, 3, lx, ly, lz, this.neon, false); }
}

// ── the building kit ──
function building(B, b, rnd) {
  const { d, w, h, side, kind, detail, laneRow } = b, ls = -side;      // ls = the direction towards the lane along local x
  const hex = kind === 'tenement' ? pick(BRICK, rnd) : kind === 'mid' ? pick(rnd() < 0.5 ? BRICK : STONE, rnd) : (rnd() < 0.55 ? pick(rnd() < 0.7 ? GLASS : DARKG, rnd) : pick(STONE, rnd));
  const wk = kind === 'tenement' ? 0 : kind === 'mid' ? (hex < 0xd00000 && BRICK.includes(hex) ? 0 : 2) : (GLASS.includes(hex) || DARKG.includes(hex) ? 1 : 2);
  const col = tint(hex, 0.9 + rnd() * 0.2), stone = tint(pick(STONE, rnd), 0.95), metal = new THREE.Color(0x3a3d46);
  const cornice = (y, fx, fz) => B.box(0, y, 0, d * fx + 1.1, 1.1, w * fz + 1.1, stone, 3);
  const props = (top, fx, fz) => {
    if (!detail) return;
    if (rnd() < 0.4) { const tx = (rnd() - 0.5) * d * fx * 0.5, tz = (rnd() - 0.5) * w * fz * 0.5; B.cyl(tx, top + 4.2, tz, 1.7, 1.8, 3.4, tint(0x8a5a3a, 0.9 + rnd() * 0.3)); B.cone(tx, top + 6.7, tz, 2.0, 1.8, new THREE.Color(0x5a3a2a)); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(tx + a * 1.1, top + 1.6, tz + c * 1.1, 0.2, 3.2, 0.2, metal, 3); }
    for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) B.box((rnd() - 0.5) * d * fx * 0.7, top + 0.9, (rnd() - 0.5) * w * fz * 0.7, 1.6 + rnd() * 2, 1.4 + rnd(), 1.6 + rnd() * 2, tint(0xa8a29a, 0.8 + rnd() * 0.3), 3);
    if (rnd() < 0.5) B.box((rnd() - 0.5) * d * 0.4, top + 4 + rnd() * 3, (rnd() - 0.5) * w * 0.4, 0.25, 8 + rnd() * 6, 0.25, metal, 3);
  };
  if (kind === 'tenement') {
    B.box(0, h / 2, 0, d, h, w, col, wk); B.box(0, 2.4, 0, d + 0.3, 4.8, w + 0.3, tint(pick(BRICK, rnd), 0.55), 2);          // body + a darker shopfront band
    cornice(h + 0.55, 1, 1);
    if (detail) {
      for (let i = 0; i < 3; i++) B.box(ls * (d / 2 + 1.0), 4.9, -w / 2 + (i + 0.5) * w / 3, 2.0, 0.2, w / 3 - 1.0, tint(pick(AWN, rnd), 1), 3);   // awnings
      if (h > 22) for (let fl = 2; fl < Math.floor(h / 3.6); fl++) { const y = fl * 3.6 - 0.3; B.box(ls * (d / 2 + 0.7), y, 0, 1.3, 0.12, w * 0.36, metal, 3); B.box(ls * (d / 2 + 1.3), y + 0.55, 0, 0.08, 1.0, w * 0.36, metal, 3); }   // fire escape
    }
    props(h + 1.1, 1, 1);
  } else if (kind === 'mid') {
    const h0 = h * 0.62, h1 = h * 0.28, h2 = h - h0 - h1;
    B.box(0, h0 / 2, 0, d, h0, w, col, wk); B.box(0, 2.4, 0, d + 0.3, 4.8, w + 0.3, tint(0x55504a, 1), 2); cornice(h0 + 0.55, 1, 1);
    B.box(0, h0 + h1 / 2, 0, d * 0.82, h1, w * 0.82, col, wk); cornice(h0 + h1 + 0.55, 0.82, 0.82);
    B.box(0, h0 + h1 + h2 / 2, 0, d * 0.58, h2, w * 0.58, tint(hex, 1.05), wk); cornice(h + 0.55, 0.58, 0.58);
    if (detail) for (let i = 0; i < Math.floor(w / 6); i++) B.box(ls * (d / 2 + 0.3), h0 / 2, -w / 2 + 3 + i * 6, 0.8, h0, 0.8, stone, 3);       // piers
    props(h + 1.1, 0.58, 0.58);
  } else {
    const tiers = [[0.55, 1.0], [0.22, 0.84], [0.14, 0.66], [0.09, 0.44]]; let y = 0;
    tiers.forEach(([fh, fp], i) => {
      const th = h * fh; B.box(0, y + th / 2, 0, d * fp, th, w * fp, i === 3 ? tint(hex, 1.08) : col, wk);
      if (i === 0) B.box(0, 2.6, 0, d + 0.4, 5.2, w + 0.4, tint(0x4a4650, 1), 2);
      if (i < 3) B.box(0, y + th + 0.5, 0, d * fp + 1.2, 1.0, w * fp + 1.2, stone, 3);
      if (detail && i < 3 && wk !== 1) for (let k = 0; k < Math.floor(w * fp / 6); k++) B.box(ls * (d * fp / 2 + 0.3), y + th / 2, -w * fp / 2 + 3 + k * 6, 0.8, th, 0.8, stone, 3);
      y += th;
    });
    const top = y, spH = 14 + rnd() * 34, band = pick(NEON, rnd);
    if (h > 230 && rnd() < 0.6) { B.box(0, top + spH / 2, 0, 0.9, spH, 0.9, tint(0x8a8f9c, 1), 3); B.glow(0, top + spH + 0.5, 0, 1.0, 1.0, 1.0, new THREE.Color(0xff2a2a)); }            // spire + aircraft light
    B.glow(0, h * 0.77, 0, d * 0.66 + 0.6, 0.9, w * 0.66 + 0.6, tint(band, 1));                                                              // a lit band at the top of the 3rd tier
    if (rnd() < 0.18) { B.cyl(0, h * 0.77 + h * 0.14 / 2 + 0.2, 0, Math.min(d, w) * 0.2, Math.min(d, w) * 0.2, 0.3, new THREE.Color(0x888890), 14); }   // a helipad disc
    props(h * 0.77 + 0.5, 0.66, 0.66);
  }
  // signs facing the lane
  if (laneRow) {
    if (h > 40 && rnd() < 0.3) { const bw = Math.min(w * 0.6, 16), bh = 6 + rnd() * 5, y = clamp(b.pathY + (rnd() - 0.5) * 36, 12, h - 6); B.box(ls * (d / 2 + 0.9), y, 0, 0.7, bh + 1, bw + 1, metal, 3); B.glow(ls * (d / 2 + 1.35), y, 0, 0.3, bh, bw, tint(pick(NEON, rnd), 1)); }
    if (h > 60 && rnd() < 0.26) { const y = clamp(b.pathY + (rnd() - 0.5) * 30, 14, h - 8); B.box(ls * (d / 2 + 4.6), y, (rnd() - 0.5) * w * 0.5, 9, 6.4, 0.5, metal, 3); B.glow(ls * (d / 2 + 4.6), y, 0, 8.6, 6.0, 0.7, tint(pick(NEON, rnd), 1)); }   // a blade sign you fly past
  }
}

// distance from a point to an axis-aligned rectangle
const rectDist = (px, pz, r) => Math.hypot(Math.max(r.x0 - px, 0, px - r.x1), Math.max(r.z0 - pz, 0, pz - r.z1));
const hash2 = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function buildCity(leg, parent, roofY) {
  const gy = leg.cityGroundY, tmp = {};
  const wall = wallMaterial(gy), neonMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  // ── the route, sampled: position, heading class (0 = along z, 1 = along x, -1 = turning), corridor half-width, lane height above the street, low district flag ──
  const S = [];
  for (let s = 8; s <= leg.sMax; s += 6) {
    const sc = clamp(s, 0, leg.L), h = leg.hdgAt(s), q = h / (Math.PI / 2), rq = Math.round(q), sec = leg.sectionAt(sc);
    leg.at(s, 0, tmp); S.push({ x: tmp.x, z: tmp.z, s, cls: Math.abs(q - rq) < 0.02 ? ((rq % 2) + 2) % 2 : -1, half: leg.halfAt(s), lane: leg.pathYAt(sc) - gy, low: !!sec.low });
  }
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (const p of S) { bx0 = Math.min(bx0, p.x); bx1 = Math.max(bx1, p.x); bz0 = Math.min(bz0, p.z); bz1 = Math.max(bz1, p.z); }
  const near = (r) => { let d = 1e9, b = null; for (const p of S) { const e = rectDist(p.x, p.z, r); if (e < d) { d = e; b = p; } } return { d, p: b }; };
  // the start tower: he stands on its roof at s = 0, looking down the first avenue
  leg.at(0, 0, tmp); const T0 = { x0: tmp.x - 23, x1: tmp.x + 23, z0: tmp.z + 1.5, z1: tmp.z + 52 }, start = { x: tmp.x, z: tmp.z };
  leg.at(leg.L, 0, tmp); const T1 = { x0: tmp.x - 24, x1: tmp.x + 24, z0: tmp.z - 44, z1: tmp.z + 14 }, endY = leg.pathYAt(leg.L) - 0.95;      // the roof he lands on at the end of the leg
  const overlap = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
  // skyline: tall districts and low districts, plus a per-lot roll
  const district = (x, z) => clamp(0.55 + 0.45 * Math.sin(x * 0.0019 + 1.3) * Math.cos(z * 0.0016 - 0.4) + 0.25 * Math.sin(x * 0.0007 - z * 0.0009), 0.12, 1);
  const chunks = new Map();
  const chunkOf = (x, z) => { const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); let c = chunks.get(k); if (!c) { c = new Builder(); c.cx = (Math.floor(x / CHUNK) + 0.5) * CHUNK; c.cz = (Math.floor(z / CHUNK) + 0.5) * CHUNK; chunks.set(k, c); } return c; };
  const rects = [];      // footprints of the buildings near the route (for the clearance test, tools/citycheck.mjs)
  const paving = new THREE.Color(0x77747f), stats = { near: 0, mid: 0, far: 0, clipped: 0, dropped: 0 };

  const ix0 = Math.floor((bx0 - FAR) / PX), ix1 = Math.ceil((bx1 + FAR) / PX), iz0 = Math.floor((bz0 - FAR) / PZ), iz1 = Math.ceil((bz1 + FAR) / PZ);
  for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
    const blk = { x0: ix * PX, x1: ix * PX + BX, z0: iz * PZ, z1: iz * PZ + BZ }, cx = (blk.x0 + blk.x1) / 2, cz = (blk.z0 + blk.z1) / 2;
    const nb = near(blk), B = chunkOf(cx, cz), rnd = mulberry32(Math.floor(hash2(ix + leg.index * 977, iz - leg.index * 131) * 1e9));
    if (nb.d > FAR) continue;
    if (nb.d > 620) {                                   // FAR: two or three masses per block
      B.frame(cx, gy, cz, 0, Math.floor(rnd() * 1e6));
      const n = 2 + (rnd() < 0.5 ? 1 : 0), T = district(cx, cz);
      for (let k = 0; k < n; k++) { const zz = -BZ / 2 + (k + 0.5) * BZ / n, h = 20 + Math.pow(rnd(), 1.7) * T * 300, kd = h > 120 ? (rnd() < 0.5 ? 1 : 2) : 0, c = tint(pick(kd === 1 ? GLASS : kd === 2 ? STONE : BRICK, rnd), 0.9 + rnd() * 0.2); B.box((rnd() - 0.5) * 6, h / 2, zz, BX - 6 - rnd() * 14, h, BZ / n - 3, c, kd); if (h > 150) B.box(0, h + 9, zz, BX * 0.4, 18, BZ / n * 0.4, c, kd); }
      stats.far++; continue;
    }
    // the block's sidewalk slab, then its lots (2 across, 4 along)
    const clear = near({ x0: blk.x0 - 5, x1: blk.x1 + 5, z0: blk.z0 - 5, z1: blk.z1 + 5 });
    if (clear.d > clear.p.half - 20) { B.frame(cx, gy, cz, 0, 1); B.box(0, 0.12, 0, BX + 9, 0.24, BZ + 9, paving, 3); }
    for (let lx = 0; lx < 2; lx++) for (let lz = 0; lz < 4; lz++) {
      let r = { x0: blk.x0 + lx * BX / 2, x1: blk.x0 + (lx + 1) * BX / 2, z0: blk.z0 + lz * BZ / 4, z1: blk.z0 + (lz + 1) * BZ / 4 };
      if (overlap(r, T0, 4) || overlap(r, T1, 4)) { stats.dropped++; continue; }
      let nr = near(r), faceCls = -1, faceP = nr.p;
      if (nr.d < nr.p.half) {                           // inside the corridor: clip flush to the street line on a straight, drop on a corner
        let ok = nr.p.cls >= 0; if (ok) for (const p of S) if (rectDist(p.x, p.z, r) < p.half + 1 && p.cls !== nr.p.cls) { ok = false; break; }
        if (!ok) { stats.dropped++; continue; }
        const p = nr.p;
        if (p.cls === 0) { if ((r.x0 + r.x1) / 2 > p.x) r.x0 = Math.max(r.x0, p.x + p.half); else r.x1 = Math.min(r.x1, p.x - p.half); }
        else { if ((r.z0 + r.z1) / 2 > p.z) r.z0 = Math.max(r.z0, p.z + p.half); else r.z1 = Math.min(r.z1, p.z - p.half); }
        if (r.x1 - r.x0 < 14 || r.z1 - r.z0 < 14) { stats.dropped++; continue; }
        nr = near(r); if (nr.d < nr.p.half - 0.5) { stats.dropped++; continue; }
        stats.clipped++;
      }
      const lcx = (r.x0 + r.x1) / 2, lcz = (r.z0 + r.z1) / 2, p = nr.p, detail = nr.d < 150, laneRow = nr.d < p.half + 30;
      // height: district skyline; towers line the route; in a low district everything stays under the lane
      let h = 22 + Math.pow(rnd(), 1.6) * district(lcx, lcz) * 320;
      if (nr.d < 130 && !p.low && rnd() < 0.86) h = Math.max(h, p.lane + 35 + rnd() * 170);
      if (p.low && nr.d < 260) h = Math.min(h, Math.max(16, p.lane - 16 - rnd() * 60));
      if (Math.hypot(lcx - start.x, lcz - start.z) < 260) h = Math.min(h, roofY - gy - 12 - rnd() * 90);      // nothing near the start stands taller than the start tower
      const kind = h < 52 ? 'tenement' : h < 135 ? 'mid' : 'tall';
      // which way the front faces: towards the route for lots near it, else towards the nearest street
      const dx = lcx - p.x, dz = lcz - p.z, alongX = laneRow ? p.cls === 1 || (p.cls === -1 && Math.abs(dz) > Math.abs(dx)) : lx === 0 ? false : false;
      const Bl = chunkOf(lcx, lcz), w = r.x1 - r.x0, d = r.z1 - r.z0, seed = Math.floor(rnd() * 1e6);
      if (laneRow && alongX) { const side = dz > 0 ? -1 : 1; Bl.frame(lcx, gy, lcz, Math.PI / 2, seed); building(Bl, { d, w, h, side, kind, detail, laneRow, pathY: p.lane }, rnd); }
      else { const side = laneRow ? (dx > 0 ? 1 : -1) : (lx === 0 ? 1 : -1); Bl.frame(lcx, gy, lcz, 0, seed); building(Bl, { d: w, w: d, h, side, kind, detail, laneRow, pathY: p.lane }, rnd); }
      if (nr.d < 220) rects.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, h });
      if (detail) stats.near++; else stats.mid++;
    }
  }
  // the start tower (flat roof, a low parapet at the back and sides, roof gear well behind him)
  { const B = chunkOf(start.x, start.z + 26), H = roofY - gy, w = T0.x1 - T0.x0, d = T0.z1 - T0.z0, c = tint(0x8fa6b8, 1), stone = tint(0xd8cdb4, 0.95), metal = new THREE.Color(0x3a3d46);
    B.frame((T0.x0 + T0.x1) / 2, gy, (T0.z0 + T0.z1) / 2, 0, 4242);
    B.box(0, H * 0.3, 0, w + 10, H * 0.6, d + 10, c, 1); B.box(0, H * 0.6 + 0.5, 0, w + 11, 1, d + 11, stone, 3); B.box(0, H * 0.8, 0, w, H * 0.4, d, c, 1); B.box(0, 2.6, 0, w + 10.5, 5.2, d + 10.5, tint(0x4a4650, 1), 2);
    B.box(0, H - 0.2, 0, w + 0.8, 0.4, d + 0.8, tint(0x55555f, 1), 3);                                            // roof slab
    for (const sx of [-1, 1]) B.box(sx * (w / 2), H + 0.5, 0, 0.6, 1.0, d, stone, 3); B.box(0, H + 0.5, d / 2, w, 1.0, 0.6, stone, 3);
    B.box(-12, H + 2, 14, 7, 4, 9, tint(0xa8a29a, 0.9), 3); B.box(11, H + 1.2, 16, 5, 2.4, 5, tint(0xa8a29a, 0.8), 3); B.box(13, H + 14, 20, 0.4, 28, 0.4, metal, 3); B.glow(13, H + 28.4, 20, 0.9, 0.9, 0.9, new THREE.Color(0xff2a2a));
    B.glow(0, H * 0.6 + 1.6, -(d + 10) / 2 - 0.3, w * 0.7, 1.2, 0.4, tint(0x4fe6ff, 1)); }
  { const B = chunkOf((T1.x0 + T1.x1) / 2, (T1.z0 + T1.z1) / 2), H = endY - gy, w = T1.x1 - T1.x0, d = T1.z1 - T1.z0, c = tint(0xcbbf9f, 1), stone = tint(0xd8cdb4, 0.95);
    B.frame((T1.x0 + T1.x1) / 2, gy, (T1.z0 + T1.z1) / 2, 0, 5151);
    B.box(0, H / 2, 0, w, H, d, c, 2); B.box(0, 2.6, 0, w + 0.5, 5.2, d + 0.5, tint(0x4a4650, 1), 2); B.box(0, H - 0.2, 0, w + 0.8, 0.4, d + 0.8, tint(0x55555f, 1), 3);
    for (const sx of [-1, 1]) B.box(sx * (w / 2), H + 0.5, 0, 0.6, 1.0, d, stone, 3); B.box(0, H + 0.5, -d / 2, w, 1.0, 0.6, stone, 3);
    B.box(-13, H + 2, -30, 8, 4, 8, tint(0xa8a29a, 0.9), 3); B.cyl(13, H + 4.2, -32, 1.9, 2.0, 3.6, tint(0x8a5a3a, 1)); B.cone(13, H + 6.9, -32, 2.2, 1.8, new THREE.Color(0x5a3a2a));
    B.glow(0, H + 0.12, -8, 14, 0.06, 0.5, tint(0x4fe6ff, 1)); B.glow(0, H + 0.12, -14, 14, 0.06, 0.5, tint(0x4fe6ff, 1)); B.glow(-7, H + 0.12, -11, 0.5, 0.06, 6.5, tint(0x4fe6ff, 1)); B.glow(7, H + 0.12, -11, 0.5, 0.06, 6.5, tint(0x4fe6ff, 1)); }      // a lit landing pad
  // the route's own street furniture: centre line, lane dashes, trees along both kerbs (straights only)
  const lineC = new THREE.Color(0xd9b038), dashC = new THREE.Color(0xe8e8e0), leafC = [tint(0x4f8a4a, 1), tint(0x5f9a52, 1), tint(0x3f7a4a, 1)], trunkC = new THREE.Color(0x4a3a30), lampC = new THREE.Color(0x44444c);
  for (let i = 0; i < S.length; i += 3) {
    const p = S[i]; if (p.cls < 0) continue; const B = chunkOf(p.x, p.z), yaw = p.cls === 0 ? 0 : Math.PI / 2, rnd = mulberry32(i * 7 + 1);
    B.frame(p.x, gy, p.z, yaw, i);
    B.box(0, 0.05, 0, 0.4, 0.06, 18.2, lineC, 3); for (const lx of [-9, 9, -18, 18]) B.box(lx, 0.05, 0, 0.3, 0.06, 7, dashC, 3);
    for (const sx of [-1, 1]) { const tx = sx * (p.half - 9), tz = (rnd() - 0.5) * 6, th = 5 + rnd() * 3; B.box(tx, th / 2, tz, 0.5, th, 0.5, trunkC, 3); B.cyl(tx, th + 2.4, tz, 3.1, 2.2, 5.2, leafC[i % 3], 6); B.box(sx * (p.half - 4), 4.5, 9, 0.25, 9, 0.25, lampC, 3); B.glow(sx * (p.half - 5.2), 9.0, 9, 1.6, 0.3, 0.6, new THREE.Color(0xffe2a8)); }
  }
  // ── meshes ──
  const list = [];
  for (const B of chunks.values()) {
    if (!B.lit.length) continue;
    const grp = new THREE.Group(), lm = new THREE.Mesh(mergeGeometries(B.lit), wall); lm.geometry.computeBoundingSphere(); grp.add(lm);
    if (B.neon.length) { const nm = new THREE.Mesh(mergeGeometries(B.neon), neonMat); nm.geometry.computeBoundingSphere(); grp.add(nm); }
    parent.add(grp); list.push({ grp, x: B.cx, z: B.cz }); B.lit.length = 0; B.neon.length = 0;
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(bx1 - bx0 + FAR * 2 + 4000, bz1 - bz0 + FAR * 2 + 4000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x35353f }));
  ground.position.set((bx0 + bx1) / 2, gy - 0.05, (bz0 + bz1) / 2); parent.add(ground);
  // ── traffic on the route's street (not on the road-run stretch, which has its own cars): instanced, with head and tail lights ──
  const sk = leg.sections.find((x) => x.skate), gate = leg.sections.find((x) => x.gate), rnd0 = mulberry32(leg.seed + 4141);
  const NC = 220, cars = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 1.4, 4.6), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), NC), lights = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.3, 4.7), new THREE.MeshBasicMaterial({ color: 0xffffff }), NC), cd = [], col = new THREE.Color();
  const carCols = [0xf2c21a, 0xf2c21a, 0xf2c21a, 0xf2c21a, 0xe8e8e8, 0x2a2a30, 0xa02a2a, 0x2a4a8a];
  for (let i = 0; i < NC; i++) { const dir = i % 2 ? 1 : -1; cd.push({ s: 20 + rnd0() * (leg.L - 20), lat: [9, 18, 27, 36][Math.floor(rnd0() * 4)] * dir, v: (9 + rnd0() * 9) * -dir }); cars.setColorAt(i, col.set(carCols[Math.floor(rnd0() * carCols.length)])); lights.setColorAt(i, col.set(dir > 0 ? 0xfff2c8 : 0xff3a3a)); }
  cars.frustumCulled = false; lights.frustumCulled = false; parent.add(cars); parent.add(lights);
  const _m = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _ee = new THREE.Euler(), _pp = new THREE.Vector3(), _ss = new THREE.Vector3(), _lp = new THREE.Vector3();
  rects.push({ x0: T1.x0, x1: T1.x1, z0: T1.z0, z1: T1.z1, h: endY - gy, pad: true });
  rects.push({ x0: T0.x0 - 5, x1: T0.x1 + 5, z0: T0.z0 - 5, z1: T0.z1 + 5, h: roofY - gy });
  return {
    stats, rects, gy,
    update(dt, t, s, cam) {
      if (cam) { _lp.copy(cam.position).sub(parent.position); for (const c of list) c.grp.visible = Math.hypot(c.x - _lp.x, c.z - _lp.z) < FAR + CHUNK; }
      if (wall.userData.sh) wall.userData.sh.uniforms.uTime.value = t;
      for (let i = 0; i < NC; i++) {
        const c = cd[i]; c.s += c.v * dt; if (c.s > leg.L) c.s = 20; else if (c.s < 20) c.s = leg.L;
        const sec = leg.sectionAt(c.s), hide = Math.abs(c.s - s) > 900 || sec.kind === 'corner' || (c.s > gate.s0 - 60 && c.s < sk.s1 + 80);
        _ss.setScalar(hide ? 0 : 1); leg.at(c.s, c.lat, tmp); _qq.setFromEuler(_ee.set(0, -leg.hdgAt(c.s), 0)); _pp.set(tmp.x, gy + 0.75, tmp.z); _m.compose(_pp, _qq, _ss); cars.setMatrixAt(i, _m); _pp.y = gy + 0.62; _m.compose(_pp, _qq, _ss); lights.setMatrixAt(i, _m);
      }
      cars.instanceMatrix.needsUpdate = true; lights.instanceMatrix.needsUpdate = true;
    },
  };
}
