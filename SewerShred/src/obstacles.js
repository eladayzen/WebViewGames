// What's in the pipe: crates (some dropping from the ceiling), chord pipes,
// spinning fan bars, valve hatches — and pizza and shell-shields to grab.
//
// Everything is placed in tube coordinates (s, θ) and collides in tube
// coordinates. Patterns are authored as small functions so difficulty is a
// question of which patterns are in the deck and how tightly they're dealt.
import * as THREE from 'three';
import { R, frameAt, pointAt, wallQuat, wallDir, slimeAngle, angleDiff, makeGlowTexture, forkNear, FORK_QUIET, worldAt, OPEN_TOP } from './track.js';

// Foot Soldier kick trigger — enemies ONLY. Was ds<1.5 ahead, 1.05 m sideways.
const _camL = new THREE.Vector3();
export const DISSOLVE_AT = 0.12, DISSOLVE_LEN = 0.55;
const FOOT_SCALE = 2.6;
const LANE_MIN = 0.75, LANE_PAD = 0.12, LANE_WINDOW = 6;   // bounded modes: one clear lane ≥ 0.75 rad (~2.7 m) within ±6 m
const FOOT_REACH_AHEAD = 4.0, FOOT_REACH_SIDE = 1.4;

const TAU = Math.PI * 2;
const BODY = 1.7 * 1.3;      // rider height (30% bigger) for chord-pipe clearance
const CRATE = 1.5;
const POLE_R = 0.42;
const SAW_R = 1.45;
// ── street set (OPEN TOP, Elad 2026-11-22: "more types of obstacles, credit-cheap") ──
const CONE_R = 0.7;                  // cone base radius, m (big cartoon cones: they must read at 40 m)
const BARRIER_HALF = 0.26;           // rad each sawhorse barricade blocks (~3 m)
const KICK_HALF = 0.2, KICK_L = 2.6, KICK_H = 0.9;
export const KICK_POP = 13;   // kicker: half-width rad, length, height, hop speed
const RAIL_L = 14, RAIL_HALF = 0.14; // grind rail: length m, catch half-width rad
const TIRE_R = 1.05, TIRE_V = 7;     // rolling tire: radius m, m/s up the pipe at you
// street props (Kolbo sheet, tex/street_props.png 1024×479): x, y, w, h px, height m
const PROPS = [[0, 115, 247, 364, 2.3], [252, 98, 236, 381, 2.2], [492, 0, 259, 479, 2.9], [755, 83, 264, 396, 2.4]];
const PROP_W = 1024, PROP_H = 479;

const POWER_GAP = 150;   // metres between any two ability pickups
const HAZARDS = new Set(['crate', 'saw', 'pipe', 'fan', 'valve', 'pole', 'cone', 'barrier', 'tire', 'prop']);

export class Obstacles {
  constructor(scene, tex) {
    this.scene = scene;
    this.list = [];
    this.f = frameAt(0);
    this.pools = {};

    tex.crate.colorSpace = THREE.SRGBColorSpace;
    tex.pipe.colorSpace = THREE.SRGBColorSpace;
    tex.pipe.wrapS = tex.pipe.wrapT = THREE.RepeatWrapping;
    this.glowTex = makeGlowTexture();
    this.shieldIcon = tex.shieldIcon; this.saiIcon = tex.saiIcon; this.gliderIcon = tex.gliderIcon; this.sawsIcon = tex.sawsIcon; this.heartIcon = tex.heartIcon;
    for (const t of [tex.shieldIcon, tex.saiIcon, tex.gliderIcon, tex.sawsIcon, tex.heartIcon]) if (t) t.colorSpace = THREE.SRGBColorSpace;
    this.footGeo = tex.footGeo;
    this.footMat = makeFootMaterial();
    this.footOutlineMat = makeOutlineMaterial(0xff3fd0, 0.028);
    tex.valve.colorSpace = THREE.SRGBColorSpace;
    this.valveGeo = new THREE.CylinderGeometry(1.1, 1.18, 0.4, 32);
    this.valveTopMat = new THREE.MeshLambertMaterial({ map: tex.valve, emissive: 0xffffff, emissiveMap: tex.valve, emissiveIntensity: 0.25 });
    this.valveSideMat = new THREE.MeshLambertMaterial({ color: 0x3d464c, emissive: 0x0a0c0d });
    this.inkMat = new THREE.MeshBasicMaterial({ color: 0x14181a, side: THREE.BackSide });
    // PNG Foot Soldiers (Kolbo, cel art, two takes picked per soldier): a wall-upright card
    // that turns about the wall normal to face the camera (Elad 2026-11-16: "start with some pngs")
    this.footSpriteMats = [tex.footA, tex.footB].map((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      // self-lit (Elad 2026-11-16): skip the scene's exposure-0.85 tone mapping, lift a touch above the art
      // brighter still and out of the fog (Elad 2026-11-24: "real enemies should be brighter — hard to see")
      return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(2.1, 2.0, 2.15), toneMapped: false, fog: false, alphaTest: 0.5, side: THREE.DoubleSide, visible: false });
    });
    this.footSpriteGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    // DOJO dummies (Elad 2026-11-22): flat cardboard Foot Soldier cut-outs (Kolbo, one sheet of
    // three). They ARE Foot Soldiers to the game — kicked, starred, counted the same — only
    // the card changes, and the glow, ring and 3D body are hidden.
    this.dummyMats = (tex.dummies || []).map((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.25, 1.25, 1.25), toneMapped: false, alphaTest: 0.5, side: THREE.DoubleSide });
    });
    this.footRingMat = new THREE.MeshBasicMaterial({ color: 0xff4ad2, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.footAuraMat = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xb03cff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 });
    const pipeTex = tex.pipe.clone();
    pipeTex.wrapS = pipeTex.wrapT = THREE.RepeatWrapping;
    pipeTex.repeat.set(2, 6);
    pipeTex.needsUpdate = true;
    this.poleMat = new THREE.MeshLambertMaterial({ map: pipeTex, color: 0x4f5e57, emissive: 0x050807 });
    this.poleGeo = new THREE.CylinderGeometry(POLE_R, POLE_R, R * 2 - 0.4, 16, 1, true);
    this.flangeMat = new THREE.MeshLambertMaterial({ map: tex.pipe, color: 0x3e4843, emissive: 0x050605 });
    this.flangeGeo = new THREE.CylinderGeometry(POLE_R * 2.4, POLE_R * 2.6, 0.3, 18);
    this.collarGeo = new THREE.CylinderGeometry(POLE_R * 1.3, POLE_R * 1.3, 0.35, 16);
    this.boltGeo = new THREE.SphereGeometry(0.08, 6, 4);
    this.boltMat = new THREE.MeshLambertMaterial({ color: 0xa8b2ae, emissive: 0x141614 });
    this.lampGeo = new THREE.SphereGeometry(0.17, 10, 8);
    this.lampMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    this.sawGeo = makeSawGeometry(SAW_R, 22);
    // dark steel body; the teeth get a hot red edge from the rim shader below
    this.sawMat = makeSawMaterial();
    this.slotMat = new THREE.MeshBasicMaterial({ map: makeStripeTexture('#ffc21e', '#141414', 4) });
    this.capMat = new THREE.MeshBasicMaterial({ color: 0xff3b2a });
    this.capGlow = new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 });

    this.mk = {
      crate: () => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(CRATE, CRATE, CRATE), new THREE.MeshLambertMaterial({ map: tex.crate, emissive: 0x150d05 }));
        return m;
      },
      pipe: () => {
        const g = new THREE.Group();
        const pipeTex = tex.pipe.clone(); pipeTex.repeat.set(1, 4); pipeTex.needsUpdate = true;
        const mat = new THREE.MeshLambertMaterial({ map: pipeTex, color: 0xb5c4b0, emissive: 0x101410 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1, 14, 1, true), mat);
        g.add(body);
        const flMat = new THREE.MeshLambertMaterial({ color: 0x8a9298, emissive: 0x121416 });
        const fl = new THREE.CylinderGeometry(0.7, 0.7, 0.2, 14);
        const a = new THREE.Mesh(fl, flMat), b = new THREE.Mesh(fl, flMat);
        g.add(a, b);
        // a warning band so the pipe silhouette pops against the wall
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.5, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb21e }));
        g.add(band);
        g.userData = { body, a, b, band };
        return g;
      },
      saw: () => {
        // A spinning buzzsaw half-sunk in the wall, facing the rider: steel
        // teeth, a red warning hub, a hazard-striped slot and a pulsing red
        // glow. Nothing about it says "ride into me".
        const g = new THREE.Group();
        const blade = new THREE.Group();
        blade.add(new THREE.Mesh(this.sawGeo, this.sawMat));
        const hub = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), this.capMat);
        hub.position.z = 0.05; blade.add(hub);
        const hub2 = hub.clone(); hub2.position.z = -0.05; hub2.rotation.y = Math.PI; blade.add(hub2);
        g.add(blade);
        const slot = new THREE.Mesh(new THREE.BoxGeometry(SAW_R * 2.5, 0.22, 0.5), this.slotMat);
        slot.position.y = 0.06;
        g.add(slot);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff2a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
        glow.scale.set(5.0, 5.0, 1);
        glow.position.set(0, 0.9, 0.3);
        g.add(glow);
        g.userData = { blade, glow };
        return g;
      },
      pole: () => {
        // A sewer pipe straight through the pipe's axis: blocks exactly its two
        // ends on the wall; pass on either side. Painted-steel pipe (the same
        // Kolbo art as the rest of the props, lit like the world), heavy bolted
        // iron flanges where it's mounted, and a caged amber warning lamp at
        // each mount so the blocked spots read from far away.
        const g = new THREE.Group();
        const bars = [];
        for (let i = 0; i < 2; i++) {
          const bar = new THREE.Group();
          bar.add(new THREE.Mesh(this.poleGeo, this.poleMat));
          for (const sgn of [-1, 1]) {
            const mount = new THREE.Group();
            mount.position.y = sgn * (R - 0.25);
            if (sgn < 0) mount.rotation.z = Math.PI;
            const flange = new THREE.Mesh(this.flangeGeo, this.flangeMat);
            mount.add(flange);
            const collar = new THREE.Mesh(this.collarGeo, this.flangeMat);
            collar.position.y = -0.55;
            mount.add(collar);
            for (let k = 0; k < 8; k++) {
              const b = new THREE.Mesh(this.boltGeo, this.boltMat);
              const a = (k / 8) * Math.PI * 2;
              b.position.set(Math.cos(a) * POLE_R * 2.05, -0.12, Math.sin(a) * POLE_R * 2.05);
              mount.add(b);
            }
            const lamp = new THREE.Mesh(this.lampGeo, this.lampMat);
            lamp.position.set(0, -0.95, POLE_R + 0.18);
            mount.add(lamp);
            const glow = new THREE.Sprite(this.capGlow);
            glow.scale.set(1.7, 1.7, 1);
            glow.position.copy(lamp.position);
            mount.add(glow);
            bar.add(mount);
          }
          g.add(bar);
          bars.push(bar);
        }
        g.userData.bars = bars;
        return g;
      },
      fan: () => {
        const g = new THREE.Group();
        const mat = new THREE.MeshLambertMaterial({ color: 0x9aa3a0, emissive: 0x141a18 });
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.5, 16), new THREE.MeshLambertMaterial({ color: 0xc0392b, emissive: 0x300a06 }));
        hub.rotation.x = Math.PI / 2;
        g.add(hub);
        const blades = new THREE.Group();
        for (let i = 0; i < 2; i++) {
          const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, R * 2 - 0.2, 0.35), mat);
          bl.rotation.z = i * Math.PI / 2;
          blades.add(bl);
          // hazard tips
          for (const sgn of [-1, 1]) {
            const tip = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.1, 0.4), new THREE.MeshBasicMaterial({ color: 0xffb21e }));
            tip.position.set(0, sgn * (R - 0.8), 0);
            bl.add(tip);
          }
        }
        g.add(blades);
        g.userData.blades = blades;
        return g;
      },
      valve: () => {
        // look test (ref '55'): an illustrated valve hatch (Kolbo, tex/valve.png)
        // on a squat iron drum, with a black ink outline like the cartoon art
        const g = new THREE.Group();
        const side = this.valveSideMat, top = this.valveTopMat;
        const drum = new THREE.Mesh(this.valveGeo, [side, top, side]);
        drum.position.y = 0.2;
        const ink = new THREE.Mesh(this.valveGeo, this.inkMat);
        ink.position.y = 0.2; ink.scale.set(1.07, 1.25, 1.07);
        g.add(ink, drum);
        g.userData.spin = [];
        return g;
      },
      pizza: () => {
        const g = new THREE.Group();
        const wedge = new THREE.Group();
        const cheese = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 10, 1, false, -0.45, 0.9), new THREE.MeshBasicMaterial({ color: 0xffcf3a }));
        const crust = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.16, 10, 1, true, -0.45, 0.9), new THREE.MeshBasicMaterial({ color: 0xc8742a, side: THREE.DoubleSide }));
        wedge.add(cheese, crust);
        const pepMat = new THREE.MeshBasicMaterial({ color: 0xc62f1f });
        for (const [x, z] of [[0.1, 0.32], [-0.08, 0.45], [0.05, 0.18]]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 8), pepMat);
          p.position.set(x, 0.06, z);
          wedge.add(p);
        }
        wedge.children.forEach((c) => (c.position.z -= 0.3));
        wedge.rotation.x = Math.PI / 2.4;
        g.add(wedge);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffa630, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.75 }));
        glow.scale.set(2.1, 2.1, 1);
        g.add(glow);
        g.userData.pglow = glow;
        g.userData.wedge = wedge;
        return g;
      },
      foot: () => {
        // Foot Soldier, built to READ against a dark rusty pipe:
        //  - toon body with a strong key band and a hot magenta rim
        //  - a glowing magenta outline shell (inverted hull)
        //  - a burning red visor
        //  - a soft aura card behind him and a bright target ring underfoot
        const g = new THREE.Group();
        const body = new THREE.Group();
        const mesh = new THREE.Mesh(this.footGeo, this.footMat);
        const outline = new THREE.Mesh(this.footGeo, this.footOutlineMat);
        body.add(outline, mesh);
        const k = Math.random() < 0.5 ? 0 : 1, img = this.footSpriteMats[k].map.image;
        const card = new THREE.Mesh(this.footSpriteGeo, this.footSpriteMats[k]);
        card.scale.set(1.08 * img.width / img.height, 1.08, 1);   // body units (x2.6 = ~2.8 m tall)
        body.add(card);
        body.scale.setScalar(FOOT_SCALE);   // 30% bigger
        g.add(body);
        const aura = new THREE.Sprite(this.footAuraMat);
        aura.scale.set(3.6, 4.4, 1);
        aura.position.y = 1.35;
        aura.renderOrder = -1;
        g.add(aura);
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1.0, 28), this.footRingMat);
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
        g.add(ring);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: 0xff4ad2, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
        disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04;
        g.add(disc);
        g.userData = { body, ring, aura, card, disc, cardMat: card.material, cardScale: card.scale.clone() };
        return g;
      },
      // Shell shield (Elad 2026-11-18: "not understood what it is and that it's a good
      // pickup"): read as a classic power-up — a floating, bobbing shield badge
      // (Kolbo, tex/shield_icon.png) in a cyan bubble, with an orbiting ring, a halo
      // and a light beam down to the floor so it's spotted from far away.
      shield: () => this._powerUp(this.shieldIcon, 0x5fd8ff, 0x7fe0ff, 0x9fe8ff, 0xdff8ff),
      sai: () => this._powerUp(this.saiIcon, 0xff8a3a, 0xffa060, 0xffb27a, 0xfff0d8),
      // Donnie's gear (gear.js): the glider and the saw arms
      glider: () => this._powerUp(this.gliderIcon, 0xb07aff, 0xc59aff, 0xd2b2ff, 0xf2e8ff),
      saws: () => this._powerUp(this.sawsIcon, 0xffb02e, 0xffc35a, 0xffd27a, 0xfff2d0),
      // HEALTH (Elad 2026-11-24): +1 life, dealt only while you're missing one
      heart: () => this._powerUp(this.heartIcon, 0xff4a5a, 0xff7080, 0xff9aa6, 0xffe0e4),
    };
    this._initStreet(tex);
  }

  // The street set: simple shapes + ink hulls (0 credits), and one Kolbo sheet of props.
  _initStreet(tex) {
    // unlit flat colour + ink hull: the lighting greyed the orange to pink (look test 2026-11-22)
    const lam = (c) => new THREE.MeshBasicMaterial({ color: c });
    const ink = this.inkMat;
    const inked = (g, geo, mat, k = 1.08) => { const m = new THREE.Mesh(geo, mat); const o = new THREE.Mesh(geo, ink); o.scale.setScalar(k); g.add(m, o); return m; };
    const orange = lam(0xff5e0e), white = lam(0xffffff), steel = lam(0xffc21e), wood = lam(0xc98a45);
    const rubber = new THREE.MeshLambertMaterial({ color: 0x2a2c30, emissive: 0x0c0c0e });
    const hazard = new THREE.MeshBasicMaterial({ map: makeStripeTexture('#ff6a10', '#17181b', 3) });
    hazard.map.rotation = Math.PI / 4;
    const coneGeo = new THREE.ConeGeometry(CONE_R * 0.8, 1.8, 16).translate(0, 0.96, 0);
    const coneBand = new THREE.CylinderGeometry(CONE_R * 0.42, CONE_R * 0.55, 0.32, 16).translate(0, 0.95, 0);
    const coneFoot = new THREE.BoxGeometry(CONE_R * 2, 0.08, CONE_R * 2).translate(0, 0.04, 0);
    const bw = 2 * R * Math.sin(BARRIER_HALF);
    const board = new THREE.BoxGeometry(bw, 0.45, 0.12);
    const leg = new THREE.BoxGeometry(0.08, 1.3, 0.08);
    // kicker: a side profile extruded across; rises downstream (local -Z)
    const prof = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(KICK_L, 0), new THREE.Vector2(KICK_L, KICK_H), new THREE.Vector2(KICK_L * 0.55, KICK_H * 0.38)]);
    const kw = 2 * R * Math.sin(KICK_HALF);
    const kickGeo = new THREE.ExtrudeGeometry(prof, { depth: kw, bevelEnabled: false, curveSegments: 6 }).rotateY(Math.PI / 2).translate(-kw / 2, 0, KICK_L / 2);
    const lipGeo = new THREE.BoxGeometry(kw, 0.08, 0.3).translate(0, KICK_H, -KICK_L / 2 + 0.15);
    const railGeo = new THREE.CylinderGeometry(0.13, 0.13, RAIL_L, 10).rotateX(Math.PI / 2).translate(0, 0.7, 0);
    const postGeo = new THREE.BoxGeometry(0.14, 0.7, 0.14).translate(0, 0.35, 0);
    const tireGeo = new THREE.TorusGeometry(TIRE_R - 0.3, 0.32, 12, 24).rotateY(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(TIRE_R - 0.45, TIRE_R - 0.45, 0.26, 14).rotateZ(Math.PI / 2);
    tex.props.colorSpace = THREE.SRGBColorSpace;
    const propMat = new THREE.MeshBasicMaterial({ map: tex.props, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(1.2, 1.2, 1.2), toneMapped: false });
    this.propGeos = PROPS.map(([x, y, w, h, m]) => {
      const g = new THREE.PlaneGeometry((w / h) * m, m).translate(0, m / 2, 0);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / PROP_W, 1 - (y + (1 - uv.getY(i)) * h) / PROP_H);
      return g;
    });
    Object.assign(this.mk, {
      cone: () => { const g = new THREE.Group(); inked(g, coneGeo, orange); inked(g, coneBand, white, 1.06); inked(g, coneFoot, orange, 1.1); return g; },
      barrier: () => {
        // a sawhorse: two striped boards on splayed legs
        const g = new THREE.Group();
        for (const y of [1.15, 0.62]) { const b = inked(g, board, hazard, 1.04); b.position.y = y; g.children[g.children.length - 1].position.y = y; }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const l = new THREE.Group(); inked(l, leg, white, 1.15);
          l.position.set(sx * (bw / 2 - 0.15), 0.62, sz * 0.25); l.rotation.x = sz * 0.3; g.add(l);
        }
        return g;
      },
      kicker: () => { const g = new THREE.Group(); inked(g, kickGeo, wood, 1.03); inked(g, lipGeo, hazard, 1.05); return g; },
      rail: () => {
        const g = new THREE.Group(); inked(g, railGeo, steel, 1.4);
        for (let z = -RAIL_L / 2 + 0.5; z <= RAIL_L / 2 - 0.4; z += 2.75) { const p = new THREE.Group(); inked(p, postGeo, steel, 1.2); p.position.z = z; g.add(p); }
        return g;
      },
      tire: () => { const g = new THREE.Group(), w = new THREE.Group(); inked(w, tireGeo, rubber, 1.06); inked(w, hubGeo, steel, 1.05); w.position.y = TIRE_R; g.add(w); g.userData.wheel = w; return g; },
      prop: () => { const g = new THREE.Group(); const card = new THREE.Mesh(this.propGeos[0], propMat); g.add(card); g.userData.card = card; return g; },
    });
  }

  // a power-up: floating badge (Kolbo icon) in a bubble, orbit ring, halo, and a
  // light beam to the floor so it's spotted far down the pipe
  _powerUp(iconTex, beamC, haloC, bubbleC, ringC) {
    const g = new THREE.Group();
    const add = (c) => ({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 3.2, 16, 1, true), new THREE.MeshBasicMaterial({ ...add(beamC), opacity: 0.16, side: THREE.DoubleSide }));
    beam.position.y = 0.6;
    const bob = new THREE.Group();
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, ...add(haloC), opacity: 0.85 }));
    halo.scale.set(3.4, 3.4, 1);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 14), new THREE.MeshBasicMaterial({ ...add(bubbleC), opacity: 0.14 }));
    const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex, transparent: true, depthWrite: false, fog: false }));
    icon.scale.set(1.45, 1.45, 1);
    const spin = new THREE.Group();
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 6, 40), new THREE.MeshBasicMaterial({ color: ringC, transparent: true }));
    orbit.rotation.x = Math.PI / 2.6;
    spin.add(orbit);
    bob.add(halo, bubble, spin, icon);
    bob.scale.setScalar(1.35);
    g.add(beam, bob);
    g.userData.wedge = spin;
    g.userData.bob = bob;
    return g;
  }

  _get(type) {
    const pool = (this.pools[type] ||= []);
    const m = pool.pop() || this.mk[type]();
    m.visible = true;
    this.scene.add(m);
    return m;
  }

  _free(o) {
    o.mesh.visible = false;
    this.scene.remove(o.mesh);
    this.pools[o.type].push(o.mesh);
  }

  reset() {
    for (const o of this.list) this._free(o);
    this.list.length = 0;
    this.nextS = 70;
    this.lastShieldS = 0;
    this.lastSaiS = 0;
    this.lastGearS = 0;
    this.lastPowerS = -1e9;
    this.lastHeartS = -1e9;
    this.patternCount = 0;
  }

  add(type, s, theta, extra = {}) {
    // GET HOME (level 1, Elad 2026-11-23): no enemies AT ALL — this catches the ones
    // that come bundled inside other patterns (the Foot waiting beside a pole)
    if (type === 'foot' && !extra.dummy && this.deckMode === 'nofoes') return null;
    const o = { type, s, theta, hit: false, done: false, near: false, mesh: this._get(type), ...extra };
    // pooled pickups come back from their collect fade: full size, full opacity
    if (o.mesh.userData.wedge) {
      o.mesh.scale.setScalar(1);
      o.mesh.traverse((c) => { const u = c.material?.userData; if (u && u.op0 !== undefined) { c.material.opacity = u.op0; c.material.transparent = u.tr0; } });
    }
    if (type === 'foot') {
      o.mesh.children.forEach((c) => (c.visible = true)); o.mesh.userData.body.scale.setScalar(FOOT_SCALE);  // pooled: undo the launch hiding + dissolve
      const u = o.mesh.userData, dm = o.dummy && this.dummyMats.length;
      for (const c of u.body.children) if (c !== u.card) c.visible = !dm;
      u.aura.visible = u.ring.visible = u.disc.visible = !dm;
      if (dm) {
        const m = this.dummyMats[(o.kind ?? Math.floor(Math.random() * this.dummyMats.length)) % this.dummyMats.length], img = m.map.image;
        u.card.material = m; u.card.scale.set(1.08 * img.width / img.height, 1.08, 1);
      } else { u.card.material = u.cardMat; u.card.scale.copy(u.cardScale); }
    }
    this._placeStatic(o);
    this.list.push(o);
    return o;
  }

  _placeStatic(o) {
    const f = frameAt(o.s, this.f);
    const m = o.mesh;
    if (o.type === 'pipe') {
      // chord across the pipe at distance d from the axis, normal direction β
      const dir = wallDir(f, o.theta, new THREE.Vector3());
      const along = wallDir(f, o.theta + Math.PI / 2, new THREE.Vector3());
      const half = Math.sqrt(R * R - o.d * o.d);
      m.position.copy(f.C).addScaledVector(dir, o.d);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
      const u = m.userData;
      u.body.scale.y = half * 2;
      u.a.position.y = half - 0.25; u.b.position.y = -half + 0.25;
      u.band.position.y = 0;
      o.arc = Math.acos(Math.min(0.999, o.d / (R - BODY)));
    } else if (o.type === 'fan' || o.type === 'pole') {
      m.position.copy(f.C);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), f.T, f.U));
      if (o.type === 'pole') {
        // bar local +Y meets the wall at θ = angle + π (see fan derivation),
        // so rotate by beta − π to put an end exactly at θ = beta
        const [b0, b1] = m.userData.bars;
        b0.rotation.z = o.beta - Math.PI;
        b1.visible = o.n === 2;
        b1.rotation.z = o.beta - Math.PI + Math.PI / 2;
      }
    } else if (o.type === 'rail' || o.type === 'kicker' || o.type === 'barrier' || o.type === 'cone' || o.type === 'tire' || o.type === 'prop') {
      pointAt(o.s, o.theta, R - 0.02, m.position, f);
      wallQuat(f, o.theta, m.quaternion);
      if (o.type === 'prop') m.userData.card.geometry = this.propGeos[o.kind];
      if (o.type === 'cone') m.rotateY(o.yaw || 0);
    } else {
      const lift = o.type === 'crate' ? CRATE / 2 + (o.stack || 0) * CRATE : o.type === 'valve' || o.type === 'foot' || o.type === 'saw' ? 0 : 1.0 + (o.air || 0);
      pointAt(o.s, o.theta, R - lift, m.position, f);
      wallQuat(f, o.theta, m.quaternion);
      // the model's face is local +Z and wallQuat already points +Z back down the pipe at the
      // rider; the old extra π turned them away (hidden by the pink glow) — fixed 2026-11-16
      if (o.type === 'foot') m.rotateY(o.yaw || 0);
      if (o.type === 'crate') {
        m.rotateY(o.yaw || 0);
        if (o.drop) { o.home = m.position.clone(); o.homeQ = m.quaternion.clone(); }
      }
    }
  }

  /** Deal patterns ahead of the player. */
  spawn(playerS, diff, playerTheta) {
    while (this.nextS < playerS + 210) {
      // Y-junction: nothing in the split itself, and nothing past one the rider hasn't picked yet
      const fk = forkNear(this.nextS, 30, FORK_QUIET);
      // GET HOME: a forced climb / drop is no reason to go quiet — string pizza up it
      if (fk && fk.side && this.deckMode === 'nofoes' && (fk.kind === 'rise' || fk.kind === 'drop')) {
        this._p_pizzaWave(this.nextS, 0, slimeAngle(this.nextS));
        this.nextS += 22; continue;
      }
      if (fk) { if (!fk.side) break; this.nextS = fk.s + FORK_QUIET; continue; }
      const s = this.nextS;
      const gap = (THREE.MathUtils.lerp(34, 19, diff) + Math.random() * 8) * (this.deckMode === 'nofoes' ? 0.7 : 1);
      this._pattern(s, diff, playerTheta);
      this.nextS += gap;
      this.patternCount++;
    }
  }

  _pattern(s, diff, pTheta) {
    const sl = slimeAngle(s);
    const r = Math.random();
    // level loop (levels.js): the level's NEW power is its first pickup
    if (this.firstPickup && s > 85) {
      this.add(this.firstPickup, s, sl);
      if (this.firstPickup === 'shield') this.lastShieldS = s; else if (this.firstPickup === 'sai') this.lastSaiS = s; else this.lastGearS = s;
      this.firstPickup = null;
      return;
    }
    // PRACTICE: pizza only — nothing to hit, it teaches the lean
    if (this.deckMode === 'practice') { this[r < 0.55 ? '_p_pizzaLine' : '_p_pizzaArc'](s, diff, sl); return; }
    // TRAINING 1: no enemies — pizza to steer for, the odd saw / crate to steer round
    if (this.deckMode === 'training') { const first = this.list.length; this[r < 0.45 ? '_p_pizzaLine' : r < 0.8 ? '_p_pizzaArc' : '_p_crates'](s, 0, sl); if (this.reach) this._fitReach(first, s); return; }
    // TRAINING 2, the dojo: cardboard dummies to knock down, stars often, pizza between
    // (only cardboard and pizza here — Elad 2026-11-23: the stars come in the city)
    if (this.deckMode === 'dojo') {
      const first = this.list.length;
      this[r < 0.5 ? '_p_dummy' : r < 0.78 ? '_p_dummyLine' : '_p_pizzaLine'](s, diff, sl);
      if (this.reach) this._fitReach(first, s);
      return;
    }
    // HEALTH: while a life is missing, a heart now and then (its own spacing — not an ability)
    if (this.needHealth && this.needHealth() && s - (this.lastHeartS ?? -1e9) > 240 && s > 120 && Math.random() < 0.45) {
      this.lastHeartS = s;
      this.add('heart', s, sl + (Math.random() - 0.5) * 1.0);
      return;
    }
    // SAI STORM: roughly every 520 m from 180 m on (the first one early, so it's met)
    // the level's powers — and only one ability at a time (Elad 2026-11-23): none dealt
    // while one is running, and never two within POWER_GAP of each other
    const free = !(this.busy && this.busy()) && s - (this.lastPowerS || -1e9) > POWER_GAP;
    const can = (k) => free && (!this.allowPick || this.allowPick.includes(k));
    if (can('sai') && s - this.lastSaiS > 520 && s > 180 && s - this.lastShieldS > 60 && Math.random() < 0.55) {
      this.lastPowerS = s; this.lastSaiS = s;
      this.add('sai', s, sl + (Math.random() - 0.5) * 1.2);
      return;
    }
    // Donnie's gear: a glider or saws roughly every gearGap m (?gear=1 test: often), taking turns
    if ((can('glider') || can('saws')) && this.gearGap && s - this.lastGearS > this.gearGap && s > 120) {
      this.lastPowerS = s; this.lastGearS = s;
      const both = can('glider') && can('saws');
      const k = both ? ((this.gearN = (this.gearN || 0) + 1) % 2 ? 'glider' : 'saws') : can('glider') ? 'glider' : 'saws';
      this.add(k, s, sl + (Math.random() - 0.5) * 0.8);
      return;
    }
    // shields: roughly every 450 m, never in the first 300
    if (can('shield') && s - this.lastShieldS > 450 && s > 300 && Math.random() < 0.5) {
      this.lastPowerS = s; this.lastShieldS = s;
      this.add('shield', s, sl + (Math.random() - 0.5) * 1.2);
      return;
    }
    // the subway is its own game (Elad): no sewer obstacles, only pizza to chase
    // between the trains (trains.js)
    const open = OPEN_TOP.value > 0;
    const street = open && this.deckMode !== 'alien';   // DIMENSION X is open too, but it's no street
    const deck = worldAt(s).trains ? [['pizzaRise', 1], ['pizzaLine', 0.4]] : [
      ['crates', 0.35],
      // GET HOME (level 1, Elad 2026-11-23: "add a lot of pizzas"): pizza ~3x as often
      ['pizzaLine', this.deckMode === 'nofoes' ? 0.3 : 0.8],
      ['pizzaWave', this.deckMode === 'nofoes' ? 2.4 : 0.3],
      ['pizzaArc', this.deckMode === 'nofoes' ? 1.6 : 0.45],
      // OPEN TOP (Elad 2026-11-22): bars through the axis reach into the sky
      // with no roof to end on — off there, the saw discs carry the load
      ['pole', open ? 0 : 1.65 + diff * 0.4],   // +0.35: took the valves' share (Elad 2026-11-16)
      ['poleX', open ? 0 : diff > 0.25 ? 0.5 + diff * 0.5 : 0],
      ['gate', diff > 0.3 ? 0.15 + diff * 0.2 : 0],
      ['dropper', open ? 0.6 + diff * 0.4 : 0.15 + diff * 0.2],
      ['slalom', open ? 0.5 : diff > 0.2 ? 0.2 : 0],
      ['fan', open ? 0 : diff > 0.35 ? 0.2 + diff * 0.5 : 0],

      ['valves', 0],   // off for now (Elad 2026-11-16: "just don't use it, more poles instead")
      // GET HOME (level 1): the big obstacles and pizza, no Foot yet
      ['foot', this.deckMode === 'nofoes' ? 0 : 2.6 + diff * 0.6],
      ['footLine', this.deckMode !== 'nofoes' && diff > 0.05 ? 1.0 : 0],
      // the street set — OPEN TOP only
      ['cones', street ? 0.8 : 0],
      ['barricade', street ? 0.55 + diff * 0.3 : 0],
      ['kicker', open ? (this.deckMode === 'city' ? 1.5 : 0.55) : 0],   // the CITY level's goal is air pizza
      ['rail', 0],   // grind rail off for now (Elad 2026-11-22) — code kept; was open ? 0.6 : 0
      ['tires', street && diff > 0.1 ? 0.45 + diff * 0.3 : 0],
      ['props', street ? 0.8 : 0],
    ];
    const tot = deck.reduce((a, d) => a + d[1], 0);
    let pick = r * tot, name = 'crates';
    for (const [n, w] of deck) { pick -= w; if (pick <= 0) { name = n; break; } }
    const first = this.list.length;
    this[`_p_${name}`](s, diff, sl);
    if (this.reach) this._fitReach(first, s);
  }

  // ── bounded modes (220 / 180): the rider only reaches slimeAngle ± reach ──
  // Elad 2026-11-16: "sometimes the whole half pipe is full of obstacles".
  // After a pattern is dealt: drop what lands outside the reachable arc (it
  // only clutters the view), then guarantee one clear lane inside the arc
  // across everything near that spot — re-rolling a pole/pipe's angle, or
  // pulling the new saws/crates nearest the middle, until a lane opens.
  _blocked(o, rel, sl) {
    // half-width (rad) of the wall o blocks around angle rel (relative to sl), or 0
    const near = (th, w) => Math.abs(angleDiff(sl + rel, th)) < w;
    switch (o.type) {
      case 'saw': return near(o.theta, (SAW_R + 0.4) / R + LANE_PAD);
      case 'crate': return near(o.theta, (CRATE / 2 + 0.4) / R + LANE_PAD);
      case 'valve': return near(o.theta, 1.25 / R + LANE_PAD);
      case 'cone': return near(o.theta, (CONE_R + 0.4) / R + LANE_PAD);
      case 'prop': return near(o.theta, 1.15 / R + LANE_PAD);
      case 'barrier': return near(o.theta, BARRIER_HALF + 0.4 / R + LANE_PAD);
      case 'pipe': return near(o.theta, o.arc + LANE_PAD);
      case 'pole': {
        const ends = o.n === 2 ? 4 : 2;
        for (let k = 0; k < ends; k++) if (near(o.beta + k * Math.PI / (o.n === 2 ? 2 : 1), (POLE_R + 0.45) / R + LANE_PAD)) return true;
        return false;
      }
      default: return false;
    }
  }

  _laneOK(s) {
    const sl = slimeAngle(s), reach = this.reach;
    const hz = this.list.filter((o) => !o.done && o.type !== 'fan' && this._isHazard(o) && Math.abs(o.s - s) < LANE_WINDOW);
    let run = 0, best = 0;
    for (let rel = -reach; rel <= reach + 1e-6; rel += 0.04) {
      if (hz.some((o) => this._blocked(o, rel, sl))) run = 0;
      else best = Math.max(best, (run += 0.04));
    }
    return best >= LANE_MIN;
  }

  _fitReach(first, s) {
    const fresh = this.list.slice(first);
    for (const o of fresh) {
      if (o.theta === undefined || o.type === 'pole' || o.type === 'pipe' || o.type === 'fan') continue;
      if (Math.abs(angleDiff(o.theta, slimeAngle(o.s))) > this.reach + 0.15) o.done = true;
    }
    for (let tries = 0; tries < 24 && !this._laneOK(s); tries++) {
      const live = fresh.filter((o) => !o.done && this._isHazard(o));
      const roll = live.find((o) => o.type === 'pole' || o.type === 'pipe');
      if (roll && tries < 12) {
        if (roll.type === 'pole') roll.beta = Math.random() * Math.PI * 2;
        else roll.theta = Math.random() * TAU;
        this._placeStatic(roll);
        continue;
      }
      const loose = live.filter((o) => o.type === 'saw' || o.type === 'crate' || o.type === 'valve' || o.type === 'cone' || o.type === 'prop');
      if (!loose.length) { for (const o of live) o.done = true; break; }   // give up: clear the pattern's hazards
      loose.sort((a, b) => Math.abs(angleDiff(a.theta, slimeAngle(a.s))) - Math.abs(angleDiff(b.theta, slimeAngle(b.s))));
      loose[0].done = true;
    }
    for (const o of fresh) if (o.done) o.mesh.visible = false;
  }

  _p_crates(s, diff, sl) {
    const n = 2 + Math.floor(Math.random() * (2 + diff * 3));
    const base = sl + (Math.random() - 0.5) * 1.5;
    for (let i = 0; i < n; i++) {
      const th = base + (Math.random() - 0.5) * 2.6;
      this.add('saw', s + (Math.random() - 0.5) * 6, th);
    }
    // a pizza between them as bait
    this.add('pizza', s, base);
  }

  _p_dropper(s, diff, sl) {
    const n = 1 + Math.floor(Math.random() * (1 + diff * 2));
    for (let i = 0; i < n; i++) {
      this.add('saw', s + i * 7, sl + (Math.random() - 0.5) * 1.2);
    }
  }

  _p_pizzaLine(s, diff, sl) {
    for (let i = 0; i < 7; i++) {
      const ss = s - 8 + i * 3.2;
      this.add('pizza', ss, slimeAngle(ss));
    }
  }

  // a weave that swings across the pipe — not a straight line down the middle (Elad 2026-11-24)
  _p_pizzaWave(s, diff, sl) {
    const c = (Math.random() - 0.5) * 0.8, amp = 0.55 + Math.random() * 0.45, ph = Math.random() * TAU, dir = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 11; i++) this.add('pizza', s - 12 + i * 2.8, c + dir * amp * Math.sin(ph + i * 0.5));
  }

  _p_pizzaArc(s, diff, sl) {
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 9; i++) {
      this.add('pizza', s - 10 + i * 2.6, side * (0.3 + i * 0.27));
    }
    // and a crate parked on the floor so the arc is the way round
    this.add('saw', s - 2, side * -0.25);
  }

  // subway: the arc up the wall without the saw — it leads where you dodge the trains
  _p_pizzaRise(s) {
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 9; i++) this.add('pizza', s - 10 + i * 2.6, side * (0.3 + i * 0.12));
  }

  // subway: the arc up the wall without the saw — it leads where you dodge the trains
  _p_pizzaRise(s) {
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 9; i++) this.add('pizza', s - 10 + i * 2.6, side * (0.3 + i * 0.12));
  }

  _p_chord(s, diff, sl) {
    this.add('pipe', s, Math.random() * TAU, { d: R * (0.38 + Math.random() * 0.15) });
  }

  _p_xpipe(s, diff, sl) {
    const b = Math.random() * TAU;
    this.add('pipe', s, b, { d: R * 0.45 });
    this.add('pipe', s + 1.2, b + Math.PI, { d: R * 0.45 });
  }

  _p_gate(s, diff, sl) {
    const gapAt = this.reach ? sl + (Math.random() - 0.5) * 2 * Math.max(0, this.reach - 0.6) : Math.random() * TAU;
    const gapHalf = THREE.MathUtils.lerp(0.75, 0.48, diff);
    const step = 0.36;
    for (let a = 0; a < TAU - 0.01; a += step) {
      if (Math.abs(angleDiff(a, gapAt)) < gapHalf) continue;
      this.add('saw', s, a);
    }
    this.add('pizza', s, gapAt);
    this.add('pizza', s + 3, gapAt);
  }

  _p_slalom(s, diff, sl) {
    for (let i = 0; i < 5; i++) {
      const ss = s - 10 + i * 6;
      const th = slimeAngle(ss) + (i % 2 ? 0.55 : -0.55);
      this.add('saw', ss, th);
      this.add('pizza', ss, th + (i % 2 ? -0.75 : 0.75));
    }
  }

  /** The glider's line: pizza strung along the pipe at gliding height, where he'll fly. */
  glideLine(s, theta, h) {
    for (let i = 0; i < 12; i++) this.add('pizza', s + 18 + i * 5, theta + Math.sin(i * 0.55) * 0.35, { air: h });
  }

  _p_pole(s, diff, sl) {
    // one bar through the axis; usually tilted so one end isn't on the floor
    this.add('pole', s, 0, { beta: (Math.random() - 0.5) * Math.PI * 0.9 + Math.PI / 2, n: 1 });
    // a Foot Soldier waiting on one of the open sides now and then
    if (Math.random() < 0.5) this.add('foot', s + 9, (Math.random() < 0.5 ? 1 : -1) * 0.9, { base: 0, strafe: 0, phase: 0, yaw: 0 });
  }

  // ── street patterns (OPEN TOP) ──
  _reach() { return this.reach || 1.4; }
  _p_cones(s, diff, sl) {
    // a slalom: cones swap sides every 5 m, pizza through the gaps
    const off = 0.5, n = 5 + Math.floor(diff * 3), side0 = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const sd = (i % 2 ? -1 : 1) * side0, th = sl + sd * off;
      this.add('cone', s + i * 5, th, { yaw: Math.random() * 6 });
      this.add('cone', s + i * 5, th + sd * 0.26, { yaw: Math.random() * 6 });
      this.add('pizza', s + i * 5, sl - sd * off * 0.9);
    }
  }
  _p_barricade(s, diff, sl) {
    // sawhorses shoulder to shoulder across the 180, one gap with a pizza in it
    const reach = this._reach(), gap = sl + (Math.random() - 0.5) * 2 * (reach - 0.5);
    for (let a = -reach + BARRIER_HALF; a <= reach - BARRIER_HALF + 1e-6; a += 2 * BARRIER_HALF + 0.03) {
      const th = sl + a;
      if (Math.abs(angleDiff(th, gap)) < BARRIER_HALF + 0.42) continue;
      this.add('barrier', s, th);
    }
    this.add('pizza', s, gap);
  }
  _p_kicker(s, diff, sl) {
    // hit the kicker and fly into a line of pizza hanging in the air (Elad 2026-11-22:
    // "a positive thing I should jump towards, up high" — not a hazard on the floor).
    // The hop peaks ~2.8 m, 6–12 m past the lip depending on speed; the pizzas span that.
    // Laid on the real flight path: take-off 0.9 m before the kicker's centre, hop
    // h(t) = POP·t − 15t² (player.js gravity 30), at the rider's speed now (it barely
    // changes over the ~200 m before he gets here).
    const th = sl + (Math.random() - 0.5) * 1.0, v = this.riderSpeed || 15;
    this.add('kicker', s, th);
    for (let i = 0; i < 5; i++) {
      const t = 0.17 + i * 0.13;
      this.add('pizza', s - 0.9 + v * t, th, { air: KICK_POP * t - 15 * t * t });
    }
  }
  _p_rail(s, diff, sl) {
    const th = sl + (Math.random() - 0.5) * 1.6;
    this.add('rail', s + RAIL_L / 2, th);
    if (Math.random() < 0.6) this.add('cone', s + RAIL_L / 2, th + (th > sl ? -0.5 : 0.5));
  }
  _p_tires(s, diff, sl) {
    // they roll up the pipe at you, weaving
    const n = 1 + (Math.random() < diff ? 1 : 0);
    for (let i = 0; i < n; i++) this.add('tire', s + 25 + i * 9, sl, { base: sl + (Math.random() - 0.5) * 0.6, phase: Math.random() * 6, roll: 0 });
  }
  _p_props(s, diff, sl) {
    const n = 2 + Math.floor(Math.random() * (1 + diff * 2)), base = sl + (Math.random() - 0.5) * 1.2;
    for (let i = 0; i < n; i++) this.add('prop', s + (Math.random() - 0.5) * 8, base + (Math.random() - 0.5) * 2.2, { kind: Math.floor(Math.random() * PROPS.length) });
    this.add('pizza', s, base);
  }

  _p_poleX(s, diff, sl) {
    // two bars crossing: four blocked spots, four lanes between them
    this.add('pole', s, 0, { beta: Math.random() * Math.PI, n: 2 });
  }

  _p_fan(s, diff, sl) {
    this.add('fan', s, 0, { phase: Math.random() * TAU, spin: (Math.random() < 0.5 ? -1 : 1) * (0.5 + diff * 0.7) });
  }

  /** Picked up an ATTACK (the stars): make sure there's something to throw at — Foot
   *  squads just ahead, wherever the lane is clear (Elad 2026-11-24). */
  /** One Foot group `d` m ahead, unless something already stands there (CITY's extra foes). */
  foeAhead(ps, d = 120) {
    const s = ps + d;
    if (this.list.some((o) => Math.abs(o.s - s) < 9 && (HAZARDS.has(o.type) || o.type === 'foot'))) return false;
    const first = this.list.length;
    this._p_foot(s, 0.5, slimeAngle(s));
    if (this.reach) this._fitReach(first, s);
    return true;
  }

  injectFoes(ps) {
    let n = 0;
    for (const d of [40, 70, 100, 130, 160]) {
      const s = ps + d;
      if (this.list.some((o) => Math.abs(o.s - s) < 7 && (HAZARDS.has(o.type) || o.type === 'foot'))) continue;
      const first = this.list.length;
      this._p_foot(s, 0.6, slimeAngle(s));
      if (this.reach) this._fitReach(first, s);
      n++;
    }
    return n;
  }

  _p_foot(s, diff, sl) {
    const n = 1 + Math.floor(Math.random() * (1.5 + diff * 2));
    for (let i = 0; i < n; i++) {
      const th = sl + (Math.random() - 0.5) * 2.4;
      const strafe = Math.random() < 0.3 + diff * 0.4 ? (0.25 + Math.random() * 0.35) : 0;
      this.add('foot', s + i * 6 + Math.random() * 3, th, { base: th, strafe, phase: Math.random() * TAU, yaw: (Math.random() - 0.5) * 0.5 });
    }
  }

  _p_footLine(s, diff, sl) {
    // a squad across the wall: kick the whole row by carving through it
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const th = side * (-0.6 + i * 0.55);
      this.add('foot', s + i * 3.5, th, { base: th, strafe: 0, phase: 0, yaw: 0 });
    }
  }

  // dojo: cardboard Foot Soldiers on stakes — they stand still, and never hurt
  _p_dummy(s, diff, sl) {
    const n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) {
      const th = sl + (Math.random() - 0.5) * 1.8;
      this.add('foot', s + i * 6 + Math.random() * 2, th, { base: th, strafe: 0, phase: 0, yaw: 0, dummy: true, kind: Math.floor(Math.random() * 3) });
    }
  }
  _p_dummyLine(s, diff, sl) {
    const side = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const th = sl + side * (-0.6 + i * 0.4);
      this.add('foot', s + i * 3.5, th, { base: th, strafe: 0, phase: 0, yaw: 0, dummy: true, kind: i % 3 });
    }
  }

  _p_valves(s, diff, sl) {
    for (let i = 0; i < 3; i++) this.add('valve', s + i * 5, sl + (Math.random() - 0.5) * 2.4);
  }

  /**
   * Animate, collide, and retire. Returns events for the game to react to.
   * player: { s, theta, invuln, shieldOn }
   */
  update(dt, time, player, events) {
    const ps = player.s, pt = player.theta;
    this._hop = player.hop || 0;
    if (player.speed) this.riderSpeed = player.speed;
    for (const o of this.list) {
      const ds = o.s - ps;
      // ── per-type animation ──
      if (o.type === 'pizza' || o.type === 'shield' || o.type === 'sai' || o.type === 'glider' || o.type === 'saws' || o.type === 'heart') {
        // the pizza's halo dims as it nears the camera (Elad 2026-12-02: "too much glow close to my eyes")
        const pg = o.mesh.userData.pglow;
        if (pg) pg.material.opacity = 0.2 + 0.5 * Math.min(1, Math.max(0, (ds - 5) / 22));
        const w = o.mesh.userData.wedge;
        w.rotation.y = time * 3 + o.s;
        const bob = o.mesh.userData.bob;
        if (bob) bob.position.y = 0.35 + Math.sin(time * 3.2 + o.s) * 0.18;
        o.mesh.position.multiplyScalar(1); // static anchor
        if (o.collected) {
          o.t = (o.t || 0) + dt;
          o.mesh.scale.setScalar(Math.max(0.01, 1 + o.t * 6));
          o.mesh.traverse((c) => { if (c.material) { const u = c.material.userData; u.op0 ??= c.material.opacity; u.tr0 ??= c.material.transparent; c.material.transparent = true; c.material.opacity = u.op0 * Math.max(0, 1 - o.t * 5); } });
          if (o.t > 0.2) o.done = true;
        }
      } else if (o.type === 'foot') {
        if (o.flying) {
          // blown away: ballistic tumble in world space, then gone
          o.t += dt;
          o.vel.addScaledVector(o.grav, dt);
          o.mesh.position.addScaledVector(o.vel, dt);
          o.mesh.rotateX(o.spin.x * dt); o.mesh.rotateZ(o.spin.z * dt);
          o.mesh.userData.ring.visible = false;
          o.mesh.children.forEach((c) => { if (c !== o.mesh.userData.body) c.visible = false; });
          // dissolve into particles (Elad 2026-11-16): hold a beat, then shrink away while main.js
          // sheds particles off him (o.dissolve 0→1)
          o.dissolve = THREE.MathUtils.clamp((o.t - DISSOLVE_AT) / DISSOLVE_LEN, 0, 1);
          o.mesh.userData.body.scale.setScalar(FOOT_SCALE * (1 - o.dissolve * o.dissolve));
          if (o.dissolve >= 1) o.done = true;
        } else {
          if (o.strafe) { o.theta = o.base + Math.sin(time * 1.6 + o.phase) * o.strafe; this._placeStatic(o); }
          // ready stance bob + target ring pulse
          o.mesh.userData.body.position.y = o.dummy ? 0 : Math.abs(Math.sin(time * 5 + o.phase)) * 0.12;
          if (this.camera && o.mesh.userData.card) {
            // turn the card about the wall normal (group Y) toward the camera
            const c = o.mesh.worldToLocal(_camL.copy(this.camera.position));
            o.mesh.userData.card.rotation.y = Math.atan2(c.x, c.z);
          }
          const r = o.mesh.userData.ring;
          r.scale.setScalar(1 + Math.sin(time * 6 + o.phase) * 0.12);
          o.mesh.userData.aura.material.opacity = 0.45 + Math.sin(time * 4 + o.phase) * 0.12;
        }
      } else if (o.type === 'saw') {
        o.mesh.userData.blade.rotation.z -= dt * 16;
        o.mesh.userData.glow.material.opacity = 0.75 + Math.sin(time * 10 + o.s) * 0.25;
      } else if (o.type === 'valve') {
        for (const c of o.mesh.userData.spin) c.rotation.z += dt * 2;
      } else if (o.type === 'tire' && !o.hit) {
        o.s -= TIRE_V * dt;
        o.theta = o.base + Math.sin(time * 1.7 + o.phase) * 0.45;
        this._placeStatic(o);
        o.mesh.userData.wheel.rotation.x = (o.roll -= (TIRE_V / TIRE_R) * dt);
      } else if (o.type === 'prop' && this.camera) {
        const c = o.mesh.worldToLocal(_camL.copy(this.camera.position));
        o.mesh.userData.card.rotation.y = Math.atan2(c.x, c.z);
      } else if (o.type === 'fan') {
        o.angle = o.phase + time * o.spin;
        o.mesh.userData.blades.rotation.z = o.angle;
      } else if (o.type === 'crate' && o.drop && !o.landed && o.home) {
        // drops from the ceiling so it lands ~0.9 s before you reach it
        const p = THREE.MathUtils.clamp(1 - (ds - 25) / 45, 0, 1);
        if (p < 1) {
          const f = frameAt(o.s, this.f);
          const top = pointAt(o.s, o.theta + Math.PI, R - 1.2, new THREE.Vector3(), f);
          const e = p * p;
          o.mesh.position.lerpVectors(top, o.home, e);
          o.mesh.quaternion.copy(o.homeQ);
          o.mesh.rotateX((1 - e) * 5.0);
          o.mesh.rotateZ((1 - e) * 3.0);
        } else {
          o.landed = true;
          o.mesh.position.copy(o.home); o.mesh.quaternion.copy(o.homeQ);
          if (ds < 60) events.push({ type: 'land', o });
        }
      }

      // ── collision ──
      if (o.type === 'rail') {
        // grinding: on the rail's line, along its length, wheels down
        if (Math.abs(ds) < RAIL_L / 2 && Math.abs(angleDiff(pt, o.theta)) < RAIL_HALF && player.hop < 0.3) events.push({ type: 'grind', o, dt });
      } else if (!o.hit && !o.collected && Math.abs(ds) < (o.type === 'foot' ? FOOT_REACH_AHEAD : 2.2)) {
        const r = this._collide(o, ds, pt);
        if (r === 'hit' && player.hop < 0.5) { o.hit = true; events.push({ type: 'hit', o }); }
        else if (r === 'enemy') { o.hit = true; events.push({ type: 'enemy', o }); }
        else if (r === 'pickup') { o.collected = true; events.push({ type: o.type, o }); }
        else if (r === 'ramp' && player.hop < 0.3) { o.hit = true; events.push({ type: 'ramp', o }); }
      }
      // near miss: obstacle just passed, closest clearance was tight
      if (!o.hit && !o.near && ds < -0.8 && ds > -3 && this._isHazard(o)) {
        o.near = true;
        if (o.minClear !== undefined && o.minClear < 0.22) events.push({ type: 'near', o, clear: o.minClear });
      }
      if (ds < (o.type === 'rail' ? -RAIL_L / 2 - 4 : -14)) o.done = true;
    }
    // retire
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].done) { this._free(this.list[i]); this.list.splice(i, 1); }
    }
  }

  // Foot Soldier looks to audition (Elad 2026-11-16: "weird look with glowing pink stroke").
  setFootStyle(name) {
    const st = FOOT_STYLES[name] || FOOT_STYLES.purple;
    const u = this.footMat.uniforms;
    u.uSuit.value.set(...st.suit); u.uRim.value.set(...st.rim); u.uKeep.value = st.keep;
    this.footMat.visible = !st.sprite;
    for (const m of this.footSpriteMats) m.visible = !!st.sprite;
    this.footOutlineMat.visible = !!st.outline && !st.sprite;
    if (st.outline) { this.footOutlineMat.uniforms.uColor.value.set(st.outline); this.footOutlineMat.uniforms.uWidth.value = st.width; }
    this.footAuraMat.visible = !!st.aura;
    this.footRingMat.color.set(st.ring);
    this.footRingMat.blending = st.ringAdd ? THREE.AdditiveBlending : THREE.NormalBlending;
    this.footRingMat.opacity = st.ringAdd ? 0.95 : 0.8;
    this.footRingMat.needsUpdate = true;
    return name in FOOT_STYLES ? name : 'purple';
  }

  _isHazard(o) { return HAZARDS.has(o.type); }

  _collide(o, ds, pt) {
    let clear = Infinity;
    switch (o.type) {
      case 'crate': {
        if (o.drop && !o.landed) return null;
        if (Math.abs(ds) > CRATE / 2 + 0.35) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - (CRATE / 2 + 0.4) / R;
        break;
      }
      case 'saw': {
        if (Math.abs(ds) > 0.7) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - (SAW_R + 0.4) / R;
        break;
      }
      case 'valve': {
        if (Math.abs(ds) > 1.1) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - 1.25 / R;
        break;
      }
      case 'pipe': {
        if (Math.abs(ds) > 0.75) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - o.arc;
        break;
      }
      case 'pole': {
        if (Math.abs(ds) > POLE_R + 0.5) return null;
        const ends = o.n === 2 ? 4 : 2;
        for (let k = 0; k < ends; k++) {
          clear = Math.min(clear, Math.abs(angleDiff(pt, o.beta + k * Math.PI / (o.n === 2 ? 2 : 1))) - (POLE_R + 0.45) / R);
        }
        break;
      }
      case 'fan': {
        if (Math.abs(ds) > 0.6) return null;
        for (let k = 0; k < 4; k++) {
          // fan local frame is X=right, Y=ceiling; a bar rotated by `angle`
          // meets the wall at θ = angle + k·π/2 (derivation: dir(θ) = −U·cosθ + Rt·sinθ)
          const bladeTheta = (o.angle || 0) + k * Math.PI / 2;
          clear = Math.min(clear, Math.abs(angleDiff(pt, bladeTheta)) - 0.42 / R - 0.05);
        }
        break;
      }
      case 'cone': {
        if (Math.abs(ds) > 0.6) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - (CONE_R * 0.8 + 0.3) / R;
        break;
      }
      case 'prop': {
        if (Math.abs(ds) > 0.6) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - 1.1 / R;
        break;
      }
      case 'barrier': {
        if (Math.abs(ds) > 0.45) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - (BARRIER_HALF + 0.35 / R);
        break;
      }
      case 'tire': {
        if (Math.abs(ds) > TIRE_R + 0.2) return null;
        clear = Math.abs(angleDiff(pt, o.theta)) - 0.95 / R;
        break;
      }
      case 'kicker':
        if (Math.abs(ds) < 0.9 && Math.abs(angleDiff(pt, o.theta)) < KICK_HALF + 0.03) return 'ramp';
        return null;
      case 'foot':
        if (o.flying) return null;
        // Bigger than the body on purpose (Elad 2026-11-15): the kick triggers
        // earlier so the attack animation is already swinging on contact.
        if (ds > -1.5 && ds < FOOT_REACH_AHEAD && Math.abs(angleDiff(pt, o.theta)) < FOOT_REACH_SIDE / R) return 'enemy';
        return null;
      case 'pizza':
        if (o.air && Math.abs(this._hop - o.air) > 1.1) return null;   // air pizza: only off the kicker
        if (Math.abs(ds) < 1.3 && Math.abs(angleDiff(pt, o.theta)) < 0.27) return 'pickup';
        return null;
      case 'shield':
      case 'sai':
      case 'glider':
      case 'saws':
      case 'heart':
        if (Math.abs(ds) < 1.5 && Math.abs(angleDiff(pt, o.theta)) < 0.32) return 'pickup';
        return null;
    }
    o.minClear = Math.min(o.minClear ?? Infinity, clear);
    return clear < 0 ? 'hit' : null;
  }

  /** Nearest hazard ahead, for the warning chevrons in the HUD (unused if none). */
  smash(o) {
    o.done = true;
  }

  /** Kicked: send him flying downstream, up off the wall, tumbling. */
  launch(o, speed) {
    const f = frameAt(o.s, this.f);
    const up = wallDir(f, o.theta, new THREE.Vector3()).negate();
    const side = f.Rt.clone().multiplyScalar((Math.random() - 0.5) * 10);
    o.flying = true; o.t = 0;
    o.vel = f.T.clone().multiplyScalar(speed * 1.25 + 8).addScaledVector(up, 11 + Math.random() * 4).add(side);
    o.grav = up.clone().multiplyScalar(-24);
    o.spin = new THREE.Vector3(-(10 + Math.random() * 8), 0, (Math.random() - 0.5) * 14);
  }
}

// Banded toon shading for the untextured maquette. Brighter than a real Foot
// Soldier on purpose: a lit purple-grey suit, a three-step key light, a hot
// magenta rim and a self-lit red visor + belt so the silhouette pops off the
// dark pipe at distance. Fog applies, but rim/visor resist it a little.
function makeFootMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uFlash: { value: 0 }, uSuit: { value: new THREE.Vector3(0.36, 0.31, 0.5) }, uRim: { value: new THREE.Vector3(1.2, 0.36, 1.02) }, uKeep: { value: 1 } }]),
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      varying vec3 vN; varying vec3 vV; varying float vH;
      void main(){
        vH = position.y;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform float uFlash; uniform vec3 uSuit; uniform vec3 uRim; uniform float uKeep;
      varying vec3 vN; varying vec3 vV; varying float vH;
      void main(){
        vec3 N = normalize(vN);
        vec3 L = normalize(vec3(0.2, 0.7, 0.7));        // key light from the camera side
        // look test (Elad 2026-11-16: "a bit more 3D, like the turtle"): a real diffuse +
        // sky/ground fill + a soft spec, with only a hint of the toon bands left
        float lam = max(dot(N, L), 0.0);
        float d = dot(N, L) * 0.5 + 0.5;
        float toon = d > 0.7 ? 1.0 : d > 0.45 ? 0.72 : 0.48;
        float sky = 0.5 + 0.5 * N.y;
        float band = mix(0.32 + 0.22 * sky + 0.7 * lam, toon, 0.25);
        float occ = mix(0.72, 1.0, smoothstep(0.0, 0.35, vH));   // feet/legs a touch darker
        band *= occ;
        float spec = pow(max(dot(reflect(-L, N), normalize(vV)), 0.0), 22.0) * 0.28;
        vec3 base = uSuit;                                // suit colour (style)
        vec3 glow = vec3(0.0);
        if (vH > 0.86 && vH < 0.91) { base = vec3(1.0, 0.18, 0.12); glow = vec3(1.0, 0.25, 0.1) * 0.9; }   // visor
        else if (vH > 0.5 && vH < 0.54) { base = vec3(0.95, 0.2, 0.25); glow = vec3(0.6, 0.05, 0.1); }     // red sash
        vec3 c = base * band * 1.3 + vec3(spec);
        float rim = pow(1.0 - max(0.0, dot(N, normalize(vV))), 2.0);
        c += uRim * rim;                                   // rim light (style)
        c += glow;
        c = mix(c, vec3(1.0), uFlash);
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
        // keep the glow parts readable through the fog
        gl_FragColor.rgb = mix(gl_FragColor.rgb, c, clamp((length(glow) * 0.6 + rim * 0.4) * uKeep, 0.0, 0.6));
      }`,
  });
}

// Foot Soldier styles: suit rgb, rim colour*strength, how much the glow parts
// cut through fog, outline colour/width (null = none), aura card, ring colour.
export const FOOT_STYLES = {
  // Elad 2026-11-16: "they have to not be grey - to stand out" -> saturated suits on the grey-blue concrete
  sprite: { label: 'PNG SPRITE', sprite: true, suit: [0.38, 0.26, 0.62], rim: [0, 0, 0], keep: 0.6, outline: null, aura: false, ring: 0xe0302a, ringAdd: false },
  purple: { label: 'PURPLE NINJA', suit: [0.62, 0.2, 0.95], rim: [0.3, 0.25, 0.35], keep: 0.7, outline: 0x0b0c10, width: 0.022, aura: false, ring: 0xffcf3a, ringAdd: false },
  red:    { label: 'RED CLAN', suit: [0.95, 0.16, 0.18], rim: [0.35, 0.25, 0.2], keep: 0.7, outline: 0x0b0c10, width: 0.022, aura: false, ring: 0xffcf3a, ringAdd: false },
  navy:   { label: 'BLUE NINJA', suit: [0.18, 0.32, 0.95], rim: [0.3, 0.32, 0.4], keep: 0.7, outline: 0x0b0c10, width: 0.022, aura: false, ring: 0xe0302a, ringAdd: false },
  ink:    { label: 'LILAC INK', suit: [0.62, 0.48, 0.92], rim: [0.0, 0.0, 0.0], keep: 0.6, outline: 0x0b0c10, width: 0.022, aura: false, ring: 0xe0302a, ringAdd: false },
  glow:   { label: 'PINK GLOW (old)', suit: [0.36, 0.31, 0.5], rim: [1.2, 0.36, 1.02], keep: 1, outline: 0xff3fd0, width: 0.028, aura: true, ring: 0xff4ad2, ringAdd: true },
};
export const FOOT_STYLE_ORDER = ['sprite', 'purple', 'red', 'navy', 'ink', 'glow'];

// Inverted-hull outline: the same mesh pushed out along its normals, drawn
// back-faces only, flat bright colour. Reads as a glowing cartoon outline.
function makeOutlineMaterial(color, width) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uWidth: { value: width } },
    vertexShader: /* glsl */`
      uniform float uWidth;
      void main(){
        vec3 p = position + normal * uWidth;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
  });
}

// Red/white hazard bands for the poles (a prop texture, drawn once).
function makeStripeTexture(c1 = '#e2322a', c2 = '#f4f1e8', rep = 7) {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? c2 : c1;
    g.fillRect(0, i * 16, 16, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Saw blade: a toothed disc in the XY plane (faces along Z), with a bore.
function makeSawGeometry(r, teeth) {
  const sh = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2, a1 = ((i + 0.65) / teeth) * Math.PI * 2;
    const p0 = [Math.cos(a0) * r * 0.82, Math.sin(a0) * r * 0.82];
    const p1 = [Math.cos(a1) * r, Math.sin(a1) * r];
    if (i === 0) sh.moveTo(...p0); else sh.lineTo(...p0);
    sh.lineTo(...p1);
  }
  sh.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.12, 0, Math.PI * 2, true);
  sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
  g.translate(0, 0, -0.035);
  return g;
}

// Saw steel: dark gunmetal toward the centre, glowing hot red toward the teeth,
// so the cutting edge is the brightest, most dangerous-looking part.
function makeSawMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uR: { value: SAW_R } }]),
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      varying float vR;
      void main(){
        vR = length(position.xy);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform float uR;
      varying float vR;
      void main(){
        float t = clamp(vR / uR, 0.0, 1.0);
        vec3 steel = mix(vec3(0.32, 0.35, 0.38), vec3(0.62, 0.66, 0.7), smoothstep(0.2, 0.7, t));
        vec3 hot = vec3(1.0, 0.2, 0.08);
        vec3 c = mix(steel, hot, smoothstep(0.74, 0.95, t));
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
}

