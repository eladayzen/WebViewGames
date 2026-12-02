// THE PLAZA ITSELF.
//
// THE FLOOR IS ONE PAINTED IMAGE, not a tiling material and not a procedural
// pattern. That is a rule this repo learned the expensive way on Astro Tunnel
// and the first cut of Sewer Slide: a code-drawn surface reads as proceduralised
// 3D no matter how much noise is layered into it, and the only fix is real
// illustrated art. Because the arena is BOUNDED, one 2048px painting can cover
// the whole of it -- which also means there is no tile to seam, no repeat to
// spot, and the dais, the cracks, the ooze and the drains are composed rather
// than scattered.
//
// WHAT IS PAINTED AND WHAT IS GEOMETRY. Anything flat is in the painting:
// flagstones, cracks, moss, puddles, grates, the carved dais and its spokes.
// Anything with height is a mesh: the colonnade and the braziers. Nothing is
// in both, so nothing can disagree with itself when the light moves.
//
// THE COLONNADE IS ONLY ON THE TWO FAR EDGES. The camera never rotates, so the
// -x and -z walls are always the backdrop and the +x and +z walls are always
// between the camera and the player. Columns on the near edges would spend the
// whole game standing in front of the thing the player is trying to watch.
// The near edges get a low kerb instead: it still closes the room off, and it
// is below the eyeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA } from '../core/world.js';
import { FLOORS } from './floors.js';
import { u } from './units.js';

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const num = (k, d) => {
  const v = Number(QS.get(k));
  return Number.isFinite(v) && QS.get(k) !== null ? v : d;
};

const W = u(ARENA.width);          // 36 units
const H = u(ARENA.height);
const CX = W / 2, CZ = H / 2;

// MEASURED off whichever floor art is loaded, not guessed -- the scan bins the
// green-minus-red signal by radius and takes the peak band. Each floor painting
// puts its runes somewhere different, so the radius travels with the art rather
// than living here as a constant; see render/floors.js. `?ring=` still overrides.
const runeRadius = (floorKey) => num('ring', (FLOORS[floorKey] || FLOORS.warm).runeR);
const runeWidth = (floorKey) => (FLOORS[floorKey] || FLOORS.warm).ringW || 0.28;

/** A soft round glow, built once and shared by every additive sprite. */
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function pillarGeometry() {
  // Base, tapered shaft, capital -- merged so the whole colonnade is one draw.
  const parts = [];
  const base = new THREE.BoxGeometry(1.15, 0.36, 1.15);
  base.translate(0, 0.18, 0);
  const shaft = new THREE.CylinderGeometry(0.34, 0.44, 3.6, 10, 1);
  shaft.translate(0, 0.36 + 1.8, 0);
  const cap = new THREE.BoxGeometry(1.05, 0.34, 1.05);
  cap.translate(0, 0.36 + 3.6 + 0.17, 0);
  parts.push(base, shaft, cap);
  return mergeGeometries(parts, false);
}

/**
 * @param tex.floors  { warm, stone }: every painting a theme can use, loaded up
 *        front so swapping rooms is a pointer change, not a decode.
 */
/** A strip that is bright along one edge and gone by the other: the light a wall strip throws on the floor. */
function spillTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.42)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @param tex.floors  every painting a theme can use, by floor key, loaded up
 *        front so swapping rooms is a pointer change, not a decode.
 *
 * THE NIGHT LOOK (2 Dec, to sit under the Direction 2 UI). Three decisions carry it:
 *   THE FLOOR IS UNLIT. It is a painting, and a painting that is lit a second time by the scene comes out washed: the old floor went
 *   through a hemisphere light, a key light and the tone mapper and lost its darks on the way. Drawn unlit and outside the tone mapper,
 *   the colours on screen are the colours that were painted, and `tint` is the only grade.
 *   THE ROOM IS DARK STEEL WITH LIGHT STRIPS. The walls and kerbs are near-black blue; what you read is the strip of light along each
 *   one and the glow it throws on the floor at its foot. Both are the room's accent colour.
 *   THE FLOOR CARRIES ON PAST THE WALLS, in the dark. The surround is the same painting, far dimmer, so the room sits in a place rather
 *   than on a grey slab.
 */
export function createStage(scene, tex) {
  const group = new THREE.Group();
  scene.add(group);

  for (const [k, t] of Object.entries(tex.floors)) {
    const r = (FLOORS[k] && FLOORS[k].repeat) || 1;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(r, r);
    t.offset.set((1 - r) / 2, (1 - r) / 2);      // centred: the painting's middle stays the room's middle
    t.needsUpdate = true;
  }
  const first = Object.values(tex.floors)[0];

  // --- the surround: the same painting, dim, out to the fog.
  const APRON = 108;
  const apronTex = {};
  for (const [k, t] of Object.entries(tex.floors)) {
    const r = (FLOORS[k] && FLOORS[k].repeat) || 1;
    const c = t.clone();
    const n = (APRON / W) * r;
    c.repeat.set(n, n);
    c.offset.set((1 - n) / 2, (1 - n) / 2);
    c.needsUpdate = true;
    apronTex[k] = c;
  }
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(APRON, APRON),
    new THREE.MeshBasicMaterial({ map: Object.values(apronTex)[0], color: 0x39425c, toneMapped: false }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(CX, -0.02, CZ);
  group.add(apron);

  // --- the painted floor, exactly the size of the playable arena.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({ map: first, toneMapped: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(CX, 0, CZ);
  group.add(floor);

  // --- the live ring: a glow sitting exactly on the painted one, so the dial breathes.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.2, 96),
    new THREE.MeshBasicMaterial({
      color: 0x35e0ff, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      fog: false, toneMapped: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(CX, 0.015, CZ);
  group.add(ring);
  // a soft pool of the accent colour under the middle of the room
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: glowTexture(), color: 0x35e0ff, transparent: true, opacity: 0.2,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(CX, 0.012, CZ);
  pool.scale.setScalar(15);
  group.add(pool);

  const OUT = num('colon', 1.6);         // how far outside the floor the kerb stands
  const steel = (k) => new THREE.MeshLambertMaterial({ color: 0x2a3350 });
  const wallMat = steel(), capMat = steel(), plinthMat = steel(), kerbMat = steel();
  // the light: unlit, outside the fog and the tone mapper, so it is the brightest and most saturated thing in the room
  const lit = (o = 1) => new THREE.MeshBasicMaterial({ color: 0x35e0ff, fog: false, toneMapped: false, transparent: o < 1, opacity: o });
  const stripMat = lit(), strip2Mat = lit(), pylonMat = lit();
  const spillTex = spillTexture();
  const spillMat = new THREE.MeshBasicMaterial({
    map: spillTex, color: 0x35e0ff, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
  });
  const box = (sx, sy, sz, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(x, y, z); group.add(b); return b; };

  // --- THE BACK WALLS along the two far edges (north-west and north-east on screen): dark steel, a lighter cap, a plinth, a strip of
  // light under the cap and a thinner one above the plinth, pylons every few units, and the strip's glow lying on the floor at its foot.
  const WALL_T = 1.3, WALL_H = 2.9;   // the wall's inner face sits exactly on the floor's edge
  const SPILL = 4.2;
  // west wall (inner face at x = 0, runs along z) and north wall (inner face at z = 0, runs along x)
  box(WALL_T, WALL_H, H + WALL_T, wallMat, -WALL_T / 2, WALL_H / 2, CZ - WALL_T / 2);
  box(W + WALL_T, WALL_H, WALL_T, wallMat, CX - WALL_T / 2, WALL_H / 2, -WALL_T / 2);
  box(WALL_T + 0.3, 0.3, H + WALL_T + 0.3, capMat, -WALL_T / 2, WALL_H + 0.15, CZ - WALL_T / 2);
  box(W + WALL_T + 0.3, 0.3, WALL_T + 0.3, capMat, CX - WALL_T / 2, WALL_H + 0.15, -WALL_T / 2);
  box(WALL_T + 0.3, 0.5, H + WALL_T + 0.3, plinthMat, -WALL_T / 2, 0.25, CZ - WALL_T / 2);
  box(W + WALL_T + 0.3, 0.5, WALL_T + 0.3, plinthMat, CX - WALL_T / 2, 0.25, -WALL_T / 2);
  box(0.08, 0.16, H, stripMat, 0.03, WALL_H - 0.2, CZ);
  box(W, 0.16, 0.08, stripMat, CX, WALL_H - 0.2, 0.03);
  box(0.08, 0.07, H, strip2Mat, 0.19, 0.6, CZ);
  box(W, 0.07, 0.08, strip2Mat, CX, 0.6, 0.19);
  for (let i = 1; i < 6; i++) {
    const at = (i / 6) * W;
    box(0.1, WALL_H - 1.2, 0.34, pylonMat, 0.04, 0.6 + (WALL_H - 1.2) / 2, at);
    box(0.34, WALL_H - 1.2, 0.1, pylonMat, at, 0.6 + (WALL_H - 1.2) / 2, 0.04);
  }
  {
    // the glow on the floor: bright against the wall, gone a few units in. v = 1 (the texture's top) is the bright edge.
    const west = new THREE.Mesh(new THREE.PlaneGeometry(H, SPILL), spillMat);
    west.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);      // length along z, bright edge at x = 0
    west.position.set(SPILL / 2 + 0.16, 0.02, CZ);
    const north = new THREE.Mesh(new THREE.PlaneGeometry(W, SPILL), spillMat);
    north.rotation.set(-Math.PI / 2, 0, 0);                // length along x, bright edge at z = 0
    north.position.set(CX, 0.02, SPILL / 2 + 0.16);
    group.add(west, north);
  }

  // --- a low kerb on the two near edges: closes the room without standing in front of it. A strip of light along its top.
  for (const [px, pz, sx, sz] of [
    [W + OUT, CZ, 0.9, H + OUT * 2],
    [CX, H + OUT, W + OUT * 2, 0.9],
  ]) {
    box(sx, 0.55, sz, kerbMat, px, 0.275, pz);
    box(sx > sz ? sx : 0.1, 0.06, sx > sz ? 0.1 : sz, strip2Mat, px - (sx > sz ? 0 : 0.3), 0.58, pz - (sx > sz ? 0.3 : 0));
  }

  // --- MOTES: a few dozen specks of the accent colour drifting up through the room. They are what makes the air read as air.
  const MOTES = num('motes', 70);
  const moteGeo = new THREE.BufferGeometry();
  const mp = new Float32Array(MOTES * 3), mseed = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i++) { mseed[i * 3] = Math.random(); mseed[i * 3 + 1] = Math.random(); mseed[i * 3 + 2] = Math.random(); }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const moteMat = new THREE.PointsMaterial({
    map: glowTexture(), color: 0x35e0ff, size: 0.2, sizeAttenuation: true, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  group.add(motes);

  const braziers = [];      // (the lamp stands that stood inside the board are gone; the list stays for callers that read it)

  /** Breathe the ring and the strips, drift the motes. `focus` is where the camera is looking (scene units), or nothing. */
  function update(timeS, focus) {
    const breath = 0.5 + 0.5 * Math.sin(timeS * 1.5);
    ring.material.opacity = 0.2 + 0.22 * breath;
    pool.material.opacity = 0.13 + 0.07 * breath;
    spillMat.opacity = 0.42 + 0.1 * Math.sin(timeS * 0.9 + 1);
    const fx = focus ? focus.x : CX, fz = focus ? focus.z : CZ;
    const BOX = 26, TALL = 5;
    for (let i = 0; i < MOTES; i++) {
      const a = mseed[i * 3], b = mseed[i * 3 + 1], c = mseed[i * 3 + 2];
      // each mote lives in a box that follows the camera, wrapping at its edges, so the air is never empty and never crowded
      const x = ((a * BOX + Math.sin(timeS * 0.21 + c * 40) * 0.8 - fx) % BOX + BOX) % BOX - BOX / 2 + fx;
      const z = ((c * BOX + Math.cos(timeS * 0.17 + a * 40) * 0.8 - fz) % BOX + BOX) % BOX - BOX / 2 + fz;
      const y = ((b * TALL + timeS * (0.12 + a * 0.22)) % TALL);
      mp[i * 3] = x; mp[i * 3 + 1] = 0.15 + y; mp[i * 3 + 2] = z;
    }
    moteGeo.attributes.position.needsUpdate = true;
  }

  // ---- ROOMS: a theme for the floor and the mood, obstacles for the layout ----
  //
  // THE FLOOR IS SWAPPED BY POINTER AND THE GRADE BY MATERIAL COLOUR. The paintings are decoded once, at load. A material's `color`
  // multiplies its map, so the same deck reads as calm or on alert for the price of one setHex().
  //
  // THE FOG IS ALSO THE BACKGROUND, so it moves with the theme: it sets the value of every pixel the floor does not cover.
  let accent = new THREE.Color(0x35e0ff);
  function setTheme(theme) {
    const key = tex.floors[theme.floor] ? theme.floor : Object.keys(tex.floors)[0];
    floor.material.map = tex.floors[key];
    floor.material.color.setHex(theme.tint);
    floor.material.needsUpdate = true;
    apron.material.map = apronTex[key];
    // the surround is the same grade as the floor, pulled most of the way down to the fog
    apron.material.color.setHex(theme.tint).multiplyScalar(0.3).lerp(new THREE.Color(theme.fog), 0.25);
    apron.material.needsUpdate = true;
    scene.fog.color.setHex(theme.fog);
    scene.background.setHex(theme.fog);
    wallMat.color.setHex(theme.props);
    capMat.color.setHex(theme.props).multiplyScalar(1.5);
    plinthMat.color.setHex(theme.props).multiplyScalar(0.7);
    kerbMat.color.setHex(theme.props).multiplyScalar(1.15);
    accent = new THREE.Color(theme.accent ?? 0x35e0ff);
    const second = new THREE.Color(theme.accent2 ?? theme.accent ?? 0xe800a6);
    stripMat.color.copy(accent);
    pylonMat.color.copy(accent).multiplyScalar(0.55);
    strip2Mat.color.copy(second);
    spillMat.color.copy(accent);
    pool.material.color.copy(accent);
    moteMat.color.copy(accent).lerp(new THREE.Color(0xffffff), 0.25);
    if (theme.ring) {
      const r = runeRadius(theme.floor), hw = runeWidth(theme.floor);
      ring.geometry.dispose();
      ring.geometry = new THREE.RingGeometry(r - hw, r + hw, 96);
      ring.material.color.setHex(theme.ring.color);
      ring.visible = true;
    } else {
      ring.visible = false;
    }
  }

  const obstacleGroup = new THREE.Group();
  group.add(obstacleGroup);
  const pillarGeo = pillarGeometry();
  const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  let obstacleMats = [];

  /**
   * Build the room's obstacles from the same list the simulation collides with,
   * so what you see is exactly what stops you. The visual footprint is a few
   * percent WIDER than the hitbox on purpose: a body that stops just short of
   * the visible edge reads as solid, one that sinks into it reads as broken.
   *
   * Pillars are cut down to about half height. Full-height columns at this
   * pitch hid the enemy standing behind them, which is the one thing an
   * obstacle in a combat room must not do.
   *
   * Each one is dark steel with a line of the room's accent light round its top.
   */
  function setObstacles(list, theme) {
    for (const c of [...obstacleGroup.children]) obstacleGroup.remove(c);
    for (const m of obstacleMats) m.dispose();
    obstacleMats = [];
    const base = new THREE.Color(theme.props);
    const mk = (k) => { const m = new THREE.MeshLambertMaterial({ color: base.clone().multiplyScalar(k) }); obstacleMats.push(m); return m; };
    const matPillar = mk(1.5), matRubble = mk(1.1), matWall = mk(1.35);
    const glow = new THREE.MeshBasicMaterial({ color: theme.accent ?? 0x35e0ff, fog: false, toneMapped: false });
    obstacleMats.push(glow);
    list.forEach((o, i) => {
      let mesh;
      if (o.kind === 'rect') {
        mesh = new THREE.Mesh(boxGeo, matWall);
        mesh.scale.set(u(o.hw * 2), 1.25, u(o.hh * 2));
        mesh.position.set(u(o.x), 0.625, u(o.y));
        const top = new THREE.Mesh(boxGeo, glow);
        top.scale.set(u(o.hw * 2) + 0.06, 0.07, u(o.hh * 2) + 0.06);
        top.position.set(u(o.x), 1.12, u(o.y));
        obstacleGroup.add(top);
      } else if (o.tall) {
        mesh = new THREE.Mesh(pillarGeo, matPillar);
        const s = u(o.r) / 0.55;
        mesh.scale.set(s, s * 0.5, s);
        mesh.position.set(u(o.x), 0, u(o.y));
        mesh.rotation.y = i * 0.7;
        const band = new THREE.Mesh(boxGeo, glow);
        band.scale.set(1.1 * s, 0.06, 1.1 * s);
        band.position.set(u(o.x), 4.0 * s * 0.5, u(o.y));
        band.rotation.y = i * 0.7;
        obstacleGroup.add(band);
      } else {
        mesh = new THREE.Mesh(rubbleGeo, matRubble);
        const r = u(o.r);
        mesh.scale.set(r * 1.05, r * 0.7, r * 0.95);
        mesh.position.set(u(o.x), r * 0.45, u(o.y));
        mesh.rotation.set(i * 0.5, i * 1.1, 0);
      }
      obstacleGroup.add(mesh);
    });
  }

  return { group, floor, ring, braziers, update, glowTexture, setTheme, setObstacles };
}
