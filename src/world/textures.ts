import { drawLeaf } from './tree-tex';
import { RawTexture, type Scene, Texture } from '@babylonjs/core';
import { painted } from '../render/toon';

/** Painterly, tileable surfaces. All are drawn in light, near-neutral tones so vertex colours can tint them. */
type Ctx = CanvasRenderingContext2D;
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
type R = () => number;
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

/** Repeat a drawing across the tile edges it overlaps. */
function wrap(c: Ctx, S: number, x: number, y: number, r: number, f: () => void) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx + r < 0 || x + dx - r > S || y + dy + r < 0 || y + dy - r > S) continue; c.save(); c.translate(x + dx, y + dy); f(); c.restore(); }
}
/** Broad soft colour washes, then short dry-brush strokes. */
function wash(c: Ctx, S: number, R: R, n: number, r0: number, r1: number, col: () => string) {
  for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, r = r0 + R() * (r1 - r0), k = col(); wrap(c, S, x, y, r, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, k); g.addColorStop(1, k.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); }); }
}
function strokes(c: Ctx, S: number, R: R, n: number, len: number, w: number, ang: number, spread: number, col: () => string) {
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, a = ang + (R() - 0.5) * spread, l = len * (0.4 + R()), b = (R() - 0.5) * l * 0.3; c.strokeStyle = col(); c.lineWidth = w * (0.4 + R()); wrap(c, S, x, y, l, () => { c.beginPath(); c.moveTo(-Math.cos(a) * l / 2, -Math.sin(a) * l / 2); c.quadraticCurveTo(b, b, Math.cos(a) * l / 2, Math.sin(a) * l / 2); c.stroke(); }); }
}
/** One quarried stone: squared but uneven outline, mottled face, thin worn arrises, chips and hairline cracks. */
function stone(c: Ctx, S: number, R: R, x: number, y: number, w: number, h: number, hue: number, sat: number, lum: number, wear: number, round = 0.16) {
  const m = Math.min(w, h), cr = m * round * 0.9, j = m * 0.022, X = w / 2, Y = h / 2, pts: [number, number][] = [];
  const skew = () => (R() - 0.5) * m * 0.075, co = [[-X + skew(), -Y + skew()], [X + skew(), -Y + skew()], [X + skew(), Y + skew()], [-X + skew(), Y + skew()]];
  for (let e = 0; e < 4; e++) { const a = co[e], b = co[(e + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, n = Math.max(3, Math.round(L / (m * 0.4))), c0 = cr * (0.5 + R()), c1 = cr * (0.5 + R()); for (let i = 0; i <= n; i++) { const t = c0 + (L - c0 - c1) * (i / n), o = (R() - 0.5) * j * 2 - (R() < 0.10 ? j * 2.4 : 0); pts.push([a[0] + ux * t - uy * o, a[1] + uy * t + ux * o]); } }
  const path = (k: number, ox = 0, oy = 0) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0] * k + ox, p[1] * k + oy) : c.moveTo(p[0] * k + ox, p[1] * k + oy))); c.closePath(); };
  const seed = (R() * 1e6 | 0) + 1;
  wrap(c, S, x, y, Math.max(w, h) * 0.75, () => {
    const q = seeded(seed); for (let i = 0; i < 3; i++) q();
    c.lineJoin = 'round'; path(1); c.fillStyle = hsl(hue, sat, lum); c.fill(); c.save(); c.clip();
    for (let i = 0; i < 5; i++) { const px = (q() - 0.5) * w, py = (q() - 0.5) * h, r = m * (0.35 + q() * 0.7), g = c.createRadialGradient(px, py, 0, px, py, r), d = q() < 0.5 ? -9 : 8, col = hsl(hue + (q() - 0.5) * 26, sat + q() * 8, lum + d, 0.4); g.addColorStop(0, col); g.addColorStop(1, hsl(hue, sat, lum + d, 0)); c.fillStyle = g; c.fillRect(-w, -h, w * 2, h * 2); }
    c.lineCap = 'round'; for (let i = 0; i < 14; i++) { c.strokeStyle = hsl(hue + (q() - 0.5) * 20, sat, lum + (q() - 0.5) * 24, 0.16); c.lineWidth = 1 + q() * m * 0.05; const px = (q() - 0.5) * w, py = (q() - 0.5) * h, l = w * (0.05 + q() * 0.2), a = (q() - 0.5) * 0.7; c.beginPath(); c.moveTo(px - l, py - l * a); c.lineTo(px + l, py + l * a); c.stroke(); }
    // soft ambient falloff to the joints, then a thin lit arris and a thin shaded one
    c.lineWidth = m * 0.16; c.strokeStyle = hsl(hue - 14, sat + 4, lum - 24, 0.13); path(1); c.stroke(); c.lineWidth = m * 0.08; c.strokeStyle = hsl(hue - 14, sat + 4, lum - 26, 0.20); path(1); c.stroke();
    c.lineWidth = Math.max(1.6, m * 0.018); c.strokeStyle = hsl(hue + 6, sat, lum + 15, 0.6); path(0.985, 1.2, 1.6); c.stroke(); c.lineWidth = Math.max(2, m * 0.026); c.strokeStyle = hsl(hue - 18, sat + 2, lum - 28, 0.5); path(1, -1.2, -1.8); c.stroke();
    for (let i = 0; i < 3; i++) if (q() < 0.6) { const p = pts[Math.floor(q() * pts.length)], z = m * (0.03 + q() * 0.07); c.fillStyle = hsl(hue - 14, sat, lum - 22, 0.6); c.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.05, e = z * (0.6 + q() * 0.8); c.lineTo(p[0] + Math.cos(a) * e, p[1] + Math.sin(a) * e); } c.fill(); }
    for (let i = 0; i < 16; i++) { const l = q() < 0.7 ? -20 : 12; c.fillStyle = hsl(hue - 6, sat, lum + l, 0.32); c.beginPath(); c.arc((q() - 0.5) * w * 0.94, (q() - 0.5) * h * 0.94, 0.7 + q() * 1.7, 0, 7); c.fill(); }
    if (q() < wear) { let px = (q() - 0.5) * w * 0.8, py = -h / 2, a = Math.PI / 2 + (q() - 0.5); const t: number[][] = [[px, py]]; for (let i = 0; i < 9; i++) { a += (q() - 0.5) * 1.3; px += Math.cos(a) * h * 0.12; py += Math.sin(a) * h * 0.12; t.push([px, py]); } const line = () => { c.beginPath(); t.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }; c.strokeStyle = hsl(hue - 20, sat, lum - 34, 0.7); c.lineWidth = 1.5; line(); c.translate(1.3, 1.4); c.strokeStyle = hsl(hue + 8, sat, lum + 12, 0.35); c.lineWidth = 1; line(); }
    c.restore();
  });
}
/** Sandy grain over the whole surface, at two scales. */
function grain(c: Ctx, S: number, R: R, amp: number) {
  const im = c.getImageData(0, 0, S, S), d = im.data, L = 256, lo = new Float32Array(L * L); for (let i = 0; i < lo.length; i++) lo[i] = R() - 0.5;
  for (let y = 0, o = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) { const v = (lo[((y >> 1) & 255) * L + ((x >> 1) & 255)] * 0.6 + lo[((y + 91) & 255) * L + ((x * 3 + 17) & 255)] * 0.7) * amp; d[o] += v; d[o + 1] += v; d[o + 2] += v * 0.92; }
  c.putImageData(im, 0, 0);
}

/** Hairline cracks that wander and sometimes fork; each has a lit lower lip. */
function cracks(c: Ctx, S: number, R: R, n: number, step: number, w: number, dark: string, lit: string) {
  for (let k = 0; k < n; k++) {
    const x = R() * S, y = R() * S, runs: number[][][] = []; const run = (px: number, py: number, a: number, m: number) => { const p = [[px, py]]; for (let i = 0; i < m; i++) { a += (R() - 0.5) * 1.2; px += Math.cos(a) * step; py += Math.sin(a) * step; p.push([px, py]); if (m > 6 && R() < 0.12) run(px, py, a + (R() < 0.5 ? 0.9 : -0.9), 4); } runs.push(p); }; run(0, 0, R() * 6.28, 12);
    wrap(c, S, x, y, step * 14, () => { c.lineJoin = 'round'; for (const [col, o] of [[lit, w * 0.9], [dark, 0]] as const) { c.strokeStyle = col; c.lineWidth = w; for (const p of runs) { c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0] + o, q[1] + o) : c.moveTo(q[0] + o, q[1] + o))); c.stroke(); } } });
  }
}
/** Rain streaks: soft vertical stains that start sharp and fade downwards. */
function streaks(c: Ctx, S: number, R: R, n: number, len: number, w: number, col: () => string) {
  for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, l = len * (0.4 + R()), b = w * (0.3 + R()), k = col(); wrap(c, S, x, y, l, () => { const g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, k); g.addColorStop(1, k.replace(/[\d.]+\)$/, '0)')); c.fillStyle = g; c.beginPath(); c.moveTo(-b, 0); c.quadraticCurveTo(-b * 0.5, l * 0.6, 0, l); c.quadraticCurveTo(b * 0.6, l * 0.5, b, 0); c.fill(); }); }
}
/** Pale and ochre lichen rosettes. */
function lichen(c: Ctx, S: number, R: R, n: number, r: number) {
  for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, q = r * (0.3 + R()), hu = R() < 0.35 ? 42 : 72, l = 62 + R() * 18, sd = (R() * 1e6 | 0) + 1; wrap(c, S, x, y, q * 1.3, () => { const e = seeded(sd); e(); for (let k = 0; k < 16; k++) { const a = e() * 6.28, d = Math.sqrt(e()) * q; c.fillStyle = hsl(hu + e() * 10, 26, l + (e() - 0.5) * 14, 0.34); c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d, q * (0.12 + e() * 0.2), 0, 7); c.fill(); } }); }
}

/** Uneven courses filling the tile. */
function courses(c: Ctx, S: number, R: R, rows: number, aspect: number, gap: number, tone: () => [number, number, number], wear: number, round: number) {
  const hs = Array.from({ length: rows }, () => 0.8 + R() * 0.45), sum = hs.reduce((a, b) => a + b); let y = 0;
  for (const k of hs) {
    const h = (k / sum) * S, cnt = Math.max(2, Math.round(S / (h * aspect))), ws = Array.from({ length: cnt }, () => 0.62 + R() * 0.8), ts = ws.reduce((a, b) => a + b); let x = R() * S;
    for (const q of ws) { const w = (q / ts) * S, [a, b, d] = tone(); stone(c, S, R, (x + w / 2) % S, y + h / 2 + (R() - 0.5) * gap * 0.5, w - gap, h - gap, a, b, d, wear, round); x += w; }
    y += h;
  }
}
/** Source canvases, kept until bumpOf() has read them. */
const drawn = new WeakMap<Texture, HTMLCanvasElement>();
function cache(scene: Scene, key: string, size: number, f: (c: Ctx, S: number, r: R) => void, seed: number): Texture {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; f(cv.getContext('2d', { willReadFrequently: size <= 1024 })!, size, seeded(seed));
  const t = painted(scene, key, size, (c) => c.drawImage(cv, 0, 0)); drawn.set(t, cv); return t;
}
/** Normal map for a painted surface: light and dark are read as height, blurred so only real forms remain. */
export function bumpOf(scene: Scene, map: Texture, depth = 1, size = 1024): Texture {
  const src = drawn.get(map); if (!src) throw new Error('no canvas for ' + map.name); drawn.delete(map);
  const t = painted(scene, map.name.replace('data:', '') + 'N', size, (c, S) => {
    c.drawImage(src, 0, 0, S, S); const d = c.getImageData(0, 0, S, S), h = new Float32Array(S * S), g = new Float32Array(S * S), w = (a: number) => (a + S) % S;
    for (let i = 0; i < S * S; i++) h[i] = (d.data[i * 4] * 0.4 + d.data[i * 4 + 1] * 0.5 + d.data[i * 4 + 2] * 0.1) / 255;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let q = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) q += h[w(y + j) * S + w(x + k)]; g[y * S + x] = q / 9; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (g[y * S + w(x - 1)] - g[y * S + w(x + 1)]) * 4 * depth, dy = (g[w(y + 1) * S + x] - g[w(y - 1) * S + x]) * 4 * depth, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (y * S + x) * 4; d.data[o] = (dx * l * 0.5 + 0.5) * 255; d.data[o + 1] = (dy * l * 0.5 + 0.5) * 255; d.data[o + 2] = (l * 0.5 + 0.5) * 255; d.data[o + 3] = 255; }
    c.putImageData(d, 0, 0);
  });
  return t;
}

export const texCobble = (s: Scene): Texture => cache(s, 'cobble', 2048, (c, S, R) => {
  c.fillStyle = '#7d6a55'; c.fillRect(0, 0, S, S); wash(c, S, R, 60, 60, 260, () => hsl(28 + R() * 20, 18, 28 + R() * 14, 0.5)); strokes(c, S, R, 1500, 18, 4, 0, 6, () => hsl(66 + R() * 24, 30, 36 + R() * 14, 0.45));
  courses(c, S, R, 13, 1.6, 9, () => [30 + R() * 14, 9 + R() * 11, 64 + R() * 16], 0.25, 0.22);
  wash(c, S, R, 30, 120, 420, () => hsl(22 + R() * 30, 30, R() < 0.5 ? 32 : 88, 0.13)); moss(c, S, R, 900); grain(c, S, R, 20);
}, 41);
/** Moss and grit gathering in patches. */
function moss(c: Ctx, S: number, R: R, n: number) { const pat = Array.from({ length: 12 }, () => [R() * S, R() * S, S * (0.05 + R() * 0.12)]); for (let i = 0; i < n; i++) { const [a, b, q] = pat[Math.floor(R() * 12)], t = R() * 6.28, e = Math.sqrt(R()) * q, x = a + Math.cos(t) * e, y = b + Math.sin(t) * e, z = 2 + R() * 6, k = hsl(64 + R() * 24, 30 + R() * 10, 36 + R() * 20, 0.20 + R() * 0.2), ro = R() * 3; wrap(c, S, x, y, 14, () => { c.fillStyle = k; c.beginPath(); c.ellipse(0, 0, z, z * 0.6, ro, 0, 7); c.fill(); }); } }
/** Large worn pavers, for the field road. */
export const texFlag = (s: Scene): Texture => cache(s, 'flag', 2048, (c, S, R) => {
  c.fillStyle = '#77694f'; c.fillRect(0, 0, S, S); strokes(c, S, R, 1500, 24, 4, 0, 6, () => hsl(66 + R() * 26, 34, 32 + R() * 16, 0.5));
  courses(c, S, R, 9, 1.55, 11, () => [33 + R() * 13, 10 + R() * 11, 67 + R() * 13], 0.6, 0.12); wash(c, S, R, 20, 120, 420, () => hsl(30, 30, R() < 0.5 ? 34 : 88, 0.13)); moss(c, S, R, 1400); grain(c, S, R, 20);
}, 97);
export const texStone = (s: Scene): Texture => cache(s, 'stoneBlocks', 2048, (c, S, R) => {
  c.fillStyle = '#8a7763'; c.fillRect(0, 0, S, S); wash(c, S, R, 40, 80, 320, () => hsl(24, 16, 28 + R() * 14, 0.5)); strokes(c, S, R, 1600, 14, 4, 0, 6, () => hsl(30 + R() * 14, 16, 42 + R() * 30, 0.4));
  courses(c, S, R, 9, 1.9, 11, () => [32 + R() * 16, 9 + R() * 13, 71 + R() * 17], 0.4, 0.09);
  wash(c, S, R, 34, 140, 560, () => hsl(20 + R() * 26, 26, R() < 0.55 ? 32 : 90, 0.13)); streaks(c, S, R, 46, 420, 26, () => hsl(28 + R() * 24, 22, 28, 0.13)); lichen(c, S, R, 34, 44); moss(c, S, R, 420); grain(c, S, R, 24);
}, 7);
export const texPlaster = (s: Scene): Texture => cache(s, 'plaster', 1024, (c, S, R) => {
  c.fillStyle = '#ecdfc6'; c.fillRect(0, 0, S, S); wash(c, S, R, 90, 40, 260, () => hsl(30 + R() * 14, 30 + R() * 22, R() < 0.5 ? 71 : 94, 0.32));
  // trowel sweeps: short arcs with a lit edge
  for (let i = 0; i < 520; i++) { const x = R() * S, y = R() * S, r = 26 + R() * 70, a = R() * 6.28, l = 0.5 + R() * 0.9, up = R() < 0.5; wrap(c, S, x, y, r + 8, () => { c.lineWidth = 2 + R() * 7; c.strokeStyle = hsl(36, 34, up ? 95 : 73, 0.16); c.beginPath(); c.arc(0, 0, r, a, a + l); c.stroke(); }); }
  // two places where the coat has come away from the brick
  for (const [x, y, r] of [[S * 0.27, S * 0.66, 74], [S * 0.8, S * 0.2, 52]]) wrap(c, S, x, y, r * 1.6, () => {
    const q = seeded(r * 91), edge = (k: number) => { const e = seeded(r * 17); c.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, d = r * k * (0.72 + e() * 0.5); c.lineTo(Math.cos(a) * d * 1.25, Math.sin(a) * d); } c.closePath(); };
    c.save(); edge(1); c.clip(); c.fillStyle = '#a08a74'; c.fillRect(-r * 2, -r * 2, r * 4, r * 4); for (let j = -6; j < 7; j++) for (let i = -4; i < 5; i++) { c.fillStyle = hsl(16 + q() * 10, 34, 56 + q() * 14); c.fillRect(i * 44 + (j & 1) * 22, j * 21, 40, 17); c.fillStyle = 'rgba(255,230,205,.35)'; c.fillRect(i * 44 + (j & 1) * 22, j * 21, 40, 2.5); } c.restore();
    c.lineJoin = 'round'; c.strokeStyle = 'rgba(96,66,54,.55)'; c.lineWidth = 6; edge(0.985); c.stroke(); c.strokeStyle = 'rgba(255,248,230,.95)'; c.lineWidth = 3.5; edge(1.05); c.stroke();
  });
  cracks(c, S, R, 11, 13, 1.5, hsl(24, 26, 46, 0.6), 'rgba(255,250,236,.6)'); streaks(c, S, R, 34, 260, 14, () => hsl(30 + R() * 12, 28, 46, 0.10)); lichen(c, S, R, 8, 16); grain(c, S, R, 13);
}, 19);
/** Grain runs along U. */
export const texTimber = (s: Scene): Texture => cache(s, 'timber', 1024, (c, S, R) => {
  c.fillStyle = '#aa8362'; c.fillRect(0, 0, S, S); wash(c, S, R, 30, 60, 280, () => hsl(24 + R() * 10, 32, R() < 0.5 ? 38 : 68, 0.35)); strokes(c, S, R, 1500, 300, 4, 0, 0.04, () => hsl(20 + R() * 12, 34, 28 + R() * 50, 0.32));
  // adze marks across the beam, long drying splits along it
  for (let i = 0; i < 90; i++) { const x = R() * S, y = R() * S, r = 20 + R() * 30; wrap(c, S, x, y, r, () => { const g = c.createLinearGradient(-r, 0, r, 0); g.addColorStop(0, 'rgba(60,36,26,.22)'); g.addColorStop(0.5, 'rgba(255,226,184,.16)'); g.addColorStop(1, 'rgba(255,226,184,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, r, r * 0.8, 0, 0, 7); c.fill(); }); }
  for (let i = 0; i < 46; i++) { const x = R() * S, y = R() * S, l = 80 + R() * 260, b = (R() - 0.5) * 14, w = 1.5 + R() * 3.5; wrap(c, S, x, y, l, () => { for (const [col, o] of [['rgba(255,222,176,.4)', w], ['rgba(44,24,20,.8)', 0]] as const) { c.fillStyle = col; c.beginPath(); c.moveTo(-l / 2, o); c.quadraticCurveTo(0, b - w + o, l / 2, o); c.quadraticCurveTo(0, b + w + o, -l / 2, o); c.fill(); } }); }
  for (let i = 0; i < 16; i++) { const x = R() * S, y = R() * S, r = 6 + R() * 11; wrap(c, S, x, y, 80, () => { for (let k = 5; k > 0; k--) { c.strokeStyle = hsl(22, 38, 22 + k * 7, 0.6); c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, 0, r * k * 0.8, r * k * 0.3, 0, 0, 7); c.stroke(); } c.fillStyle = hsl(20, 40, 20, 0.8); c.beginPath(); c.ellipse(0, 0, r * 0.7, r * 0.34, 0, 0, 7); c.fill(); }); }
  grain(c, S, R, 16);
}, 23);
export const texPlanks = (s: Scene): Texture => cache(s, 'planks', 1024, (c, S, R) => {
  const n = 7, h = S / n;
  for (let i = 0; i < n; i++) { const y = i * h, x = R() * S; for (const [x0, w, t] of [[x - S, S * 0.55, R()], [x - S * 0.45, S * 0.45, R()], [x, S * 0.55, R()], [x + S * 0.55, S * 0.45, R()]]) { c.fillStyle = hsl(25 + t * 9, 24 + t * 14, 50 + t * 18); c.fillRect(x0, y, w, h); } }
  strokes(c, S, R, 2200, 240, 3.4, 0, 0.03, () => hsl(20 + R() * 14, 30, 30 + R() * 46, 0.26));
  for (let i = 0; i < 24; i++) { const x = R() * S, y = (Math.floor(R() * n) + 0.25 + R() * 0.5) * h, r = 4 + R() * 7; wrap(c, S, x, y, 60, () => { for (let k = 5; k > 0; k--) { c.strokeStyle = hsl(20, 36, 20 + k * 7, 0.5); c.lineWidth = 1.8; c.beginPath(); c.ellipse(0, 0, r * k * 0.9, r * k * 0.3, 0, 0, 7); c.stroke(); } }); }
  for (let i = 0; i < 34; i++) { const x = R() * S, y = R() * S, l = 40 + R() * 150; wrap(c, S, x, y, l, () => { c.strokeStyle = 'rgba(44,24,20,.6)'; c.lineWidth = 1 + R() * 1.6; c.beginPath(); c.moveTo(-l / 2, 0); c.quadraticCurveTo(0, (R() - 0.5) * 10, l / 2, 0); c.stroke(); }); }
  for (let i = 0; i < n; i++) {
    const y = i * h, g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,228,186,.5)'); g.addColorStop(0.09, 'rgba(255,228,186,0)'); g.addColorStop(0.86, 'rgba(48,26,22,0)'); g.addColorStop(1, 'rgba(48,26,22,.5)'); c.fillStyle = g; c.fillRect(0, y, S, h);
    c.fillStyle = 'rgba(38,22,20,.92)'; c.beginPath(); c.moveTo(0, y - 3); for (let x = 0; x <= S; x += 32) c.lineTo(x, y - 3 - (x % S ? R() * 2.5 : 0)); for (let x = S; x >= 0; x -= 32) c.lineTo(x, y + 3 + (x % S ? R() * 3 : 0)); c.fill();
    const x = R() * S; c.fillRect(x, y, 5, h); for (const d of [-16, 21]) for (const e of [0.26, 0.74]) { const a = (x + d + S) % S, b = y + h * e; c.fillStyle = 'rgba(70,42,30,.35)'; c.fillRect(a - 2, b, 4, 26); c.fillStyle = 'rgba(40,30,34,.95)'; c.beginPath(); c.arc(a, b, 4.4, 0, 7); c.fill(); c.fillStyle = 'rgba(230,220,214,.6)'; c.beginPath(); c.arc(a - 1.2, b - 1.4, 1.4, 0, 7); c.fill(); }
  }
  wash(c, S, R, 16, 60, 240, () => hsl(R() < 0.3 ? 78 : 24, 24, R() < 0.6 ? 26 : 84, 0.13)); grain(c, S, R, 15);
}, 29);
/** Rows of overlapping clay tiles; V runs up the slope. */
export const texRoof = (s: Scene): Texture => cache(s, 'roofTiles', 2048, (c, S, R) => {
  c.fillStyle = '#6b3a34'; c.fillRect(0, 0, S, S); const rows = 10, cols = 12, h = S / rows, w = S / cols, m = S / 1024;
  for (let j = -1; j <= rows; j++) for (let i = -1; i <= cols; i++) {
    const jj = (j + rows) % rows, ii = (i + cols) % cols, q = seeded(jj * 131 + ii * 17 + 5); q(); q(); const x = (i + (jj % 2 ? 0.5 : 0)) * w, y = j * h + (q() - 0.5) * 9 * m, odd = q(), l = (odd < 0.12 ? 52 : odd > 0.9 ? 86 : 66) + q() * 16, hu = 8 + q() * 18, tilt = (q() - 0.5) * 0.07;
    c.save(); c.translate(x + w / 2, y); c.rotate(tilt); c.translate(-x - w / 2, -y);
    c.beginPath(); c.moveTo(x + 2, y - 8); c.lineTo(x + 2, y + h * 0.72); c.quadraticCurveTo(x + w / 2, y + h * 1.24, x + w - 2, y + h * 0.72); c.lineTo(x + w - 2, y - 8); c.closePath();
    const g = c.createLinearGradient(0, y - 6, 0, y + h * 1.05); g.addColorStop(0, hsl(hu - 8, 30, l - 34)); g.addColorStop(0.35, hsl(hu, 34, l - 6)); g.addColorStop(1, hsl(hu + 8, 40, l + 6)); c.fillStyle = g; c.fill();
    c.save(); c.clip(); for (let k = 0; k < 16; k++) { c.strokeStyle = hsl(hu + q() * 14, 34, l - 14 + q() * 26, 0.35); c.lineWidth = (1 + q() * 5) * m; const px = x + q() * w; c.beginPath(); c.moveTo(px, y); c.lineTo(px + (q() - 0.5) * 8, y + h); c.stroke(); } for (let k = 0; k < 14; k++) { c.fillStyle = hsl(hu, 28, l + (q() < 0.6 ? -26 : 12), 0.4); c.beginPath(); c.arc(x + q() * w, y + q() * h, (0.7 + q() * 1.8) * m, 0, 7); c.fill(); } if (q() < 0.2) { c.strokeStyle = 'rgba(60,26,30,.75)'; c.lineWidth = 1.6 * m; c.beginPath(); const px = x + w * (0.25 + q() * 0.5); c.moveTo(px, y); c.lineTo(px + (q() - 0.5) * 20 * m, y + h * 0.5); c.lineTo(px + (q() - 0.5) * 26 * m, y + h * 1.1); c.stroke(); } c.restore();
    c.lineWidth = 3 * m; c.strokeStyle = 'rgba(70,30,34,.8)'; c.stroke(); c.lineWidth = 3 * m; c.strokeStyle = 'rgba(255,220,180,.4)'; c.beginPath(); c.moveTo(x + 7, y + h * 0.72); c.quadraticCurveTo(x + w / 2, y + h * 1.14, x + w - 7, y + h * 0.72); c.stroke(); c.restore();
  }
  lichen(c, S, R, 60, 34); moss(c, S, R, 700); wash(c, S, R, 24, 160, 520, () => hsl(R() < 0.3 ? 70 : 14, 34, R() < 0.5 ? 26 : 88, 0.15)); grain(c, S, R, 16);
}, 31);
export const texGrass = (s: Scene): Texture => cache(s, 'grass', 2048, (c, S, R) => {
  c.fillStyle = '#b3b97c'; c.fillRect(0, 0, S, S); wash(c, S, R, 120, 80, 460, () => hsl(58 + R() * 32, 34 + R() * 18, R() < 0.5 ? 46 : 74, 0.35));
  // dark roots, then three layers of blades that get lighter towards the tips, then clover and fallen petals
  strokes(c, S, R, 5200, 26, 7, -Math.PI / 2, 1.8, () => hsl(74 + R() * 24, 34, 34 + R() * 12, 0.34));
  for (let k = 0; k < 3; k++) strokes(c, S, R, 4600, 40 - k * 6, 5.4 - k * 0.9, -Math.PI / 2, 1.5, () => hsl(60 + R() * 34, 36 + R() * 16, 48 + k * 11 + R() * 16, 0.55));
  strokes(c, S, R, 1500, 26, 3, -Math.PI / 2, 1.6, () => hsl(52 + R() * 14, 56, 86, 0.5));
  for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, r = 5 + R() * 6, a = R() * 6, l = 50 + R() * 20; wrap(c, S, x, y, 24, () => { for (let k = 0; k < 3; k++) { const b = a + k * 2.094; c.fillStyle = hsl(92, 32, l, 0.85); c.beginPath(); c.arc(Math.cos(b) * r, Math.sin(b) * r, r * 0.82, 0, 7); c.fill(); c.strokeStyle = hsl(80, 40, l + 22, 0.6); c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(b) * r * 1.4, Math.sin(b) * r * 1.4); c.stroke(); } }); }
  grain(c, S, R, 14);
}, 37);
export const texRock = (s: Scene): Texture => cache(s, 'rock', 1024, (c, S, R) => {
  c.fillStyle = '#c0ac93'; c.fillRect(0, 0, S, S); wash(c, S, R, 60, 60, 260, () => hsl(24 + R() * 16, 20, R() < 0.5 ? 50 : 82, 0.4));
  for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, w = 30 + R() * 130, h = 14 + R() * 60, l = 52 + R() * 34, t = (R() - 0.5) * 0.7; wrap(c, S, x, y, w, () => { c.rotate(t); c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w * 0.2, -h / 2); c.lineTo(w * 0.35, -h * 0.4); c.lineTo(w / 2, h * 0.1); c.lineTo(w * 0.1, h / 2); c.closePath(); c.fillStyle = hsl(28, 18, l, 0.42); c.fill(); c.strokeStyle = hsl(18, 20, 30, 0.35); c.lineWidth = 2.5; c.beginPath(); c.moveTo(w / 2, h * 0.1); c.lineTo(w * 0.1, h / 2); c.lineTo(-w / 2, 0); c.stroke(); c.strokeStyle = hsl(38, 40, 90, 0.4); c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w * 0.2, -h / 2); c.lineTo(w * 0.35, -h * 0.4); c.stroke(); }); }
}, 43);
export const texWater = (s: Scene): Texture => cache(s, 'fallWater', 512, (c, S, R) => {
  c.fillStyle = '#6a6a6a'; c.fillRect(0, 0, S, S); strokes(c, S, R, 700, 240, 7, Math.PI / 2, 0.05, () => { const l = R() < 0.45 ? 255 : 40; return `rgba(${l},${l},${l},.24)`; });
}, 47);
/** 2 x 2 alpha atlas: leaf clump, blossom clump / ivy, grass tuft. v = 0 is the bottom row. */
export const texLeaf = (s: Scene, pic: ImageBitmap | null = null): Texture => {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true })!; {
    const R = seeded(53), H = S / 2, leaf = (x: number, y: number, l: number, a: number, f: string, w = 0.42) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -l / 2); c.quadraticCurveTo(l * w, 0, 0, l / 2); c.quadraticCurveTo(-l * w, 0, 0, -l / 2); c.fillStyle = f; c.fill(); c.restore(); };
    const inCircle = (k: number) => { const a = R() * 6.283, r = Math.sqrt(R()) * k; return [Math.cos(a) * r, Math.sin(a) * r]; };
    // leaf clump, top left
    for (let i = 0; i < 620; i++) { const f = i / 620, [x, y] = inCircle(H * 0.42 * (1 - f * 0.22)); leaf(H / 2 + x, H / 2 + y, 24 + R() * 20, R() * 6.28, hsl(76 + R() * 24, 24 + R() * 8, 46 + f * 30 + R() * 8 - (y / H) * 22), 0.36); }
    drawLeaf(c, pic, 0, 0, 0, H);
    // blossoms, top right
    for (let i = 0; i < 90; i++) { const [x, y] = inCircle(H * 0.40); leaf(H * 1.5 + x, H / 2 + y, 50, R() * 6.28, hsl(84, 34, 36 + R() * 20)); }
    for (let i = 0; i < 42; i++) { const [x, y] = inCircle(H * 0.37), l = 82 + R() * 14; for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.283 + i; c.fillStyle = hsl(20, 10, l); c.beginPath(); c.arc(H * 1.5 + x + Math.cos(a) * 14, H / 2 + y + Math.sin(a) * 14, 12, 0, 7); c.fill(); } c.fillStyle = hsl(44, 90, 62); c.beginPath(); c.arc(H * 1.5 + x, H / 2 + y, 8, 0, 7); c.fill(); }
    // ivy strand, bottom left
    for (let i = 0; i < 460; i++) { const y = R() * H * 0.94, w = H * 0.36 * (1 - y / H * 0.75) * (0.7 + 0.3 * Math.sin(y * 0.05)); leaf(H / 2 + (R() - 0.5) * 2 * w, H + 18 + y, 20 + R() * 16, R() * 6.28, hsl(74 + R() * 24, 30, 38 + R() * 36), 0.5); }
    // grass tuft, bottom right
    for (let i = 0; i < 62; i++) { const f = i / 62, x = H * 1.5 + (R() - 0.5) * H * 0.46, l = H * (0.45 + R() * 0.5), b = (x - H * 1.5) * (0.5 + R()) + (R() - 0.5) * 60, w = 8 + R() * 7; const g = c.createLinearGradient(0, S, 0, S - l); g.addColorStop(0, hsl(80, 28, 36)); g.addColorStop(1, hsl(68 + R() * 18, 32, 64 + f * 20)); c.fillStyle = g; c.beginPath(); c.moveTo(x - w, S); c.quadraticCurveTo(x - w * 0.6 + b * 0.2, S - l * 0.6, x + b, S - l); c.quadraticCurveTo(x + w * 0.8 + b * 0.2, S - l * 0.55, x + w, S); c.closePath(); c.fill(); }
  }
  // Empty texels take the local leaf colour, otherwise mip levels bleed black into every leaf edge.
  const px = c.getImageData(0, 0, S, S), d = px.data, H = S / 2;
  for (const [x0, y0] of [[0, 0], [H, 0], [0, H], [H, H]]) { const m = [0, 0, 0, 0]; for (let y = y0; y < y0 + H; y += 3) for (let x = x0; x < x0 + H; x += 3) { const o = (y * S + x) * 4; if (d[o + 3] > 200) { m[0] += d[o]; m[1] += d[o + 1]; m[2] += d[o + 2]; m[3]++; } } for (let y = y0; y < y0 + H; y++) for (let x = x0; x < x0 + H; x++) { const o = (y * S + x) * 4; if (d[o + 3] < 128) { d[o] = m[0] / m[3]; d[o + 1] = m[1] / m[3]; d[o + 2] = m[2] / m[3]; } } }
  const t = RawTexture.CreateRGBATexture(new Uint8Array(d.buffer), S, S, s, true, true, Texture.TRILINEAR_SAMPLINGMODE); t.name = 'leafAtlas'; t.anisotropicFilteringLevel = 8;
  t.hasAlpha = true; t.wrapU = t.wrapV = 0; return t;
};
/**
 * Arena floor in polar bands, U around the ring. From v = 0: large slabs, small slabs, rune band, knot-work border.
 * Light and dark are carved in, so no bump map is needed.
 */
export const texArena = (s: Scene): Texture => cache(s, 'arenaBands', 2048, (c, S, R) => {
  const B = S / 4, band = (k: number) => S - (k + 1) * B;
  const slabs = (k: number, rows: number, cols: number, wear: number) => {
    const y0 = band(k); c.save(); c.beginPath(); c.rect(0, y0, S, B); c.clip(); c.fillStyle = '#7e6a54'; c.fillRect(0, y0, S, B);
    for (let j = 0; j < rows; j++) { const h = B / rows, ws = Array.from({ length: cols }, () => 0.6 + R() * 0.9), t = ws.reduce((a, b) => a + b); let x = R() * S; for (const q of ws) { const w = (q / t) * S; stone(c, S * 1, R, (x + w / 2) % S, y0 + (j + 0.5) * h, w - 9, h - 9, 34 + R() * 10, 9 + R() * 10, 70 + R() * 11, wear, 0.06); x += w; } }
    c.restore();
  };
  slabs(0, 2, 6, 0.8); slabs(1, 3, 11, 0.5);
  const carve = (k: number, draw: (o: number) => void) => { const y0 = band(k); c.save(); c.beginPath(); c.rect(0, y0, S, B); c.clip(); c.fillStyle = '#c9bca4'; c.fillRect(0, y0, S, B); for (let i = 0; i < 260; i++) { c.strokeStyle = hsl(32 + R() * 12, 14, 58 + R() * 26, 0.25); c.lineWidth = 6 + R() * 16; const x = R() * S, y = y0 + R() * B; c.beginPath(); c.moveTo(x - 60, y); c.lineTo(x + 60, y + R() * 10); c.stroke(); }
    c.lineCap = c.lineJoin = 'round'; c.translate(0, y0); c.save(); c.translate(3, 4); c.strokeStyle = 'rgba(255,240,210,.55)'; draw(0); c.restore(); c.strokeStyle = 'rgba(98,72,58,.74)'; draw(0);
    for (let i = 0; i < 7; i++) { const x = (i + 0.5) * S / 7; c.strokeStyle = 'rgba(84,60,52,.8)'; c.lineWidth = 6; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 6, B); c.stroke(); } c.restore(); };
  const rows = (y: number) => { c.lineWidth = 9; c.beginPath(); c.moveTo(0, y); c.lineTo(S, y); c.stroke(); };
  // invented glyphs: a stave with random branches
  const glyphs = Array.from({ length: 16 }, () => Array.from({ length: 4 }, () => [Math.floor(R() * 3), Math.floor(R() * 4), Math.floor(R() * 3), Math.floor(R() * 4)]));
  carve(2, () => { rows(46); rows(B - 46); c.lineWidth = 12; glyphs.forEach((g, i) => { const x = (i + 0.24) * S / 16, w = S / 16 * 0.26, h = (B - 190) / 3; c.beginPath(); c.moveTo(x + w, 95); c.lineTo(x + w, B - 95); for (const [a, b, d, e] of g) { c.moveTo(x + a * w, 95 + b * h); c.lineTo(x + d * w, 95 + e * h); } c.stroke(); }); });
  carve(3, () => { rows(40); rows(B - 40); c.lineWidth = 10; const n = 16; for (const f of [0, Math.PI]) { c.beginPath(); for (let i = 0; i <= 400; i++) { const x = (i / 400) * S, y = B / 2 + Math.sin((i / 400) * Math.PI * n + f) * (B / 2 - 88); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } for (let i = 0; i < n; i++) { const x = (i + 0.5) * S / n; c.beginPath(); c.arc(x, B / 2, 34, 0, 7); c.stroke(); c.beginPath(); c.arc(x, B / 2, 8, 0, 7); c.stroke(); } });
  wash(c, S, R, 40, 80, 340, () => hsl(28, 26, R() < 0.55 ? 34 : 90, 0.12)); moss(c, S, R, 700); grain(c, S, R, 20);
}, 61);
/** Carved frieze strip for walls, tiled along U; the strip fills the tile. */
export const texFrieze = (s: Scene): Texture => cache(s, 'frieze', 512, (c, S, R) => {
  c.fillStyle = '#d6c9b2'; c.fillRect(0, 0, S, S); strokes(c, S, R, 200, 80, 14, 0, 1, () => hsl(32, 22, 60 + R() * 26, 0.25));
  const d = () => { c.lineWidth = 16; c.beginPath(); for (const y of [30, S - 30]) { c.moveTo(0, y); c.lineTo(S, y); } c.stroke(); c.lineWidth = 13; for (let i = 0; i < 2; i++) { const x = (i + 0.5) * S / 2, y = S / 2; c.beginPath(); for (let k = 0; k <= 60; k++) { const a = k * 0.17, r = 8 + k * 2; const px = x + Math.cos(a) * r * (i ? -1 : 1), py = y + Math.sin(a) * r; k ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke(); c.beginPath(); c.moveTo(x + S / 4, 70); c.quadraticCurveTo(x + S / 4 - 40, y, x + S / 4, S - 70); c.quadraticCurveTo(x + S / 4 + 40, y, x + S / 4, 70); c.stroke(); } };
  c.save(); c.translate(3, 5); c.strokeStyle = 'rgba(255,244,214,.9)'; d(); c.restore(); c.strokeStyle = 'rgba(98,70,58,.85)'; d();
}, 67);
/** Radial and box-shaped soft darkening for ground contact; red is unused, alpha is strength. */
export const texBlob = (s: Scene): Texture => { const t = painted(s, 'blob', 128, (c, S) => { const im = c.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = Math.abs(x / S * 2 - 1), v = Math.abs(y / S * 2 - 1), r = Math.pow(Math.pow(u, 3.2) + Math.pow(v, 3.2), 1 / 3.2), a = Math.max(0, 1 - r); const o = (y * S + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * Math.min(1, a * a * 2.6); } c.putImageData(im, 0, 0); }); t.hasAlpha = true; t.wrapU = t.wrapV = 0; return t; };
