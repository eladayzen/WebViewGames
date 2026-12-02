// The 2.5D picture: a real 3D camera looking at the run from the side, a 3D
// turtle, and a world built from FLAT PAINTED SPRITES set at different depths.
// Because the camera is a true perspective camera, the depth does the parallax
// by itself, and moving the camera nearer/farther (the DOLLY) zooms the play
// in and out without anything else changing.
//
// THE TARGET is art/concept.png (Elad's pick, "v2"): a golden-dusk Manhattan
// with a dense layered skyline, a sun glow, hazy mid-distance buildings with
// billboards and water towers, and big chunky rooftops in the foreground.
//
// LAYERS (z = depth, the play lane is z = 0), back to front:
//   sky        gradient + sun glow (screen-fixed), clouds at z -520
//   skyline    z -380 (palest) and z -240 (warmer, more detail); bridge z -300
//   mid        z -120 and z -55: individual painted buildings, each with a
//              water tower, billboard or roof props on top
//   play       z    0: the rooftops he runs on -- facade front, tan roof top,
//              cornice, door huts / water towers / props along the back edge
// Every layer is individual sprites placed by a deterministic hash per slot
// (never a looping strip), so nothing repeats in step and nothing is stored.
// Fog does the aerial perspective; a CSS light grade (#grade) fuses it all.
import * as THREE from 'three';
import { CAMERA, ENEMY, HAZARD, PLAYER } from '../game/constants.js';
import { airTime } from '../game/world.js';
import { Turtle } from './turtle.js';

const URL_OF = import.meta.glob('../assets/*.webp', { eager: true, query: '?url', import: 'default' });
const url = (n) => URL_OF[`../assets/${n}.webp`];

// sampled from the concept: warm apricot overhead, gold at the horizon
// NIGHT: deep indigo overhead, a hot magenta glow at the horizon
const SKY = [[0, '#070618'], [0.35, '#160c45'], [0.7, '#3d1666'], [1, '#c02a6e']];
const FOG = 0x30164f;

function hash(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

export function createScene(canvas, world, runner) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 50, 460);
  {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    for (const [k, col] of SKY) gr.addColorStop(k, col);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
  }
  const camera = new THREE.PerspectiveCamera(CAMERA.FOV, 16 / 9, 0.5, 1500);
  scene.add(camera);

  // light: warm low sun from the front-left, a warm fill, a hot rim from behind
  scene.add(new THREE.HemisphereLight(0x7080ff, 0x2a0e44, 1.9));
  const sun = new THREE.DirectionalLight(0x5fe4ff, 2.6); sun.position.set(-5, 6, 12); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xff2f9c, 4.0); rim.position.set(9, 4, -10); scene.add(rim);

  // ---------------------------------------------------------------- textures
  const loader = new THREE.TextureLoader();
  const tex = {}, ASPECT = {};
  // What the art really looks like at its edges, read once from the pixels:
  //   ROOF[name]  the roof line of a building sprite across its width (0..1 of its height), so
  //               a water tower or billboard is set ON the roof, not at a guessed height;
  //   HAZE        the colour of the skyline's bottom edge, which the city fill below continues.
  const ROOF = {}, HAZE = { r: 232, g: 185, b: 145 };
  function analyse(n, img) {
    if (!['bldA', 'bldB', 'skyline', 'skyline2', 'skyline3'].includes(n)) return;
    const W = 96, H = Math.max(8, Math.round((96 * img.height) / img.width));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    if (n.startsWith('bld')) {
      const prof = [];
      for (let x = 0; x < W; x++) {
        let row = H - 1; for (let y = 0; y < H; y++) if (d[(y * W + x) * 4 + 3] > 140) { row = y; break; }
        prof.push(1 - row / H);
      }
      ROOF[n] = prof;
    } else {                                           // skyline: average colour of its lowest opaque rows
      let r = 0, gg = 0, b = 0, k = 0;
      for (let y = H - 10; y < H - 2; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; k++; } }
      if (k > 20) { HAZE.r = r / k; HAZE.g = gg / k; HAZE.b = b / k; fillTop = true; }
    }
  }
  let fillTop = false;
  const NAMES = ['skyline', 'skyline2', 'skyline3', 'bridge', 'cloud1', 'cloud2', 'bldA', 'bldB',
    'tower', 'props', 'billboard', 'hut', 'foot', 'pizza', 'cornice', 'facade'];
  for (const n of NAMES) {
    ASPECT[n] = 1;
    const t = loader.load(url(n), (tt) => { ASPECT[n] = tt.image.width / tt.image.height; analyse(n, tt.image); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    tex[n] = t;
  }
  tex.facade.wrapS = tex.facade.wrapT = THREE.RepeatWrapping;
  tex.cornice.wrapS = THREE.RepeatWrapping;

  const spriteMat = (t, opts = {}) => new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.03, depthWrite: true, fog: true, ...opts });
  const unitPlane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);       // origin at bottom centre

  /** A pool of bottom-anchored sprite meshes; reset each frame, take as needed. */
  function pool(mat, parent = scene) {
    const items = []; let used = 0;
    return {
      mat,
      begin() { used = 0; },
      take() {
        if (used === items.length) { const m = new THREE.Mesh(unitPlane, mat); parent.add(m); items.push(m); }
        const m = items[used++]; m.visible = true; return m;
      },
      end() { for (let i = used; i < items.length; i++) items[i].visible = false; },
    };
  }
  /** Place a bottom-centred sprite: x, bottom y, z, height (width from the art). */
  function put(p, name, x, y, z, h, flip = false) {
    const m = p.take(); m.position.set(x, y, z); m.scale.set(h * ASPECT[name] * (flip ? -1 : 1), h, 1); return m;
  }

  // ---------------------------------------------------------------- sky
  // The sun glow: a big soft additive disc low over the skyline, riding with
  // the camera (it is "at infinity"), just right of centre as in the concept.
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,200,240,0.95)'); gr.addColorStop(0.18, 'rgba(255,90,190,0.6)');
    gr.addColorStop(0.5, 'rgba(160,60,230,0.2)'); gr.addColorStop(1, 'rgba(90,40,200,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, fog: false, blending: THREE.AdditiveBlending }));
  glow.renderOrder = -10;
  camera.add(glow);

  // NEON SPOTS: soft additive pools of cyan / magenta / amber light on the mid-distance city,
  // placed by hash on a slot grid per depth (so they scroll with real parallax). They do not
  // need a source -- they are there for the mood. Some flicker.
  const neonTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const NEON_COL = [0x19e6ff, 0xff2fa8, 0xffb23a, 0x9a5cff, 0x2cff9a];
  const neonMats = NEON_COL.map((col) => new THREE.MeshBasicMaterial({ map: neonTex, color: col, transparent: true, opacity: 0.9, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  const neonPool = [];
  let neonUsed = 0;
  function neonPut(x, y, z, size, ci, a) {
    let m = neonPool[neonUsed];
    if (!m) { m = neonPool[neonUsed] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), neonMats[0]); m.renderOrder = -2; scene.add(m); }
    neonUsed++;
    m.material = neonMats[ci]; m.visible = true; m.position.set(x, y, z); m.scale.set(size, size * 0.8, 1);
    m.userData.a = a;
  }
  // two sweeping searchlight beams, riding with the camera
  const beamTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d'), gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(26, 256); g.lineTo(38, 256); g.lineTo(64, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const beams = [0x19e6ff, 0xff2fa8].map((col, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ map: beamTex, color: col, transparent: true, opacity: 0.22, depthWrite: false, depthTest: false, fog: false, blending: THREE.AdditiveBlending }));
    m.renderOrder = -9; camera.add(m); m.userData.i = i; return m;
  });
  // a violet-magenta spot that rides with the turtle so he always pops
  const heroLight = new THREE.PointLight(0xb58cff, 55, 16, 1.5); scene.add(heroLight);

  // ---------------------------------------------------------------- distant layers
  // name pools are per layer so each layer can carry its own haze tint
  const LAYERS = [
    { id: 1, z: -520, kind: 'cloud', slot: 130, tint: 0x9a7ae0 },
    { id: 2, z: -380, kind: 'sky', slot: 120, h: [100, 140], base: -45, tint: 0x8a6ad8, noFog: true },
    { id: 3, z: -300, kind: 'bridge', slot: 700, h: [38, 38], base: -14, tint: 0x7a5ac4, noFog: true },
    { id: 4, z: -240, kind: 'sky', slot: 110, h: [70, 95], base: -32, tint: 0x6a60d8, noFog: true },
    // mid buildings sit BELOW the skyline band, as in the concept: their roofs
    // land around the play roof line, so the skyline stays the horizon
    { id: 5, z: -120, kind: 'bld', slot: 25, h: [26, 36], base: -30, tint: 0x5a66e0 },
    { id: 7, z: -85, kind: 'bld', slot: 24, h: [22, 31], base: -27, tint: 0x4c58d0 },
    { id: 6, z: -55, kind: 'bld', slot: 21, h: [18, 26], base: -24, tint: 0x404ac0 },
  ];
  for (const L of LAYERS) {
    const mk = (n, o) => pool(spriteMat(tex[n], { color: L.tint, depthWrite: L.kind === 'bld', fog: !L.noFog, ...o }));
    L.p = {};
    if (L.kind === 'cloud') { L.p.cloud1 = mk('cloud1', { fog: false }); L.p.cloud2 = mk('cloud2', { fog: false }); }
    if (L.kind === 'sky') for (const n of ['skyline', 'skyline2', 'skyline3']) L.p[n] = mk(n);
    if (L.kind === 'bridge') L.p.bridge = mk('bridge');
    if (L.kind === 'bld') {
      for (const n of ['bldA', 'bldB']) L.p[n] = mk(n);
      // roof clutter is dark and quiet: it must read as BACKGROUND, never as something to play with (no pizza posters)
      for (const n of ['tower', 'props', 'hut']) L.p[n] = mk(n, { color: 0x2c3262 });
    }
  }

  /** World x range visible at depth z for the current camera. */
  function visibleX(z, margin = 1.2) {
    const d = camera.position.z - z;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d * camera.aspect * margin;
    return [camera.position.x - half, camera.position.x + half];
  }

  const roofAtArt = (n, fx, flip, dflt) => {            // fx: -0.5..0.5 across the sprite, flip: mirrored
    const p = ROOF[n]; if (!p) return dflt;
    let u = fx + 0.5; if (flip) u = 1 - u;
    const i = Math.min(p.length - 1, Math.max(0, Math.floor(u * p.length)));
    let lo = p[i]; for (let k = Math.max(0, i - 2); k <= Math.min(p.length - 1, i + 2); k++) lo = Math.min(lo, p[k]);   // the lowest nearby: never float
    return lo;
  };

  // THE CITY FILL: below the skyline's hard bottom edge the sky used to show through between
  // the mid buildings as flat pale yellow. This continues the skyline's own haze colour down
  // and deepens it, so a gap reads as a canyon between buildings.
  const fillTex = canvasTex2(4, 256);
  function canvasTex2(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  let fillPainted = false;
  function paintFill() {
    const g = fillTex.image.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    const t = LAYERS[1].tint, tr = ((t >> 16) & 255) / 255, tg = ((t >> 8) & 255) / 255, tb = (t & 255) / 255;
    const c0 = [HAZE.r * tr, HAZE.g * tg, HAZE.b * tb];
    const mix = (k) => `rgb(${c0.map((v, i) => Math.round(v * (1 - k) + [18, 8, 46][i] * k)).join(',')})`;
    gr.addColorStop(0, mix(0)); gr.addColorStop(0.25, mix(0.18)); gr.addColorStop(0.6, mix(0.55)); gr.addColorStop(1, mix(0.8));
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); fillTex.needsUpdate = true; fillPainted = true;
  }
  paintFill();
  const cityFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: fillTex, fog: false, depthWrite: false }));
  cityFill.renderOrder = -6; scene.add(cityFill);

  // CANYON SHADE: the skyline art fades to pale haze at its bottom, which shows through every
  // gap between the mid buildings. A soft warm-brown gradient sits between the skyline and the
  // mid buildings (it is camera-fixed but depth-tested, so it only darkens what is behind them).
  const shadeTex = (() => {
    const t = canvasTex2(4, 256), g = t.image.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(40,16,84,0)'); gr.addColorStop(0.42, 'rgba(40,16,84,0)');
    gr.addColorStop(0.62, 'rgba(34,14,76,0.5)'); gr.addColorStop(1, 'rgba(14,6,40,0.85)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); t.needsUpdate = true; return t;
  })();
  const canyonShade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, fog: false, depthWrite: false }));
  camera.add(canyonShade);

  function drawBackdrop(time) {
    if (fillTop && fillPainted !== 'done') { paintFill(); fillPainted = 'done'; }
    // a wide band behind the skyline, from well below the screen up to just inside the skyline's body
    { const dd = 190, hh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dd;
      canyonShade.position.set(0, 0, -dd); canyonShade.scale.set(hh * camera.aspect * 1.05, hh * 1.05, 1); }
    cityFill.position.set(camera.position.x, -62, -396); cityFill.scale.set(1600, 120, 1);
    { // neon spots on three depths + the searchlights
      neonUsed = 0;
      // (the neon spots in the sky were removed: they read as unexplained lights)
      const bh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 200;
      for (const m of beams) {
        const i = m.userData.i;
        m.position.set(bh * camera.aspect * (i ? 0.55 : -0.5), -bh * 0.6, -200);
        m.rotation.z = (i ? 1 : -1) * 0.35 + Math.sin(time * 0.35 + i * 2.1) * 0.5;
        m.scale.set(bh * 0.55, bh * 2.1, 1);
      }
      const hp = runner.p; heroLight.position.set(hp.x + 1.5, hp.y + 2.6, 4.5);
    }
    // the moon glow, in camera space: far, a little right, low over the skyline
    const vh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 100;
    glow.position.set(vh * camera.aspect * 0.18, vh * 0.05, -100); glow.scale.setScalar(vh * 1.9);

    for (const L of LAYERS) {
      for (const k in L.p) L.p[k].begin();
      const [a, b] = visibleX(L.z, 1.3);
      for (let i = Math.floor(a / L.slot) - 2; i <= Math.ceil(b / L.slot) + 1; i++) {
        const r = (s) => hash(L.id * 97 + s, i);
        if (L.kind === 'cloud') {
          if (r(1) < 0.35) continue;
          const n = r(2) < 0.5 ? 'cloud1' : 'cloud2';
          const drift = time * 1.2;                                     // their own slow drift
          put(L.p[n], n, i * L.slot + r(3) * L.slot * 0.6 - drift, 28 + r(4) * 45, L.z, 30 + r(5) * 26, r(6) < 0.5);
        } else if (L.kind === 'sky') {
          // dense: slots narrower than the art, so clusters overlap into a range
          const n = ['skyline', 'skyline2', 'skyline3'][Math.floor(r(1) * 3)];
          const h = L.h[0] + r(2) * (L.h[1] - L.h[0]);
          put(L.p[n], n, i * L.slot + (r(3) - 0.5) * L.slot * 0.5, L.base, L.z - r(4) * 15, n === 'skyline' ? h * 1.15 : h * 0.62, r(5) < 0.5);
        } else if (L.kind === 'bridge') {
          if (r(1) < 0.3) continue;
          put(L.p.bridge, 'bridge', i * L.slot, L.base, L.z, L.h[0]);
        } else {
          const n = r(1) < 0.55 ? 'bldA' : 'bldB';
          const h = L.h[0] + r(2) * (L.h[1] - L.h[0]);
          const x = i * L.slot + (r(3) - 0.5) * L.slot * 0.5;
          const z = L.z - r(4) * 6;
          const flip = r(5) < 0.5;
          const m = put(L.p[n], n, x, L.base, z, h, flip);
          const w = Math.abs(m.scale.x), dress = r(6);
          // set each prop on the building's REAL roof line at that spot (sunk a hair so its feet are hidden)
          const onRoof = (k, spread) => { const fx = (r(7) - 0.5) * spread; return [x + fx * w, L.base + h * roofAtArt(n, fx, flip, n === 'bldA' ? 0.965 : 0.91) - 0.35]; };
          if (dress < 0.45) { const [px, py] = onRoof('tower', 0.5); put(L.p.tower, 'tower', px, py, z - 0.5, 6 + r(8) * 3); }
          else if (dress < 0.78) { const [px, py] = onRoof('props', 0.4); put(L.p.props, 'props', px, py, z - 0.5, 2.6); }
          else if (dress < 0.9) { const [px, py] = onRoof('hut', 0.4); put(L.p.hut, 'hut', px, py, z - 0.5, 3.4); }
        }
      }
      for (const k in L.p) L.p[k].end();
    }
  }

  // ---------------------------------------------------------------- the play lane
  // Facade geometry with WORLD-anchored UVs, so neighbouring buildings never
  // show the texture restarting at their edge.
  const FACADE_TILE = 10;      // metres per texture repeat (big windows, like the concept)
  function facadePool(mat) {
    const items = []; let used = 0;
    return {
      begin() { used = 0; },
      take() {
        if (used === items.length) {
          const g = new THREE.PlaneGeometry(1, 1).translate(0.5, -0.5, 0);   // origin top-left
          const m = new THREE.Mesh(g, mat); m.userData.uv = g.attributes.uv; scene.add(m); items.push(m);
        }
        const m = items[used++]; m.visible = true; return m;
      },
      end() { for (let i = used; i < items.length; i++) items[i].visible = false; },
    };
  }
  function setUV(m, u0, u1, v0, v1) {
    const uv = m.userData.uv;
    uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true;
  }

  const ROOF_FRONT = 1.6, ROOF_BACK = -4.5;            // roof slab depth (z)
  const playFacade = facadePool(new THREE.MeshLambertMaterial({ map: tex.facade, color: 0xa0a8ff }));
  const playCornice = facadePool(new THREE.MeshLambertMaterial({ map: tex.cornice, transparent: true, alphaTest: 0.1 }));
  // the roof top: warm tan tar, lit by the low sun, a soft darker band at the back
  const roofTex = (() => {                     // matte tar-and-gravel roofing: seams, patches, grit -- not a shiny gradient
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#14102e'); gr.addColorStop(0.5, '#1e1840'); gr.addColorStop(1, '#2a2250');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {            // gravel grit
      const l = Math.random(); g.fillStyle = l < 0.5 ? 'rgba(8,6,20,0.55)' : 'rgba(110,104,150,0.28)';
      g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 1.5);
    }
    g.fillStyle = 'rgba(6,4,16,0.5)'; for (let i = 0; i < 4; i++) g.fillRect(Math.random() * 200, Math.random() * 200, 30 + Math.random() * 40, 16 + Math.random() * 30);   // tar patches
    g.fillStyle = 'rgba(0,0,0,0.5)'; for (const x of [0, 128]) g.fillRect(x, 0, 2, 256);                          // roofing-strip seams
    g.fillStyle = 'rgba(120,112,170,0.14)'; for (const x of [2, 130]) g.fillRect(x, 0, 1, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const roofTopGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
    const roofTops = [];
  const sideMat = new THREE.MeshLambertMaterial({ color: 0x1c1448, side: THREE.DoubleSide });
  const sideGeo = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0, -0.5, 0.5);
  const roofSides = [];
  const DIMROOF = { color: 0x3a4278 };               // the close roof clutter is dim and bluish: not a playable thing
  const playTowers = pool(spriteMat(tex.tower, DIMROOF));
  const playHuts = pool(spriteMat(tex.hut, DIMROOF));
  const playBoards = pool(spriteMat(tex.billboard));
  const playProps = pool(spriteMat(tex.props, DIMROOF));
  const foes = pool(spriteMat(tex.foot));
  const foeEyes = [], foeEyeMat = new THREE.MeshBasicMaterial({ map: neonTex, color: 0xff2020, transparent: true, opacity: 1, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const foeGlows = [], foeGlowMat = new THREE.MeshBasicMaterial({ map: neonTex, color: 0xff5a2a, transparent: true, opacity: 1.0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });

  // ---------------------------------------------------------------- hazards
  // Procedural placeholders, in the same warm palette: a crate to jump, a
  // hanging sign to roll under, a shield for the shielded ninja, a bobbing lift.
  const canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };
  const stripes = (g, x, y, w, h, a = '#f2b705', b = '#2a1c14', n = 8) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = b; g.fillRect(x, y, w, h); g.fillStyle = a;
    const sw = w / n;
    for (let i = -2; i < n + 2; i++) { g.beginPath(); g.moveTo(x + i * sw, y + h); g.lineTo(x + i * sw + sw / 2, y + h); g.lineTo(x + i * sw + sw / 2 + h * 0.6, y); g.lineTo(x + i * sw + h * 0.6, y); g.fill(); }
    g.restore();
  };
  const crateTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b9824f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#c48f58' : '#ad7843'; g.fillRect(0, i * 32, w, 30); }
    g.strokeStyle = '#4a2a16'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.lineWidth = 7; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
    stripes(g, 0, 0, w, 14, '#e8a21a', '#3a2214', 6);
  });
  const signTex = canvasTex(128, 192, (g, w, h) => {
    g.fillStyle = '#4a3a3a'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,200,150,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#241816'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    stripes(g, 8, h - 46, w - 16, 38, '#f2b705', '#2a1c14', 5);
    g.fillStyle = '#e8a21a'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.fillText('v', w / 2, 74); g.fillText('v', w / 2, 130);
  });
  const liftTex = canvasTex(256, 32, (g, w, h) => {
    g.fillStyle = '#6a5446'; g.fillRect(0, 0, w, h);
    stripes(g, 0, 0, w, 14, '#f2b705', '#2a1c14', 14);
    g.fillStyle = '#3a2a22'; g.fillRect(0, 22, w, 10);
  });
  const shieldTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(54, 50, 6, 64, 64, 62); gr.addColorStop(0, '#e9eef2'); gr.addColorStop(1, '#6f7c88');
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
    g.strokeStyle = '#8a1f1f'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
    g.fillStyle = '#8a1f1f'; g.beginPath(); g.arc(64, 64, 18, 0, 7); g.fill();
    g.strokeStyle = '#3a1010'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.stroke();
  });
  const litMat = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, emissive: 0x5a3a28, ...extra });
  const metalMat = new THREE.MeshLambertMaterial({ color: 0x2c2650, emissive: 0x120c30 });
  function objPool(make) {
    const items = []; let used = 0;
    return {
      begin() { used = 0; },
      take() { if (used === items.length) { const o = make(); scene.add(o); items.push(o); } const o = items[used++]; o.visible = true; return o; },
      end() { for (let i = used; i < items.length; i++) items[i].visible = false; },
    };
  }
  const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), mat);
  const crates = objPool(() => box(HAZARD.BARRIER_W, HAZARD.BARRIER_H, 1.4, litMat(crateTex)));
  const signs = objPool(() => {                       // gantry: two posts, a top beam, a plate hanging on chains
    const g = new THREE.Group();
    const plate = box(HAZARD.OVER_W, HAZARD.OVER_TOP - HAZARD.OVER_LOW, 0.3, litMat(signTex)); plate.position.y = HAZARD.OVER_LOW; g.add(plate);
    const topY = HAZARD.OVER_TOP + 1.7;
    for (const sx of [-1.25, 1.25]) { const post = box(0.2, topY, 0.25, metalMat); post.position.x = sx; g.add(post); }
    const beam = box(2.7, 0.22, 0.3, metalMat); beam.position.y = topY; g.add(beam);
    for (const sx of [-0.42, 0.42]) { const ch = box(0.05, 1.7, 0.05, metalMat); ch.position.set(sx, HAZARD.OVER_TOP, 0); g.add(ch); }
    return g;
  });
  const lifts = objPool(() => {
    const g = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 2.6).translate(0, -0.2, 0), litMat(liftTex)); slab.name = 'slab'; g.add(slab);
    for (const n of ['cabL', 'cabR']) { const c = box(0.07, 60, 0.07, metalMat); c.name = n; g.add(c); }
    return g;
  });

  // hover pads: a slab on thrusters with a warm glow underneath; hearts pulse
  const padTex = canvasTex(256, 48, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8e7a6a'); gr.addColorStop(0.45, '#5e4c42'); gr.addColorStop(1, '#2e221e');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd37a'; g.fillRect(0, 0, w, 5);                               // lit top edge
    g.fillStyle = '#ffb347'; for (let x = 14; x < w; x += 32) g.fillRect(x, 26, 14, 6);   // running lights
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, h - 8, w, 8);
  });
  const padGlowTex = canvasTex(128, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, 6, 2, w / 2, 6, w / 2); gr.addColorStop(0, 'rgba(255,196,110,0.85)'); gr.addColorStop(0.5, 'rgba(255,150,70,0.28)'); gr.addColorStop(1, 'rgba(255,120,50,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const heartTex = canvasTex(128, 128, (g, w, h) => {
    const heart = (sc, fill) => { g.beginPath(); g.moveTo(64, 112 * sc + 8 * (1 - sc)); g.bezierCurveTo(-18, 56, 22, 6, 64, 42); g.bezierCurveTo(106, 6, 146, 56, 64, 112); g.fillStyle = fill; g.fill(); };
    g.shadowColor = 'rgba(255,90,110,0.9)'; g.shadowBlur = 14;
    heart(1, '#ff3d5e'); g.shadowBlur = 0;
    g.lineWidth = 6; g.strokeStyle = '#7a1230'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.ellipse(38, 40, 13, 8, -0.7, 0, 7); g.fill();
  });
  // ---------------------------------------------------------------- SCAFFOLDS
  // Every floating floor is a building-site scaffold: a plank deck on steel, standards and cross-braces running
  // DOWN to whatever is below (the roof or the next floor), a guard rail at the back. The ones that MOVE are
  // construction hoists, and look unmistakably different: yellow guide masts, a hazard-striped edge, cables from a
  // top beam, and a blinking orange beacon.
  const deckTex = canvasTex(128, 64, (g, w, h) => {            // WOOD planks: warm boards, grain, knots, nails
    g.fillStyle = '#2a170c'; g.fillRect(0, 0, w, h);
    const tones = ['#9b6a3b', '#8a5a30', '#a7743f', '#946336'];
    tones.forEach((c, i) => {
      const y = i * 16; g.fillStyle = c; g.fillRect(0, y + 1, w, 14);
      g.fillStyle = 'rgba(255,214,150,0.18)'; g.fillRect(0, y + 2, w, 2);            // lit top edge of each board
      g.strokeStyle = 'rgba(50,26,10,0.45)'; g.lineWidth = 0.8;
      for (let k = 0; k < 5; k++) { const gy = y + 3 + Math.random() * 10; g.beginPath(); g.moveTo(0, gy); g.bezierCurveTo(w * 0.3, gy + (Math.random() - 0.5) * 2.5, w * 0.6, gy + (Math.random() - 0.5) * 2.5, w, gy); g.stroke(); }
      const kx = 10 + Math.random() * 100; g.fillStyle = 'rgba(50,26,10,0.65)'; g.beginPath(); g.ellipse(kx, y + 8, 3, 2, 0, 0, 7); g.fill();   // a knot
      g.fillStyle = '#2a170c'; g.fillRect((i % 2 ? 41 : 85), y, 1.5, 16);                                                                     // board end joints
      g.fillStyle = '#40260f'; g.fillRect(8, y + 7, 1.6, 1.6); g.fillRect(w - 10, y + 7, 1.6, 1.6);                                         // nails
    });
  });
  deckTex.wrapS = THREE.RepeatWrapping;
  const stripeTex = canvasTex(64, 16, (g, w, h) => {
    g.fillStyle = '#16131c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc21a';
    for (let x = -h; x < w + h; x += 16) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 8, h); g.lineTo(x + 8 + h, 0); g.lineTo(x + h, 0); g.fill(); }
  });
  stripeTex.wrapS = THREE.RepeatWrapping;
  const steelMat = new THREE.MeshLambertMaterial({ color: 0xb0703c, emissive: 0x4e2a12 });   // (name kept) the scaffold frame is now TIMBER
  const hazardMat = new THREE.MeshLambertMaterial({ color: 0xc8940f, emissive: 0x2c1e02 });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  const beaconGlowMat = new THREE.MeshBasicMaterial({ map: neonTex, color: 0xff8a2a, transparent: true, opacity: 0.9, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const holeTex = canvasTex(64, 32, (g, w, h) => {              // a ragged break: dark gap with splintered pale-wood edges
    g.clearRect(0, 0, w, h);
    const ring = (inset, col) => { g.fillStyle = col; g.beginPath(); const n = 14; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, r = (0.9 + Math.random() * 0.1) - inset; const x = w / 2 + Math.cos(t) * w / 2 * r * (0.85 + Math.random() * 0.15), y = h / 2 + Math.sin(t) * h / 2 * r * (0.85 + Math.random() * 0.2); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.fill(); };
    ring(0, '#d9a766'); ring(0.1, '#0b0508');
  });
  const holeMat = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const holeTopGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const unit = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);              // centred
  const pole = (w, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, 1, w).translate(0, 0.5, 0), mat);   // y 0..1, scale.y = height
  const SC_Z = -1.35, MAXL = 6, LVL = 3.0;
  const pads = objPool(() => {
    const g = new THREE.Group(), u = g.userData;
    u.deckMat = new THREE.MeshLambertMaterial({ map: deckTex.clone(), emissive: 0x3a2412 }); u.deckMat.map.wrapS = THREE.RepeatWrapping; u.deckMat.map.needsUpdate = true;
    u.stripeMat = new THREE.MeshLambertMaterial({ map: stripeTex.clone(), emissive: 0x3a3008 }); u.stripeMat.map.wrapS = THREE.RepeatWrapping; u.stripeMat.map.needsUpdate = true;
    u.deck = new THREE.Mesh(new THREE.BoxGeometry(1, 0.26, 2.8).translate(0, -0.13, 0), u.deckMat); g.add(u.deck);
    u.edge = unit(1, 0.3, 0.05, steelMat); u.edge.position.set(0, -0.15, 1.42); g.add(u.edge);                    // toe-board at the front edge
    u.holes = [0, 1, 2, 3].map(() => { const front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), holeMat), top = new THREE.Mesh(holeTopGeo, holeMat); front.position.z = 1.46; front.position.y = -0.14; front.scale.set(1.0, 0.34, 1); top.position.y = 0.012; top.scale.set(1.0, 1, 2.2); g.add(front); g.add(top); return { front, top }; });
    u.beam = unit(1, 0.12, 0.12, steelMat); u.beam.position.set(0, -0.32, SC_Z); g.add(u.beam);                    // the steel under the back of the deck
    // standards (vertical poles) down to what is below, at the back plane
    u.poles = [0, 1, 2].map(() => { const m = pole(0.13, steelMat); m.position.z = SC_Z; g.add(m); return m; });
    u.levels = []; for (let i = 0; i < MAXL; i++) { const l = { ledger: unit(1, 0.08, 0.08, steelMat), d1: unit(1, 0.07, 0.07, steelMat), d2: unit(1, 0.07, 0.07, steelMat) }; for (const m of Object.values(l)) { m.position.z = SC_Z; g.add(m); } u.levels.push(l); }
    // guard rail (static scaffolds)
    u.rails = [unit(1, 0.07, 0.07, steelMat), unit(1, 0.07, 0.07, steelMat)]; u.posts = [0, 1, 2].map(() => unit(0.09, 1.05, 0.09, steelMat));
    for (const m of [...u.rails, ...u.posts]) { m.position.z = SC_Z; g.add(m); }
    // hoist parts (moving)
    u.masts = [pole(0.15, hazardMat), pole(0.15, hazardMat)]; u.top = unit(1, 0.2, 0.2, hazardMat); u.cables = [unit(0.05, 1, 0.05, steelMat), unit(0.05, 1, 0.05, steelMat)];
    u.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), beaconMat); u.beaconGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), beaconGlowMat);
    u.hoist = [...u.masts, u.top, ...u.cables, u.beacon, u.beaconGlow];
    for (const m of u.masts) m.position.z = SC_Z; u.top.position.z = SC_Z; for (const c of u.cables) c.position.z = SC_Z;
    u.beacon.position.set(0, 0.3, 1.2); u.beaconGlow.position.set(0, 0.3, 1.3); u.beaconGlow.scale.setScalar(1.6);
    for (const m of u.hoist) g.add(m);
    return g;
  });
  /** Lay out one scaffold: len = deck length, drop = metres down to the surface below, mv = a moving floor's range. */
  function layoutScaffold(g, pd, len, below, time) {
    const u = g.userData, moving = !!pd.mv;
    u.deck.scale.x = len; u.deckMat.map.repeat.x = len / 3;
    u.edge.scale.x = len; u.edge.material = moving ? u.stripeMat : steelMat; u.stripeMat.map.repeat.x = len / 1.2;
    u.beam.scale.x = len;
    u.holes.forEach((h, i) => { const dx = pd.holes && pd.holes[i]; const on = dx !== undefined; h.front.visible = h.top.visible = on; if (on) h.front.position.x = h.top.position.x = dx; });   // holes punched by jumping up through
    const lowY = below, drop = Math.max(0.5, pd.y - below), x0 = -len / 2 + 0.4, x1 = len / 2 - 0.4, span = x1 - x0;
    const showStd = !moving, n = len > 7.5 ? 3 : 2;
    u.poles.forEach((m, i) => { m.visible = showStd && i < n; if (m.visible) { m.position.x = i === 2 ? 0 : (i ? x1 : x0); m.scale.y = drop; m.position.y = -drop; } });
    u.levels.forEach((l, i) => {
      const ok = showStd && i * LVL < drop - 0.3; for (const m of Object.values(l)) m.visible = ok; if (!ok) return;
      const dy = Math.min(LVL, drop - i * LVL), yt = -i * LVL, yb = yt - dy, ln = Math.hypot(span, dy), ang = Math.atan2(dy, span);
      l.ledger.scale.x = span; l.ledger.position.set(0, yb, SC_Z);
      l.d1.scale.x = ln; l.d1.position.set(0, yt - dy / 2, SC_Z); l.d1.rotation.z = -ang;
      l.d2.scale.x = ln; l.d2.position.set(0, yt - dy / 2, SC_Z); l.d2.rotation.z = ang;
    });
    u.rails.forEach((m, i) => { m.visible = showStd; m.scale.x = len - 0.2; m.position.y = i ? 0.5 : 1.0; });
    u.posts.forEach((m, i) => { m.visible = showStd && (i < 2 || len > 7.5); m.position.x = i === 2 ? 0 : (i ? len / 2 - 0.15 : -len / 2 + 0.15); m.position.y = 0.52; });
    for (const m of u.hoist) m.visible = moving;
    if (moving) {                                          // guide masts up past the platform's range, a top beam, cables, a blinking beacon
      const topY = pd.mv.y0 + pd.mv.amp + 3.4, mx = len / 2 + 0.22;
      u.masts.forEach((m, i) => { m.position.x = i ? mx : -mx; m.position.y = lowY - pd.y; m.scale.y = topY - lowY; });
      u.top.scale.x = len + 0.8; u.top.position.y = topY - pd.y;
      const ch = topY - pd.y;
      u.cables.forEach((c, i) => { c.position.x = i ? len / 2 - 0.7 : -len / 2 + 0.7; c.scale.y = ch; c.position.y = ch / 2; });
      const blink = 0.5 + 0.5 * Math.sin(time * 6);
      u.beacon.material = beaconMat; u.beacon.scale.setScalar(0.8 + 0.4 * blink); u.beaconGlow.material.opacity = 0.35 + 0.65 * blink;
      u.beacon.position.x = u.beaconGlow.position.x = len / 2 - 0.3;
    }
  }
  const hearts = objPool(() => new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: heartTex, transparent: true, alphaTest: 0.05, fog: false })));
  const shields = objPool(() => new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), new THREE.MeshBasicMaterial({ map: shieldTex, transparent: true, fog: true })));

  // a soft contact shadow under everything that stands on a play roof, so
  // nothing floats on the flat roof surface
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 16, 0, 64, 16, 64);
    gr.addColorStop(0, 'rgba(40,16,10,0.55)'); gr.addColorStop(1, 'rgba(40,16,10,0)');
    g.setTransform(1, 0, 0, 0.25, 0, 12); g.fillStyle = gr; g.fillRect(0, -64, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadows = [];
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  let shi = 0;
  function shadow(x, y, z, w, d = 1.6) {
    if (!shadows[shi]) { shadows[shi] = new THREE.Mesh(shadowGeo, shadowMat); scene.add(shadows[shi]); }
    const m = shadows[shi++]; m.visible = true; m.position.set(x, y + 0.02, z); m.scale.set(w, 1, d);
  }
  // THE ALLEY: a gap must read as a drop -- a shaft that is warm haze at the
  // lip and deepens to brown shadow, like the concept's street far below.
  const alleyTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(120,40,150,0.8)'); gr.addColorStop(0.12, 'rgba(50,20,100,0.95)'); gr.addColorStop(1, 'rgba(8,4,24,1)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const alleyGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, -0.5, 0);
  const alleyMat = new THREE.MeshBasicMaterial({ map: alleyTex, transparent: true, fog: false, depthWrite: false });
  const alleys = [];
  const pizzas = pool(spriteMat(tex.pizza));

  function drawPlay(time) {
    const [a, b] = visibleX(0, 1.3);
    playFacade.begin(); playCornice.begin(); playTowers.begin(); playProps.begin(); playHuts.begin(); playBoards.begin();
    let ti = 0, si = 0; shi = 0;
    for (const r of world.roofs) {
      if (r.x1 < a - 10 || r.x0 > b + 10) continue;
      if (r.lift) continue;                           // lifts are drawn with the hazards
      const f = playFacade.take(); f.position.set(r.x0, r.y, ROOF_FRONT); f.scale.set(r.x1 - r.x0, 80, 1);
      setUV(f, r.x0 / FACADE_TILE, r.x1 / FACADE_TILE, -80 / FACADE_TILE, 0);
      const c = playCornice.take(); c.position.set(r.x0 - 0.2, r.y + 0.05, ROOF_FRONT + 0.06); c.scale.set(r.x1 - r.x0 + 0.4, 1.3, 1);
      setUV(c, r.x0 / 7, r.x1 / 7, 0, 1);
      if (!roofTops[ti]) { roofTops[ti] = new THREE.Mesh(roofTopGeo, new THREE.MeshBasicMaterial({ map: roofTex.clone() })); scene.add(roofTops[ti]); }
      const t = roofTops[ti++]; t.visible = true;
      t.position.set(r.x0, r.y - 0.02, ROOF_BACK); t.scale.set(r.x1 - r.x0, 1, ROOF_FRONT - ROOF_BACK);
      t.material.map.repeat.x = (r.x1 - r.x0) / 6;
      for (const [x, s] of [[r.x0, 1], [r.x1, -1]]) {
        if (!roofSides[si]) { roofSides[si] = new THREE.Mesh(sideGeo, sideMat); scene.add(roofSides[si]); }
        const m = roofSides[si++]; m.visible = true;
        m.position.set(x, r.y - 0.02, s > 0 ? ROOF_BACK : ROOF_FRONT); m.scale.set(1, 80, ROOF_FRONT - ROOF_BACK); m.rotation.y = s > 0 ? 0 : Math.PI;
      }
      // dressing along the BACK edge of the roof -- never in the lane, and
      // never anything that looks like an obstacle
      const len = r.x1 - r.x0, d = hash(61, r.id);
      const deco = (p, n, x, z, h, sw) => { const m = put(p, n, x, r.y, z, h); shadow(x + 0.4, r.y, z + 0.3, Math.abs(m.scale.x) * sw); };
      if (d < 0.45 && len > 14) deco(playTowers, 'tower', r.x0 + 3 + (len - 6) * hash(71, r.id), ROOF_BACK + 0.4, 6, 1.1);
      if (hash(47, r.id) < 0.5 && len > 10) deco(playProps, 'props', r.x0 + 2 + (len - 4) * hash(53, r.id), ROOF_BACK + 2.2, 1.5, 1.1);
    }
    let ai = 0;
    const solid = world.roofs.filter((r) => !r.lift);       // a lift floats in the gap: the shaft runs behind it
    for (let i = 1; i < solid.length; i++) {
      const L = solid[i - 1], R = solid[i];
      if (R.x0 < a - 10 || L.x1 > b + 10) continue;
      if (!alleys[ai]) { alleys[ai] = new THREE.Mesh(alleyGeo, alleyMat); alleys[ai].renderOrder = -1; scene.add(alleys[ai]); }
      const m = alleys[ai++]; m.visible = true;
      const top = Math.max(L.y, R.y) + 1.2;
      m.position.set(L.x1, top, ROOF_BACK - 0.3); m.scale.set(R.x0 - L.x1, top - Math.min(L.y, R.y) + 34, 1);
    }
    for (let i = ai; i < alleys.length; i++) alleys[i].visible = false;
    for (let i = shi; i < shadows.length; i++) shadows[i].visible = false;
    for (let i = ti; i < roofTops.length; i++) roofTops[i].visible = false;
    for (let i = si; i < roofSides.length; i++) roofSides[i].visible = false;
    playFacade.end(); playCornice.end(); playTowers.end(); playProps.end(); playHuts.end(); playBoards.end();

    // Foot soldiers: a ready-stance bob; knocked out = spin up and away
    crates.begin(); signs.begin(); lifts.begin(); shields.begin(); pads.begin(); hearts.begin();
    for (const o of world.barriers) {
      if (o.broken || o.x < a || o.x > b) continue;
      crates.take().position.set(o.x, o.y, 0); shadow(o.x + 0.2, o.y, 0, 1.3, 1.6);
    }
    for (const o of world.overheads) {
      if (o.x < a || o.x > b) continue;
      signs.take().position.set(o.x, o.y, 0); shadow(o.x + 0.2, o.y, 0, 1.6, 1.4);
    }
    for (const r of world.roofs) {
      if (!r.lift || r.x1 < a - 8 || r.x0 > b + 8) continue;
      const g = lifts.take(), len = r.x1 - r.x0;
      g.position.set((r.x0 + r.x1) / 2, r.y, 0);
      g.getObjectByName('slab').scale.x = len;
      g.getObjectByName('cabL').position.set(-len / 2 + 0.45, 0, 0);
      g.getObjectByName('cabR').position.set(len / 2 - 0.45, 0, 0);
    }
    for (const pd of world.pads) {
      if (pd.x1 < a - 6 || pd.x0 > b + 6) continue;
      const g = pads.take(), len = pd.x1 - pd.x0;
      g.position.set((pd.x0 + pd.x1) / 2, pd.y, 0);
      const bf = world.surfaceBelow((pd.x0 + pd.x1) / 2, (pd.mv ? pd.mv.y0 - pd.mv.amp : pd.y) - 0.6);
      layoutScaffold(g, pd, len, bf ? bf.y : pd.y - 60, time);
    }
    for (const h of world.hearts) {
      if (h.taken || h.x < a - 2 || h.x > b + 2) continue;
      const m = hearts.take(); const k = 1 + Math.sin(time * 5) * 0.08;
      m.position.set(h.x, h.y + Math.sin(time * 2.4) * 0.1, 0.25); m.scale.set(k, k, 1);
    }
    foes.begin();
    let fg = 0;
    for (const f of world.foes) {
      if (f.x < a || f.x > b) continue;
      if (!f.alive) continue;                          // slashed: gone (the particles are spawned by onKO)
      const h = ENEMY.DRAW_H, bob = 1 + Math.sin(f.t * 5) * 0.02;
      const m = put(foes, 'foot', f.x, f.y, 0.1, h, true);    // art faces right; he must face the turtle (left)
      m.scale.y = h * bob;                                   // breathing
      m.rotation.z = Math.sin(f.t * 3.1 + f.x) * 0.035;      // a restless ready-stance sway (the sprite pivots at its feet)
      shadow(f.x, f.y, 0.1, 1.5, 1.4);                       // contact shadow: plants him on the roof
      { // glowing red eye: the Foot Clan stare
        let e = foeEyes[fg]; if (!e) { e = foeEyes[fg] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), foeEyeMat); e.renderOrder = 2; scene.add(e); }
        const w = h * ASPECT.foot, ek = 0.5 + 0.5 * Math.sin(f.t * 4 + f.x * 3);
        e.visible = true; e.position.set(f.x - 0.3 * w, f.y + 0.917 * h * bob, 0.15); e.scale.setScalar(0.12 + 0.05 * ek);
      }
      { // a hot red-orange aura behind every enemy: the playable thing in a dark city
        let g = foeGlows[fg]; if (!g) { g = foeGlows[fg] = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), foeGlowMat); g.renderOrder = 1; scene.add(g); }
        fg++; g.visible = true; g.position.set(f.x, f.y + 0.85, 0.05); g.scale.setScalar(4.6 + Math.sin(time * 5 + f.x) * 0.35);
      }
      if (!f.alive) { const k = f.ko; m.position.set(f.x + k * 9, f.y + k * 7 - k * k * 9, 0.1 + k * 3); m.rotation.z = -k * 9; }
      if (f.shield) {                                 // the shield rides with him, held out toward the turtle
        const sh = shields.take(), c = Math.cos(m.rotation.z), sn = Math.sin(m.rotation.z), ox = -0.5, oy = 0.85;
        sh.position.set(m.position.x + ox * c - oy * sn, m.position.y + ox * sn + oy * c, m.position.z + 0.05);
        sh.rotation.z = m.rotation.z;
      }
    }
    for (let k = fg; k < foeGlows.length; k++) foeGlows[k].visible = false;
    for (let k = fg; k < foeEyes.length; k++) foeEyes[k].visible = false;
    foes.end(); crates.end(); signs.end(); lifts.end(); shields.end(); pads.end(); hearts.end();
    // pizza: a soft hover and breathing, nothing that turns it edge-on
    pizzas.begin();
    for (const z of world.pizzas) {
      if (z.taken || z.x < a || z.x > b) continue;
      const h = 0.75;
      const m = put(pizzas, 'pizza', z.x, z.y - h / 2 + Math.sin(time * 3 + z.x) * 0.08, 0.2, h);
      m.scale.multiplyScalar(1 + Math.sin(time * 3.1 + z.x) * 0.035);      // a gentle breathing pulse -- no spin (it broke the 3D illusion)
      m.rotation.z = Math.sin(time * 1.7 + z.x * 0.7) * 0.05;
    }
    pizzas.end();
  }

  // ---------------------------------------------------------------- bursts
  const sparkTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const sparks = [];
  const sparkGeo = new THREE.PlaneGeometry(1, 1);
  function burst(x, y, color, n, spread) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ map: sparkTex, color, transparent: true, depthWrite: false, fog: false }));
      const a = Math.random() * Math.PI * 2, s = spread * (0.4 + Math.random() * 0.6);
      m.position.set(x, y, 0.5);
      m.userData = { vx: Math.cos(a) * s, vy: Math.sin(a) * s + spread * 0.3, life: 0.5 + Math.random() * 0.3, t: 0, size: 0.25 + Math.random() * 0.35 };
      scene.add(m); sparks.push(m);
    }
  }
  // CRATE SMASH: the crate bursts into spinning planks, with dust and splinters, and the camera jolts.
  const debris = [], debrisMat = litMat(crateTex);
  let shakeT = 0, shakeAmp = 0;
  function shake(amp, t = 0.4) { shakeAmp = Math.max(shakeAmp, amp); shakeT = Math.max(shakeT, t); }
  function smash(x, y) {
    for (let i = 0; i < 12; i++) {
      const s = 0.16 + Math.random() * 0.3;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s * (0.6 + Math.random()), s, s * 0.5), debrisMat);
      m.position.set(x + (Math.random() - 0.5) * 1.1, y + 0.3 + Math.random() * 1.6, 0.4 + (Math.random() - 0.5) * 0.8);
      m.userData = { vx: (Math.random() - 0.35) * 12, vy: 5 + Math.random() * 9, vz: (Math.random() - 0.3) * 6, rx: (Math.random() - 0.5) * 18, rz: (Math.random() - 0.5) * 18, t: 0, life: 0.9 + Math.random() * 0.6 };
      scene.add(m); debris.push(m);
    }
    burst(x, y + 1.0, 0xc79a5a, 16, 8);          // splinters
    burst(x, y + 0.5, 0xe8d8c0, 10, 4.5);        // dust
    shake(0.55, 0.45);
  }
  // BONK: head hits the underside of a floating floor -- planks and splinters rain down from it.
  function bonk(x, y) {
    for (let i = 0; i < 7; i++) {
      const s = 0.14 + Math.random() * 0.22;
      const m = new THREE.Mesh(new THREE.BoxGeometry(s * (0.9 + Math.random() * 1.2), s * 0.6, s * 0.5), debrisMat);
      m.position.set(x + (Math.random() - 0.5) * 1.4, y - 0.05, 0.6 + (Math.random() - 0.5) * 1.2);
      m.userData = { vx: (Math.random() - 0.4) * 5, vy: -1 + Math.random() * 3, vz: (Math.random() - 0.3) * 3, rx: (Math.random() - 0.5) * 16, rz: (Math.random() - 0.5) * 16, t: 0, life: 0.7 + Math.random() * 0.5 };
      scene.add(m); debris.push(m);
    }
    burst(x, y - 0.1, 0xc79a5a, 12, 5);           // splinters
    burst(x, y - 0.1, 0xe8d8c0, 8, 3);            // dust
  }
  function updateDebris(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const m = debris[i], u = m.userData; u.t += dt; u.vy -= 24 * dt;
      m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt;
      m.rotation.x += u.rx * dt; m.rotation.z += u.rz * dt;
      const k = Math.max(0, 1 - Math.max(0, u.t - u.life * 0.6) / (u.life * 0.4)); m.scale.setScalar(k);
      if (u.t >= u.life) { scene.remove(m); m.geometry.dispose(); debris.splice(i, 1); }
    }
  }
  function updateSparks(dt) {
    updateDebris(dt);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const m = sparks[i], u = m.userData;
      u.t += dt; u.vy -= 9 * dt;
      m.position.x += u.vx * dt; m.position.y += u.vy * dt;
      const k = 1 - u.t / u.life;
      m.material.opacity = Math.max(0, k); m.scale.setScalar(u.size * (0.5 + k));
      if (u.t >= u.life) { scene.remove(m); m.material.dispose(); sparks.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- camera
  // THE DOLLY. The camera eases between three distances:
  //   in   a Foot soldier is coming up (the fight reads up close)
  //   out  a big drop or a long gap is next, or every 5th building (a vista)
  //   mid  everything else
  const cam = { x: 0, y: CAMERA.DIST.mid * CAMERA.ROOF_FRAME, dist: CAMERA.DIST.mid, vDist: 0, mode: 'mid' };
  function dollyTarget() {
    const p = runner.p, v = Math.max(1, p.speed);
    for (const f of world.foes) {
      if (!f.alive || f.x < p.x - 2) continue;
      if ((f.x - p.x) / v < 2.0) return 'in';
      break;
    }
    for (const arr of [world.barriers, world.overheads]) for (const o of arr) { if (o.x > p.x - 2 && (o.x - p.x) / v < 2.0) return 'in'; }
    const r = world.roofAt(p.x) || world.nextRoof(p.x);
    const n = r && world.nextRoof(r.x0 + 0.01);
    if (r && n && (r.x1 - p.x) / v < 1.6) {
      const big = n.y < r.y - 0.8 || (n.x0 - r.x1) > v * airTime(0) * 0.48;
      if (big) return 'out';
    }
    if (p.onPad && p.roofY > (r ? r.y : p.roofY) + 1.2) return 'out';      // on the upper road: pull back to see both roads
    if (r && r.id % 5 === 0 && r.id > 0) return 'out';
    return 'mid';
  }
  function resetCamera() {
    const p = runner.p;
    cam.x = p.x + CAMERA.LEAD_X; cam.y = p.roofY + CAMERA.DIST.mid * CAMERA.ROOF_FRAME; cam.dist = CAMERA.DIST.mid; cam.vDist = 0;
  }
  function updateCamera(dt) {
    const p = runner.p;
    cam.mode = dollyTarget();
    const goal = CAMERA.DIST[cam.mode];
    // critically damped spring: smooth start, smooth stop, no overshoot
    const k = CAMERA.DOLLY_EASE * CAMERA.DOLLY_EASE * 4;
    cam.vDist += (k * (goal - cam.dist) - 2 * Math.sqrt(k) * cam.vDist) * dt;
    cam.dist += cam.vDist * dt;
    const out = (cam.dist - CAMERA.DIST.mid) / (CAMERA.DIST.out - CAMERA.DIST.mid);
    const lead = CAMERA.LEAD_X * (cam.dist / CAMERA.DIST.mid);
    cam.x += (p.x + lead - cam.x) * Math.min(1, dt * 8);
    // frame the roof line in the lower third at EVERY dolly distance: the
    // screen centre sits ROOF_FRAME x dist above the roof, the camera a touch
    // higher still so it looks slightly down onto the roofs.
    const gy = p.roofY + cam.dist * CAMERA.ROOF_FRAME;
    cam.y += (gy - cam.y) * Math.min(1, dt * CAMERA.FOLLOW_Y);
    // strict framing: whatever the smoothing is doing, he stays on screen -- the lower third is his place
    cam.y = Math.min(cam.y, p.y + cam.dist * CAMERA.LOW_LIMIT);
    cam.y = Math.max(cam.y, p.y + PLAYER.H - cam.dist * CAMERA.TOP_LIMIT);
    camera.position.set(cam.x, cam.y + cam.dist * CAMERA.LOOK_DOWN, cam.dist);
    camera.lookAt(cam.x, cam.y, 0);
    if (shakeT > 0) {                                  // a hit jolts the picture
      shakeT -= dt; const k = Math.max(0, Math.min(1, shakeT / 0.4));
      camera.position.x += (Math.random() - 0.5) * 2 * shakeAmp * k; camera.position.y += (Math.random() - 0.5) * 2 * shakeAmp * k;
      if (shakeT <= 0) shakeAmp = 0;
    }
  }

  // ---------------------------------------------------------------- frame
  const turtle = new Turtle(scene);
  let time = 0;
  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function frame(dt) {
    time += dt;
    updateCamera(dt);
    drawBackdrop(time);
    drawPlay(time);
    turtle.update(dt, runner.p, time);
    updateSparks(dt);
    renderer.render(scene, camera);
  }
  const ready = turtle.load('/models/raphael.glb', '/models/clips.json');

  /** Dev: where his feet and head are on screen (0 = top, 1 = bottom). */
  function screenOf(p) {
    const f = new THREE.Vector3(p.x, p.y, 0).project(camera), h = new THREE.Vector3(p.x, p.y + PLAYER.H, 0).project(camera);
    return { feet: (1 - f.y) / 2, head: (1 - h.y) / 2, x: (f.x + 1) / 2 };
  }
  return { resize, frame, burst, smash, bonk, shake, screenOf, resetCamera, ready, turtle, cam, renderer };
}
