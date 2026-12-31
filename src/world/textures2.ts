import { drawLeaf, tintedBough } from './tree-tex';
import { Constants, RawTexture, Scene, Texture } from '@babylonjs/core';
import { painted } from '../render/toon';
import { noise, rng, type RGB } from './floor22geo';

/** Painted surfaces for floors 22 and 75. Most are near-neutral: vertex colours supply the hue. */
type Ctx = CanvasRenderingContext2D;
const rgba = (c: RGB, a: number) => `rgba(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')},${a})`;
const grey = (v: number, a: number) => rgba([v, v, v], a);
export interface Surf { map: Texture; bump: Texture }
/** Paints a surface and derives its normal map from brightness, so grooves in the paint are grooves in the light. */
function surf(scene: Scene, name: string, size: number, k: number, draw: (c: Ctx, s: number) => void): Surf {
  const n = size >> 1, out = new Uint8Array(n * n * 4);
  const map = painted(scene, name, size, (c, s) => {
    draw(c, s); const cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(c.canvas, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, h = (x: number, y: number) => d[(((y + n) % n) * n + ((x + n) % n)) * 4 + 1] / 255;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (h(x + 1, y) - h(x - 1, y)) * k, dy = (h(x, y - 1) - h(x, y + 1)) * k, l = 1 / Math.hypot(dx, dy, 1), o = ((n - 1 - y) * n + x) * 4; out[o] = (-dx * l * 0.5 + 0.5) * 255; out[o + 1] = (-dy * l * 0.5 + 0.5) * 255; out[o + 2] = (l * 0.5 + 0.5) * 255; out[o + 3] = 255; }
  });
  const bump = new RawTexture(out, n, n, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); bump.wrapU = bump.wrapV = Texture.WRAP_ADDRESSMODE; bump.anisotropicFilteringLevel = 8; return { map, bump };
}
/** Runs fn at every wrapped copy so strokes tile. */
function wrap(c: Ctx, s: number, x: number, y: number, r: number, fn: () => void) {
  for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s) continue; c.save(); c.translate(x + ox, y + oy); fn(); c.restore(); }
}
/** Loose directional brush dabs. */
function dabs(c: Ctx, s: number, n: number, r: () => number, len: [number, number], w: [number, number], ang: () => number, col: () => string) {
  for (let k = 0; k < n; k++) {
    const x = r() * s, y = r() * s, L = len[0] + r() * (len[1] - len[0]), W = w[0] + r() * (w[1] - w[0]), a = ang(); c.fillStyle = col();
    wrap(c, s, x, y, L, () => { c.rotate(a); c.beginPath(); c.moveTo(-L / 2, 0); c.quadraticCurveTo(0, -W, L / 2, 0); c.quadraticCurveTo(0, W, -L / 2, 0); c.fill(); });
  }
}

export function woodTex(scene: Scene): Surf {
  return surf(scene, 't2wood', 512, 1.6, (c, s) => {
    const r = rng(5); c.fillStyle = grey(0.8, 1); c.fillRect(0, 0, s, s);
    for (let k = 0; k < 4; k++) { c.fillStyle = grey(0.7 + r() * 0.25, 0.7); c.fillRect(k * s / 4, 0, s / 4, s); }
    dabs(c, s, 900, r, [60, 240], [1, 4], () => Math.PI / 2 + (r() - 0.5) * 0.05, () => grey(r() < 0.55 ? 0.45 + r() * 0.2 : 0.95, 0.16 + r() * 0.2));
    for (let k = 0; k < 5; k++) { const x = r() * s, y = r() * s; wrap(c, s, x, y, 30, () => { for (let q = 4; q > 0; q--) { c.strokeStyle = grey(0.42, 0.5); c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, q * 3.5, q * 7, 0, 0, 7); c.stroke(); } }); }
    for (let k = 0; k < 4; k++) { c.fillStyle = grey(0.24, 0.85); c.fillRect(k * s / 4 - 3, 0, 6, s); c.fillStyle = grey(1, 0.4); c.fillRect(k * s / 4 + 4, 0, 3, s); }
  });
}
export function rockTex(scene: Scene): Surf {
  return surf(scene, 't2rock', 512, 2.6, (c, s) => {
    const r = rng(9); c.fillStyle = grey(0.84, 1); c.fillRect(0, 0, s, s);
    dabs(c, s, 420, r, [40, 150], [8, 26], () => (r() - 0.5) * 0.7, () => rgba(r() < 0.5 ? [0.62, 0.63, 0.72] : [1, 0.97, 0.9], 0.1 + r() * 0.16));
    for (let k = 0; k < 26; k++) { let x = r() * s, y = r() * s; const a = r() * 6; for (let q = 0; q < 5; q++) { const L = 14 + r() * 26, g = a + (r() - 0.5) * 1.6; wrap(c, s, x, y, 60, () => { c.strokeStyle = grey(0.36, 0.55); c.lineWidth = 2.6 - q * 0.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(g) * L, Math.sin(g) * L); c.stroke(); c.strokeStyle = grey(1, 0.4); c.lineWidth = 1.4; c.beginPath(); c.moveTo(2, 3); c.lineTo(Math.cos(g) * L + 2, Math.sin(g) * L + 3); c.stroke(); }); x += Math.cos(g) * L; y += Math.sin(g) * L; } }
    dabs(c, s, 500, r, [4, 14], [2, 5], () => r() * 6, () => grey(r() < 0.5 ? 0.5 : 1, 0.25));
  });
}
export function groundTex(scene: Scene): Surf {
  return surf(scene, 't2ground', 512, 1.4, (c, s) => {
    const r = rng(21); c.fillStyle = grey(0.78, 1); c.fillRect(0, 0, s, s);
    dabs(c, s, 260, r, [50, 130], [20, 44], () => r() * 6, () => rgba(r() < 0.5 ? [0.56, 0.62, 0.62] : [1, 1, 0.8], 0.12));
    dabs(c, s, 2600, r, [10, 30], [2, 5], () => -Math.PI / 2 + (r() - 0.5) * 1.3, () => rgba(r() < 0.5 ? [0.5, 0.58, 0.55] : [1, 1, 0.78], 0.18 + r() * 0.24));
  });
}
/** Irregular paving with chipped bevels. polish = cool obsidian slabs, otherwise weathered stone. */
export function flagTex(scene: Scene, name: string, o: { cells: number; gap: number; polish: boolean; seed: number }): Surf {
  return surf(scene, name, 1024, o.polish ? 0.9 : 2.4, (c, s) => {
    const n = o.cells, r = rng(o.seed), pts = Array.from({ length: n * n }, () => [r() * 0.76 + 0.12, r() * 0.76 + 0.12, r()]);
    const im = c.createImageData(s, s), e = s / n;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const gx = Math.floor(x / e), gy = Math.floor(y / e); let a = 9, b = 9, id = 0, ax = 0, ay = 0, bx = 0, by = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const q = pts[((gy + j + n) % n) * n + ((gx + i + n) % n)], dx = gx + i + q[0] - x / e, dy = gy + j + q[1] - y / e, d = Math.max(Math.abs(dx), Math.abs(dy)) * 0.55 + Math.hypot(dx, dy) * 0.45;
        if (d < a) { b = a; bx = ax; by = ay; a = d; id = q[2]; ax = dx; ay = dy; } else if (d < b) { b = d; bx = dx; by = dy; }
      }
      const edge = b - a, per = noise(x / s * 24, y / s * 24) * 0.6 + noise(x / s * 90, y / s * 90) * 0.4, k = (y * s + x) * 4;
      let v = 0.72 + id * 0.2 + (per - 0.5) * 0.22; const w = 0.014 + per * 0.02;
      if (edge < w) v = o.gap; else if (edge < w + 0.05) v *= (bx - ax) + (by - ay) > 0 ? 0.88 : 1.1;
      const tint = o.polish ? [0.92 + id * 0.05, 0.97, 1.08] : [1.02, 1, 0.94 + id * 0.06];
      for (let q = 0; q < 3; q++) im.data[k + q] = Math.max(0, Math.min(255, v * tint[q] * 235)); im.data[k + 3] = 255;
    }
    c.putImageData(im, 0, 0); const R = rng(o.seed + 1);
    if (!o.polish) dabs(c, s, 500, R, [20, 80], [4, 14], () => (R() - 0.5) * 2, () => grey(R() < 0.5 ? 0.4 : 1, 0.09));
    for (let k = 0; k < 16; k++) { let x = R() * s, y = R() * s, g = R() * 6; for (let q = 0; q < 6; q++) { const L = 16 + R() * 30, G = (g += (R() - 0.5) * 1.3); wrap(c, s, x, y, 60, () => { c.strokeStyle = o.polish ? rgba([1, 1, 1], 0.22) : grey(0.25, 0.4); c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(G) * L, Math.sin(G) * L); c.stroke(); }); x += Math.cos(G) * L; y += Math.sin(G) * L; } }
  });
}
/** Coursed ashlar for the sanctum walls and piers. */
export function ashlarTex(scene: Scene): Surf {
  return surf(scene, 't2ashlar', 512, 2.2, (c, s) => {
    const r = rng(33); c.fillStyle = grey(0.5, 1); c.fillRect(0, 0, s, s); const rows = 8, h = s / rows;
    for (let y = 0; y < rows; y++) { const off = y % 2 ? 64 : 0; for (let x = 0; x < 4; x++) { const v = 0.74 + r() * 0.2, X = x * 128 + off, Y = y * h; for (const o of [0, -s]) {
      c.fillStyle = rgba([v * 0.97, v * 0.99, v * 1.05], 1); c.fillRect(X + o + 1.5, Y + 1.5, 125, h - 3); c.fillStyle = grey(1, 0.22); c.fillRect(X + o + 2, Y + 2, 124, 2.5); c.fillStyle = grey(0.2, 0.16); c.fillRect(X + o + 2, Y + h - 6, 124, 4); } } }
    dabs(c, s, 600, r, [16, 70], [3, 12], () => (r() - 0.5) * 0.8, () => grey(r() < 0.6 ? 0.35 : 1, 0.1));
  });
}

/** Cut-out texture whose transparent texels carry the mean leaf colour, so mipmaps never pull in a dark fringe. */
function cutout(scene: Scene, size: number, draw: (c: Ctx, s: number) => void): RawTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d', { willReadFrequently: true })!; draw(c, size);
  const d = c.getImageData(0, 0, size, size).data, out = new Uint8Array(size * size * 4), m = [0, 0, 0]; let n = 0;
  for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { m[0] += d[k]; m[1] += d[k + 1]; m[2] += d[k + 2]; n++; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4, o = ((size - 1 - y) * size + x) * 4, a = d[i + 3] / 255; for (let q = 0; q < 3; q++) out[o + q] = d[i + q] * a + m[q] / n * (1 - a); out[o + 3] = d[i + 3]; }
  const t = new RawTexture(out, size, size, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.anisotropicFilteringLevel = 8; return t;
}
/** Foliage atlas, 2 x 2: bough (top left), fern (top right), grass (bottom left), reeds (bottom right). */
export function foliageTex(scene: Scene, pic: ImageBitmap | null = null): Texture {
  const t = cutout(scene, 1024, (c, s) => {
    const r = rng(77), h = s / 2; c.clearRect(0, 0, s, s);
    const leaf = (x: number, y: number, a: number, L: number, w: number, col: string) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, -w * 0.3); c.quadraticCurveTo(L * 0.4, -w, L, 0); c.quadraticCurveTo(L * 0.4, w, 0, w * 0.3); c.fill(); c.restore(); };
    const cell = (x: number, y: number, fn: () => void) => { c.save(); c.beginPath(); c.rect(x + 4, y + 4, h - 8, h - 8); c.clip(); fn(); c.restore(); };
    // Bough: the stem runs from the trunk (bottom centre) to the tip (top centre).
    cell(0, 0, () => {
      for (let pass = 0; pass < 3; pass++) for (let k = 0; k < 34; k++) {
        const f = k / 33, y = h - 10 - f * (h - 50), w = (1 - Math.pow(f, 1.5)) * h * 0.44 * (0.8 + r() * 0.3) + 16;
        for (const sd of [-1, 1]) for (let q = 0; q < 5; q++) { const v = [0.5, 0.72, 0.95][pass] + r() * 0.12; leaf(h / 2 + sd * w * 0.12 * q, y - q * 5 + pass * 3, sd > 0 ? -0.35 - r() * 0.55 : Math.PI + 0.35 + r() * 0.55, w * (0.75 - q * 0.05) * (1 - pass * 0.16), 6 + r() * 6, rgba([v * 0.88, v, v * 0.8], 1)); }
      }
      for (let q = 0; q < 26; q++) leaf(h / 2, 70, -Math.PI / 2 + (r() - 0.5) * 1.6, 40 + r() * 20, 6, rgba([0.95, 1, 0.8], 1));
    });
    drawLeaf(c, pic, 1, 0, 0, h);
    cell(h, 0, () => {
      for (const [a, L] of [[-2.7, 0.44], [-0.44, 0.44], [-2.25, 0.62], [-0.9, 0.62], [-1.57, 0.84]] as const) for (let k = 0; k < 26; k++) {
        const f = k / 25, bend = Math.cos(a) * f * f * 0.12, x = h * 1.5 + Math.cos(a) * L * h * f, y = h - 6 + Math.sin(a) * L * h * f + Math.abs(bend) * h, w = Math.sin((f * 0.92 + 0.08) * Math.PI) * 62 + 6, v = 0.6 + f * 0.4;
        for (const sd of [-1, 1]) leaf(x, y, a + sd * 1.05, w, 6, rgba([v * 0.9, v, v * 0.72], 1));
      }
    });
    cell(0, h, () => { for (let k = 0; k < 80; k++) { const x = h * (0.2 + r() * 0.6), a = -Math.PI / 2 + (x / h - 0.5) * 1.5 + (r() - 0.5) * 0.4, v = 0.55 + k / 80 * 0.45; leaf(x, s - 6, a, h * (0.4 + r() * 0.5), 8 + r() * 5, rgba([v * 0.95, v, v * 0.66], 1)); } });
    cell(h, h, () => {
      for (let k = 0; k < 26; k++) { const x = h * (1.3 + r() * 0.4), a = -Math.PI / 2 + (x / h - 1.5) * 0.8 + (r() - 0.5) * 0.16, L = h * (0.55 + r() * 0.38), v = 0.6 + r() * 0.4; leaf(x, s - 6, a, L, 6, rgba([v * 0.9, v, v * 0.7], 1));
        if (k % 3 === 0) { c.save(); c.translate(x + Math.cos(a) * L * 0.93, s - 6 + Math.sin(a) * L * 0.93); c.rotate(a); c.fillStyle = 'rgb(140,92,58)'; c.beginPath(); c.ellipse(0, 0, 30, 9, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(230,180,120,.7)'; c.beginPath(); c.ellipse(-2, -3, 22, 3, 0, 0, 7); c.fill(); c.restore(); } }
    });
  });
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
/** A whole painted conifer for distant trees: overlapping needle sprays, lit from the upper right. */
export function farTreeTex(scene: Scene, pic: ImageBitmap | null = null): RawTexture {
  const t = cutout(scene, 512, (c, s) => {
    const r = rng(19); c.clearRect(0, 0, s, s); c.fillStyle = 'rgb(92,72,62)'; c.beginPath(); c.moveTo(s / 2 - 11, s); c.lineTo(s / 2 - 2, 60); c.lineTo(s / 2 + 2, 60); c.lineTo(s / 2 + 11, s); c.fill();
    if (pic) { // tiers of real boughs, each in front of the one below it, dim under the next
      const tone = [0.42, 0.62, 0.84, 1.05].map((v) => tintedBough(pic, Math.min(1, 0.62 * v), Math.min(1, 0.86 * v), Math.min(1, 0.60 * v)));
      for (let k = 0; k < 19; k++) { const f = k / 18, y = s * 0.94 - f * s * 0.87, w = (Math.pow(1 - f, 0.86) * 0.40 + 0.03) * s * (k % 2 ? 0.82 : 1.05) * (0.9 + r() * 0.2);
        for (const lay of [0, 1, 2]) for (let q = 0; q < 7; q++) { const e = (q - 3) / 3 + (r() - 0.5) * 0.3, L = w * (0.62 + Math.abs(e) * 0.42) * (1 - lay * 0.14) + 8, B = L * 0.62; c.save(); c.translate(s / 2 + e * w * 0.12, y - lay * 5); c.rotate(Math.PI - e * 1.22 + (r() - 0.5) * 0.2); c.drawImage(tone[Math.min(3, lay + (e > 0.15 ? 1 : 0))], -B / 2, -L, B, L); c.restore(); } }
      return; }
    for (let k = 0; k < 17; k++) { const f = k / 16, y = s * 0.93 - f * s * 0.89, w = (Math.pow(1 - f, 0.86) * 0.41 + 0.018) * s * (k % 2 ? 0.8 : 1.08) * (0.88 + r() * 0.24);
      for (let q = 0; q < 52; q++) { const e = (r() * 2 - 1), x = s / 2 + e * w * 0.72, L = w * (0.24 + r() * 0.24) + 6, a = Math.PI / 2 - e * 1.15 + (r() - 0.5) * 0.5, lit = 0.34 + e * 0.26 + (r() - 0.5) * 0.3 + (q / 52) * 0.42; const g: RGB = [0.17 + lit * 0.36, 0.36 + lit * 0.38, 0.27 + lit * 0.12];
        c.save(); c.translate(x, y + Math.abs(e) * w * 0.34 - 12 + r() * 10); c.rotate(a); c.fillStyle = rgba(g, 1); c.beginPath(); c.moveTo(0, -3); c.quadraticCurveTo(L * 0.4, -7, L, 0); c.quadraticCurveTo(L * 0.4, 7, 0, 3); c.fill(); c.restore(); } }
  });
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
const hash2 = (x: number, y: number) => { const v = Math.sin(x * 91.7 + y * 47.3 + 3) * 4375.85; return v - Math.floor(v); };
export function shingleTex(scene: Scene): Surf {
  return surf(scene, 't2shingle', 512, 2.2, (c, s) => {
    const r = rng(41); c.fillStyle = grey(0.3, 1); c.fillRect(0, 0, s, s);
    for (let y = 8; y >= -1; y--) for (let x = -1; x < 9; x++) { const X = x * 64 + (y & 1 ? 32 : 0), Y = y * 64, v = 0.68 + hash2((x + 8) % 8, (y + 8) % 8) * 0.3; c.fillStyle = grey(0.25, 0.8); c.fillRect(X + 1, Y, 62, 74); c.fillStyle = grey(v, 1); c.fillRect(X + 3, Y, 58, 68 + hash2(y & 7, x & 7) * 4); c.fillStyle = grey(1, 0.25); c.fillRect(X + 3, Y + 58, 58, 6); }
    dabs(c, s, 500, r, [14, 60], [1, 4], () => Math.PI / 2, () => grey(r() < 0.6 ? 0.35 : 1, 0.18));
  });
}

const GLASS = ['#1c3fae', '#2f7be0', '#5fd0ff', '#6a48d8', '#a07bff', '#1a2c86', '#8fe9ff'];
/** Lancet window: leaded void-blue glass in a pointed frame. Alpha outside the arch. */
export function lancetTex(scene: Scene): Texture {
  const t = painted(scene, 't2lancet', 512, (c, s) => {
    const r = rng(58), arch = (x0: number, x1: number, top: number, spring: number) => { const w = x1 - x0; c.beginPath(); c.moveTo(x0, s - 6); c.lineTo(x0, spring); c.quadraticCurveTo(x0 + w * 0.04, top + (spring - top) * 0.3, x0 + w / 2, top); c.quadraticCurveTo(x1 - w * 0.04, top + (spring - top) * 0.3, x1, spring); c.lineTo(x1, s - 6); c.closePath(); };
    c.clearRect(0, 0, s, s); arch(4, s - 4, 4, 170); c.fillStyle = '#0c1024'; c.fill();
    const glass = (x0: number, x1: number, top: number, spring: number, cool: number) => {
      c.save(); arch(x0, x1, top, spring); c.clip(); const g = c.createLinearGradient(0, top, 0, s); g.addColorStop(0, '#bfeaff'); g.addColorStop(0.4, '#5aa2dc'); g.addColorStop(1, '#24407e'); c.fillStyle = g; c.fillRect(0, 0, s, s);
      const W = 27, H = 11; for (let y = 0; y < s / H + 2; y++) for (let x = -1; x < (x1 - x0) / W + 2; x++) { const X = x0 + x * W + (y & 1) * W / 2, Y = y * H; c.fillStyle = GLASS[Math.floor(r() * 7)]; c.globalAlpha = (0.12 + r() * 0.34) * cool; c.beginPath(); c.moveTo(X, Y - H); c.lineTo(X + W / 2, Y); c.lineTo(X, Y + H); c.lineTo(X - W / 2, Y); c.fill(); c.globalAlpha = 0.75; c.strokeStyle = '#17203f'; c.lineWidth = 1.6; c.stroke(); }
      c.globalAlpha = 1; c.restore(); arch(x0, x1, top, spring); c.strokeStyle = '#141a34'; c.lineWidth = 9; c.stroke();
    };
    glass(16, s - 16, 14, 176, 1); glass(24, 246, 168, 236, 0.9); glass(266, 488, 168, 236, 0.9);
    c.fillStyle = 'rgba(16,20,44,.55)'; c.beginPath(); c.ellipse(256, 112, 78, 34, 0, 0, 7); c.fill(); c.strokeStyle = '#141a34'; c.lineWidth = 7; c.stroke();
    c.save(); c.translate(256, 112); c.scale(1.15, 0.5); for (let k = 0; k < 6; k++) { c.rotate(Math.PI / 3); const g = c.createRadialGradient(0, -38, 2, 0, -38, 30); g.addColorStop(0, '#e6fbff'); g.addColorStop(1, '#5a57e0'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -38, 17, 26, 0, 0, 7); c.fill(); c.strokeStyle = '#10142c'; c.lineWidth = 4; c.stroke(); } c.fillStyle = '#d8fbff'; c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fill(); c.stroke(); c.restore();
    for (const y of [270, 330, 390, 450]) { c.fillStyle = '#141a34'; c.fillRect(20, y, s - 40, 4); }
  });
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
/** The great rose: twelve petals, three rings of glass, stone tracery between. */
export function roseTex(scene: Scene): Texture {
  const t = painted(scene, 't2rose', 1024, (c, s) => {
    const R = s / 2 - 6, ink = '#0b0f22'; c.clearRect(0, 0, s, s); c.translate(s / 2, s / 2); c.fillStyle = ink; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    const fillG = (h: number, c0: string, c1: string) => { const g = c.createRadialGradient(0, 0, 1, 0, 0, h); g.addColorStop(0, c0); g.addColorStop(1, c1); c.fillStyle = g; };
    const cell = (x: number, y: number, a: number, w: number, h: number, c0: string, c1: string) => { c.save(); c.rotate(a); c.translate(x, y); fillG(h, c0, c1); c.beginPath(); c.moveTo(0, -h); c.bezierCurveTo(w * 1.3, -h * 0.6, w, h * 0.7, 0, h); c.bezierCurveTo(-w, h * 0.7, -w * 1.3, -h * 0.6, 0, -h); c.fill(); c.lineWidth = 5; c.strokeStyle = ink; c.stroke(); c.restore(); };
    const disc = (y: number, a: number, q: number, c0: string, c1: string) => { c.save(); c.rotate(a); c.translate(0, y); fillG(q, c0, c1); c.beginPath(); c.arc(0, 0, q, 0, 7); c.fill(); c.lineWidth = 4; c.strokeStyle = ink; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(k * 1.047) * q, Math.sin(k * 1.047) * q); c.stroke(); } c.restore(); };
    for (let k = 0; k < 24; k++) disc(-R * 0.89, k * Math.PI / 12, R * 0.09, k & 1 ? '#7fcbee' : '#a890e8', k & 1 ? '#2359c8' : '#5a32c0');
    for (let k = 0; k < 12; k++) { cell(0, -R * 0.62, k * Math.PI / 6, R * 0.13, R * 0.17, '#8fd8f8', k & 1 ? '#2b6fe0' : '#5447d6'); cell(-R * 0.075, -R * 0.62, k * Math.PI / 6 + 0.02, R * 0.03, R * 0.12, '#c9f2ff', '#4a9fe0'); cell(0, -R * 0.72, (k + 0.5) * Math.PI / 6, R * 0.045, R * 0.08, '#ffd9f3', '#b04ad0'); }
    for (let k = 0; k < 12; k++) cell(0, -R * 0.31, (k + 0.5) * Math.PI / 6, R * 0.075, R * 0.12, '#b9ecff', '#3a72d8');
    for (let k = 0; k < 6; k++) cell(0, -R * 0.12, k * Math.PI / 3, R * 0.05, R * 0.075, '#ffffff', '#8a6bff');
    c.strokeStyle = '#1b2244'; c.lineWidth = 12; for (const q of [0.99, 0.79, 0.45, 0.2]) { c.beginPath(); c.arc(0, 0, R * q - 5, 0, 7); c.stroke(); }
    c.lineWidth = 9; for (let k = 0; k < 12; k++) { c.beginPath(); const g = (k + 0.5) * Math.PI / 6; c.moveTo(Math.sin(g) * R * 0.45, Math.cos(g) * R * 0.45); c.lineTo(Math.sin(g) * R * 0.64, Math.cos(g) * R * 0.64); c.stroke(); }
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, R * 0.045, 0, 7); c.fill();
  });
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
const GLYPHS: number[][][] = [
  [[0, -1, 0, 1], [0, -1, 0.7, -0.3], [0, 0.1, 0.7, -0.3]], [[-0.6, -1, 0.6, 1], [0.6, -1, -0.6, 1], [-0.6, 0, 0.6, 0]], [[-0.5, 1, -0.5, -1], [-0.5, -1, 0.6, 0], [0.6, 0, -0.5, 0.4]],
  [[0, -1, 0, 1], [-0.7, -0.4, 0.7, 0.4]], [[-0.6, 1, 0, -1], [0, -1, 0.6, 1], [-0.3, 0.2, 0.7, -0.2]], [[-0.6, -1, -0.6, 1], [0.6, -1, 0.6, 1], [-0.6, -0.2, 0.6, 0.3]], [[0, -1, 0.7, 0], [0.7, 0, 0, 1], [0, 1, -0.7, 0], [-0.7, 0, 0, -1]],
];
function glyph(c: Ctx, k: number, q: number) { c.beginPath(); for (const [a, b, d, e] of GLYPHS[k % 7]) { c.moveTo(a * q, b * q); c.lineTo(d * q, e * q); } c.stroke(); }
/** White-on-black ring art for additive decals. 0: outer rune band, 1: inner star, 2: column of runes for standing stones. */
export function sigilTex(scene: Scene, kind: 0 | 1 | 2): Texture {
  const t = painted(scene, 't2sigil' + kind, kind === 2 ? 256 : 1024, (c, s) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, s, s); c.strokeStyle = '#fff'; c.lineCap = 'round'; c.shadowColor = '#fff';
    if (kind === 2) { c.shadowBlur = 12; c.lineWidth = 8; for (let k = 0; k < 4; k++) { c.save(); c.translate(s / 2, 34 + k * 62); glyph(c, k * 2 + 1, 20); c.restore(); } return; }
    c.translate(s / 2, s / 2); const R = s / 2 - 10, ring = (q: number, w: number) => { c.lineWidth = w; c.beginPath(); c.arc(0, 0, R * q, 0, 7); c.stroke(); }; c.shadowBlur = 8;
    if (kind === 0) {
      ring(0.985, 7); ring(0.95, 2); ring(0.83, 4); ring(0.8, 2);
      for (let k = 0; k < 36; k++) { c.save(); c.rotate(k * Math.PI / 18); c.translate(0, -R * 0.89); c.lineWidth = 5; if (k % 3) glyph(c, k * 5 + (k >> 2), 17); else { c.beginPath(); c.moveTo(0, -24); c.lineTo(15, 0); c.lineTo(0, 24); c.lineTo(-15, 0); c.closePath(); c.fillStyle = '#fff'; c.fill(); } c.restore(); }
      for (let k = 0; k < 8; k++) { c.save(); c.rotate(k * Math.PI / 4); c.lineWidth = 3; c.beginPath(); c.arc(0, -R * 0.69, R * 0.085, 0, 7); c.stroke(); c.translate(0, -R * 0.69); c.lineWidth = 5; glyph(c, k + 2, 20); c.restore(); }
    } else {
      ring(0.97, 5); ring(0.92, 2); ring(0.42, 5); ring(0.38, 2);
      for (const o of [0, 1]) { c.lineWidth = o ? 3 : 5; c.beginPath(); for (let k = 0; k <= 8; k++) { const g = (k * 3 + o * 0.5) * Math.PI / 4; c.lineTo(Math.sin(g) * R * 0.92, Math.cos(g) * R * 0.92); } c.stroke(); }
      for (let k = 0; k < 16; k++) { c.save(); c.rotate(k * Math.PI / 8); c.lineWidth = 3; c.beginPath(); c.moveTo(0, -R * 0.42); c.lineTo(0, -R * (k & 1 ? 0.52 : 0.6)); c.stroke(); c.restore(); }
      c.lineWidth = 7; c.save(); glyph(c, 6, R * 0.24); c.rotate(Math.PI / 4); glyph(c, 6, R * 0.17); c.restore();
    }
  });
  t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
/** Torn banner with an original spire-and-flame device. */
export function bannerTex(scene: Scene): Texture {
  const t = painted(scene, 't2banner', 512, (c, s) => {
    const r = rng(91); c.clearRect(0, 0, s, s); c.beginPath(); c.moveTo(30, 0); c.lineTo(s - 30, 0); c.lineTo(s - 36, s * 0.7);
    for (let k = 0; k <= 12; k++) c.lineTo(s - 36 - k * (s - 72) / 12, s * (0.72 + (k % 2 ? 0.22 : 0.02) * (0.5 + r()) + (k === 6 ? 0.06 : 0))); c.lineTo(30, 0); c.closePath(); c.save(); c.clip();
    const g = c.createLinearGradient(0, 0, 0, s); g.addColorStop(0, '#4c58b8'); g.addColorStop(0.6, '#38408f'); g.addColorStop(1, '#232858'); c.fillStyle = g; c.fillRect(0, 0, s, s);
    dabs(c, s, 260, r, [60, 200], [3, 12], () => Math.PI / 2, () => grey(r() < 0.6 ? 0.05 : 0.9, 0.1));
    c.strokeStyle = '#c9cfee'; c.lineWidth = 7; c.strokeRect(50, -20, s - 100, s * 0.68); c.lineWidth = 2; c.strokeRect(62, -20, s - 124, s * 0.655);
    c.translate(s / 2, s * 0.32); c.fillStyle = '#d9e6ff'; c.beginPath(); c.moveTo(0, -110); c.bezierCurveTo(46, -34, 60, 24, 22, 74); c.lineTo(10, 40); c.lineTo(0, 100); c.lineTo(-10, 40); c.lineTo(-22, 74); c.bezierCurveTo(-60, 24, -46, -34, 0, -110); c.fill(); c.fillStyle = '#38408f'; c.beginPath(); c.moveTo(0, -56); c.lineTo(15, 6); c.lineTo(0, 34); c.lineTo(-15, 6); c.fill();
    c.restore(); c.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 7; k++) { c.beginPath(); c.ellipse(60 + r() * (s - 120), s * (0.3 + r() * 0.4), 4 + r() * 12, 8 + r() * 26, r(), 0, 7); c.fill(); }
  });
  t.hasAlpha = true; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t;
}
/** Tileable data for shaders. r: smooth noise, g: distance to the nearest cell border (caustic web), b: fine noise, a: cell centre distance. */
export function dataTex(scene: Scene): RawTexture {
  const s = 256, n = 8, d = new Uint8Array(s * s * 4), r = rng(3), pts = Array.from({ length: n * n }, () => [r(), r()]);
  const lat = (k: number) => { const g = Array.from({ length: k * k }, () => r()); return (x: number, y: number) => { const X = x * k, Y = y * k, i = Math.floor(X), j = Math.floor(Y), f = (t: number) => t * t * (3 - 2 * t), u = f(X - i), v = f(Y - j), q = (a: number, b: number) => g[((b + k) % k) * k + ((a + k) % k)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; }; };
  const a4 = lat(4), a8 = lat(8), a16 = lat(16), a32 = lat(32), a64 = lat(64);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const X = x / s, Y = y / s, gx = Math.floor(X * n), gy = Math.floor(Y * n); let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = pts[((gy + j + n) % n) * n + ((gx + i + n) % n)], e = Math.hypot(gx + i + q[0] - X * n, gy + j + q[1] - Y * n); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
    const k = (y * s + x) * 4; d[k] = (a4(X, Y) * 0.5 + a8(X, Y) * 0.3 + a16(X, Y) * 0.2) * 255; d[k + 1] = Math.min(1, (b - a) * 1.6) * 255; d[k + 2] = (a16(X, Y) * 0.4 + a32(X, Y) * 0.35 + a64(X, Y) * 0.25) * 255; d[k + 3] = Math.min(1, a) * 255;
  }
  const t = new RawTexture(d, s, s, Constants.TEXTUREFORMAT_RGBA, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 8; return t;
}
