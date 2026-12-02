// The flight path of one leg, in a leg-local frame: the start deck top is y = 0, the deck runs along -Z and its front
// edge is at z = -DECK_LEN.  The glide is parameterised by s (metres past the edge), z = -DECK_LEN - s.
//
// There is NO ground any more -- the world is open sky.  The PATH sets altitude (a table of y over s), speed comes
// from its slope, and flying close to a flying ship / island underneath is the bonus ("skim").  Nothing can hurt you:
// a hard floor sits 1.7 m over any deck or island top you are above.
//
// The landing deck of leg N is the START deck of leg N+1 (same ship, re-based), so a leg ends on a ship and the next
// one starts running on that very ship.
import { clamp, lerp, smoothstep, mulberry32, OPT } from './util.js';

export const DECK_LEN = 90;        // start deck: front edge at z = -DECK_LEN, rear at z = +DECK_BACK
export const DECK_BACK = 9;
export const DECK_W = 15;
export const LAND_Z = 8;           // the touchdown point sits this far in front of the landing deck's rear section
export const TUBE_R = 46;            // the lane is a tube: sliding sideways rides up its wall (a circle of this radius)
const CLEAR = { dive: 90, rings: 62, fight: 48, drop: 26, raid: 44, skim: 46, chase: 48, gate: 46, skate: 64, plunge: 52, diveout: 50, pullup: 38 };   // how far under the tube's bottom the ground is
const PODS = true, DOME = false;   // PODS = the small slots along the sides (filled with small zeppelins or ships in world.js); DOME = the fortress, parked
export const CITY_ROAD_DROP = 14;      // = SK.DROP in skate.js: the path is this far above the surface he rides
export const CHASE_FEATURE = false;   // pilots on your tail + the loop power-up: paused for now (code kept)
export const DS = 2;               // table step, metres
export const LAT_MAX = 30;         // how far either side of the centreline the glider may go (a soft edge, see main.js)

// kind: dive | rings | fight | drop | skim | raid | chase.   slope < 0 = downhill.   turn = how far (radians, + = right) the
// path swings over the section: a raid can sweep a full 180 around a base.  Every leg's turns add up to zero, so the next
// leg takes over heading straight ahead.  scen = scenery to the sides: peaceful islands only -- enemy ships exist only as
// raid targets, never as background.
const DROP = { kind: 'drop', slope: -0.33, scen: 'sparse', rings: { gap: 62, amp: 8, r: 6.6 } };
// every leg ends in a hard dive down into a cloud bank; the world is swapped while it is solid white
// coming out of the cloud bank: keep diving for about two seconds, then a long pull-up that levels out -- a moment to adjust
const DIVEOUT = { kind: 'diveout', len: 130, slope: -0.95, scen: 'sparse' };
const PULLUP = { kind: 'pullup', len: 150, slope: 0.04, scen: 'sparse' };
const SKATE = { kind: 'skate', len: 640, slope: 0, scen: 'sparse', skate: true, hint: 'SMASH THE GOLD - DODGE THE RED' };
const GATE = { kind: 'gate', len: 124, slope: -0.14, scen: 'sparse', gate: true, hint: 'DROP IN - HOLD ON!' };
const PLUNGE = { kind: 'plunge', len: 160, slope: -1.25, scen: 'sparse' };
// the test level: fly - skate - fly - skate (?test=skate)
const LEG_TEST = [
  { kind: 'dive', len: 140, slope: -0.10, scen: 'sparse', hint: 'LEAN TO STEER' },
  GATE, { ...SKATE, len: 380 },
  { kind: 'rings', len: 300, slope: -0.06, scen: 'sparse', rings: { gap: 90, amp: 6, r: 7 }, hint: 'FLY' },
  GATE, { ...SKATE, len: 380 },
  { ...DROP, len: 100 }, PLUNGE,
];
// THE NEW YORK LEG (?env=city).  Start standing on a tower, dive a few floors, glide the avenues at tower height with real 90-degree corners (the city is a street
// grid built around this route, see city.js), fly over a low district (rooftops below), drop to the street for the road run (dodge cars, grab energy), boost back up.
// Turns add up to zero.  half = how far the building line is from the lane centre (the lane itself is 30 m each side).
const Q90 = Math.PI / 2;
const LEG_CITY = [
  { kind: 'ledge', len: 40, slope: -0.04, scen: 'none' },
  { kind: 'dive', len: 130, slope: -1.15, scen: 'none', hint: 'JUMP!' },
  { kind: 'rings', len: 520, slope: 0, scen: 'none', rings: { gap: 150, amp: 7, r: 7.2 }, hint: 'LEAN TO STEER' },
  { kind: 'corner', len: 150, slope: 0, scen: 'none', turn: Q90, half: 44 },
  { kind: 'fight', len: 400, slope: 0, scen: 'none', cap: 1, hint: 'ENEMY AHEAD - AIM!' },
  { kind: 'corner', len: 150, slope: 0, scen: 'none', turn: -Q90, half: 44 },
  { kind: 'rings', len: 560, slope: 0, scen: 'none', low: true, rings: { gap: 150, amp: 7, r: 7.2 } },
  { kind: 'corner', len: 150, slope: 0, scen: 'none', turn: -Q90, half: 44 },
  { kind: 'descend', len: 160, slope: -0.85, scen: 'none', hint: 'DROP TO THE STREET!' },
  { kind: 'gate', len: 124, slope: 0, scen: 'none', gate: true },
  { kind: 'skate', len: 640, slope: 0, scen: 'none', skate: true, hint: 'DODGE THE CARS - GRAB THE ENERGY' },
  { kind: 'boost', len: 190, slope: 0.85, scen: 'none' },
  { kind: 'corner', len: 150, slope: 0, scen: 'none', turn: Q90, half: 44 },
  { kind: 'fight', len: 420, slope: 0, scen: 'none', cap: 2 },
  { kind: 'land', len: 190, slope: -0.16, scen: 'none', hint: 'LAND ON THE ROOF' },
];
const LEG0 = [
  { kind: 'dive',  len: 170, slope: -0.17, scen: 'sparse', hint: 'LEAN TO STEER' },
  { kind: 'rings', len: 620, slope: -0.11, scen: 'sparse', rings: { gap: 100, amp: 8, r: 7.2 }, turn: 0.5, hint: 'FLY THROUGH THE RINGS' },
  { ...DROP, len: 150, hint: 'DROP!' },
  { kind: 'fight', len: 300, slope: -0.09, scen: 'sparse', cap: 1, one: true, turn: -0.5, hint: 'ENEMY AHEAD - AIM!' },
  { kind: 'fight', len: 260, slope: -0.09, scen: 'sparse', cap: 1, turn: 0.4, hint: 'ANOTHER ONE!' },
  { kind: 'fight', len: 260, slope: -0.09, scen: 'sparse', cap: 1, turn: -0.4 },
  GATE, SKATE,
  { ...DROP, len: 140, hint: 'DROP!' },
  { kind: 'raid',  len: 300, slope: -0.08, scen: 'sparse', ships: 1, turn: 0.9, hint: 'ENEMY SHIP - SHOOT ITS TARGETS' },
  { ...DROP, len: 140, hint: 'DROP!' },
  { kind: 'raid',  len: 430, slope: -0.08, scen: 'sparse', ships: 3, turn: -Math.PI, hint: 'ENEMY BASE - TAKE OUT THE CORES' },
  { kind: 'fight', len: 400, slope: -0.10, scen: 'sparse', cap: 2, turn: Math.PI - 0.9, hint: 'DOGFIGHT!' },
  { ...DROP, len: 120 }, PLUNGE,
];
const LEG_A = [
  DIVEOUT, PULLUP,
  { kind: 'skim',  len: 170, slope: -0.12, scen: 'sparse', hint: 'SKIM THE DECK - SHOOT THE CARGO' },
  GATE, SKATE,
  { kind: 'fight', len: 320, slope: -0.09, scen: 'sparse', turn: 0.8, rings: { gap: 110, amp: 10, r: 6.4 } },
  { kind: 'raid',  len: 440, slope: -0.08, scen: 'sparse', ships: 3, turn: -1.6, hint: 'RAID THE BASE' },
  { kind: 'fight', len: 380, slope: -0.10, scen: 'sparse', cap: 2, turn: 0.8 },
  { ...DROP, len: 100 }, PLUNGE,
];
const LEG_B = [
  DIVEOUT, PULLUP,
  { kind: 'raid',  len: 460, slope: -0.08, scen: 'sparse', ships: 4, turn: 2.4, hint: 'RAID THE FLEET' },
  GATE, SKATE,
  { kind: 'fight', len: 300, slope: -0.09, scen: 'sparse', turn: -1.2, rings: { gap: 110, amp: 10, r: 6.4 } },
  { kind: 'fight', len: 380, slope: -0.10, scen: 'sparse', cap: 2, turn: -1.2 },
  { ...DROP, len: 150 },
  { kind: 'fight', len: 200, slope: -0.09, scen: 'sparse' }, PLUNGE,
];

export class Leg {
  constructor(index = 0) {
    this.index = index;
    this.seed = 1234 + index * 7919;
    const rnd = mulberry32(this.seed);
    this.phi = rnd() * 6.28; this.psi = rnd() * 6.28;
    this.amp1 = 20 + rnd() * 8; this.amp2 = 4 + rnd() * 3;
    this.tutorial = index === 0;
    this.sections = [];
    let s0 = 0;
    const mirror = OPT.env === 'city' && index % 2 ? -1 : 1;      // odd city legs are the mirror image: the corners go the other way
    for (const sec of (OPT.env === 'city' ? LEG_CITY : OPT.test ? LEG_TEST : this.tutorial ? LEG0 : index % 2 ? LEG_A : LEG_B)) { const len = sec.kind === 'fight' ? Math.round(sec.len * 1.3) : sec.kind === 'raid' ? Math.round(sec.len * 1.15) : sec.len; this.sections.push({ clear: CLEAR[sec.kind] || 45, ...sec, turn: (sec.turn || 0) * mirror, len, s0, s1: s0 + len }); s0 += len; }
    this.L = s0;                                   // hand-over at s = L
    this.sMin = -80; this.sMax = this.L + 100;
    const n = Math.round((this.sMax - this.sMin) / DS) + 1;
    this.n = n;
    this.py = new Float32Array(n);                 // path altitude
    this.xc = new Float32Array(n);                 // sideways wander of the lane's centre
    this.hd = new Float32Array(n);                 // heading of the path (0 = straight ahead / -Z, + = right)
    this.px = new Float32Array(n); this.pz = new Float32Array(n);   // the path's centreline in the plane
    let y = 0;
    for (let i = 0; i < n; i++) {
      const s = this.sMin + i * DS;
      if (s > 0) y += this._slopeAt(s) * DS;
      this.py[i] = y;
      this.xc[i] = OPT.env === 'city' ? 0 : this._xcRaw(s);      // the city route follows straight streets: no sideways wander
    }
    this._integrateHeading();
    this._buildGround();
    // the hand-over point: the next leg starts here, in mid-air (no landing); heading is 0 there, so a plain shift is enough
    const e = this.at(this.L, 0, {});
    this.O = { x: e.x, y: this.pathYAt(this.L), z: e.z + DECK_LEN };
    this.air = true; this.jink = 0.5; this.burst = 2; this.wideA = 1.2;
    this.gatePlan = this.sections.filter((x) => x.gate).map((x) => ({ s: x.s0 + 50, got: false }));
    this._planRings();
    this._planStructs();
    if (OPT.env === 'city') { const sk = this.sections.find((x) => x.skate); this.cityGroundY = this.pathYAt(sk.s0 + 80) - CITY_ROAD_DROP; }      // street level = the road he rides in the road run; everything in the city is built up from it
    this._planChase();
  }

  _secAt(s) {
    for (const sec of this.sections) if (s < sec.s1) return sec;
    return this.sections[this.sections.length - 1];
  }
  _blend(s, key, perM) {
    const secs = this.sections, v = (sec) => (perM ? sec[key] / sec.len : sec[key]);
    let k = v(secs[0]);
    for (let i = 0; i < secs.length - 1; i++) k = lerp(k, v(secs[i + 1]), smoothstep(secs[i].s1 - 30, secs[i].s1 + 30, s));
    return k;
  }
  _slopeAt(s) {
    let k = this._blend(s, 'slope', false);
    if (OPT.env === 'city') {                // swing arcs: the lane climbs over rooftops and dives into the canyons (rings and fights only)
      const sec = this._secAt(clamp(s, 0, this.L));
      if (sec.kind === 'rings' || sec.kind === 'fight') { const per = sec.len / Math.max(1, Math.round(sec.len / 560)), t = (s - sec.s0) / per; k += -0.26 * Math.sin(t * 6.2832) * smoothstep(0, 60, s - sec.s0) * smoothstep(0, 60, sec.s1 - s); }      // down into the canyon first, then up over the rooftops
    }
    return k;
  }
  _clearAt(s) { return this._blend(clamp(s, 0, this.L), 'clear', false); }
  _kappaAt(s) { return s > 0 ? this._blend(s, 'turn', true) : 0; }
  /** heading and centreline from the curvature of each section; a small correction near the end makes the heading end at exactly 0 */
  _integrateHeading() {
    const n = this.n, i0 = Math.round(-this.sMin / DS);
    const w = (s) => smoothstep(this.L - 150, this.L - 110, s) * (1 - smoothstep(this.L - 90, this.L - 60, s));
    let h = 0, wsum = 0;
    for (let i = i0; i < n; i++) { const s = this.sMin + i * DS; h += this._kappaAt(s) * DS; wsum += w(s) * DS; }
    const fix = wsum > 0 ? -h / wsum : 0;
    let hh = 0, x = 0, z = -DECK_LEN;
    for (let i = i0; i < n; i++) {
      const s = this.sMin + i * DS;
      hh += (this._kappaAt(s) + fix * w(s)) * DS;
      this.hd[i] = hh; this.px[i] = x; this.pz[i] = z;
      x += Math.sin(hh) * DS; z -= Math.cos(hh) * DS;
    }
    for (let i = 0; i < i0; i++) { const s = this.sMin + i * DS; this.hd[i] = 0; this.px[i] = 0; this.pz[i] = -DECK_LEN - s; }
  }
  _xcRaw(s) {
    if (s <= 0) return 0;
    const a = this.tutorial ? 260 : 0, b = this.tutorial ? 760 : 140;
    let f = smoothstep(a, b, s);
    // calm where a ship sits under the path, and dead straight into the hand-over
    let calm = 1;
    for (const sec of this.sections) if (sec.kind === 'skim' || sec.kind === 'raid') calm *= 1 - 0.85 * smoothstep(sec.s0 - 40, sec.s0 + 10, s) * (1 - smoothstep(sec.s1 - 10, sec.s1 + 40, s));
    for (const sec of this.sections) if (sec.skate) calm *= 1 - smoothstep(sec.s0 - 70, sec.s0 + 5, s) * (1 - smoothstep(sec.s1 - 5, sec.s1 + 70, s));
    const se = Math.min(s, this.L - 150);
    const raw = this.amp1 * Math.sin(se / 200 + this.phi) + this.amp2 * Math.sin(se / 61 + this.psi) - this.amp1 * Math.sin(this.phi);
    return f * calm * raw * 0.7;
  }

  _i(s) { return clamp((s - this.sMin) / DS, 0, this.n - 1.001); }
  _lerpTab(tab, s) { const f = this._i(s), i = Math.floor(f), t = f - i; return tab[i] * (1 - t) + tab[i + 1] * t; }
  center(s) { return this._lerpTab(this.xc, s); }          // the lane's sideways wander (along the path's right-hand normal)
  pathYAt(s) { return this._lerpTab(this.py, s); }
  hdgAt(s) { return this._lerpTab(this.hd, s); }
  /** 0..1: how deep into the closing plunge the glider is (it ramps in just before the dive) */
  plungeK(s) { const p = this.sections[this.sections.length - 1]; return p.kind === 'plunge' ? smoothstep(p.s0 - 25, p.s0 + 25, s) : 0; }
  /** the dive the enemies make at the plunge: they pull down fast, well below the path */
  plungeDrop(s) { const p = this.sections[this.sections.length - 1]; return p.kind === 'plunge' ? -30 * smoothstep(p.s0 + 5, p.s0 + 75, s) : 0; }
  /** descent per metre along the path, positive = diving */
  descent(s) { return -(this.pathYAt(s + 4) - this.pathYAt(s - 4)) / 8; }
  dxds(s) { return (this.center(s + 4) - this.center(s - 4)) / 8; }
  sectionAt(s) { return this._secAt(s); }
  halfAt(s) { return this._secAt(clamp(s, 0, this.L)).half || 48; }
  /** world x, z of the point `lat` metres to the right of the lane centre at path distance s */
  at(s, lat, out) {
    const h = this.hdgAt(s), off = this.center(s) + lat;
    out.x = this._lerpTab(this.px, s) + off * Math.cos(h); out.z = this._lerpTab(this.pz, s) + off * Math.sin(h);
    return out;
  }
  pointAt(s, lat, out) { this.at(s, lat, out); out.y = this.pathYAt(s); return out; }
  /** lateral offset (in lane coordinates) of a world point, searching near path distance sHint */
  latOf(x, z, sHint) {
    let best = 1e18, bi = 0;
    const a = Math.floor(this._i(sHint - 30)), b = Math.min(this.n - 1, Math.floor(this._i(sHint + 320)));
    for (let i = a; i <= b; i++) { const dx = x - this.px[i], dz = z - this.pz[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    const h = this.hd[bi];
    return (x - this.px[bi]) * Math.cos(h) + (z - this.pz[bi]) * Math.sin(h) - this.xc[bi];
  }
  // ── the tube and the ground ──
  /** height of the tube's wall at sideways offset lat (0 at the bottom): sliding sideways rides up the wall */
  tubeY(lat) { const a = Math.min(Math.abs(lat), TUBE_R * 0.96); return TUBE_R - Math.sqrt(TUBE_R * TUBE_R - a * a); }
  tubeSlope(lat) { const a = Math.min(Math.abs(lat), TUBE_R * 0.96); return Math.sign(lat) * a / Math.sqrt(TUBE_R * TUBE_R - a * a); }
  _buildGround() {
    const step = 8, ns = Math.floor((this.sMax - this.sMin) / step), tmp = {};
    this.gX = new Float32Array(ns); this.gZ = new Float32Array(ns); this.gY = new Float32Array(ns); this.gS = new Float32Array(ns);
    for (let i = 0; i < ns; i++) {
      const s = this.sMin + i * step; this.at(s, 0, tmp);
      this.gX[i] = tmp.x; this.gZ[i] = tmp.z; this.gS[i] = s;
      this.gY[i] = this.pathYAt(s) - this._clearAt(s);                // the ground is ALWAYS this far under the tube's bottom: it can never be touched
    }
    this.gN = ns; this.lastD = 0; this.lastS = 0;
  }
  /** ground height at (x, z). The path system is the only thing that decides it: never above (path bottom - clearance) near the path. */
  groundAt(x, z) {
    let nd = 1e18, base = 0, near = 1e9, ns = 0;
    for (let i = 0; i < this.gN; i++) {
      const dx = x - this.gX[i], dz = z - this.gZ[i], d2 = dx * dx + dz * dz;
      if (d2 < nd) { nd = d2; base = this.gY[i]; ns = this.gS[i]; }
      if (d2 < 576 && this.gY[i] < near) near = this.gY[i];          // lowest ground within 24 m: no hill can climb into any part of the path
    }
    const d = Math.sqrt(nd); this.lastD = d; this.lastS = ns;
    let g = Math.min(base, near);
    const ramp = smoothstep(0, 120, ns) * (1 - smoothstep(this.L - 120, this.L, ns));    // flat at the ends so legs join seamlessly
    const n = 0.5 + 0.5 * (Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.017) + 0.6 * Math.sin(x * 0.047 + z * 0.031));
    g -= n * 9 * ramp;
    if (d > 90) g += Math.min(Math.pow(d - 90, 1.25) * 0.22, 120);       // canyon walls, only well away from the path
    return g;
  }
  _nearPath(x, z, ext) {
    const r2 = (58 + ext) * (58 + ext);
    for (let i = 0; i < this.n; i += 4) { const dx = x - this.px[i], dz = z - this.pz[i]; if (dx * dx + dz * dz < r2) return true; }
    return false;
  }

  _planRings() {
    this.ringPlan = [];
    let i = 0;
    for (const sec of this.sections) {
      if (!sec.rings) continue;
      for (let s = sec.s0 + 60; s < sec.s1 - 40; s += sec.rings.gap * 1.7, i++) {
        const k = this.tutorial && sec.kind === 'rings' ? Math.min(1, 0.25 + (s - sec.s0) / 220) : 1;
        this.ringPlan.push({ s, lat: clamp(Math.sin(i * 1.35 + this.phi) * sec.rings.amp * 1.9 * k, -13, 13), dy: OPT.lr ? 0 : Math.sin(i * 0.93 + this.psi) * 7.5 * k, r: 12 });
      }
    }
  }

  /** Enemy ships exist only as raid / skim targets; the rest of the sky is peaceful islands. Tops are what the glider skims. */
  _planStructs() {
    const rnd = mulberry32(this.seed + 31);
    const out = [], tmp = {};
    this.raidShips = [];
    // a carrier right under the path in each skim section: skim its deck, shoot the cargo spread across it
    for (const sec of this.sections) {
      if (sec.kind !== 'skim') continue;
      const sA = sec.s0 + 25, sB = sec.s1 - 15, h0 = 6.5, sM = (sA + sB) / 2;
      const yA = this.pathYAt(sA) - h0, yB = this.pathYAt(sB) - h0;
      this.at(sM, 0, tmp);
      const st = { kind: 'ship', skim: true, x: tmp.x, z: tmp.z, hx: 42, hl: (sB - sA) / 2 + 22, yaw: -this.hdgAt(sM), ty0: (yA + yB) / 2, kz: (yA - yB) / (sB - sA), s: sM, targets: [] };
      for (let k = 0; k < 4; k++) {      // a skim deck is a run of cargo to scrape past or shoot: spaced out, one at a time
        const sk = sA + 24 + k * (sB - sA - 48) / 3, lat = [-11, 8, -5, 12][k];
        this.at(sk, lat, tmp);
        st.targets.push({ x: tmp.x, z: tmp.z, y: lerp(yA, yB, (sk - sA) / (sB - sA)) + 1.4, s: sk, hp: 30 });
      }
      out.push(st);
    }
    // the fleet to raid: gunships staggered across the lane, decks a little under the path. Each has a reactor core (big, in
    // the middle) plus smaller targets spread across the deck -- where you sit in the lane decides which you can line up.
    for (const sec of this.sections) {
      if (sec.kind !== 'raid') continue;
      const n = Math.min(2, sec.ships || 1), lats = n === 1 ? [-7] : [-15, 14];
      for (let k = 0; k < n; k++) {
        const sk = n === 1 ? sec.s0 + sec.len * 0.55 : sec.s0 + 70 + k * (sec.len - 130) / (n - 1), hl = 30 + rnd() * 9, hx = 10 + rnd() * 3.5;
        const lt = lats[k] * (0.85 + rnd() * 0.3), top = OPT.lr ? this.pathYAt(sk) + this.tubeY(lt) + 0.6 - 9.8 : this.pathYAt(sk) - (13 + rnd() * 3);
        this.at(sk, lt, tmp);
        const yaw = -this.hdgAt(sk), c = Math.cos(yaw), sn = Math.sin(yaw);
        const st = { kind: 'ship', raid: true, x: tmp.x, z: tmp.z, hx, hl, ty0: top, kz: 0, yaw, s: sk, hp: 240, dead: false, seed: Math.floor(rnd() * 1e6), targets: [] };
        for (const [fx, fz] of []) {   // no cargo targets any more: one target per ship, the core

          const lx = fx * hx * 2 * 0.8 + (rnd() - 0.5) * 2, lz = fz * hl * 2 * 0.8;
          st.targets.push({ x: st.x + lx * c + lz * sn, z: st.z - lx * sn + lz * c, y: top + 1.6, s: sk - lz, hp: 55 });
        }
        out.push(st); this.raidShips.push(st);
      }
    }
    // peaceful islands to the sides
    const gapOf = { dense: 80, sparse: 135, sparse2: 190, none: 1e9 };      // the old spacing is back; what stands in each slot is chosen in world.js (zeppelins and ships mostly, islands less)
    for (let s = -120; s < this.L + 160; s += 0) {
      const sec = this._secAt(clamp(s, 0, this.L));
      s += (gapOf[sec.scen] || 135) * (0.6 + rnd() * 0.8);
      if (sec.scen === 'none') continue;
      const side = rnd() > 0.5 ? 1 : -1, ext = 17 + rnd() * 30, sy = clamp(s, 0, this.L);
      const lat = side * (ext + 68 + rnd() * 110);
      this.at(s, lat, tmp);
      if (this._nearPath(tmp.x, tmp.z, ext)) continue;
      const ty = this.pathYAt(sy) + 10 + rnd() * 50;
      if (this.groundAt(tmp.x, tmp.z) > ty - ext * 1.7 - 4) continue;
      out.push({ kind: 'island', r: ext, x: tmp.x, z: tmp.z, ty0: ty, yaw: 0, kz: 0, seed: Math.floor(rnd() * 1e6) });
    }
    // a few huge ones far off, for scale and depth
    for (let i = 0; i < 6; i++) {
      const s = rnd() * (this.L + 200) - 80, sy = clamp(s, 0, this.L), side = i % 2 ? 1 : -1;
      const ext = 46 + rnd() * 50;
      this.at(s, side * (240 + rnd() * 260), tmp);
      if (this._nearPath(tmp.x, tmp.z, ext)) continue;
      const ty = this.pathYAt(sy) + 25 + rnd() * 70;
      if (this.groundAt(tmp.x, tmp.z) > ty - ext * 1.7 - 4) continue;
      out.push({ kind: 'island', r: ext, x: tmp.x, z: tmp.z, ty0: ty, yaw: 0, kz: 0, seed: Math.floor(rnd() * 1e6), far: true });
    }
    // big carriers far off to the sides, lying along the path: ships in the distance for scale and depth
    for (let s = 120; s < this.L + 100; s += 230 + rnd() * 200) {
      const side = (Math.floor(s / 380) % 2) ? 1 : -1, lat = side * (230 + rnd() * 260); this.at(s, lat, tmp);
      const ty = this.pathYAt(clamp(s, 0, this.L)) + (rnd() - 0.45) * 90, hx = 18 + rnd() * 8, hl = 70 + rnd() * 30;
      if (this.groundAt(tmp.x, tmp.z) > ty - 40) continue;
      out.push({ kind: 'fleet', hx, hl, x: tmp.x, z: tmp.z, ty0: ty, yaw: -this.hdgAt(clamp(s, 0, this.L)) + (rnd() - 0.5) * 0.4, kz: 0, seed: Math.floor(rnd() * 1e6), s });
    }
    // Foot Clan hover pods along both sides of the lane: small, round, a glowing eye, the claw symbol
    for (let s = -40; PODS && s < this.L + 100;) {
      s += 130 * (0.6 + rnd() * 0.9);
      const sec = this._secAt(clamp(s, 0, this.L)); if (sec.skate) continue;
      const side = rnd() > 0.5 ? 1 : -1, r = 6 + rnd() * 3, lat = side * (40 + rnd() * 75);
      this.at(s, lat, tmp); const ty = this.pathYAt(clamp(s, 0, this.L)) + (rnd() - 0.35) * 42;
      if (this.groundAt(tmp.x, tmp.z) > ty - r * 2 - 6) continue;
      out.push({ kind: 'pod', r, x: tmp.x, z: tmp.z, ty0: ty, yaw: 0, kz: 0, seed: Math.floor(rnd() * 1e6) });
    }
    // one giant Technodrome-style fortress far off to one side of each leg: a landmark to fly towards
    if (DOME) { const s = this.L * (0.38 + rnd() * 0.25), side = rnd() > 0.5 ? 1 : -1, r = 95 + rnd() * 20; this.at(s, side * (560 + rnd() * 120), tmp);
      out.push({ kind: 'dome', r, x: tmp.x, z: tmp.z, ty0: this.pathYAt(clamp(s, 0, this.L)) + 60 + rnd() * 40, yaw: 0, kz: 0, seed: Math.floor(rnd() * 1e6), s }); }
    // floating islands all around the closing plunge, so the dive reads as speed
    const pl = this.sections[this.sections.length - 1];
    if (pl.kind === 'plunge') {
      for (const [s, side] of [[pl.s0 + 40, -1], [pl.s0 + 110, 1]]) {
        const ext = 9 + rnd() * 9, lat = side * (LAT_MAX + 12 + ext + rnd() * 34);
        this.at(s, lat, tmp);
        const ty = this.pathYAt(s) + (rnd() - 0.65) * 34;
        out.push({ kind: 'island', keep: true, r: ext, x: tmp.x, z: tmp.z, ty0: ty, yaw: 0, kz: 0, seed: Math.floor(rnd() * 1e6) });
      }
    }
    if (OPT.env === 'city') out.length = 0, out.push(...this.raidShips);      // no islands, zeppelins or ships between the towers
    // thin the sky out: keep 30% of the scenery slots (islands, zeppelin / ship slots, distant carriers); raid / skim ships and the closing-plunge islands stay
    const KEEP = 0.3;
    this.structs = out.filter((st) => st.keep || !['island', 'pod', 'fleet'].includes(st.kind) || ((Math.imul(st.seed || 1, 2654435761) >>> 0) % 1000) / 1000 < KEEP);
  }

  /** loop power-ups in each chase section, lined up on the path */
  _planChase() {
    this.orbs = [];
    if (!CHASE_FEATURE) return;          // dodging + loop power-ups are paused
    for (const sec of this.sections) {
      if (sec.kind !== 'chase') continue;
      for (const f of [0.3, 0.64]) this.orbs.push({ s: sec.s0 + sec.len * f, lat: f < 0.5 ? 11 : -11, got: false });
    }
  }

  /** The highest deck / island top at or below y (+1.5 slack) under (x, z): out.top = -Infinity when there is none. */
  surface(x, y, z, out) {
    let best = -Infinity, edge = false;
    for (const st of this.structs) {
      if (st.dead) continue;
      const dx = x - st.x, dz = z - st.z;
      let top, ed;
      if (st.kind === 'ship') {
        if (Math.abs(dx) > st.hx + st.hl || Math.abs(dz) > st.hx + st.hl) continue;
        const c = Math.cos(st.yaw), s = Math.sin(st.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (Math.abs(lx) > st.hx || Math.abs(lz) > st.hl) continue;
        top = st.ty0 + st.kz * lz; ed = st.hx - Math.abs(lx) < 4 || st.hl - Math.abs(lz) < 6;
      } else {
        const d2 = dx * dx + dz * dz, r = st.r * 0.9;
        if (d2 > r * r) continue;
        top = st.ty0; ed = r - Math.sqrt(d2) < 4;
      }
      if (top <= y + 1.5 && top > best) { best = top; edge = ed; }
    }
    out.top = best; out.edge = edge;
    return out;
  }
}
