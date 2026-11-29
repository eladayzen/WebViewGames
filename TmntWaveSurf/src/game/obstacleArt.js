// Floating obstacles: OBJECTS, not enemies (2026-11-25 -- the small enemy characters read
// as people to fight; these read as things in the water to dodge). Drawn once into
// offscreen canvases in the game's toon style (thick ink outline, flat fills, one
// highlight), then blitted like any sprite. `wl` = waterline as a fraction of height.
const INK = '#1a0f2e';
const S = 256;   // sprite height in px

function cv(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'round'; draw(g, w, h); return c; }
function outline(g, lw) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); }

/** A barrel silhouette path: bulging sides, flat top and bottom. */
function barrelPath(g, x0, y0, w, h, bulge) {
  g.beginPath();
  g.moveTo(x0 + w * bulge, y0);
  g.lineTo(x0 + w * (1 - bulge), y0);
  g.quadraticCurveTo(x0 + w * 1.04, y0 + h / 2, x0 + w * (1 - bulge), y0 + h);
  g.lineTo(x0 + w * bulge, y0 + h);
  g.quadraticCurveTo(x0 - w * 0.04, y0 + h / 2, x0 + w * bulge, y0);
  g.closePath();
}

function woodBarrel() {
  const w = S * 0.74, h = S, lw = S * 0.035, m = lw;
  return cv(Math.ceil(w + 2 * m), h + 2 * m, (g) => {
    const x0 = m, y0 = m + S * 0.06, bh = h - S * 0.08;
    barrelPath(g, x0, y0, w, bh, 0.1); g.fillStyle = '#c4762f'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#e09a52'; g.fillRect(x0 + w * 0.18, y0, w * 0.16, bh);            // highlight stave
    g.fillStyle = '#8a4a1c'; g.fillRect(x0 + w * 0.78, y0, w * 0.26, bh);            // shadow side
    g.strokeStyle = 'rgba(26,15,46,0.45)'; g.lineWidth = lw * 0.5;
    for (const f of [0.36, 0.56, 0.76]) { g.beginPath(); g.moveTo(x0 + w * f, y0); g.quadraticCurveTo(x0 + w * (f + (f - 0.5) * 0.15), y0 + bh / 2, x0 + w * f, y0 + bh); g.stroke(); }
    for (const f of [0.2, 0.8]) { g.fillStyle = '#4a4a5c'; g.fillRect(x0 - 5, y0 + bh * f - bh * 0.05, w + 10, bh * 0.1); g.fillStyle = '#8c8ca6'; g.fillRect(x0 - 5, y0 + bh * f - bh * 0.05, w + 10, bh * 0.025); }
    g.restore();
    barrelPath(g, x0, y0, w, bh, 0.1); outline(g, lw);
    g.beginPath(); g.ellipse(x0 + w / 2, y0, w * 0.4, S * 0.055, 0, 0, Math.PI * 2); g.fillStyle = '#a7612a'; g.fill(); outline(g, lw * 0.8);   // lid
    g.beginPath(); g.ellipse(x0 + w / 2, y0, w * 0.28, S * 0.03, 0, 0, Math.PI * 2); g.strokeStyle = 'rgba(26,15,46,0.4)'; g.lineWidth = lw * 0.4; g.stroke();
  });
}

function toxicDrum() {
  const w = S * 0.66, h = S, lw = S * 0.035, m = lw + S * 0.04;
  return cv(Math.ceil(w + 2 * m), h + 2 * m, (g) => {
    const x0 = m, y0 = m + S * 0.07, bh = h - S * 0.1;
    g.beginPath(); g.roundRect(x0, y0, w, bh, S * 0.04); g.fillStyle = '#f2c230'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#ffe27a'; g.fillRect(x0 + w * 0.14, y0, w * 0.12, bh);
    g.fillStyle = '#c4901a'; g.fillRect(x0 + w * 0.8, y0, w * 0.2, bh);
    const by = y0 + bh * 0.42, bhh = bh * 0.2;                                           // hazard stripe band
    g.fillStyle = INK; g.fillRect(x0, by, w, bhh);
    g.fillStyle = '#f2c230'; for (let k = -2; k < 8; k++) { g.beginPath(); const sx = x0 + k * w * 0.2; g.moveTo(sx, by + bhh); g.lineTo(sx + w * 0.1, by + bhh); g.lineTo(sx + w * 0.1 + bhh * 0.6, by); g.lineTo(sx + bhh * 0.6, by); g.closePath(); g.fill(); }
    g.strokeStyle = 'rgba(26,15,46,0.5)'; g.lineWidth = lw * 0.6;
    for (const f of [0.18, 0.82]) { g.beginPath(); g.moveTo(x0, y0 + bh * f); g.lineTo(x0 + w, y0 + bh * f); g.stroke(); }   // ribs
    g.restore();
    g.beginPath(); g.roundRect(x0, y0, w, bh, S * 0.04); outline(g, lw);
    // ooze spilling over the lid
    g.beginPath(); g.ellipse(x0 + w / 2, y0, w * 0.5, S * 0.06, 0, 0, Math.PI * 2); g.fillStyle = '#00d81a'; g.fill(); outline(g, lw * 0.8);
    g.fillStyle = '#00ff1e';
    for (const [dx, len] of [[0.12, 0.2], [0.35, 0.12], [0.7, 0.26], [0.9, 0.1]]) {
      const x = x0 + w * dx, r = S * 0.03;
      g.beginPath(); g.moveTo(x - r, y0); g.lineTo(x - r, y0 + bh * len); g.arc(x, y0 + bh * len, r, Math.PI, 0, true); g.lineTo(x + r, y0); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 0.5; g.stroke();
    }
    g.beginPath(); g.ellipse(x0 + w * 0.4, y0 - S * 0.01, w * 0.18, S * 0.02, 0, 0, Math.PI * 2); g.fillStyle = '#b6ffbe'; g.fill();
  });
}

function crate() {
  const s = S * 0.82, lw = S * 0.035, m = S * 0.12;
  return cv(Math.ceil(s + 2 * m), Math.ceil(s + 2 * m), (g, W, H) => {
    g.translate(W / 2, H / 2); g.rotate(-0.16); g.translate(-s / 2, -s / 2);
    g.fillStyle = '#d29a52'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#a8702e'; for (const f of [0.33, 0.66]) g.fillRect(0, s * f - lw * 0.3, s, lw * 0.6);   // plank seams
    const b = s * 0.14;                                                                                      // frame + X brace
    g.fillStyle = '#b77a36'; g.fillRect(0, 0, s, b); g.fillRect(0, s - b, s, b); g.fillRect(0, 0, b, s); g.fillRect(s - b, 0, b, s);
    g.save(); g.beginPath(); g.rect(b, b, s - 2 * b, s - 2 * b); g.clip();
    g.strokeStyle = '#b77a36'; g.lineWidth = b * 0.9; g.beginPath(); g.moveTo(b, b); g.lineTo(s - b, s - b); g.stroke();
    g.strokeStyle = INK; g.lineWidth = lw * 0.5; g.beginPath(); g.moveTo(b, b + b * 0.6); g.lineTo(s - b - b * 0.6, s - b); g.moveTo(b + b * 0.6, b); g.lineTo(s - b, s - b - b * 0.6); g.stroke();
    g.restore();
    g.strokeStyle = INK; g.lineWidth = lw * 0.5; g.strokeRect(b, b, s - 2 * b, s - 2 * b);
    g.fillStyle = '#efc07c'; g.fillRect(lw, lw, s - 2 * lw, b * 0.3);                                       // top highlight
    g.fillStyle = INK; for (const [x, y] of [[0.5, 0.5], [s - 1, 0.5], [0.5, s - 1], [s - 1, s - 1]]) { g.beginPath(); g.arc(x ? b / 2 + (x > 1 ? s - b : 0) : b / 2, y > 1 ? s - b / 2 : b / 2, lw * 0.45, 0, 7); g.fill(); }   // nails
    g.strokeStyle = INK; g.lineWidth = lw; g.strokeRect(0, 0, s, s);
  });
}

function seaMine() {
  const r = S * 0.34, lw = S * 0.035, sp = S * 0.11, m = lw + sp;
  const size = Math.ceil(2 * (r + m));
  return cv(size, Math.ceil(size + S * 0.05), (g, W) => {
    const cx = W / 2, cy = r + m;
    for (let k = 0; k < 8; k++) {                                         // spikes (horns)
      const a = -Math.PI / 2 + k * Math.PI / 4; if (k === 0 || k === 4) continue;   // top = the warning light, bottom = under water
      const x1 = cx + Math.cos(a) * r * 0.9, y1 = cy + Math.sin(a) * r * 0.9, x2 = cx + Math.cos(a) * (r + sp), y2 = cy + Math.sin(a) * (r + sp);
      g.strokeStyle = INK; g.lineWidth = S * 0.07; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.strokeStyle = '#8c8ca6'; g.lineWidth = S * 0.035; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.fillStyle = '#c7c7dc'; g.beginPath(); g.arc(x2, y2, S * 0.032, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = lw * 0.5; g.stroke();
    }
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = '#3d3a55'; g.fill();
    g.save(); g.clip(); g.fillStyle = '#25223a'; g.beginPath(); g.arc(cx + r * 0.35, cy + r * 0.35, r, 0, 7); g.fill();
    g.fillStyle = '#5d5a80'; g.beginPath(); g.arc(cx - r * 0.35, cy - r * 0.4, r * 0.35, 0, 7); g.fill(); g.restore();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); outline(g, lw);
    g.strokeStyle = 'rgba(26,15,46,0.6)'; g.lineWidth = lw * 0.6; g.beginPath(); g.ellipse(cx, cy, r, r * 0.25, 0, 0, Math.PI); g.stroke();   // seam
    g.beginPath(); g.roundRect(cx - r * 0.16, cy - r * 1.08, r * 0.32, r * 0.2, r * 0.05); g.fillStyle = '#5d5a80'; g.fill(); outline(g, lw * 0.6);   // light housing
    g.canvas.lightY = (cy - r * 1.1) / g.canvas.height;
  });
}

/** type -> { img, wl, light? } ; light = [x, y] fraction of a blinking warning light (drawn live). */
export function makeObstacleArt() {
  return {
    barrel: { img: woodBarrel(), wl: 0.86 },
    toxic: { img: toxicDrum(), wl: 0.86, glow: '#00ff1e' },
    crate: { img: crate(), wl: 0.78 },
    mine: (() => { const img = seaMine(); return { img, wl: 0.74, light: [0.5, img.lightY] }; })(),
  };
}
export const OBSTACLE_TYPES = ['barrel', 'toxic', 'crate', 'mine'];
