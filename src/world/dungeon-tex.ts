import { Constants, RawTexture, Scene, Texture } from '@babylonjs/core';
import { rng } from './floor22geo';

/** Painted surfaces for the dungeons: near-neutral, tinted by vertex colours. Uploaded raw, so no PNG round trip. */
type Ctx = CanvasRenderingContext2D;
type R = () => number;
export interface Surf { map: Texture; bump: Texture }
const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function raw(scene: Scene, name: string, d: Uint8Array, n: number, clamp = false): RawTexture {
  const t = new RawTexture(d, n, n, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = name; t.wrapU = t.wrapV = clamp ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t;
}
/** Paints a surface and reads a normal map back from its brightness, blurred a little so only real forms remain. */
function surf(scene: Scene, name: string, S: number, k: number, draw: (c: Ctx, s: number) => void): Surf {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true })!; draw(c, S);
  const d = c.getImageData(0, 0, S, S).data, map = new Uint8Array(S * S * 4), n = S >> 1, h = new Float32Array(n * n), out = new Uint8Array(n * n * 4), m = n - 1;
  for (let y = 0; y < S; y++) map.set(d.subarray(y * S * 4, (y + 1) * S * 4), (S - 1 - y) * S * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * 2 * S + x * 2) * 4, q = o + S * 4; h[(m - y) * n + x] = (d[o + 1] + d[o + 5] + d[q + 1] + d[q + 5]) / 1020; }
  for (let y = 0; y < n; y++) { const u = ((y + 1) & m) * n, b = ((y - 1) & m) * n, r = y * n; for (let x = 0; x < n; x++) {
    const e = (x + 1) & m, w = (x - 1) & m, dx = (h[r + e] - h[r + w] + (h[u + e] - h[u + w] + h[b + e] - h[b + w]) * 0.5) * k, dy = (h[u + x] - h[b + x] + (h[u + e] - h[b + e] + h[u + w] - h[b + w]) * 0.5) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (r + x) * 4;
    out[o] = (-dx * l * 0.5 + 0.5) * 255; out[o + 1] = (-dy * l * 0.5 + 0.5) * 255; out[o + 2] = (l * 0.5 + 0.5) * 255; out[o + 3] = 255; } }
  return { map: raw(scene, name, map, S), bump: raw(scene, name + 'N', out, n) };
}
function wrap(c: Ctx, S: number, x: number, y: number, rx: number, ry: number, f: () => void) {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx + rx < 0 || x + dx - rx > S || y + dy + ry < 0 || y + dy - ry > S) continue; c.save(); c.translate(x + dx, y + dy); f(); c.restore(); }
}
function dabs(c: Ctx, S: number, r: R, n: number, len: [number, number], w: [number, number], ang: () => number, col: () => string) {
  for (let k = 0; k < n; k++) { const x = r() * S, y = r() * S, L = len[0] + r() * (len[1] - len[0]), W = w[0] + r() * (w[1] - w[0]), a = ang(); c.fillStyle = col(); wrap(c, S, x, y, L, L, () => { c.rotate(a); c.beginPath(); c.moveTo(-L / 2, 0); c.quadraticCurveTo(0, -W, L / 2, 0); c.quadraticCurveTo(0, W, -L / 2, 0); c.fill(); }); }
}
function cracks(c: Ctx, S: number, r: R, n: number, step: number, col: string, lit: string) {
  for (let k = 0; k < n; k++) { let g = r() * 6.28; const p: [number, number][] = [[0, 0]]; for (let q = 0; q < 8; q++) { g += (r() - 0.5) * 1.4; const L = step * (0.5 + r()), e = p[q]; p.push([e[0] + Math.cos(g) * L, e[1] + Math.sin(g) * L]); }
    wrap(c, S, r() * S, r() * S, step * 9, step * 9, () => { for (const [o, s, w] of [[1.6, lit, 1.4], [0, col, 2.4]] as const) { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0] + o, q[1] + o) : c.moveTo(o, o))); c.stroke(); } }); }
}
/** One stone: uneven rounded outline, mottled face, soft falloff into the joint, a lit upper arris, chips. */
function block(c: Ctx, S: number, r: R, x: number, y: number, w: number, h: number, hue: number, sat: number, lum: number, round: number) {
  const m = Math.min(w, h), X = w / 2, Y = h / 2, cr = m * round, pts: [number, number][] = [], j = m * 0.03, cor = [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].map(([a, b]) => [a + (r() - 0.5) * m * 0.07, b + (r() - 0.5) * m * 0.07]);
  for (let e = 0; e < 4; e++) { const a = cor[e], b = cor[(e + 1) & 3], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, n = Math.max(2, Math.round(L / (m * 0.45))), c0 = cr * (0.5 + r()), c1 = cr * (0.5 + r());
    for (let i = 0; i <= n; i++) { const t = c0 + (L - c0 - c1) * i / n, o = (r() - 0.5) * j - (r() < 0.12 ? j * 2.2 : 0); pts.push([a[0] + ux * t - uy * o, a[1] + uy * t + ux * o]); } }
  const path = (k: number, oy = 0) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0] * k, p[1] * k + oy) : c.moveTo(p[0] * k, p[1] * k + oy))); c.closePath(); };
  const f = Array.from({ length: 24 }, r);
  wrap(c, S, x, y, X * 1.2, Y * 1.2, () => {
    c.lineJoin = 'round'; path(1); c.fillStyle = hsl(hue, sat, lum); c.fill(); c.save(); c.clip();
    for (let i = 0; i < 4; i++) { const px = (f[i] - 0.5) * w, py = (f[i + 4] - 0.5) * h, q = m * (0.4 + f[i + 8] * 0.7), g = c.createRadialGradient(px, py, 0, px, py, q), l = lum + (i & 1 ? -10 : 9); g.addColorStop(0, hsl(hue + (f[i + 12] - 0.5) * 30, sat + 5, l, 0.45)); g.addColorStop(1, hsl(hue, sat, l, 0)); c.fillStyle = g; c.fillRect(-w, -h, w * 2, h * 2); }
    c.lineWidth = m * 0.2; c.strokeStyle = hsl(hue - 12, sat + 4, lum - 26, 0.16); path(1); c.stroke(); c.lineWidth = m * 0.09; c.strokeStyle = hsl(hue - 12, sat + 4, lum - 30, 0.26); path(1); c.stroke();
    c.lineWidth = Math.max(1.8, m * 0.025); c.strokeStyle = hsl(hue + 6, sat, Math.min(98, lum + 18), 0.55); path(0.97, m * 0.012); c.stroke();
    for (let i = 0; i < 3; i++) if (f[16 + i] < 0.55) { const p = pts[Math.floor(f[19 + i] * pts.length)], z = m * (0.04 + f[i] * 0.09); c.fillStyle = hsl(hue - 10, sat, lum - 24, 0.6); c.beginPath(); for (let k = 0; k < 6; k++) { const e = z * (0.6 + f[k + i] * 0.8); c.lineTo(p[0] + Math.cos(k * 1.05) * e, p[1] + Math.sin(k * 1.05) * e); } c.fill(); }
    c.restore();
  });
}
function courses(c: Ctx, S: number, r: R, rows: number, aspect: number, gap: number, round: number, tone: () => [number, number, number]) {
  const hs = Array.from({ length: rows }, () => 0.8 + r() * 0.45), sum = hs.reduce((a, b) => a + b); let y = 0;
  for (const k of hs) { const h = k / sum * S, ws = Array.from({ length: Math.max(2, Math.round(S / (h * aspect))) }, () => 0.62 + r() * 0.8), t = ws.reduce((a, b) => a + b); let x = r() * S; for (const q of ws) { const w = q / t * S, a = tone(); block(c, S, r, (x + w / 2) % S, y + h / 2, w - gap, h - gap, a[0], a[1], a[2], round); x += w; } y += h; }
}
export type Look = 'ember' | 'sunken' | 'bells';

/** Walls: four metres to the tile. */
export const wallTex = (s: Scene, k: Look): Surf => surf(s, 'dgWall' + k, 1024, k === 'bells' ? 1.6 : 2.6, (c, S) => {
  const r = rng(k === 'ember' ? 5 : k === 'sunken' ? 6 : 8);
  if (k === 'ember') { c.fillStyle = hsl(24, 18, 38); c.fillRect(0, 0, S, S); courses(c, S, r, 9, 1.75, 7, 0.10, () => [28 + r() * 16, 10 + r() * 12, 74 + r() * 14]); }
  else if (k === 'sunken') { c.fillStyle = hsl(172, 14, 38); c.fillRect(0, 0, S, S); courses(c, S, r, 7, 2.1, 9, 0.2, () => [150 + r() * 50, 6 + r() * 9, 72 + r() * 14]); }
  else { c.fillStyle = hsl(232, 20, 40); c.fillRect(0, 0, S, S); courses(c, S, r, 8, 2.4, 4, 0.03, () => [225 + r() * 25, 6 + r() * 8, 74 + r() * 12]); }
  dabs(c, S, r, 420, [16, 90], [3, 13], () => (r() - 0.5) * 0.9, () => hsl(k === 'ember' ? 26 : 200, 18, r() < 0.55 ? 34 : 96, 0.09));
  dabs(c, S, r, 46, [120, 380], [8, 22], () => Math.PI / 2 + (r() - 0.5) * 0.1, () => hsl(k === 'ember' ? 20 : 180, 22, 26, 0.07));
  cracks(c, S, r, 7, 26, hsl(20, 20, 22, 0.6), hsl(40, 20, 96, 0.3)); dabs(c, S, r, 900, [2, 7], [1, 3], () => r() * 6, () => hsl(30, 12, r() < 0.6 ? 40 : 98, 0.3));
});
/** Single dressed stone with no joints, for columns, ribs, steps and mouldings: tooling marks, pits, stains. */
export const cutTex = (s: Scene, k: Look): Surf => surf(s, 'dgCut' + k, 512, 1.3, (c, S) => {
  const r = rng(k === 'ember' ? 45 : k === 'sunken' ? 46 : 48), H = k === 'ember' ? 30 : k === 'sunken' ? 165 : 40, sat = k === 'bells' ? 8 : 14; c.fillStyle = hsl(H, sat, 80); c.fillRect(0, 0, S, S);
  dabs(c, S, r, 90, [80, 220], [30, 70], () => r() * 6, () => hsl(H + (r() - 0.5) * 30, sat + 6, r() < 0.5 ? 66 : 92, 0.22)); dabs(c, S, r, 520, [14, 60], [1.5, 5], () => 0.5 + (r() - 0.5) * 0.8, () => hsl(H, sat, r() < 0.55 ? 52 : 97, 0.07));
  dabs(c, S, r, 26, [80, 260], [4, 12], () => Math.PI / 2 + (r() - 0.5) * 0.12, () => hsl(H - 8, sat + 8, 40, 0.1)); dabs(c, S, r, 340, [2, 8], [1, 3.4], () => r() * 6, () => hsl(H - 8, sat, r() < 0.7 ? 46 : 98, 0.38)); cracks(c, S, r, 3, 20, hsl(H, sat, 34, 0.45), hsl(H, sat, 98, 0.25));
});
/** Paving: four metres to the tile. */
export const floorTex = (s: Scene, k: Look): Surf => surf(s, 'dgFloor' + k, 1024, k === 'bells' ? 0.7 : 2.4, (c, S) => {
  const r = rng(k === 'ember' ? 15 : k === 'sunken' ? 16 : 18);
  if (k === 'bells') {
    c.fillStyle = hsl(230, 24, 26); c.fillRect(0, 0, S, S); const n = 5, e = S / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) block(c, S, r, (x + 0.5) * e, (y + 0.5) * e, e - 4, e - 4, 226 + r() * 24, 8 + r() * 10, 68 + r() * 18, 0.015);
    for (let q = 0; q < 26; q++) { let g = r() * 6.28, x = r() * S, y = r() * S; for (let i = 0; i < 9; i++) { const L = 20 + r() * 34; g += (r() - 0.5) * 0.9; wrap(c, S, x, y, 60, 60, () => { c.strokeStyle = hsl(225, 30, 100, 0.14 + r() * 0.2); c.lineWidth = 1 + r() * 2.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(g) * L, Math.sin(g) * L); c.stroke(); }); x += Math.cos(g) * L; y += Math.sin(g) * L; } }
  } else {
    const w = k === 'ember'; c.fillStyle = w ? hsl(26, 20, 40) : hsl(170, 14, 42); c.fillRect(0, 0, S, S); dabs(c, S, r, 900, [8, 26], [2, 6], () => r() * 6, () => (w ? hsl(26 + r() * 20, 24, 26 + r() * 24, 0.5) : hsl(140 + r() * 40, 22, 26 + r() * 24, 0.5)));
    courses(c, S, r, w ? 8 : 9, w ? 1.3 : 1.5, w ? 8 : 9, w ? 0.11 : 0.17, () => (w ? [24 + r() * 24, 7 + r() * 16, 64 + r() * 24] : [150 + r() * 60, 5 + r() * 10, 62 + r() * 24])); cracks(c, S, r, 12, 30, hsl(20, 20, 24, 0.65), hsl(40, 20, 96, 0.3));
  }
  dabs(c, S, r, 360, [20, 110], [4, 18], () => r() * 6, () => hsl(k === 'ember' ? 28 : 200, 20, r() < 0.5 ? 30 : 96, 0.07)); dabs(c, S, r, 1200, [2, 7], [1, 3], () => r() * 6, () => hsl(30, 10, r() < 0.6 ? 38 : 98, k === 'bells' ? 0.12 : 0.3));
});
/** Bark, timber and driftwood: grain along V, two metres to the tile. */
export const barkTex = (s: Scene): Surf => surf(s, 'dgBark', 512, 2.8, (c, S) => {
  const r = rng(27); c.fillStyle = hsl(28, 14, 74); c.fillRect(0, 0, S, S); const up = () => Math.PI / 2 + (r() - 0.5) * 0.22;
  dabs(c, S, r, 150, [120, 300], [6, 16], up, () => hsl(24 + r() * 14, 18, r() < 0.5 ? 52 : 90, 0.3)); dabs(c, S, r, 520, [60, 220], [1, 5], up, () => hsl(22, 24, r() < 0.62 ? 34 : 96, 0.34));
  for (let q = 0; q < 6; q++) { const x = r() * S, y = r() * S; wrap(c, S, x, y, 34, 34, () => { for (let i = 4; i > 0; i--) { c.strokeStyle = hsl(22, 24, 34, 0.5); c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, 0, i * 4, i * 7, 0, 0, 7); c.stroke(); } }); }
});
/** Alpha atlas, 2 x 2, v = 0 at the bottom: hanging strand (bl), leaf clump (br), torn cloth (tl), fern (tr). */
export function hangTex(scene: Scene): Texture {
  const S = 512, H = S / 2, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true })!, r = rng(31);
  const leaf = (x: number, y: number, a: number, L: number, w: number, col: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.45, -w, L, 0); c.quadraticCurveTo(L * 0.45, w, 0, 0); c.fill(); c.restore(); };
  const cell = (x: number, y: number, f: () => void) => { c.save(); c.beginPath(); c.rect(x + 2, y + 2, H - 4, H - 4); c.clip(); c.translate(x, y); f(); c.restore(); };
  cell(0, H, () => { for (let k = 0; k < 9; k++) { const x = 26 + k * 25 + r() * 10, L = H * (0.55 + r() * 0.42); for (let y = 0; y < L; y += 7) { const t = y / L, X = x + Math.sin(y * 0.05 + k) * 5; for (const s of [-1, 1]) leaf(X, y, Math.PI / 2 - s * (0.7 + r() * 0.5), (18 - t * 8) * (0.7 + r() * 0.5), 5, hsl(70 + r() * 30, 14, 48 + r() * 34 + t * 10)); } } });
  cell(H, H, () => { for (let k = 0; k < 190; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * H * 0.4; leaf(H / 2 + Math.cos(a) * q, H / 2 + Math.sin(a) * q, r() * 6.28, 26 + r() * 16, 9, hsl(70 + r() * 30, 14, 42 + k / 190 * 38 + r() * 8)); } });
  cell(0, 0, () => { c.fillStyle = hsl(230, 6, 78); c.beginPath(); c.moveTo(12, 0); c.lineTo(H - 12, 0); for (let k = 0; k <= 13; k++) c.lineTo(H - 12 - k * (H - 24) / 13, H * (0.86 + (k & 1 ? 0.12 : -0.04 - r() * 0.12))); c.closePath(); c.fill(); c.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 150; k++) { c.strokeStyle = hsl(230, 8, r() < 0.55 ? 48 : 96, 0.2); c.lineWidth = 1 + r() * 5; const x = r() * H; c.beginPath(); c.moveTo(x, r() * H); c.lineTo(x + r() * 6, r() * H * 1.4); c.stroke(); } c.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 5; k++) { const x = 24 + r() * (H - 48), y = H * (0.6 + r() * 0.3), l = 10 + r() * 24; c.beginPath(); c.moveTo(x, y - l); c.lineTo(x + 2.5, y); c.lineTo(x, y + l); c.lineTo(x - 2, y); c.fill(); } });
  cell(H, 0, () => { for (const [a, L] of [[-2.65, 0.45], [-0.5, 0.45], [-2.2, 0.66], [-0.95, 0.66], [-1.57, 0.86]] as const) for (let k = 0; k < 22; k++) { const f = k / 21, x = H / 2 + Math.cos(a) * L * H * f, y = H - 4 + Math.sin(a) * L * H * f + f * f * 14 * Math.abs(Math.cos(a)), w = Math.sin((f * 0.92 + 0.08) * Math.PI) * 30 + 4; for (const s of [-1, 1]) leaf(x, y, a + s * 1.05, w, 4, hsl(75 + r() * 20, 14, 54 + f * 30)); } });
  // Empty texels carry each cell's mean colour, so mip levels never pull in a dark fringe.
  const d = c.getImageData(0, 0, S, S).data, out = new Uint8Array(S * S * 4);
  for (const X of [0, H]) for (const Y of [0, H]) { let n = 0; const m = [0, 0, 0]; for (let y = Y; y < Y + H; y += 2) for (let x = X; x < X + H; x += 2) { const o = (y * S + x) * 4; if (d[o + 3] > 200) { m[0] += d[o]; m[1] += d[o + 1]; m[2] += d[o + 2]; n++; } }
    for (let y = Y; y < Y + H; y++) for (let x = X; x < X + H; x++) { const i = (y * S + x) * 4, o = ((S - 1 - y) * S + x) * 4, a = d[i + 3] / 255; for (let q = 0; q < 3; q++) out[o + q] = d[i + q] * a + m[q] / (n || 1) * (1 - a); out[o + 3] = d[i + 3]; } }
  const t = raw(scene, 'dgHang', out, S, true); t.hasAlpha = true; return t;
}
