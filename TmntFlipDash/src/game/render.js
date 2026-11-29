// Everything drawn on #fx, back to front (the layer stack is frame() at the bottom):
//   sky gradient + moon -> clouds (0.06) -> far skyline (0.15, hazed) ->
//   near skyline (0.38, lightly hazed) -> track (1.0: walls, enemies, pizza,
//   Donnie) -> particles -> speed lines -> light grade (warm wash + vignette).
//
// ART: Kolbo, Tales-of-TMNT style DNAs (see .kolbo/production.md). Skyline
// buildings are individual sprites placed per slot by a hash -- never a strip.
// Wall textures are world-anchored repeating patterns (bricks stay level even
// up a shaft, like real buildings).
import { TRACK, PLAYER, CAMERA, SPEED, PAL, ENEMY } from './constants.js';
import { SOLID, NONE, THEME } from './track.js';
import { IMG, imagesReady } from './assets.js';

const HALF = TRACK.WIDTH / 2;
const TEX_U = 240;          // u of world per texture repeat

export function createRenderer(canvas, track, runner) {
  const ctx = canvas.getContext('2d');
  const cam = { x: 0, y: 0, viewH: CAMERA.VIEW_H, init: false };
  const parts = [];
  let W = 1, H = 1, scale = 1, time = 0, spin = 0, runPhase = 0, landSquash = 0;
  let pats = null, hazed = null;

  function resize(w, h) { W = w; H = h; }

  /** Patterns and haze-tinted skyline copies, built once the images decode. */
  function prepare() {
    if (pats || !imagesReady()) return !!pats;
    pats = { brick: ctx.createPattern(IMG.tex_brick, 'repeat'), sewer: ctx.createPattern(IMG.tex_sewer, 'repeat'), street: ctx.createPattern(IMG.tex_street, 'repeat') };
    const tint = (img, color, a) => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
      return c;
    };
    const blds = [IMG.bld0, IMG.bld1, IMG.bld2, IMG.bld3];
    hazed = { far: blds.map((b) => tint(b, '#3b2466', 0.72)), near: blds.map((b) => tint(b, '#2a1846', 0.48)), cloud: tint(IMG.cloud, '#2a1846', 0.25) };
    return true;
  }

  // ---------------------------------------------------------------- camera
  function updateCamera(dt) {
    const p = runner.p, c = track.at(p.s);
    const viewH = CAMERA.VIEW_H + Math.max(0, p.speed - SPEED.START) * CAMERA.VIEW_H_PER_SPEED;
    const viewW = viewH * W / H;
    const tx = Math.cos(c.a), ty = -Math.sin(c.a);
    const lead = Math.abs(tx) * CAMERA.LEAD_X * viewW + Math.abs(ty) * CAMERA.LEAD_Y * viewH;
    const fx = c.x + tx * lead, fy = c.y + ty * lead;
    if (!cam.init) { cam.x = fx; cam.y = fy; cam.viewH = viewH; cam.init = true; }
    const k = Math.min(1, CAMERA.FOLLOW * dt);
    cam.x += (fx - cam.x) * k; cam.y += (fy - cam.y) * k;
    cam.viewH += (viewH - cam.viewH) * Math.min(1, 1.5 * dt);
    scale = H / cam.viewH;
  }
  const sx = (x) => (x - cam.x) * scale + W / 2;
  const sy = (y) => (y - cam.y) * scale + H / 2;

  // ---------------------------------------------------------------- background
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  /** One parallax row of individual buildings. Slot + hash: variant, jitter, size, skip. */
  function skyline(id, sprites, par, slotU, heightU, groundFrac, fill) {
    const ox = cam.x * par, oy = cam.y * par * 0.6;
    const s = scale * (0.55 + par);                      // nearer rows draw bigger
    const ground = H * groundFrac - oy * s;              // the row's base line on screen
    const left = Math.floor((ox - W / 2 / s) / slotU) - 2, right = Math.ceil((ox + W / 2 / s) / slotU) + 1;
    let prevV = -1;
    for (let i = left; i <= right; i++) {
      if (hash(i * 7 + id) < 0.12) continue;               // occasional empty lot
      let v = Math.floor(hash(i * 13 + id * 3) * sprites.length);
      if (v === prevV) v = (v + 1) % sprites.length; prevV = v;
      const img = sprites[v];
      const h = heightU * (0.8 + hash(i * 5 + id) * 0.45) * s;
      const w = img.width * h / img.height;
      const x = (i * slotU + (hash(i * 3 + id) - 0.5) * slotU * 0.6 - ox) * s + W / 2;
      ctx.drawImage(img, x - w / 2, ground - h, w, h);
    }
    if (ground < H) { ctx.fillStyle = fill; ctx.fillRect(0, ground - 1, W, H - ground + 1); }
  }
  function background() {
    const th = track.themeAt(runner.p.s);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1a0f33'); g.addColorStop(0.55, PAL.purple); g.addColorStop(1, '#b8467a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // moon with a soft halo
    const mx = W * 0.82, my = H * 0.17, mr = H * 0.07;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 3);
    halo.addColorStop(0, 'rgba(255,233,168,0.35)'); halo.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = halo; ctx.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
    // clouds: slow parallax plus their own drift
    const cs = scale * 0.6;
    for (let i = -1; i < 5; i++) {
      const span = W * 1.6;
      const x = ((i * W * 0.42 - cam.x * 0.06 * cs - time * 12) % span + span) % span - W * 0.3;
      const y = H * (0.08 + hash(i) * 0.22) - cam.y * 0.04 * cs;
      const w = (260 + hash(i + 9) * 160) * cs;
      ctx.drawImage(hazed.cloud, x, y, w, w * IMG.cloud.height / IMG.cloud.width);
    }
    skyline(1, hazed.far, 0.15, 230, 560, 0.86, '#2c1a4d');
    skyline(2, hazed.near, 0.32, 260, 400, 1.02, '#1b0f2c');
    if (th === THEME.SEWER) { ctx.fillStyle = 'rgba(8,12,18,0.45)'; ctx.fillRect(0, 0, W, H); }
  }

  // ---------------------------------------------------------------- track
  /** Screen points along the track at offset d (a number, or a function of s). */
  function pathPts(s0, s1, d, step) {
    const pts = [];
    for (let s = s0; s <= s1; s += step) { const q = track.point(s, typeof d === 'function' ? d(s) : d); pts.push(sx(q.x), sy(q.y)); }
    return pts;
  }
  /** How thick the slab behind a wall may be at s: on the INSIDE of a bend an
   *  offset past the bend radius folds the outline over itself, so within
   *  reach of a bend that turns toward this side it shrinks to fit. */
  function slabDepth(side, s, full) {
    const inner = TRACK.ARC_R - HALF - TRACK.WALL - 10;
    for (let q = s - 500; q <= s + 500; q += 50) {
      const turn = track.at(q + 25).a - track.at(q - 25).a;
      if (side * turn > 0.01) return Math.min(full, inner);
    }
    return full;
  }
  function poly(a, b) {
    ctx.beginPath(); ctx.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]);
    for (let i = b.length - 2; i >= 0; i -= 2) ctx.lineTo(b[i], b[i + 1]);
    ctx.closePath();
  }
  function line(a) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) ctx.lineTo(a[i], a[i + 1]); }
  function runs(a, b, step, get, fn) {
    let start = a, v = get(a);
    for (let s = a + step; s <= b + step; s += step) {
      const nv = s > b ? undefined : get(s);
      if (nv !== v) { fn(start, Math.min(s, b), v); start = s; v = nv; }
    }
  }
  /** Fill the current path with a world-anchored texture, then darken it by `shade`. */
  function texFill(pat, img, shade) {
    const k = scale * TEX_U / img.width;
    pat.setTransform(new DOMMatrix([k, 0, 0, k, sx(0), sy(0)]));
    ctx.fillStyle = pat; ctx.fill();
    if (shade > 0) { ctx.fillStyle = `rgba(10,6,18,${shade})`; ctx.fill(); }
  }
  const wallTex = (th) => th === THEME.SEWER ? ['sewer', IMG.tex_sewer] : th === THEME.STREET ? ['street', IMG.tex_street] : ['brick', IMG.tex_brick];

  function drawTrack() {
    const p = runner.p, viewW = cam.viewH * W / H;
    const reach = Math.hypot(viewW, cam.viewH) * 0.75;
    const s0 = Math.max(0, p.s - reach), s1 = p.s + reach * 1.3;
    const step = 12;
    // tunnel / shaft interiors: the same wall texture, deep in shadow
    runs(s0, s1, step, (s) => track.wallAt(1, s) !== NONE ? track.themeAt(s) : -1, (a, b, th) => {
      if (th < 0) return;
      poly(pathPts(a, b + step, -HALF, step), pathPts(a, b + step, HALF, step));
      if (th === THEME.SEWER) { texFill(pats.sewer, IMG.tex_sewer, 0.62); return; }
      // a shaft is the alley between two buildings: the city stays visible through it
      ctx.fillStyle = 'rgba(18,8,32,0.5)'; ctx.fill();
    });
    for (const side of [-1, 1]) {
      runs(s0, s1, step, (s) => track.wallAt(side, s) === SOLID ? track.themeAt(s) : -1, (a, b, th) => {
        if (th < 0) return;
        const [k, img] = wallTex(th);
        const inner = pathPts(a, b + step, side * HALF, step);
        const mid = pathPts(a, b + step, side * (HALF + TRACK.WALL), step);
        // The mass behind the wall is a real object with an inked outline -- the
        // ground below a floor runs deep, a building above a ceiling is a slab.
        // An un-inked edge where a tunnel starts read as a clipping mask.
        const depth = side < 0 ? 1400 : 380;
        const far = pathPts(a, b + step, (q) => side * (HALF + TRACK.WALL + slabDepth(side, q, depth)), step);
        poly(mid, far); texFill(pats[k], img, 0.5);
        ctx.strokeStyle = PAL.ink; ctx.lineWidth = Math.max(3, 8 * scale); ctx.stroke();
        poly(inner, mid); texFill(pats[k], img, 0);
        ctx.strokeStyle = PAL.ink; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, 8 * scale);
        poly(inner, mid); ctx.stroke();
        line(inner); ctx.strokeStyle = th === THEME.SEWER ? PAL.green : PAL.cyan; ctx.lineWidth = Math.max(2, 4 * scale); ctx.stroke();
      });
      // gaps: no fill over the hole (a translucent box over the sky read as a
      // mask) -- glowing ooze-green broken ends either side instead
      runs(s0, s1, step, (s) => track.wallAt(side, s) !== SOLID && track.wallAt(side, s) !== NONE ? 1 : 0, (a, b, v) => {
        if (!v) return;
        for (const s of [a, b]) {
          const q0 = track.point(s, side * HALF), q1 = track.point(s, side * (HALF + TRACK.WALL));
          ctx.beginPath(); ctx.moveTo(sx(q0.x), sy(q0.y)); ctx.lineTo(sx(q1.x), sy(q1.y));
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(0,255,30,0.35)'; ctx.lineWidth = Math.max(6, 18 * scale); ctx.stroke();
          ctx.strokeStyle = PAL.green; ctx.lineWidth = Math.max(2, 6 * scale); ctx.stroke();
        }
      });
    }
  }

  // ---------------------------------------------------------------- actors
  /** Local (0,0) = track point (s, d); +x along travel; -y away from the wall on `side`. */
  function frameAt(s, d, side) {
    const q = track.point(s, d);
    ctx.translate(sx(q.x), sy(q.y)); ctx.rotate(-q.a); ctx.scale(scale, scale);
    if (side > 0) ctx.scale(1, -1);
  }
  /** Draw `img` standing on the local origin, `h` u tall. */
  function stand(img, h, flipX = false) {
    const w = img.width * h / img.height;
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, -h, w, h);
  }

  function drawPizza(z) {
    ctx.save(); frameAt(z.s, z.d, -1);
    const bob = Math.sin(time * 5 + z.s * 0.01) * 6;
    ctx.translate(0, bob + 28); ctx.rotate(Math.sin(time * 3 + z.s) * 0.15);
    stand(IMG.pizza, 56);
    ctx.restore();
  }

  function drawEnemy(e) {
    const k = ENEMY[e.kind];
    ctx.save(); frameAt(e.s, e.side * (HALF - k.hover), e.side);
    const img = IMG[e.kind];
    if (e.kind === 'drone') ctx.translate(0, Math.sin(e.t * 3) * 8);
    else if (e.kind === 'mouser') ctx.translate(0, -Math.abs(Math.sin(e.t * 9)) * 6);
    else ctx.scale(1, 1 + Math.sin(e.t * 4) * 0.025);
    stand(img, k.drawH);
    ctx.restore();
  }
  /** A knocked-out enemy tumbles off the screen. */
  function drawKO(e, dt) {
    e.ko += dt;
    if (e.ko > 1.2) return;
    const k = ENEMY[e.kind];
    ctx.save(); frameAt(e.s + e.ko * 500, e.side * (HALF - k.hover - e.ko * 700 + e.ko * e.ko * 900), e.side);
    ctx.translate(0, -k.drawH / 2); ctx.rotate(e.ko * 10); ctx.globalAlpha = Math.max(0, 1 - e.ko / 1.2);
    ctx.translate(0, k.drawH / 2); stand(IMG[e.kind], k.drawH);
    ctx.restore();
  }

  function drawPlayer() {
    const p = runner.p;
    if (p.invuln > 0 && p.freeze <= 0 && p.hurtFlash <= 0 && Math.floor(time * 14) % 2 === 0) return;
    ctx.save();
    const runH = PLAYER.H * 1.45;      // the sprite includes the staff above his head
    if (p.grounded || p.freeze > 0) {
      frameAt(p.s, p.d, p.side);
      if (landSquash > 0) { const u = landSquash / 0.08; ctx.scale(1 + 0.18 * u, 1 - 0.12 * u); }
      if (p.hurtFlash > 0) stand(IMG.donnie_hurt, runH * 0.95);
      else {
        const frames = IMG.donnie_run;
        stand(frames[Math.floor(runPhase) % frames.length], runH);
      }
    } else {
      const off = Math.cos(p.rot) * PLAYER.H * 0.42;
      frameAt(p.s, p.d + off, -1);
      ctx.rotate(-spin);
      const r = 50; ctx.drawImage(IMG.donnie_ball, -r, -r * IMG.donnie_ball.height / IMG.donnie_ball.width, r * 2, r * 2 * IMG.donnie_ball.height / IMG.donnie_ball.width);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- particles
  function burst(s, d, color, n, speed) {
    const q = track.point(s, d);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
      parts.push({ x: q.x, y: q.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.3, color, r: 6 + Math.random() * 8 });
    }
  }
  function drawParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i]; q.life -= dt; if (q.life <= 0) { parts.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96;
      ctx.globalAlpha = Math.min(1, q.life / 0.3); ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(sx(q.x), sy(q.y), q.r * scale, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function speedLines() {
    const p = runner.p, a = track.at(p.s).a;
    const k = (p.speed - SPEED.START) / (SPEED.MAX - SPEED.START);
    if (k < 0.1) return;
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-a);
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + 0.14 * k})`; ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const y = (hash(i * 3.1) - 0.5) * H * 1.4, len = (80 + hash(i) * 200) * (0.5 + k);
      const x = ((hash(i * 7.7) * 2000 - time * 2600 * (0.6 + k)) % 2000 + 2000) % 2000 - 1000;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
    ctx.restore();
  }
  /** Code light grade: warm moon wash from the upper right + vignette. Fuses the layers. */
  function lightGrade() {
    const g = ctx.createRadialGradient(W * 0.82, H * 0.15, 0, W * 0.82, H * 0.15, Math.max(W, H) * 0.9);
    g.addColorStop(0, 'rgba(255,200,120,0.10)'); g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  function frame(dt) {
    time += dt;
    const p = runner.p;
    spin += dt * 16;
    if (p.grounded) runPhase += dt * Math.min(p.speed / 55, 20);    // frame advance keyed to distance run
    landSquash = Math.max(0, landSquash - dt);
    updateCamera(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!prepare()) { ctx.fillStyle = '#1a0f33'; ctx.fillRect(0, 0, W, H); return; }
    background();
    drawTrack();
    const near = (s) => s > p.s - 2500 && s < p.s + 3500;
    for (const z of track.pizzas) if (!z.taken && near(z.s)) drawPizza(z);
    for (const e of track.enemies) if (near(e.s)) { if (e.alive) drawEnemy(e); else if (e.ko !== undefined) drawKO(e, dt); }
    drawPlayer();
    drawParticles(dt);
    speedLines();
    lightGrade();
  }

  return {
    resize, frame, burst,
    land() { landSquash = 0.08; },
    resetCamera() { cam.init = false; parts.length = 0; },
  };
}
