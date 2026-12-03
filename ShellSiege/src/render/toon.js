// HOW A CHARACTER IS DRAWN (Direction 2 look pass, 2 Dec).
//
// The UI is flat ink, steel and two neon edges (cyan and magenta). A softly lit 3D model standing in front of
// that reads as a different game. Three things pull the models into the same picture, and none of them needs
// new models:
//
//   1. TWO-BAND LIGHT. The diffuse falloff is snapped to a lit band and a shade band, so the form has a hard
//      terminator like a cel, not a gradient like plastic.
//   2. A TWO-COLOUR RIM. A hard-edged back light, one colour from the upper left and another from the right,
//      the same pair the UI puts behind every headline. TURTLES ARE RIMMED CYAN, ENEMIES MAGENTA, so friend
//      and foe separate at a glance even on a dark floor.
//   3. AN INK LINE. A second copy of the mesh, drawn back faces only and pushed out along its normals, in
//      near-black. It is pushed out in VIEW space, so the line is the same thickness on a model that ships at
//      scale 1 and on one that ships at scale 180.
//
//   ?ink=0   no ink line at all        ?ink=1   turtles only        (default: everyone)
//   ?inkw=   line thickness in scene units (default 0.028)
//   ?rim=    rim strength multiplier (default 1)
import * as THREE from 'three';

const QS = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const num = (k, d) => {
  const v = Number(QS.get(k));
  return Number.isFinite(v) && QS.get(k) !== null ? v : d;
};

// `maxFoes`: the ink line is a second draw of every body. With a crowd on screen that is the single most expensive thing in the look, and
// a crowd reads as a crowd without it, so past this many enemies their lines are dropped (the turtles always keep theirs). ?inkmax=
export const INK = { level: num('ink', 2), width: num('inkw', 0.028), color: 0x0a0d18, maxFoes: num('inkmax', 26), foesOff: false };

// THE CHEAP OUTLINE (3 Dec, systems/quality.js level 1): on a phone that cannot afford the second draw for every enemy, the enemies' ink
// shells are hidden and their OWN shader darkens the silhouette instead -- the same fresnel term the rim uses, pushed to ink at the very
// edge. No extra geometry, no extra draw. One shared value drives every enemy material: 0 (the default) changes nothing at all.
export const EDGE = { value: 0 };
const RIM_K = num('rim', 1);

/** The rim pairs. `a` comes from the upper left of the screen, `b` from the right. */
export const RIMS = {
  hero: { a: 0x35e0ff, b: 0xe800a6, ka: 1.15, kb: 0.55 },
  ally: { a: 0x35e0ff, b: 0xe800a6, ka: 1.0, kb: 0.45 },
  foe:  { a: 0xff2bb0, b: 0x35e0ff, ka: 1.0, kb: 0.3 },
  boss: { a: 0xff3a5a, b: 0xffd400, ka: 1.25, kb: 0.5 },
};

let ramp = null;
/** Two flat bands: shade and lit. NEAREST, or it is a gradient again. */
export function toonRamp() {
  if (ramp) return ramp;
  const data = new Uint8Array([138, 138, 255, 255]);
  ramp = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

/**
 * Add the rim to a lit material (Toon or Lambert). Chains onto whatever onBeforeCompile is already there, so
 * the status shader (render/status.js) and this one live on the same material.
 */
export function patchRim(mat, rim = RIMS.foe, { edge = false } = {}) {
  const uni = {
    uRimA: { value: new THREE.Color(rim.a) }, uRimB: { value: new THREE.Color(rim.b) },
    uRimK: { value: new THREE.Vector2(rim.ka * RIM_K, rim.kb * RIM_K) },
    uEdge: edge ? EDGE : { value: 0 },
  };
  mat.userData.rim = uni;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    Object.assign(sh.uniforms, uni);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uRimA;\nuniform vec3 uRimB;\nuniform vec2 uRimK;\nuniform float uEdge;\nvoid main() {')
      .replace('#include <opaque_fragment>', `
        {
          vec3 rn = normalize(vNormal); vec3 rv = normalize(vViewPosition);
          float fr = 1.0 - clamp(dot(rn, rv), 0.0, 1.0);
          float band = smoothstep(0.62, 0.69, fr);
          float la = smoothstep(0.05, 0.35, dot(rn, normalize(vec3(-0.75, 0.6, 0.25))));
          float lb = smoothstep(0.15, 0.45, dot(rn, normalize(vec3(0.9, -0.1, 0.3))));
          outgoingLight += uRimA * (band * la * uRimK.x) + uRimB * (band * lb * uRimK.y);
          outgoingLight = mix(outgoingLight, vec3(0.039, 0.051, 0.094), uEdge * smoothstep(0.78, 0.86, fr));
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => prevKey + '|rim-v2';
  return mat;
}

/** A character's body material: two-band toon with the rim. */
export function toonMaterial({ map = null, rim = RIMS.foe, color = 0xffffff } = {}) {
  const mat = new THREE.MeshToonMaterial({ map, color, gradientMap: toonRamp() });
  if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
  return patchRim(mat, rim);
}

/** Normals averaged across every vertex that shares a position, so a hard-edged low-poly model does not crack open along its edges. */
function smoothNormals(geo) {
  if (geo.attributes.inkNormal) return;
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const sums = new Map();
  const key = (i) => `${Math.round(pos.getX(i) * 1e3)},${Math.round(pos.getY(i) * 1e3)},${Math.round(pos.getZ(i) * 1e3)}`;
  const keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = keys[i] = key(i);
    let s = sums.get(k);
    if (!s) sums.set(k, s = [0, 0, 0]);
    s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sums.get(keys[i]);
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    out[i * 3] = s[0] / l; out[i * 3 + 1] = s[1] / l; out[i * 3 + 2] = s[2] / l;
  }
  geo.setAttribute('inkNormal', new THREE.BufferAttribute(out, 3));
}

/**
 * Shade a hard-edged low-poly model as if it were smooth. Faceted normals break a two-band light into confetti (every facet picks its
 * own band) and break the rim into chips; averaged normals give one clean terminator and one clean rim. Done once per geometry.
 */
export function smoothShade(geo) {
  if (geo.userData.smoothShaded) return;
  smoothNormals(geo);
  geo.setAttribute('normal', geo.attributes.inkNormal.clone());
  geo.userData.smoothShaded = true;
}

/** The ink material: back faces, unlit, pushed out along the smoothed normal in view space. */
export function inkMaterial(width = INK.width) {
  const uni = { uInk: { value: width } };
  const m = new THREE.MeshBasicMaterial({ color: INK.color, side: THREE.BackSide, fog: true });
  m.userData.ink = uni;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInk = uni.uInk;
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec3 inkNormal;\nuniform float uInk;\nvoid main() {')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(inkNormal);')
      .replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * uInk;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'ink-v1';
  return m;
}

/**
 * Give every SkinnedMesh under `root` an ink shell. Returns the shells' materials (one per call, shared by the
 * shells of this one character) so a fade can reach them. Shells are marked userData.ink so anything that walks
 * the model's meshes afterwards can leave them alone.
 */
export function addInk(root, { width = INK.width, who = 'foe' } = {}) {
  if (INK.level <= 0 || (INK.level === 1 && who === 'foe')) return null;
  const src = [];
  root.traverse((o) => { if (o.isSkinnedMesh && !o.userData.ink) src.push(o); });
  if (!src.length) return null;
  const mat = inkMaterial(width);
  const shells = mat.userData.shells = [];
  for (const o of src) {
    smoothNormals(o.geometry);
    const shell = new THREE.SkinnedMesh(o.geometry, mat);
    shell.bind(o.skeleton, o.bindMatrix);
    shell.position.copy(o.position); shell.quaternion.copy(o.quaternion); shell.scale.copy(o.scale);
    shell.frustumCulled = false;
    shell.userData.ink = true;
    shell.renderOrder = o.renderOrder;
    o.parent.add(shell);
    shells.push(shell);
  }
  return mat;
}

/** Take the ink shells off a cloned model (a clone carries its source's shells; each owner adds its own). */
export function stripInk(root) {
  const gone = [];
  root.traverse((o) => { if (o.userData && o.userData.ink) gone.push(o); });
  for (const o of gone) o.parent.remove(o);
}
