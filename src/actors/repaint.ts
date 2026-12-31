import { BASE_LOOK, type LeadLook, type Who } from '../core/look';

/**
 * New colours for the two leads. Their pictures are painted so that hair, iris, skin and coat each keep to their own range of hue,
 * so a colour can be exchanged without a mask. The result goes into the texture that is already on the graphics card.
 */
export type Sheet = 'face' | 'skin' | 'hair' | 'cloth' | 'metal';
type RGB = [number, number, number];
const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lum = (r: number, g: number, b: number) => (r * 0.3 + g * 0.59 + b * 0.11) / 255;
/** Hue in degrees, saturation and value 0..1, written into `o`. */
const o: RGB = [0, 0, 0];
function hsv(r: number, g: number, b: number): void {
  const x = Math.max(r, g, b), d = x - Math.min(r, g, b); o[2] = x / 255; o[1] = x ? d / x : 0;
  o[0] = !d ? 0 : x === r ? (60 * (g - b) / d + 360) % 360 : x === g ? 60 * (b - r) / d + 120 : 60 * (r - g) / d + 240;
}
function back(h: number, s: number, v: number, out: RGB): void {
  const f = (n: number) => { const k = (n + h / 60) % 6; return 255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))); }; out[0] = f(5); out[1] = f(3); out[2] = f(1);
}
/** Belongs to a band of hue, with soft edges. */
const band = (h: number, a: number, b: number, soft: number) => { const m = (a + b) / 2, d = Math.abs(((h - m + 540) % 360) - 180); return 1 - ss((b - a) / 2, (b - a) / 2 + soft, d); };
const IRIS: Record<Who, [number, number]> = { hero: [192, 222], vanguard: [244, 278] }, COAT: Record<Who, [number, number]> = { hero: [204, 226], vanguard: [334, 366] };
/** Darkest and brightest strands as painted. */
const SHEEN: Record<Who, [number, number]> = { hero: [0.15, 0.74], vanguard: [0.42, 0.97] };

/** Which sheets change when a part changes. The cloth sheet carries fingers, the shield red paint, Lyra's hair one strand in her cape's colour. */
export function touched(w: Who, a: LeadLook, b: LeadLook): Sheet[] {
  const s = new Set<Sheet>(), d = (k: 'hair' | 'eye' | 'skin' | 'cloth') => a[k] !== b[k];
  if (d('hair')) s.add('hair'); if (d('eye')) s.add('face'); if (d('skin')) for (const x of ['face', 'skin', 'cloth'] as const) s.add(x);
  if (d('cloth')) { s.add('cloth'); if (w === 'vanguard') { s.add('metal'); s.add('hair'); } }
  return [...s];
}
/** Changes the pixels (RGBA) in place. */
export function repaint(px: Uint8ClampedArray, w: Who, sheet: Sheet, look: LeadLook): void {
  const base = BASE_LOOK[w], out: RGB = [0, 0, 0];
  const skin = look.skin !== base.skin ? rgb(look.skin).map((c, i) => c / rgb(base.skin)[i]).map((c, _, a) => c * 0.8 + ((a[0] + a[1] + a[2]) / 3) * 0.2) : null; // multiplying alone would turn dark skin orange
  const shade = (key: 'eye' | 'cloth') => { if (look[key] === base[key]) return null; hsv(...rgb(look[key])); const t: RGB = [...o]; hsv(...rgb(base[key])); return { h: t[0], s: t[1] / o[1], v: t[2] / o[2] }; };
  const eye = sheet === 'face' ? shade('eye') : null, coat = sheet === 'cloth' || sheet === 'metal' || sheet === 'hair' ? shade('cloth') : null;
  const hair = sheet === 'hair' && look.hair !== base.hair ? rgb(look.hair) : null, gloss = hair ? 0.22 + 0.5 * Math.min(1, lum(...hair) * 1.7) : 0, [lo, hi] = SHEEN[w], [i0, i1] = IRIS[w], [c0, c1] = COAT[w], vg = w === 'vanguard';
  if (!(skin && sheet !== 'hair' && sheet !== 'metal') && !eye && !coat && !hair) return;
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i], g = px[i + 1], b = px[i + 2]; hsv(r, g, b); const h = o[0], s = o[1], v = o[2]; let k: number;
    const swap = (t: { h: number; s: number; v: number }, k: number) => { back(t.h, Math.min(1, s * t.s), Math.min(1, v * t.v), out); r += (out[0] - r) * k; g += (out[1] - g) * k; b += (out[2] - b) * k; };
    if (sheet === 'hair') {
      const red = vg ? band(h, 334, 366, 14) * ss(0.12, 0.3, s) : 0;
      if (coat && red > 0) swap(coat, red);
      if (hair && red < 1) {
        // Shadow, body colour and gloss, laid along the light and dark that is already painted.
        const t = Math.max(0, Math.min(1, (lum(px[i], px[i + 1], px[i + 2]) - lo) / (hi - lo))), dark = 0.62 + 0.38 * ss(0, 0.32, t), shine = gloss * ss(0.42, 1, t), q = 1 - red;
        r += (hair[0] * dark + (255 - hair[0] * dark) * shine - r) * q; g += (hair[1] * dark + (250 - hair[1] * dark) * shine - g) * q; b += (hair[2] * dark + (246 - hair[2] * dark) * shine - b) * q;
      }
    } else {
      if (eye && (k = band(h, i0, i1, 12) * ss(0.12, 0.28, s) * ss(0.2, 0.34, v)) > 0) swap(eye, k);
      if (coat && sheet !== 'face' && sheet !== 'skin' && (k = band(h, c0, c1, vg ? 10 : 7) * (vg ? ss(0.4, 0.55, s) : ss(0.3, 0.42, s))) > 0) swap(coat, k);
      if (skin && sheet !== 'metal') {
        k = sheet === 'skin' ? 1 : band(h, 6, 32, 9) * (sheet === 'face' ? ss(0.03, 0.11, s) * ss(0.3, 0.6, v) : ss(0.09, 0.15, s) * (1 - ss(0.4, 0.5, s)) * ss(0.68, 0.8, v));
        if (k > 0) { r *= 1 + (skin[0] - 1) * k; g *= 1 + (skin[1] - 1) * k; b *= 1 + (skin[2] - 1) * k; }
      }
    }
    px[i] = r; px[i + 1] = g; px[i + 2] = b;
  }
}
