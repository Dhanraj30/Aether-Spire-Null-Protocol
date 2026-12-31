import { Scene, Texture, Vector3 } from '@babylonjs/core';
import { painted } from '../render/toon';
import { B } from './rig';
import { Geo, V, clamp01, mix, shade, sstep, tint, type Paint } from './people-geo';

export interface FaceLook { skin: string; iris: string; brow: string; fem: boolean; age: number; beard?: string; freckles?: boolean; mark?: string; width?: number; jaw?: number; eye?: number; stern?: boolean }
export type Mood = 'neutral' | 'smile' | 'fierce' | 'hurt';
const MOODS: Mood[] = ['neutral', 'smile', 'fierce', 'hurt'];

/** Head-space: chin at y = 0, crown at 1, scaled by HEAD metres; x and z centred on the skull. */
export const HEAD = 0.236, CHIN_Y = 1.496, HEAD_Z = 0.012;
export const headC = (y = 0.6) => V(0, CHIN_Y + y * HEAD, HEAD_Z);
const curve = (pts: [number, number][]) => (y: number) => {
  let i = 0; while (i < pts.length - 2 && y > pts[i + 1][0]) i++;
  const [x0, a] = pts[i], [x1, b] = pts[i + 1], p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 2)], t = clamp01((y - x0) / (x1 - x0)), h = x1 - x0;
  const m0 = i > 0 ? (b - p[1]) / (x1 - p[0]) : (b - a) / h, m1 = i < pts.length - 2 ? (q[1] - a) / (q[0] - x0) : (b - a) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b + (t3 - t2) * h * m1;
};
/** Skull and face surface; a = 0 front, v = 0 under the chin to 1 crown. */
export function headShape(l: FaceLook): (a: number, v: number) => Vector3 {
  const jw = l.jaw ?? (l.fem ? 0 : 0.03), wd = l.width ?? 1;
  const W = curve([[0, 0.0], [0.03, 0.085 + jw], [0.12, 0.185 + jw * 1.6], [0.25, 0.275 + jw * 1.3], [0.42, 0.338 + jw * 0.3], [0.62, 0.362], [0.8, 0.325], [0.92, 0.22], [1, 0]]);
  const Fz = curve([[0, 0.27], [0.03, 0.335], [0.1, 0.368], [0.2, 0.372], [0.3, 0.378], [0.42, 0.36], [0.55, 0.385], [0.7, 0.365], [0.85, 0.26], [0.95, 0.12], [1, 0]]);
  const Bz = curve([[0, -0.2], [0.05, -0.1], [0.15, 0.08], [0.28, 0.27], [0.45, 0.39], [0.62, 0.43], [0.8, 0.37], [0.92, 0.24], [1, 0]]);
  return (a, v) => {
    const y = Math.pow(v, 1.12), sa = Math.sin(a), ca = Math.cos(a), back = (1 - ca) / 2;
    const e = 0.86, px = Math.sign(sa) * Math.abs(sa) ** e;
    let x = W(y) * px * wd, z = ca > 0 ? Math.pow(ca, 0.8) * Fz(y) : -Math.abs(ca) * Bz(y);
    let yy = y + back * 0.24 * (1 - sstep(0.1, 0.5, y));
    if (ca > 0.2) {
      const g = (x0: number, y0: number, sx: number, sy: number) => Math.exp(-(((x - x0) / sx) ** 2) - ((y - y0) / sy) ** 2);
      z += 0.058 * g(0, 0.285, 0.03, 0.04) + 0.026 * g(0, 0.35, 0.026, 0.07);                               // nose tip and bridge
      z -= 0.026 * (g(0.155, 0.42, 0.075, 0.055) + g(-0.155, 0.42, 0.075, 0.055));                             // sockets
      z += 0.01 * g(0, 0.165, 0.06, 0.025) - 0.008 * g(0, 0.115, 0.05, 0.02);                                // lips, chin crease
      z += l.age * 0.012 * (g(0.17, 0.3, 0.05, 0.05) + g(-0.17, 0.3, 0.05, 0.05));
    }
    return V(x * HEAD, CHIN_Y + yy * HEAD, HEAD_Z + z * HEAD);
  };
}

const U = (x: number) => 0.5 + x / 1.1, VV = (y: number) => 1 - (y + 0.08) / 1.1;     // head-space to cell space
export function buildHead(g: Geo, l: FaceLook, q: number, atlasCell: { size: number }, sh: number) {
  const shape = headShape(l), S = atlasCell.size, cell = { x: 0, y: 0, w: S / 4, h: S / 4 }, ctr = headC(0.52);
  const plain: [number, number] = [0.5, 0.93];
  const uv = (_u: number, _v: number, p: Vector3): [number, number] => {
    const x = p.x / HEAD, y = (p.y - CHIN_Y) / HEAD, z = p.z - HEAD_Z; if (z < 0.004) return [clamp01(U(Math.sign(x) * 0.46)), clamp01(VV(Math.max(0.3, y)))]; return [clamp01(U(x)), clamp01(VV(y))];
  };
  const nu = Math.round(40 * q), nv = Math.round(30 * q);
  // Sample more densely across the face than round the back.
  const dense = (u: number) => { const s = u * 2 - 1; const a = Math.sign(s) * (0.55 * Math.abs(s) + 0.45 * Math.abs(s) ** 2.4); return a * Math.PI; };
  g.surf(nu, nv, (u, v) => shape(dense(u), v), { rect: cell, w: () => [[B.head, 1]], closed: true, uv, puff: { c: ctr, k: 0.45 }, ao: (_u, _v, p) => mix(0.8, 1, sstep(CHIN_Y - 0.004, CHIN_Y + 0.03, p.y + Math.max(0, p.z) * 0.4)) });
  for (const s of [1, -1]) g.surf(10, 6, (u, v) => {
    const a = u * Math.PI * 2, r = Math.sin(v * Math.PI * 0.5), ex = Math.cos(a) * 0.052 * r, ey = Math.sin(a) * (0.1 + 0.018 * Math.sin(a)) * r, d = 0.05 * Math.sqrt(1 - r * r) + 0.022 * r - 0.03 * Math.exp(-(((r - 0.45) / 0.22) ** 2));
    return V(s * (0.338 * (l.width ?? 1) + d + ex * -0.5) * HEAD, CHIN_Y + (0.37 + ey) * HEAD, HEAD_Z + (-0.015 + ex) * HEAD);
  }, { rect: cell, w: () => [[B.head, 1]], closed: true, uv: () => [0.955, 0.5], puff: { c: V(s * 0.06, 1.59, 0), k: 0.3 } });
  // Neck runs into the collar and up inside the jaw.
  const nr = l.fem ? 0.047 : 0.056 + sh * 0.02;
  g.tube([{ p: V(0, 1.4, -0.014), x: nr * 1.75, f: nr * 1.1, b: nr * 1.15 }, { p: V(0, 1.44, -0.01), x: nr * 1.2, f: nr, b: nr * 1.05 }, { p: V(0, 1.49, -0.002), x: nr, f: nr * 0.98, b: nr }, { p: V(0, 1.55, 0.004), x: nr * 1.02, f: nr, b: nr * 1.05 }], Math.round(18 * q), 7,
    { rect: cell, uv: () => plain, w: (p) => { const t = sstep(1.42, 1.47, p.y), h = sstep(1.49, 1.55, p.y); return [[B.chest, 1 - t], [B.neck, t * (1 - h)], [B.head, t * h]]; }, ao: (_u, v) => mix(1, 0.72, sstep(0.45, 0.8, v)) });
}

/** 4 x 4 cells: columns open, half, closed, open with talking mouth; rows are moods. */
export function faceTexture(scene: Scene, l: FaceLook, size: number): Texture {
  return painted(scene, 'face' + Math.random().toString(36).slice(2), size, (c, s) => {
    const k = s / 4;
    MOODS.forEach((m, r) => { for (let col = 0; col < 4; col++) { c.save(); c.beginPath(); c.rect(col * k, r * k, k, k); c.clip(); c.translate(col * k, r * k); paintFace(l, m, col === 1 ? 0.45 : col === 2 ? 0 : 1, col === 3)(c, k, k); c.restore(); } });
  });
}
export function setFace(t: Texture, mood: Mood, col: number, down = -1) { t.uOffset = col / 4; t.vOffset = down * MOODS.indexOf(mood) / 4; }
export const faceRow = (mood: Mood) => MOODS.indexOf(mood);
/** Which face an imported character shows: blinking now and then, mood from what it is doing. next() is true when the cell changed. */
export function faceCell() {
  let blink = 1 + Math.random() * 2, now = '';
  const f = { mood: 'neutral' as Mood, col: 0, next(a: string, dt: number, time: number) {
    blink -= dt; if (blink < -0.17) blink = 1.8 + Math.random() * 3.4;
    f.mood = /^(skill|attack|parry|dash|windup)$/.test(a) ? 'fierce' : /^(hurt|stagger|downed|death)$/.test(a) ? 'hurt' : a === 'talk' || a === 'heal' ? 'smile' : 'neutral';
    f.col = a === 'death' ? 2 : blink > 0 ? (a === 'talk' && Math.sin(time * 15) + Math.sin(time * 9.7) > 0.1 ? 3 : 0) : blink > -0.045 || blink < -0.125 ? 1 : 2;
    const k = f.mood + f.col; if (k === now) return false; now = k; return true;
  } };
  return f;
}

function paintFace(l: FaceLook, mood: Mood, open: number, talk: boolean): Paint {
  return (c, w) => {
    const X = (x: number) => U(x) * w, Y = (y: number) => VV(y) * w, k = w / 1.1, dark = shade(l.skin, -0.62), line = tint(dark, '#5a2320', 0.35);
    c.fillStyle = l.skin; c.fillRect(0, 0, w, w); c.lineCap = 'round'; c.lineJoin = 'round';
    const blob = (x: number, y: number, rx: number, ry: number, col: string, a: number) => { c.save(); c.translate(X(x), Y(y)); c.scale(rx * k, ry * k); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col); g.addColorStop(1, col + '00'); c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };
    const blush = tint(l.skin, '#e0584a', 0.6), sh = tint(l.skin, '#a04a58', 0.45);
    for (const s of [1, -1]) { blob(0.21 * s, 0.29, 0.1, 0.06, blush, l.fem ? 0.55 : 0.32); blob(0.4 * s, 0.4, 0.12, 0.3, sh, 0.55); }
    blob(0, 0.03, 0.22, 0.05, sh, 0.5);
    // Shadow cast by the fringe.
    const g = c.createLinearGradient(0, Y(0.78), 0, Y(0.56)); g.addColorStop(0, sh); g.addColorStop(0.55, sh); g.addColorStop(1, sh + '00'); c.globalAlpha = 0.6; c.fillStyle = g; c.fillRect(0, 0, w, Y(0.56)); c.globalAlpha = 1;
    const eh = (l.eye ?? (l.fem ? 0.069 : 0.055)) * (mood === 'fierce' ? 0.86 : 1), ew = l.fem ? 0.08 : 0.078, ey = 0.415;
    for (const s of [1, -1]) {
      c.save(); c.translate(X(0.163 * s), Y(ey)); c.scale(s * k, -k);            // +x outward, +y up, head units
      const o = mood === 'hurt' && s < 0 ? open * 0.35 : mood === 'smile' ? open * 0.88 : open, top = eh * o, bot = -eh * 0.72 * Math.min(1, o + 0.12) + (mood === 'smile' ? 0.012 : 0), slope = mood === 'fierce' ? 0.016 : l.fem ? 0.006 : 0.004;
      const lid = () => { c.moveTo(-ew, bot * 0.35 - slope); c.bezierCurveTo(-ew * 0.75, top * 1.12 - slope, ew * 0.35, top * 1.32, ew * 0.98, top * 0.28 + slope); };
      if (o > 0.12) {
        c.beginPath(); lid(); c.bezierCurveTo(ew * 0.85, bot * 0.75, ew * 0.4, bot * 1.05, 0, bot); c.bezierCurveTo(-ew * 0.5, bot, -ew * 0.85, bot * 0.9, -ew, bot * 0.35 - slope); c.closePath();
        c.save(); c.fillStyle = '#fbf6f2'; c.fill(); c.clip();
        c.fillStyle = 'rgba(122,96,140,0.42)'; c.fillRect(-0.2, top * 0.42, 0.4, 0.2);
        const iw = ew * 0.6, ih = eh * 1.02, iy = eh * 0.1, ix = -0.004;
        const ig = c.createLinearGradient(0, iy + ih, 0, iy - ih); ig.addColorStop(0, shade(l.iris, -0.72)); ig.addColorStop(0.45, shade(l.iris, -0.18)); ig.addColorStop(0.75, l.iris); ig.addColorStop(1, shade(l.iris, 0.55));
        c.fillStyle = ig; c.beginPath(); c.ellipse(ix, iy, iw, ih, 0, 0, 7); c.fill(); c.strokeStyle = shade(l.iris, -0.8); c.lineWidth = 0.009; c.stroke();
        c.fillStyle = shade(l.iris, -0.88); c.beginPath(); c.ellipse(ix, iy + ih * 0.08, iw * 0.4, ih * 0.44, 0, 0, 7); c.fill();
        c.fillStyle = shade(l.iris, 0.7); c.globalAlpha = 0.6; c.beginPath(); c.ellipse(ix, iy - ih * 0.62, iw * 0.55, ih * 0.2, 0, 0, 7); c.fill(); c.globalAlpha = 1;
        c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ix - s * iw * 0.34, iy + ih * 0.42, iw * 0.3, ih * 0.25, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(ix + s * iw * 0.4, iy - ih * 0.3, iw * 0.14, ih * 0.11, 0, 0, 7); c.fill();
        c.restore();
      }
      // Upper lash line: a tapering brush mark, heaviest at the outer corner.
      const y0 = o > 0.12 ? 0 : -eh * 0.35; c.fillStyle = tint('#2a1a1c', l.brow, 0.18); c.beginPath();
      if (o > 0.12) { lid(); c.lineTo(ew * (l.fem ? 1.28 : 1.12), top * 0.38 + slope + (l.fem ? 0.012 : 0.002)); c.bezierCurveTo(ew * 0.6, top * 1.55 + (l.fem ? 0.02 : 0.013), -ew * 0.7, top * 1.42 + 0.008, -ew * 1.02, bot * 0.3 - slope); }
      else { c.moveTo(-ew, y0 + 0.012); c.quadraticCurveTo(0, y0 + (mood === 'smile' ? 0.05 : -0.03), ew * 1.12, y0 + 0.018); c.quadraticCurveTo(0, y0 + (mood === 'smile' ? 0.075 : -0.006), -ew, y0 + 0.012); }
      c.fill();
      if (o > 0.5) {
        c.strokeStyle = line; c.globalAlpha = 0.6; c.lineWidth = 0.006; c.beginPath(); c.moveTo(-ew * 0.4, bot * 1.03); c.quadraticCurveTo(ew * 0.35, bot * 1.12, ew * 0.8, bot * 0.62); c.stroke();
        c.globalAlpha = 0.45; c.beginPath(); c.moveTo(-ew * 0.7, top * 1.28 + 0.022); c.quadraticCurveTo(ew * 0.1, top * 1.62 + 0.022, ew * 0.95, top * 0.95 + 0.02); c.stroke(); c.globalAlpha = 1;
      }
      const by = eh + (mood === 'fierce' ? 0.028 : l.stern && mood === 'neutral' ? 0.036 : mood === 'smile' ? 0.068 : 0.054), inn = mood === 'fierce' ? -0.03 : mood === 'hurt' ? 0.03 : l.stern && mood === 'neutral' ? -0.02 : 0, th = l.fem ? 0.011 : 0.019;
      c.fillStyle = l.brow; c.beginPath(); c.moveTo(-ew * 0.95, by + inn - th * 0.5); c.quadraticCurveTo(ew * 0.2, by + 0.036 + inn * 0.2, ew * 1.2, by - 0.004); c.quadraticCurveTo(ew * 0.2, by + 0.036 + th + inn * 0.2, -ew * 0.98, by + inn + th * 0.6); c.fill();
      if (l.age > 0.4) { c.strokeStyle = line; c.globalAlpha = 0.4 * l.age; c.lineWidth = 0.007; c.beginPath(); c.moveTo(-ew * 0.8, bot - 0.02); c.quadraticCurveTo(0, bot - 0.045, ew * 0.7, bot - 0.02); c.moveTo(ew * 1.3, 0.01); c.lineTo(ew * 1.6, 0.025); c.moveTo(ew * 1.3, -0.008); c.lineTo(ew * 1.6, -0.012); c.stroke(); c.globalAlpha = 1; }
      c.restore();
    }
    // Nose: one small shadow stroke, one light.
    c.strokeStyle = line; c.globalAlpha = 0.75; c.lineWidth = k * 0.008; c.beginPath(); c.moveTo(X(-0.018), Y(0.262)); c.quadraticCurveTo(X(0.004), Y(0.25), X(0.02), Y(0.264)); c.stroke(); c.globalAlpha = 1;
    blob(0.012, 0.3, 0.018, 0.022, '#fff6e6', 0.7); blob(-0.03, 0.28, 0.022, 0.03, sh, 0.7);
    if (l.freckles) { c.fillStyle = tint(l.skin, '#a8562f', 0.6); for (const [x, y] of [[0.15, 0.31], [0.19, 0.325], [0.225, 0.305], [0.185, 0.29], [0.26, 0.32], [0.05, 0.315]]) for (const s of [1, -1]) { c.globalAlpha = 0.6; c.beginPath(); c.arc(X(x * s + 0.004 * s), Y(y + (s > 0 ? 0 : 0.006)), k * 0.006, 0, 7); c.fill(); } c.globalAlpha = 1; }
    const my = 0.165; c.strokeStyle = line; c.lineWidth = k * 0.0105;
    const mouth = (mw: number, up: number, lo: number, hi: number) => { c.fillStyle = '#7d2b30'; c.beginPath(); c.moveTo(X(-mw), Y(my + up)); c.quadraticCurveTo(X(0), Y(my + hi), X(mw), Y(my + up)); c.quadraticCurveTo(X(mw * 0.7), Y(my - lo), X(0), Y(my - lo)); c.quadraticCurveTo(X(-mw * 0.7), Y(my - lo), X(-mw), Y(my + up)); c.fill(); c.save(); c.clip(); c.fillStyle = '#fffaf4'; c.fillRect(X(-mw), Y(my + 0.04), 2 * mw * k, k * (0.04 - Math.min(hi, 0.02) + 0.014)); c.fillStyle = '#d8706c'; c.beginPath(); c.ellipse(X(0), Y(my - lo), mw * k * 0.6, lo * k * 0.45, 0, 0, 7); c.fill(); c.restore(); c.stroke(); };
    if (talk) mouth(0.055, 0.006, 0.05, 0.016); else if (mood === 'fierce') mouth(0.07, 0.004, 0.042, 0.024); else if (mood === 'hurt') mouth(0.05, -0.012, 0.026, 0.014);
    else { const d = mood === 'smile' ? 0.03 : 0.006, mw = mood === 'smile' ? 0.085 : 0.062; c.beginPath(); c.moveTo(X(-mw), Y(my + d * 0.7)); c.quadraticCurveTo(X(0), Y(my - d), X(mw), Y(my + d * (mood === 'smile' ? 0.9 : 0.7))); c.stroke(); }
    blob(0, my - 0.05, 0.05, 0.016, sh, 0.55); if (l.fem) blob(0, my - 0.014, 0.05, 0.014, '#d8625e', 0.45);
    if (l.mark) { c.strokeStyle = l.mark; c.lineWidth = k * 0.012; c.beginPath(); c.moveTo(X(0.235), Y(0.27)); c.lineTo(X(0.275), Y(0.235)); c.stroke(); }
    if (l.beard) { c.globalAlpha = 0.28; c.fillStyle = l.beard; c.beginPath(); c.ellipse(X(0), Y(0.08), k * 0.3, k * 0.17, 0, 0, 7); c.fill(); c.globalAlpha = 1; }
  };
}
