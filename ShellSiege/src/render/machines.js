// DONNIE'S MACHINES, drawn (core/machines.js): the closed crate that teleports in (a beam, then the crate
// pops into being), its health bar, the burst when it breaks, and each gadget that comes out of it.
import * as THREE from 'three';
import { u } from './units.js';
import { glowTexture } from './stage.js';
import { MACHINE, DEVICES } from '../core/machines.js';
import { CAM } from './view.js';

const MAX_DEV = 8;
const at = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };

export function createMachines(scene, { crate: crateTex, head: headTex } = {}) {
  const add = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false };
  const lam = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: e });

  // --- the crate: the project's ORIGINAL crate (same box, same painted texture as the training crates),
  // a little bigger, with Donnie's head in a circle floating on top so it reads as his.
  if (crateTex) crateTex.colorSpace = THREE.SRGBColorSpace;
  const crate = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ map: crateTex || null, color: 0xffffff });
  const crateBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bodyMat);
  const CRATE_S = u(MACHINE.radius) * 2.3;
  crateBox.scale.setScalar(CRATE_S); crateBox.position.y = CRATE_S / 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(190,130,255,1)', 'rgba(120,60,220,0)'), ...add }));
  glow.position.y = CRATE_S * 0.5; glow.scale.setScalar(CRATE_S * 2.4);
  // the badge: a circle with a purple rim, Donnie's head cut to it
  const badgeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#14210f'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill();
    g.fillStyle = '#6b2fa8'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(64, 64, 48, 0, 7); g.clip();
    g.fillStyle = '#cfa8ff'; g.fillRect(0, 0, 128, 128);
    const img = headTex && headTex.image;
    if (img) g.drawImage(img, 16, 16, 96, 96);
    g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // the badge lies FLAT on the lid like a sticker (a plane facing up), not floating
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(CRATE_S * 0.78, CRATE_S * 0.78),
    new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  decal.rotation.x = -Math.PI / 2;
  // turned about the vertical so the head stands upright on SCREEN, whatever angle the camera looks from
  const decalG = new THREE.Group(); decalG.rotation.y = Math.PI / 2 - CAM.yaw; decalG.position.y = CRATE_S + 0.012; decalG.add(decal);
  crate.add(crateBox, glow, decalG);
  crate.visible = false; scene.add(crate);

  // beam + ring for the teleport-in and the break
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xc9a0ff, side: THREE.DoubleSide, ...add });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 9, 20, 1, true), beamMat); beam.position.y = 4.5; beam.visible = false; scene.add(beam);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xe6d0ff, side: THREE.DoubleSide, ...add });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; ring.visible = false; scene.add(ring);

  // hp bar: back plate and fill, camera-facing sprites (the same trick as the foes')
  const hpBack = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x14081f, depthTest: false, transparent: true, opacity: 0.6, fog: false }));
  const hpFill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xd9a8ff, depthTest: false, transparent: true, opacity: 0.95, fog: false }));
  hpBack.renderOrder = 50; hpFill.renderOrder = 51; hpBack.visible = hpFill.visible = false;
  const HP_W = 1.9, HP_H = 0.17;
  hpBack.scale.set(HP_W + 0.06, HP_H + 0.06, 1); scene.add(hpBack, hpFill);

  // --- gadgets: each pooled slot holds every look, toggled by type.
  // THE LOOK PASS (Elad, 3 Dec: "improve the looks of everything that comes out of the box"): every gadget is Technodrome hardware
  // now -- dark steel bodies with ink-dark trim, ONE neon colour each (so a child learns "cyan = it zaps", "magenta = it pulls"), a
  // glowing pad on the floor it stands on, and moving parts. They fly out of the crate on an arc and land with a bounce.
  const STEEL = 0x2b3346, STEEL_HI = 0x46506a, INK = 0x0b0f1a;
  const COL = { coil: 0x35e0ff, turret: 0xffd400, mines: 0xff3b30, magnet: 0xe800a6, stasis: 0x9ff4ff };
  const steel = (c = STEEL) => lam(c, 0x07090f);
  const neon = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false });
  const canvasTex = (draw, size = 128) => { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  // the floor pad: a ring with tick marks, drawn white and tinted per gadget
  const padTex = canvasTex((g, n) => {
    const c = n / 2; g.strokeStyle = '#fff';
    g.lineWidth = n * 0.035; g.beginPath(); g.arc(c, c, n * 0.44, 0, 7); g.stroke();
    g.lineWidth = n * 0.012; g.globalAlpha = 0.7; g.beginPath(); g.arc(c, c, n * 0.34, 0, 7); g.stroke();
    g.globalAlpha = 1; g.lineWidth = n * 0.03;
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.beginPath(); g.moveTo(c + Math.cos(a) * n * 0.37, c + Math.sin(a) * n * 0.37); g.lineTo(c + Math.cos(a) * n * 0.41, c + Math.sin(a) * n * 0.41); g.stroke(); }
    const rg = g.createRadialGradient(c, c, 0, c, c, n * 0.44); rg.addColorStop(0, 'rgba(255,255,255,.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(c, c, n * 0.44, 0, 7); g.fill();
  });
  // hazard stripes for the mines' rim
  const hazardTex = canvasTex((g, n) => {
    const c = n / 2; g.save(); g.beginPath(); g.arc(c, c, n * 0.5, 0, 7); g.arc(c, c, n * 0.3, 0, 7, true); g.clip();
    for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? '#0b0f1a' : '#ffd400'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, n * 0.5, k / 16 * Math.PI * 2, (k + 1) / 16 * Math.PI * 2); g.fill(); }
    g.restore();
  });
  // a soft filled disc for the stasis field and the mines' danger zone
  const fieldTex = canvasTex((g, n) => {
    const c = n / 2, rg = g.createRadialGradient(c, c, n * 0.1, c, c, n * 0.5);
    rg.addColorStop(0, 'rgba(255,255,255,0.05)'); rg.addColorStop(0.82, 'rgba(255,255,255,0.22)'); rg.addColorStop(0.97, 'rgba(255,255,255,0.75)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, n, n);
  });
  const flatMesh = (tex, size, color, op = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, color, opacity: op, side: THREE.DoubleSide, ...add })); m.rotation.x = -Math.PI / 2; m.position.y = 0.05; return m; };
  const glowSprite = (color, size) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), color, ...add })); sp.scale.setScalar(size); return sp; };
  const torus = (r, t, mat) => new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 28), mat);

  const devs = Array.from({ length: MAX_DEV }, () => {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);           // everything but the floor pieces: this is what flies out of the crate
    const pad = flatMesh(padTex, 2.1, 0xffffff, 0.9); g.add(pad);

    // SHOCK COIL: a tesla tower -- steel column, three cyan rings that climb and spin, a crackling orb on top
    const coil = new THREE.Group();
    coil.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.3, 12), steel(STEEL_HI)), 0, 0.15, 0));
    coil.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 1.6, 10), steel()), 0, 1.05, 0));
    const coilRings = [0.55, 0.45, 0.35].map((r, k) => { const t = torus(r, 0.06, neon(COL.coil)); t.rotation.x = Math.PI / 2; t.position.y = 0.7 + k * 0.45; coil.add(t); return t; });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), neon(0xd8fbff)); orb.position.y = 2.15; coil.add(orb);
    const orbGlow = glowSprite(COL.coil, 1.9); orbGlow.position.y = 2.15; coil.add(orbGlow);

    // DART TURRET: a tripod with a turning head, twin barrels, a yellow hazard band and a cyan sensor eye
    const turret = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 6), steel()); const a = k / 3 * Math.PI * 2;
      leg.position.set(Math.cos(a) * 0.32, 0.4, Math.sin(a) * 0.32); leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); turret.add(leg);
    }
    turret.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.25, 10), steel(STEEL_HI)), 0, 0.85, 0));
    const turretHead = new THREE.Group(); turretHead.position.y = 1.15; turret.add(turretHead);
    turretHead.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.62), lam(0x7d8aa8, 0x1a1f2b)));      // lighter than the rest: it has to read on a dark floor
    turretHead.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.64), neon(COL.turret)), 0, 0.12, 0));
    turretHead.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), neon(0x35e0ff)), 0, 0.02, 0.32));
    const barrels = new THREE.Group(); turretHead.add(barrels);
    for (const sx of [-0.15, 0.15]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.75, 8), steel(INK)); b.rotation.x = Math.PI / 2; b.position.set(sx, -0.04, 0.62); barrels.add(b); }
    const muzzle = glowSprite(0xffe27a, 1.1); muzzle.position.set(0, -0.04, 1.05); turretHead.add(muzzle);

    // SHELL MINE: a squat disc with a hazard-striped rim, a blinking red eye, and its danger zone faintly on the floor
    const mine = new THREE.Group();
    mine.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 0.24, 16), steel()), 0, 0.12, 0));
    const hz = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ map: hazardTex, transparent: true, fog: false })); hz.rotation.x = -Math.PI / 2; hz.position.y = 0.245; mine.add(hz);
    mine.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 12), steel(STEEL_HI)), 0, 0.3, 0));
    const mineLed = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), neon(COL.mines)); mineLed.position.y = 0.4; mine.add(mineLed);
    const mineGlow = glowSprite(COL.mines, 1.1); mineGlow.position.y = 0.45; mine.add(mineGlow);
    const mineZone = flatMesh(fieldTex, u(DEVICES.mines.trigger) * 2.6, COL.mines, 0.35);

    // GRAVITY WELL: a black core held in two crossed magenta gyro rings, hovering; rings of force drawn inward on the floor
    const well = new THREE.Group();
    well.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.25, 12), steel(STEEL_HI)), 0, 0.12, 0));
    const wellTop = new THREE.Group(); wellTop.position.y = 1.25; well.add(wellTop);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 12), new THREE.MeshBasicMaterial({ color: 0x12041f, fog: false })); wellTop.add(core);
    const gyroA = torus(0.62, 0.05, neon(COL.magnet)), gyroB = torus(0.72, 0.04, neon(0xff7ad9)); wellTop.add(gyroA, gyroB);
    const wellGlow = glowSprite(COL.magnet, 2.4); wellTop.add(wellGlow);
    const wring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: 0xb06bff, side: THREE.DoubleSide, ...add })); wring.rotation.x = -Math.PI / 2; wring.position.y = 0.06;
    const wring2 = wring.clone(); wring2.material = wring.material.clone();
    const motes = Array.from({ length: 6 }, () => { const sp = glowSprite(0xff7ad9, 0.45); well.add(sp); return sp; });

    // STASIS PYLON: a floating ice-blue crystal over a steel plinth, spinning; its field is a dome-edged disc on the floor
    const stasis = new THREE.Group();
    stasis.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 0.45, 6), steel(STEEL_HI)), 0, 0.22, 0));
    stasis.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.06, 6), neon(COL.stasis)), 0, 0.46, 0));
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: COL.stasis, transparent: true, opacity: 0.85, fog: false })); crystal.scale.set(0.8, 1.5, 0.8); crystal.position.y = 1.35; stasis.add(crystal);
    const crystalGlow = glowSprite(COL.stasis, 2.2); crystalGlow.position.y = 1.35; stasis.add(crystalGlow);
    const field = flatMesh(fieldTex, u(DEVICES.stasis.radius) * 2, COL.stasis, 0.55);
    const fieldEdge = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: COL.stasis, side: THREE.DoubleSide, ...add })); fieldEdge.rotation.x = -Math.PI / 2; fieldEdge.position.y = 0.07; fieldEdge.scale.setScalar(u(DEVICES.stasis.radius));

    body.add(coil, turret, mine, well, stasis);
    g.add(mineZone, wring, wring2, field, fieldEdge);
    g.visible = false; scene.add(g);
    return { g, body, pad, coil, coilRings, orb, orbGlow, turret, turretHead, barrels, muzzle, mine, mineLed, mineGlow, mineZone, well, wellTop, gyroA, gyroB, wellGlow, wring, wring2, motes, stasis, crystal, crystalGlow, field, fieldEdge };
  });

  // brief effects: the break burst, stasis ring, mine blast
  const fxRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 56), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, ...add }));
  fxRing.rotation.x = -Math.PI / 2; fxRing.visible = false; scene.add(fxRing);
  const fxFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,240,200,1)', 'rgba(255,140,40,0)'), ...add }));
  fxFlash.visible = false; scene.add(fxFlash);

  // a progress bar over every gadget that runs for a while: it drains to show when it will vanish
  const TB_W = 1.2, TB_H = 0.14;
  const timers = devs.map(() => {
    const back = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x14081f, depthTest: false, transparent: true, opacity: 0.6, fog: false }));
    const fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffc23c, depthTest: false, transparent: true, opacity: 0.95, fog: false }));
    back.renderOrder = 50; fill.renderOrder = 51; back.visible = fill.visible = false;
    back.scale.set(TB_W + 0.06, TB_H + 0.06, 1); scene.add(back, fill);
    return { back, fill };
  });

  // the crate breaks into planks: pooled shards with gravity, a bounce, and a fade
  const shardGeo = new THREE.BoxGeometry(0.75, 0.2, 0.34);
  const shardMat = new THREE.MeshLambertMaterial({ map: crateTex || null, color: 0xffffff, transparent: true });
  const shards = Array.from({ length: 18 }, () => { const m = new THREE.Mesh(shardGeo, shardMat.clone()); m.visible = false; scene.add(m); return { m, vx: 0, vy: 0, vz: 0, sx: 0, sz: 0, life: 0 }; });
  let lastBreak = 0, lastT = 0;
  function breakApart(x, z) {
    shards.forEach((s, i) => {
      const a = (i / shards.length) * Math.PI * 2 + Math.random() * 0.6, sp = 2.5 + Math.random() * 4;
      s.m.position.set(x, 0.5 + Math.random() * 0.8, z); s.m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      s.m.scale.setScalar(0.8 + Math.random() * 0.9);
      s.vx = Math.cos(a) * sp; s.vz = Math.sin(a) * sp; s.vy = 3 + Math.random() * 4;
      s.sx = (Math.random() - 0.5) * 14; s.sz = (Math.random() - 0.5) * 14; s.life = 2.0 + Math.random() * 0.6; s.m.visible = true; s.m.material.opacity = 1;
    });
  }

  // turret darts: a bright streak that flies from the muzzle to the target, and a flash at the muzzle
  const dartMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,200,1)', 'rgba(255,170,40,0)'), ...add });
  const darts = Array.from({ length: 8 }, () => { const sp = new THREE.Sprite(dartMat.clone()); sp.visible = false; scene.add(sp); return sp; });
  const trails = Array.from({ length: 8 }, () => { const sp = new THREE.Sprite(dartMat.clone()); sp.visible = false; scene.add(sp); return sp; });

  function sync(w, timeS) {
    const m = w.mach;
    const dtS = Math.min(0.05, Math.max(0, timeS - lastT)); lastT = timeS;
    for (const f of (m && m.fx) || []) if (f.type === 'break' && f.id > lastBreak) { lastBreak = f.id; breakApart(u(f.x), u(f.y)); }
    for (const s of shards) {
      if (!s.m.visible) continue;
      s.life -= dtS; if (s.life <= 0) { s.m.visible = false; continue; }
      s.vy -= 16 * dtS; s.m.position.x += s.vx * dtS; s.m.position.z += s.vz * dtS; s.m.position.y += s.vy * dtS;
      if (s.m.position.y < 0.08) { s.m.position.y = 0.08; s.vy *= -0.35; s.vx *= 0.6; s.vz *= 0.6; s.sx *= 0.6; s.sz *= 0.6; }
      s.m.rotation.x += s.sx * dtS; s.m.rotation.z += s.sz * dtS;
      s.m.material.opacity = Math.min(1, s.life / 0.5);
    }
    const sh = (m && m.shots) || [];
    darts.forEach((sp, i) => {
      const s = sh[i], tr = trails[i];
      sp.visible = tr.visible = !!s;
      if (!s) return;
      const k = 1 - s.t / s.dur;
      const x = s.x0 + (s.x1 - s.x0) * k, y = s.y0 + (s.y1 - s.y0) * k;
      sp.position.set(u(x), 0.9, u(y)); sp.scale.setScalar(0.75);
      const kb = Math.max(0, k - 0.25);
      tr.position.set(u(s.x0 + (s.x1 - s.x0) * kb), 0.9, u(s.y0 + (s.y1 - s.y0) * kb)); tr.scale.setScalar(0.45); tr.material.opacity = 0.6;
    });
    const box = m && m.box;
    crate.visible = beam.visible = ring.visible = hpBack.visible = hpFill.visible = !!box;
    if (box) {
      const age = Math.max(0, timeS - box.bornAtS);
      const pop = Math.min(1, Math.max(0, (age - 0.25) / 0.3));
      const k = 1 + 0.5 * Math.sin(pop * Math.PI) * (1 - pop);                    // overshoot as it lands
      const hit = box.hitT > 0 ? Math.min(1, box.hitT / 0.14) : 0;
      crate.position.set(u(box.x), 0, u(box.y));
      crate.scale.setScalar(Math.max(0.01, pop * k * (1 + 0.1 * hit)));
      crate.rotation.y = hit ? Math.sin(timeS * 90) * 0.08 : 0;
      bodyMat.emissive.setRGB(hit * 0.8, hit * 0.7, hit * 0.7);
      glow.material.opacity = 0.5 + 0.2 * Math.sin(timeS * 4);
      const bf = Math.max(0, 1 - age / 0.7);
      beam.position.set(u(box.x), 4.5, u(box.y)); beam.visible = bf > 0; beam.scale.set(bf * 0.9 + 0.1, 1, bf * 0.9 + 0.1); beamMat.opacity = 0.55 * bf;
      ring.visible = age < 0.8; ring.position.set(u(box.x), 0.06, u(box.y)); ring.scale.setScalar(0.4 + 2.6 * Math.min(1, age / 0.8)); ringMat.opacity = Math.max(0, 1 - age / 0.8);
      const frac = Math.max(0.001, box.hp / box.maxHp);
      const bx = u(box.x), by = (CRATE_S + 1.35) * crate.scale.y, bz = u(box.y);          // ALWAYS above the crate
      hpBack.position.set(bx, by, bz); hpFill.position.set(bx, by, bz);
      hpFill.scale.set(HP_W * frac, HP_H, 1); hpFill.center.set(0.5 / frac, 0.5);
    }
    const list = (m && m.devices) || [];
    devs.forEach((s, i) => {
      const d = list[i];
      s.g.visible = !!d;
      const tm = timers[i], showBar = !!d && d.lifeS >= 2.5;
      tm.back.visible = tm.fill.visible = showBar;
      if (!d) return;
      const T = d.type;
      s.coil.visible = T === 'coil'; s.turret.visible = T === 'turret'; s.mine.visible = s.mineZone.visible = T === 'mines';
      s.well.visible = s.wring.visible = s.wring2.visible = T === 'magnet'; s.stasis.visible = s.field.visible = s.fieldEdge.visible = T === 'stasis';
      // OUT OF THE CRATE: it flies from where the crate stood to its spot on an arc, then lands with a squash
      const fly = Math.min(1, d.age / 0.45), ox = d.ox ?? d.x, oy = d.oy ?? d.y;
      const fx = ox + (d.x - ox) * fly, fz = oy + (d.y - oy) * fly;
      s.g.position.set(u(d.x), 0, u(d.y));
      s.body.position.set(u(fx - d.x), Math.sin(fly * Math.PI) * 1.6, u(fz - d.y));
      const land = d.age < 0.45 ? 0 : Math.min(1, (d.age - 0.45) / 0.3);
      const squash = d.age < 0.45 ? 1 : 1 + 0.28 * Math.sin(land * Math.PI) * (1 - land);
      const grow = Math.min(1, d.age / 0.2) * (0.6 + 0.4 * fly);
      s.body.scale.set(grow * squash, Math.max(0.01, grow / squash), grow * squash);
      const last = d.lifeS - d.age < 1.2 ? (Math.sin(timeS * 30) > 0 ? 1 : 0.35) : 1;                               // flickers when nearly done
      const floorIn = Math.min(1, Math.max(0, (d.age - 0.4) / 0.35)) * last;                                         // floor pieces appear on landing
      s.pad.material.color.setHex(COL[T] || 0xffffff); s.pad.material.opacity = 0.85 * floorIn; s.pad.rotation.z = timeS * 0.6;
      s.pad.scale.setScalar(T === 'mines' ? 0.7 : 1);
      if (showBar) {
        const left = Math.max(0.001, 1 - d.age / d.lifeS), top = T === 'coil' ? 3.0 : T === 'turret' ? 2.0 : T === 'magnet' ? 2.4 : T === 'stasis' ? 2.5 : 1.0;
        const px = u(d.x), pz = u(d.y);
        tm.back.position.set(px, top, pz); tm.fill.position.set(px, top, pz);
        tm.fill.scale.set(TB_W * left, TB_H, 1); tm.fill.center.set(0.5 / left, 0.5);
        tm.fill.material.color.setHex(left < 0.25 ? 0xff5a3c : 0xffc23c);
      }
      if (T === 'coil') {
        s.coilRings.forEach((r, k) => { r.position.y = 0.7 + ((k * 0.45 + timeS * 0.9) % 1.35); r.rotation.z = timeS * (2 + k); });
        const fizz = 1 + 0.25 * Math.sin(timeS * 14) + (Math.random() < 0.15 ? 0.3 : 0);
        s.orb.scale.setScalar(fizz * last); s.orb.rotation.y = timeS * 3; s.orbGlow.material.opacity = (0.6 + 0.4 * Math.sin(timeS * 22)) * last;
      }
      if (T === 'turret') {
        s.turretHead.rotation.y = -(d.aim ?? 0) + Math.PI / 2;
        const D = DEVICES.turret, fired = Math.max(0, Math.min(1, (d.cd - (D.every - 0.1)) / 0.1));             // 1 just after a shot
        s.barrels.position.z = -0.14 * fired; s.muzzle.visible = fired > 0.05; s.muzzle.material.opacity = fired; s.muzzle.scale.setScalar(0.6 + 0.8 * fired);
      }
      if (T === 'mines') {
        const blink = Math.sin(timeS * 8 + i * 1.7) > -0.2;
        s.mineLed.visible = blink; s.mineGlow.material.opacity = blink ? 0.9 * last : 0.15;
        s.mineZone.material.opacity = (0.22 + 0.12 * Math.sin(timeS * 4 + i)) * floorIn;
      }
      if (T === 'magnet') {
        s.wellTop.position.y = 1.25 + 0.12 * Math.sin(timeS * 2.4);
        s.gyroA.rotation.set(timeS * 2.1, timeS * 1.3, 0); s.gyroB.rotation.set(-timeS * 1.4, 0, timeS * 2.6);
        s.wellGlow.material.opacity = (0.55 + 0.25 * Math.sin(timeS * 5)) * last;
        const R = u(DEVICES.magnet.radius);
        for (const [ring, off] of [[s.wring, 0], [s.wring2, 0.5]]) { const r = (timeS * 0.9 + off) % 1; ring.scale.setScalar(Math.max(0.05, R * (1 - r))); ring.material.opacity = 0.7 * r * floorIn; }
        s.motes.forEach((sp, k) => { const ph = (timeS * 0.7 + k / s.motes.length) % 1, a = k * 1.047 + timeS * 1.8 + ph * 3; const rr = (1 - ph) * 3.2 + 0.4; sp.position.set(Math.cos(a) * rr, 0.4 + ph * 0.85, Math.sin(a) * rr); sp.material.opacity = ph * 0.9 * last; });
      }
      if (T === 'stasis') {
        s.crystal.position.y = 1.35 + 0.1 * Math.sin(timeS * 2); s.crystal.rotation.y = timeS * 1.6;
        s.crystalGlow.position.y = s.crystal.position.y; s.crystalGlow.material.opacity = (0.6 + 0.3 * Math.sin(timeS * 6)) * last;
        s.field.material.opacity = (0.45 + 0.1 * Math.sin(timeS * 3)) * floorIn;
        s.fieldEdge.material.opacity = 0.9 * floorIn; s.fieldEdge.scale.setScalar(u(DEVICES.stasis.radius) * (0.6 + 0.4 * floorIn));
        s.field.scale.setScalar(0.6 + 0.4 * floorIn);
      }
    });
    // one-shot effects (the first live one is drawn)
    const e = m && m.fx && m.fx[0];
    fxRing.visible = fxFlash.visible = !!e;
    if (e) {
      const dur = e.type === 'break' ? 0.6 : 0.5, k = 1 - e.t / dur;
      const R = e.type === 'boom' ? u(e.r || 230) : 3;
      fxRing.position.set(u(e.x), 0.07, u(e.y)); fxRing.scale.setScalar(Math.max(0.05, R * k));
      fxRing.material.color.setHex(e.type === 'boom' ? 0xffb340 : 0xe6c0ff);
      fxRing.material.opacity = 1 - k;
      fxFlash.position.set(u(e.x), 0.9, u(e.y)); fxFlash.scale.setScalar(R * 0.9 * (0.3 + k)); fxFlash.material.opacity = (1 - k) * 0.9;
    }
  }
  return { sync };
}
