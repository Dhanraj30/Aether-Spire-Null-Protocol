import { rng, shade, tint } from './people-geo';
import { CELL, diamond, disc, flip, starShape, turn, type Kit, type Keys, type P2 } from './sword-kit';

/** Thirteen blades, each drawn twice: a broad sword for Kael and a slender duelling sword for Lyra. All designs are our own. */
export interface Cast {
  /** 0 as found, 1 polished and engraved, 2 a richer hilt, 3 awake. */
  lv: number; slim: boolean;
  /** Blade width and guard size relative to Kael's. */
  w: number; g: number; tip: number;
}
type C2 = CanvasRenderingContext2D;
interface Design {
  steel: string; edge: string; metal: string; trim: string; dark: string; glow: string; core: string; grip: [string, string]; sheath: [string, string];
  /** Tip of the blade for Kael and Lyra, metres from the hand. */
  tip: [number, number];
  form(k: Kit, c: Cast): void;
  /** d: colours, e: light. The strip runs from guard to tip, cutting edge on top. */
  art(d: C2, e: C2, c: Cast): void;
  emblem?(d: C2, e: C2, c: Cast): void;
  cover?(d: C2, e: C2, c: Cast): void;
}
/** The strip is squeezed along the blade: this much along looks as long as 1 across. */
const AX = 0.42;
const W = CELL.blade.w, H = CELL.blade.h, MID = H / 2, GZ = 0.1;
const wide = (c: Cast, k: Keys): Keys => k.map(([t, v]) => [t, v * c.w]);
const grow = (c: Cast, s: P2[]): P2[] => s.map(([x, z]) => [x * c.g, GZ + (z - GZ) * c.g]);
const line = (c: C2, col: string, w: number, pts: P2[], a = 1) => { c.globalAlpha = a; c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.globalAlpha = 1; };
const both = (d: C2, e: C2, col: string, w: number, pts: P2[]) => { line(d, col, w + 1.5, pts, 0.8); line(e, col, w * 3.2, pts, 0.22); line(e, col, w, pts); line(e, '#ffffff', w * 0.4, pts, 0.55); };
const dot = (c: C2, col: string, x: number, y: number, r: number, a = 1) => { c.globalAlpha = a; c.fillStyle = col; c.beginPath(); c.ellipse(x, y, r * AX, r, 0, 0, 7); c.fill(); c.globalAlpha = 1; };
const lamp = (d: C2, e: C2, col: string, x: number, y: number, r: number) => { dot(d, tint(col, '#ffffff', 0.4), x, y, r); e.save(); e.translate(x, y); e.scale(AX, 1); const q = r * 2.4, g = e.createRadialGradient(0, 0, 0, 0, 0, q); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, col); g.addColorStop(1, 'rgba(0,0,0,0)'); e.fillStyle = g; e.fillRect(-q, -q, q * 2, q * 2); e.restore(); };
const curve = (f: (t: number) => P2, n = 24): P2[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
/** Signs of an alphabet nobody reads any more: strokes on a small grid. */
function runes(d: C2, e: C2, col: string, x0: number, x1: number, y: number, h: number, seed: number) {
  const r = rng(seed), g = h * 0.5, w = h * AX, put = (p: P2[]) => { line(d, col, 2.6, p, 0.8); line(e, col, 5, p, 0.3); line(e, col, 2, p, 0.85); };
  for (let x = x0; x < x1; x += w * 1.9) { const q = () => [x + (Math.floor(r() * 2) + 1) * w * 0.55, y + (Math.floor(r() * 3) - 1) * g] as P2, s = r() > 0.5 ? 1 : -1; put([[x, y - g], [x, y + g]]); put([[x, y + s * g], q(), [x, y]]); if (r() > 0.5) put([[x, y], q()]); }
}
/** A window of crystal down the middle: long slanting facets that taper out towards the tip. */
const channel = (d: C2, e: C2, a: string, b: string, x0: number, x1: number, h: number) => {
  for (const [c, k] of [[d, 1], [e, 0.72]] as const) {
    c.save(); c.globalAlpha = k; c.beginPath(); c.moveTo(x0 - 8, MID); c.lineTo(x0, MID - h); c.lineTo(x1 - 60, MID - h * 0.92); c.lineTo(x1, MID); c.lineTo(x1 - 60, MID + h * 0.92); c.lineTo(x0, MID + h); c.clip();
    const g = c.createLinearGradient(0, MID - h, 0, MID + h); g.addColorStop(0, a); g.addColorStop(0.45, tint(a, b, 0.75)); g.addColorStop(0.55, b); g.addColorStop(1, tint(a, '#0a3a78', 0.25)); c.fillStyle = g; c.fillRect(x0 - 8, MID - h, x1, h * 2);
    const r = rng(3); for (let x = x0; x < x1; x += 14 + r() * 16) { c.globalAlpha = k * 0.3; c.fillStyle = r() > 0.5 ? '#ffffff' : a; const l = 8 + r() * 26; c.beginPath(); c.moveTo(x, MID - h); c.lineTo(x + l, MID + (r() - 0.5) * h); c.lineTo(x + l * 0.7, MID + h); c.lineTo(x - 5, MID); c.fill(); } c.restore();
  }
};
/** The slender sword's hand guard, from the cross to the pommel. */
const bow = (k: Kit, c: Cast, r = 0.0032) => { if (c.slim) k.sweep([[0.03, 0.082, r * 1.3], [0.05, 0.05, r], [0.048, -0.02, r], [0.03, -0.07, r], [0.006, -0.098, r * 0.9]], 'metal', { n: 10, sides: 5 }); };
const hilt = (k: Kit, r = 0.0135) => { k.lathe([[-0.086, r * 0.86], [-0.04, r * 1.04], [0.02, r * 0.94], [0.076, r * 0.98]], 'grip', { n: 6 }); };
const collars = (k: Kit, r = 0.018) => { k.lathe([[-0.094, 0.01], [-0.09, r], [-0.081, r], [-0.077, 0.012]], 'metal'); k.lathe([[0.066, 0.012], [0.07, r], [0.08, r], [0.085, 0.013]], 'metal'); };

export const DESIGNS: Record<string, Design> = {
  // The first sword: silver feathers and a window of sky down the middle.
  wayfarer: {
    steel: '#a3afc4', edge: '#eef4ff', metal: '#a9b4c8', trim: '#c79a48', dark: '#3b4152', glow: '#2fc4ea', core: '#a8f4ff', grip: ['#262730', '#aab3c2'], sheath: ['#6f4632', '#c0ccdb'], tip: [1.02, 0.975],
    form(k, c) {
      const up = c.lv > 2 ? 0.006 : 0; k.blade({ z0: 0.1, z1: c.tip, th: 0.0112, fuller: 0.18, front: wide(c, [[0, 0.028], [0.035, 0.044], [0.075, 0.036], [0.42, 0.036 + up], [0.7, 0.042 + up], [0.8, 0.043 + up], [0.9, 0.03], [1, 0]]) });
      hilt(k); collars(k); bow(k, c); const n = c.lv > 1 ? 5 : 4;
      k.slab(grow(c, [[0, 0.146], [0.022, 0.118], [0.05, 0.124], [0.04, 0.097], [0.018, 0.076], [0, 0.066], [-0.018, 0.076], [-0.04, 0.097], [-0.05, 0.124], [-0.022, 0.118]]), 0.0165, 'trim');
      k.slab(turn(diamond(0.0125, 0.0165), 0, 0, 0.106), 0.004, 'gem', { y: 0.0165 });
      for (const e of [1, -1]) for (let i = 0; i < n; i++) {
        const L = 0.128 + (c.lv > 1 ? 0.016 : 0) - i * 0.021, h = 0.0125 - i * 0.0008, f: P2[] = [[0, -h * 0.55], [L * 0.45, -h], [L, h * 1.9], [L * 0.62, h * 1.25], [0, h * 0.6]];
        k.slab(grow(c, flip(turn(f, (38 - i * 15) * 0.01745, 0.028 + i * 0.003, 0.114 - i * 0.009), e)), 0.0055 + (4 - i) * 0.0011, c.lv > 1 && i % 2 ? 'trim' : 'metal');
      }
      if (c.lv > 2) for (const e of [1, -1]) for (const i of [0, 1]) k.slab(flip(turn([[0, -0.006], [0.03, -0.007], [0.075 - i * 0.015, 0.006], [0.03, 0.007]], 1.12, (0.034 - i * 0.002) * c.w, 0.17 + i * 0.05).map(([x, z]) => [x * (c.slim ? 0.8 : 1), z] as P2), e), 0.004, 'glow');
      k.slab(turn(diamond(0.021, 0.029), 0, 0, -0.113), 0.0115, c.lv > 1 ? 'trim' : 'metal'); k.slab(turn(diamond(0.01, 0.015), 0, 0, -0.113), 0.003, 'glow', { y: 0.0105 });
    },
    art(d, e, c) {
      channel(d, e, this.glow, this.core, 26, c.lv > 2 ? 440 : 372, 15); for (const s of [1, -1]) line(d, this.trim, 2.5, [[10, MID + s * 34], [34, MID + s * 20], [70, MID + s * 26], [96, MID + s * 17]]);
      if (c.lv > 2) for (const s of [1, -1]) runes(d, e, this.glow, 110, 380, MID + s * 31, 19, 5 + s);
    },
  },
  // Broken and made again: black iron, one hungry edge, fire still in the cracks.
  cinderbrand: {
    steel: '#4a4249', edge: '#ffb37a', metal: '#5b4a4c', trim: '#c9773a', dark: '#1f191d', glow: '#ff4a26', core: '#ffc46a', grip: ['#5e2323', '#c9773a'], sheath: ['#33272b', '#d9713a'], tip: [0.985, 0.955],
    form(k, c) {
      const z = c.tip; k.blade({ z0: 0.1, z1: z, th: 0.0125, n: 14, front: wide(c, [[0, 0.03], [0.2, 0.033], [0.212, 0.045], [0.45, 0.041], [0.462, 0.054], [0.72, 0.05], [0.9, 0.034], [1, 0.006]]), back: wide(c, [[0, 0.028], [0.3, 0.024], [0.78, 0.024], [0.8, 0.018], [1, -0.006]]) });
      hilt(k, 0.014); collars(k, 0.0185); bow(k, c, 0.0038);
      k.slab(grow(c, [[0.032, 0.138], [0.042, 0.1], [0.022, 0.074], [-0.022, 0.074], [-0.042, 0.1], [-0.032, 0.138], [0, 0.146]]), 0.0165, 'metal');
      for (const e of [1, -1]) {
        k.sweep(grow(c, [[0.034 * e, 0.096], [0.085 * e, 0.09], [0.112 * e, 0.125], [0.1 * e, 0.17]]).map(([x, q], i) => [x, q, [0.0115, 0.0105, 0.0075, 0.0006][i]]), 'metal', { flat: 0.8 });
        if (c.lv > 1) k.sweep(grow(c, [[0.032 * e, 0.09], [0.07 * e, 0.07], [0.082 * e, 0.035]]).map(([x, q], i) => [x, q, [0.009, 0.007, 0.0005][i]]), 'trim', { flat: 0.8 });
        k.slab(grow(c, flip([[0.008, 0.112], [0.028, 0.121], [0.03, 0.097], [0.01, 0.092]], e)), 0.003, 'glow', { y: 0.0162 });
      }
      for (let i = 0; i < 3; i++) { const a = i * 2.094; k.sweep([[Math.cos(a) * 0.012, -0.09, 0.005, Math.sin(a) * 0.012], [Math.cos(a) * 0.0185, -0.108, 0.0045, Math.sin(a) * 0.0185], [Math.cos(a) * 0.006, -0.132, 0.0008, Math.sin(a) * 0.006]], c.lv > 1 ? 'trim' : 'metal', { n: 5, sides: 5 }); }
      k.lathe([[-0.125, 0.001], [-0.11, 0.0125], [-0.094, 0.004]], 'gem', { sides: 6, n: 4 });
      if (c.lv > 2) for (let i = 0; i < 4; i++) { const q = 0.3 + i * 0.12, x = -0.021 * c.w; k.slab([[x, q], [x - 0.024 * c.w, q + 0.07], [x, q + 0.05]], 0.004, 'glow'); }
    },
    art(d, e, c) {
      const r = rng(9), g = d.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,120,50,.55)'); g.addColorStop(0.22, 'rgba(120,40,30,.2)'); g.addColorStop(1, 'rgba(0,0,0,.25)'); d.fillStyle = g; d.fillRect(0, 0, W, H);
      let y = MID; const spine: P2[] = []; for (let x = 6; x < 470; x += 17) { y += (MID - y) * 0.25 + (r() - 0.5) * 26; spine.push([x, y]); } both(d, e, this.glow, 3.2, spine);
      for (let i = 2; i < spine.length - 2; i += c.lv > 0 ? 2 : 3) { const s = r() > 0.5 ? 1 : -1, [x, q] = spine[i]; both(d, e, this.glow, 2, [[x, q], [x + 9 + r() * 9, q + s * 15], [x + 24 + r() * 14, q + s * (24 + r() * 12)]]); }
      if (c.lv > 2) { const h = e.createLinearGradient(0, 0, 0, 30); h.addColorStop(0, '#ff7a34'); h.addColorStop(1, 'rgba(255,60,20,0)'); e.fillStyle = h; e.fillRect(0, 0, W, 30); }
    },
  },
  // The smith's own honest sword: folded steel, brass, and at last a name.
  unsigned: {
    steel: '#a4adb9', edge: '#fff6e2', metal: '#8c8478', trim: '#d2a04a', dark: '#40362e', glow: '#ffc766', core: '#fff0c0', grip: ['#7a4a2c', '#e0c28a'], sheath: ['#4c3a2c', '#d2a04a'], tip: [1.0, 0.965],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.011, fuller: 0.32, n: 14, script: true, front: wide(c, [[0, 0.043], [0.55, 0.036], [0.86, 0.026], [1, 0]]) }); hilt(k, 0.014); collars(k); bow(k, c, 0.0036);
      k.slab(grow(c, [[0.05, 0.114], [0.05, 0.088], [0, 0.076], [-0.05, 0.088], [-0.05, 0.114], [0, 0.144]]), 0.0165, 'metal');
      for (const e of [1, -1]) {
        k.sweep(grow(c, [[0.04 * e, 0.1], [0.075 * e, 0.1], [0.108 * e, 0.103]]).map(([x, q]) => [x, q, 0.0085]), 'metal', { n: 3 });
        // Hammer heads for the arms of the cross.
        k.slab(grow(c, flip([[0.102, 0.128], [0.124, 0.13], [0.128, 0.104], [0.124, 0.078], [0.102, 0.08]], e)), 0.012, c.lv > 1 ? 'trim' : 'metal'); if (c.lv > 1) k.slab(grow(c, flip([[0.07, 0.115], [0.082, 0.115], [0.082, 0.087], [0.07, 0.087]], e)), 0.0125, 'trim');
      }
      k.slab(turn(disc(0.0135, 8), 0, 0, 0.106), 0.0035, 'gem', { y: 0.0165 });
      k.slab(turn(disc(0.027, 14), 0, 0, -0.116), 0.0105, c.lv > 1 ? 'trim' : 'metal', { cap: 'emblem', face: true, inset: 0.8 }); if (c.lv > 2) { for (const e of [1, -1]) k.slab(flip([[0.036 * c.w, 0.2], [0.068 * c.w, 0.228], [0.072 * c.w, 0.25], [0.036 * c.w, 0.236]], e), 0.0065, 'trim'); k.ring(0, -0.116, 0.0315, 0.003, 'glow'); k.ring(0, 0.106, 0.021, 0.0028, 'glow'); }
    },
    art(d, e, c) {
      for (let i = 0; i < 13; i++) { const y = 10 + i * 7.5; line(d, i % 2 ? '#ffffff' : '#4f5868', 1.6, curve((t) => [t * W, y + Math.sin(t * 26 + i * 0.5) * 4 + Math.sin(t * 61 + i) * 2]), 0.26); }
      for (const g of c.lv > 2 ? [d, e] : [d]) { g.save(); g.translate(26, MID + 13); g.scale(0.62, 1); g.fillStyle = c.lv > 0 || g === e ? '#ffcf70' : '#8a6426'; g.font = 'italic 600 50px "Snell Roundhand","Segoe Script","Brush Script MT",cursive'; g.fillText('Hollis', 0, 0); g.restore(); }
      line(d, '#8a6426', 2, [[28, MID + 22], [104, MID + 17]]); if (c.lv > 0) for (const s of [1, -1]) line(d, this.trim, 2, curve((t) => [130 + t * 290, MID + s * (24 + Math.sin(t * 40) * 5)], 60)); if (c.lv > 2) runes(d, e, this.glow, 135, 420, MID, 24, 12);
    },
    emblem(d) { d.fillStyle = '#5d5144'; d.fillRect(0, 0, 64, 64); d.fillStyle = '#e4b45c'; d.beginPath(); for (const [x, y] of [[14, 24], [50, 24], [44, 33], [37, 36], [37, 43], [46, 49], [18, 49], [27, 43], [27, 36], [20, 33]]) d.lineTo(x, y); d.fill(); },
  },
  // Lake glass: edges like ripples, a drowned blade asleep inside.
  tidewake: {
    steel: '#5fb9b4', edge: '#dcfff6', metal: '#5e8f98', trim: '#d9cfae', dark: '#123c46', glow: '#36d8c4', core: '#b8fff0', grip: ['#1f4a55', '#a8d8cf'], sheath: ['#1d5560', '#d9e6d2'], tip: [1.01, 0.975],
    form(k, c) {
      const wave = (ph: number): Keys => curve((t) => [t, ((t < 0.86 ? 0.036 + 0.006 * t : 0.041 * Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2))) + Math.sin(t * 19 + ph) * 0.0062 * Math.min(1, t * 8) * Math.max(0, 1 - t * 0.9)) * c.w], 22);
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0108, n: 22, front: wave(0), back: wave(Math.PI) }); hilt(k); collars(k); bow(k, c);
      k.slab(grow(c, [[0.03, 0.136], [0.042, 0.108], [0.02, 0.078], [-0.02, 0.078], [-0.042, 0.108], [-0.03, 0.136], [0, 0.147]]), 0.016, 'metal');
      const curl = (e: number, s: number, x: number, z: number, cell: 'metal' | 'trim') => k.sweep(grow(c, [[0.03, 0.1], [0.075, 0.09], [0.106, 0.112], [0.1, 0.146], [0.078, 0.146], [0.077, 0.13]].map(([a, b]) => [e * (x + a * s), z + b * s] as P2)).map(([a, b], i) => [a, b, [0.0115, 0.0115, 0.0095, 0.0065, 0.0045, 0.002][i] * s]), cell, { flat: 0.75, n: 13 });
      for (const e of [1, -1]) { curl(e, 1, 0, 0, 'metal'); if (c.lv > 1) curl(e, 0.62, 0.012, 0.018, 'trim'); }
      k.lathe([[-0.142, 0.001], [-0.128, 0.0175], [-0.112, 0.021], [-0.094, 0.009]], 'gem', { n: 6 }); for (let i = 0; i < (c.lv > 1 ? 5 : 3); i++) { const a = (i / (c.lv > 1 ? 5 : 3)) * Math.PI * 2; k.sweep([[Math.cos(a) * 0.011, -0.092, 0.004, Math.sin(a) * 0.011], [Math.cos(a) * 0.022, -0.112, 0.0035, Math.sin(a) * 0.022], [Math.cos(a) * 0.017, -0.129, 0.0006, Math.sin(a) * 0.017]], 'trim', { n: 4, sides: 4 }); }
      if (c.lv > 2) for (const e of [1, -1]) k.slab(flip([[0.034 * c.w, 0.165], [0.066 * c.w, 0.235], [0.034 * c.w, 0.255]], e), 0.004, 'glow');
    },
    art(d, e, c) {
      d.fillStyle = 'rgba(8,50,62,.75)'; d.beginPath(); d.moveTo(0, MID - 13); d.lineTo(400, MID - 9); d.lineTo(452, MID); d.lineTo(400, MID + 9); d.lineTo(0, MID + 13); d.fill(); line(e, this.glow, 9, [[0, MID], [430, MID]], 0.35);
      for (let i = 0; i < 3 + c.lv; i++) both(d, e, i % 2 ? this.core : this.glow, 1.7, curve((t) => [t * 470, MID + Math.sin(t * 19 + i * 1.3) * (14 + i * 4) * (1 - t * 0.6)], 40));
      const r = rng(4); for (let i = 0; i < 16 + c.lv * 6; i++) lamp(d, e, this.core, 20 + r() * 440, MID + (r() - 0.5) * 60, 1.5 + r() * 2.5); if (c.lv > 2) for (const s of [1, -1]) runes(d, e, this.glow, 60, 330, MID + s * 33, 17, 21 + s);
    },
    cover(d) { for (let i = 0; i < 5; i++) line(d, '#8fd6cc', 2, curve((t) => [t * W, 10 + i * 12 + Math.sin(t * 30 + i) * 5], 60), 0.6); },
  },
  // A splinter of the Giant: clear ice over a slow blue pulse, held in harbour iron.
  rimeheart: {
    steel: '#a9d4ec', edge: '#ffffff', metal: '#55677c', trim: '#c9d8e4', dark: '#1c3350', glow: '#58c4ff', core: '#e6f8ff', grip: ['#2b3a52', '#b8d2e6'], sheath: ['#2c4460', '#c9e2f2'], tip: [1.02, 0.97],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0135, n: 11, front: wide(c, [[0, 0.034], [0.1, 0.05], [0.3, 0.042], [0.34, 0.051], [0.62, 0.044], [0.66, 0.05], [0.88, 0.03], [1, 0]]), back: wide(c, [[0, 0.034], [0.18, 0.045], [0.22, 0.037], [0.5, 0.05], [0.54, 0.041], [0.84, 0.036], [1, 0]]) }); hilt(k, 0.0142); collars(k, 0.018); bow(k, c, 0.0036);
      k.slab(grow(c, [[0.044, 0.132], [0.05, 0.1], [0.026, 0.076], [-0.026, 0.076], [-0.05, 0.1], [-0.044, 0.132], [0, 0.15]]), 0.0165, 'metal'); k.slab(turn(diamond(0.02, 0.032), 0, 0, 0.112), 0.0185, 'gem');
      for (const e of [1, -1]) for (let j = 0; j < 2 + Math.min(2, c.lv); j++) k.slab(grow(c, flip(turn([[0, 0.062 - j * 0.009], [0.0105, 0.01], [0.007, -0.02], [-0.007, -0.02], [-0.0105, 0.01]], -1.25 + j * 0.42, 0.062 + j * 0.006, 0.1 + j * 0.018), e)), 0.01 - j * 0.0014, j % 2 ? 'gem' : 'glow');
      k.lathe([[-0.148, 0.0008], [-0.13, 0.0165], [-0.112, 0.0195], [-0.094, 0.008]], 'gem', { sides: 6, n: 4 }); if (c.lv > 2) k.ring(0, 0.112, 0.04 * c.g, 0.0024, 'glow', { n: 6, sides: 4 });
    },
    art(d, e, c) {
      const r = rng(41); for (let i = 0; i < 26; i++) { const x = r() * W, l = 30 + r() * 70; d.fillStyle = `rgba(255,255,255,${0.06 + r() * 0.16})`; d.beginPath(); d.moveTo(x, 0); d.lineTo(x + l, MID + (r() - 0.5) * 30); d.lineTo(x + l * 0.4, H); d.lineTo(x - l * 0.4, MID); d.fill(); }
      let y = MID; const vein: P2[] = []; for (let x = 0; x < 480; x += 26) { y += (MID - y) * 0.3 + (r() - 0.5) * 18; vein.push([x, y]); } both(d, e, this.glow, 4, vein); for (let i = 1; i < vein.length - 1; i++) { const s = i % 2 ? 1 : -1, [x, q] = vein[i]; both(d, e, this.core, 1.4, [[x, q], [x + 18, q + s * 20], [x + 30, q + s * 36]]); } if (c.lv > 2) for (const s of [1, -1]) runes(d, e, this.glow, 60, 400, MID + s * 36, 14, 41 + s);
    },
  },
  // Whale bone, rope, and one long tooth of steel.
  driftfang: {
    steel: '#9fb6c6', edge: '#f6fcff', metal: '#d9ceb4', trim: '#8a6a48', dark: '#2c3a46', glow: '#8fe0ff', core: '#f0fbff', grip: ['#6a4c34', '#d8c49a'], sheath: ['#5a4836', '#e0d4b8'], tip: [0.99, 0.96],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0115, n: 18, bend: [[0, 0], [0.45, -0.014 * c.w], [0.8, 0.006 * c.w], [1, 0.05 * c.w]], front: wide(c, [[0, 0.03], [0.3, 0.036], [0.65, 0.044], [0.85, 0.032], [1, 0]]), back: wide(c, [[0, 0.026], [0.5, 0.024], [0.85, 0.016], [1, 0]]) }); hilt(k, 0.0142); collars(k, 0.0175); bow(k, c, 0.0036);
      const rod = (p: [number, number, number][], cell: 'metal' | 'trim', n?: number) => k.sweep(grow(c, p.map(([x, z]) => [x, z] as P2)).map(([x, z], i) => [x, z, p[i][2]]), cell, { n, sides: 7 });
      for (const e of [1, -1]) { rod([[0.01 * e, 0.1, 0.0125], [0.06 * e, 0.096, 0.0115], [0.104 * e, 0.118, 0.0085], [0.124 * e, 0.168, 0.0008]], 'metal', 10); if (c.lv > 1) rod([[0.03 * e, 0.09, 0.008], [0.066 * e, 0.066, 0.006], [0.074 * e, 0.03, 0.0006]], 'metal', 6); for (let j = 0; j < 3; j++) k.ring(0.034 * e * c.g, 0.1, 0.0135 - j * 0.0006, 0.0026, 'trim', { n: 10, sides: 4 }); }
      for (let i = 0; i < 2 + c.lv; i++) k.slab(flip([[0.026 * c.w, 0.19 + i * 0.1], [0.046 * c.w, 0.2 + i * 0.1], [0.03 * c.w, 0.23 + i * 0.1]], -1), 0.005, 'metal');
      k.slab(turn(diamond(0.011, 0.02), 0, 0, 0.11), 0.016, 'gem'); k.lathe([[-0.142, 0.001], [-0.128, 0.013], [-0.112, 0.018], [-0.094, 0.009]], 'metal', { n: 6 }); k.lathe([[-0.108, 0.019], [-0.102, 0.019]], 'trim');
    },
    art(d, e, c) {
      for (let i = 0; i < 9; i++) line(d, i % 2 ? '#ffffff' : '#5b7286', 1.5, curve((t) => [t * W, 12 + i * 11 + Math.sin(t * 9 + i * 0.35) * 7], 60), 0.28); const r = rng(12); for (let i = 0; i < 5 + c.lv; i++) { const x = 40 + i * 52; both(d, e, this.glow, 2, curve((t) => [x + t * 34, MID + Math.sin(t * Math.PI) * -14 + 4], 12)); dot(e, this.core, x + 34, MID + 4, 2.4, 0.9); } for (let i = 0; i < 14; i++) line(d, '#40505e', 1.2, [[r() * W, r() * H], [r() * W, r() * H]], 0.12); if (c.lv > 2) runes(d, e, this.glow, 50, 400, MID + 32, 15, 9);
    },
  },
  // Two tines around nothing at all.
  nulledge: {
    steel: '#4b4660', edge: '#d8c4ff', metal: '#3f3a55', trim: '#8f86b8', dark: '#120e1e', glow: '#8a4dff', core: '#dcc6ff', grip: ['#1b1828', '#8a4dff'], sheath: ['#211c33', '#8f6cff'], tip: [1.045, 0.99],
    form(k, c) {
      const w = c.w; k.blade({ z0: 0.1, z1: c.tip, th: 0.0095, n: 12, bend: [[0, 0.026 * w], [0.9, 0.027 * w], [1, 0.012 * w]], front: wide(c, [[0, 0.016], [0.06, 0.021], [0.8, 0.017], [1, 0]]), back: wide(c, [[0, 0.014], [0.8, 0.012], [1, 0]]) });
      k.blade({ z0: 0.1, z1: 0.1 + (c.tip - 0.1) * (c.lv > 2 ? 0.86 : 0.74), th: 0.0095, n: 10, bend: [[0, -0.026 * w], [0.85, -0.027 * w], [1, -0.014 * w]], front: wide(c, [[0, 0.014], [0.8, 0.012], [1, 0]]), back: wide(c, [[0, 0.016], [0.06, 0.021], [0.75, 0.017], [1, 0]]) });
      // Splinters that hang in the gap, held by nothing.
      for (let i = 0; i < 5 + c.lv; i++) k.slab(turn(diamond(0.0068 * w ** 0.5, 0.03 - i * 0.0016), 0, 0, 0.2 + i * 0.082), 0.004, 'glow');
      hilt(k, 0.013); collars(k, 0.0165); bow(k, c, 0.003); k.slab(grow(c, [[0.05, 0.126], [0.03, 0.082], [-0.03, 0.082], [-0.05, 0.126], [0, 0.142]]), 0.014, 'metal'); k.slab(turn(diamond(0.011, 0.02), 0, 0, 0.108), 0.004, 'gem', { y: 0.014 });
      const arc = c.lv > 1 ? 2.5 : 1.9; for (const e of [1, -1]) { k.ring(0, 0.1, 0.082 * c.g, 0.0058, 'metal', { from: e * 0.62, to: e * arc, n: 9, flat: 1.4 }); k.slab(grow(c, flip(turn([[0, 0.024], [0.009, 0], [0, -0.04], [-0.009, 0]], 0.62, 0.099, 0.146), e)), 0.006, 'trim'); if (c.lv > 1) k.slab(grow(c, flip(turn(diamond(0.007, 0.022), 1.571, 0.112, 0.1), e)), 0.005, 'glow'); }
      k.slab(turn(diamond(0.014, 0.022), 0, 0, -0.121), 0.012, 'metal'); k.slab(turn(diamond(0.007, 0.012), 0, 0, -0.121), 0.003, 'glow', { y: 0.0115 }); if (c.lv > 2) k.ring(0, 0.1, 0.066 * c.g, 0.0022, 'glow', { from: 0.75, to: 5.53, sides: 4 });
    },
    art(d, e, c) {
      const r = rng(31); for (const y of [4, H - 4]) both(d, e, this.glow, 2.6, [[0, y], [W, y]]); for (let i = 0; i < 9 + c.lv * 3; i++) { const x = r() * 440, s = r() > 0.5 ? 1 : -1; line(d, '#8f86b8', 1.5, [[x, MID + s * 10], [x + 26, MID + s * 10], [x + 36, MID + s * 24], [x + 60, MID + s * 24]], 0.7); }
      if (c.lv > 2) runes(d, e, this.glow, 40, 440, MID, 34, 77);
    },
  },
  // Antler, bark, and a crystal that is still growing.
  hartsong: {
    steel: '#8fd8bb', edge: '#f0fff6', metal: '#a98a62', trim: '#e6d6ae', dark: '#3b3023', glow: '#6fe8b4', core: '#e2fff0', grip: ['#5a4530', '#8fae6a'], sheath: ['#4d4a2e', '#b6d48a'], tip: [0.99, 0.96],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0125, n: 9, front: wide(c, [[0, 0.03], [0.14, 0.039], [0.45, 0.047], [0.7, 0.043], [0.86, 0.027], [1, 0]]), back: wide(c, [[0, 0.03], [0.2, 0.035], [0.5, 0.044], [0.76, 0.038], [0.9, 0.018], [1, 0]]) });
      // New growth at the root of the blade, more with every spring.
      const buds: [number, number, number, number][] = [[1, 0.026, 0.155, 0.42], [-1, 0.026, 0.165, 0.38], [1, 0.034, 0.215, 0.3], [-1, 0.034, 0.235, 0.32], [1, 0.04, 0.3, 0.25]];
      buds.slice(0, 2 + c.lv).forEach(([e, x, z, a], i) => k.slab(flip(turn([[0, 0.05 - i * 0.003], [0.0085, 0.028], [0.007, -0.012], [-0.007, -0.012], [-0.0085, 0.028]], -a, x * c.w, z), e), 0.0085, 'glow'));
      hilt(k, 0.0145); collars(k, 0.0175); bow(k, c, 0.0036); k.slab(grow(c, [[0.036, 0.13], [0.04, 0.1], [0.018, 0.076], [-0.018, 0.076], [-0.04, 0.1], [-0.036, 0.13], [0, 0.145]]), 0.016, 'metal'); k.slab(turn([[0, 0.018], [0.01, 0.006], [0.007, -0.014], [-0.007, -0.014], [-0.01, 0.006]], 0, 0, 0.108), 0.004, 'gem', { y: 0.016 });
      for (const e of [1, -1]) {
        const rod = (p: [number, number, number][], n?: number) => k.sweep(grow(c, p.map(([x, z]) => [x * e, z] as P2)).map(([x, z], i) => [x, z, p[i][2]]), 'trim', { n, sides: 6 });
        rod([[0.03, 0.1, 0.0105], [0.072, 0.092, 0.0088], [0.112, 0.118, 0.0065], [0.13, 0.172, 0.0008]], 9); rod([[0.08, 0.095, 0.006], [0.084, 0.13, 0.0045], [0.077, 0.158, 0.0006]], 5);
        if (c.lv > 1) { rod([[0.114, 0.124, 0.005], [0.142, 0.13, 0.0036], [0.158, 0.152, 0.0005]], 5); rod([[0.06, 0.092, 0.006], [0.082, 0.068, 0.0042], [0.09, 0.04, 0.0005]], 5); }
      }
      k.lathe([[-0.14, 0.001], [-0.126, 0.0145], [-0.108, 0.0165]], 'gem', { n: 4 }); k.lathe([[-0.112, 0.0195], [-0.1, 0.018], [-0.09, 0.008]], 'metal', { n: 3 });
    },
    art(d, e, c) {
      const vein = (x: number, y: number, a: number, l: number, n: number) => { const q: P2 = [x + Math.cos(a) * l, y + Math.sin(a) * l]; both(d, e, this.glow, 1.2 + n * 0.5, [[x, y], q]); if (n) { vein(...q, a * 0.5, l * 0.8, n - 1); if (n > 1) vein(...q, a - Math.sign(a) * 0.9, l * 0.6, n - 2); } };
      line(d, '#5b7a55', 7, [[0, MID], [330, MID]], 0.6); both(d, e, this.glow, 2.6, [[0, MID], [470, MID]]); for (let i = 0; i < 6 + c.lv; i++) for (const s of [1, -1]) vein(20 + i * 44 + (s > 0 ? 18 : 0), MID, s * 0.7, 20, 2);
      for (let i = 0; i < 9; i++) { d.fillStyle = `rgba(255,255,255,${i % 2 ? 0.16 : 0.05})`; d.beginPath(); d.moveTo(i * 58, 0); d.lineTo(i * 58 + 70, 0); d.lineTo(i * 58 + 24, H); d.lineTo(i * 58 - 20, H); d.fill(); } if (c.lv > 2) for (const s of [1, -1]) runes(d, e, this.glow, 290, 410, MID + s * 24, 18, 3 + s);
    },
    cover(d) { const r = rng(6); for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * 64; line(d, '#a8c97a', 2, [[x, y], [x + 14, y - 7], [x + 26, y - 4]], 0.7); dot(d, '#c9e59a', x + 26, y - 4, 3, 0.8); } },
  },
  // A leaf of amber between two wings.
  duskwing: {
    steel: '#d9ad6a', edge: '#fff2cf', metal: '#8a6f8f', trim: '#e9c27a', dark: '#3a2a44', glow: '#ffbf4a', core: '#fff0b8', grip: ['#4b3658', '#e9c27a'], sheath: ['#4a3559', '#f0cf8c'], tip: [0.99, 0.965],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0095, n: 18, front: wide(c, [[0, 0.016], [0.1, 0.024], [0.42, 0.049], [0.62, 0.044], [0.88, 0.013], [1, 0]]), back: wide(c, [[0, 0.016], [0.1, 0.022], [0.36, 0.042], [0.6, 0.036], [0.86, 0.01], [1, 0]]) }); hilt(k, 0.0125); collars(k, 0.0155); bow(k, c, 0.003);
      const up: P2[] = [[0, -0.012], [0.04, -0.018], [0.1, 0.0], [0.128, 0.034], [0.104, 0.052], [0.06, 0.042], [0.014, 0.02]], low: P2[] = [[0, 0.01], [0.046, 0.008], [0.076, -0.018], [0.07, -0.05], [0.05, -0.04], [0.02, -0.022]], s = c.lv > 1 ? 1.14 : 1;
      for (const e of [1, -1]) { k.slab(grow(c, flip(up.map(([x, z]) => [0.014 + x * s, 0.112 + z * s]), e)), 0.0055, 'metal', { cap: 'emblem', face: true, inset: 0.9 }); k.slab(grow(c, flip(low.map(([x, z]) => [0.012 + x * s, 0.092 + z * s]), e)), 0.0048, 'trim', { cap: 'emblem', face: true, inset: 0.88 }); k.sweep([[0.006 * e, 0.128, 0.0026, 0.012], [0.02 * e, 0.165, 0.002, 0.016], [0.044 * e, 0.186, 0.0016, 0.018], [0.05 * e, 0.176, 0.003, 0.018]], 'trim', { n: 8, sides: 4 }); }
      k.lathe([[0.076, 0.011], [0.092, 0.0165], [0.116, 0.0145], [0.14, 0.008], [0.148, 0.001]], 'gem', { n: 7 });
      k.lathe([[-0.145, 0.0008], [-0.126, 0.012], [-0.106, 0.0145], [-0.092, 0.008]], c.lv > 1 ? 'gem' : 'trim', { n: 6 }); if (c.lv > 2) for (const e of [1, -1]) k.slab(grow(c, flip([[0.092, 0.166], [0.13, 0.206], [0.146, 0.18], [0.12, 0.158]], e)), 0.0035, 'glow');
    },
    art(d, e, c) {
      both(d, e, this.glow, 2.8, [[0, MID], [480, MID]]); for (let i = 0; i < 9; i++) for (const s of [1, -1]) both(d, e, this.glow, 1.2, curve((t) => [30 + i * 44 + t * 74, MID + s * t ** 0.7 * 44], 8)); for (let i = 0; i < (c.lv > 0 ? 7 : 4); i++) lamp(d, e, this.core, 120 + i * 48, MID + (i % 2 ? 24 : -24), 6);
      if (c.lv > 2) for (let i = 0; i < 3; i++) { const x = 175 + i * 80; both(d, e, this.core, 1.8, disc(16 - i * 2, 14).concat([[0, 16 - i * 2]]).map(([a, b]) => [x + a * AX, MID + b])); lamp(d, e, this.core, x, MID, 4); }
    },
    emblem(d, e, c) { d.fillStyle = '#7b5f86'; d.fillRect(0, 0, 64, 64); for (let i = 0; i < 7; i++) line(d, '#c9a7c4', 1.6, [[32, 60], [i * 10.5, 0]], 0.55); for (const [col, q] of [['#f0cf8c', 15], ['#3a2a44', 10], ['#ffdf9a', c.lv > 0 ? 6 : 4]] as const) for (const g of q < 9 ? [d, e] : [d]) { g.fillStyle = col; g.beginPath(); g.arc(34, 26, q, 0, 7); g.fill(); } },
  },
  // Pale and patient. Its chips were filled with gold by whoever stayed.
  lastlight: {
    steel: '#c3cede', edge: '#ffffff', metal: '#8f9ab2', trim: '#d8bd7a', dark: '#2b3348', glow: '#8fb8ff', core: '#f2f7ff', grip: ['#e4e2dc', '#7f90b4'], sheath: ['#dcdfe6', '#8fa6d0'], tip: [1.055, 0.99],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0105, n: 16, front: wide(c, [[0, 0.03], [0.3, 0.026], [0.62, 0.024], [0.8, 0.037], [0.88, 0.032], [1, 0]]), back: wide(c, [[0, 0.03], [0.3, 0.026], [0.62, 0.024], [0.78, 0.034], [0.86, 0.03], [1, 0]]) }); hilt(k, 0.013); collars(k, 0.0165); bow(k, c, 0.003);
      // A candle dish, seen edge on, with wax that ran.
      k.lathe([[0.08, 0.014], [0.092, 0.034 * c.g, 0.024], [0.102, 0.05 * c.g, 0.03], [0.108, 0.05 * c.g, 0.03], [0.112, 0.036 * c.g, 0.02], [0.146, 0.018, 0.0145]], 'metal', { sides: 14 });
      for (const e of [1, -1]) { k.sweep(grow(c, [[0.044 * e, 0.104], [0.086 * e, 0.112], [0.116 * e, 0.092], [0.121 * e, 0.056]]).map(([x, z], i) => [x, z, [0.008, 0.0072, 0.006, 0.0095][i]]), 'metal', { n: 9, flat: 0.8 }); k.slab(grow(c, turn([[0, 0.03], [0.0085, 0.008], [0, -0.008], [-0.0085, 0.008]], 0, 0.121 * e, 0.036).map(([x, z]) => [x, 0.072 - z] as P2)), 0.006, 'glow'); if (c.lv > 1) k.sweep(grow(c, [[0.05 * e, 0.108], [0.078 * e, 0.13], [0.1 * e, 0.168]]).map(([x, z], i) => [x, z, [0.006, 0.005, 0.0006][i]]), 'trim', { n: 6 }); }
      k.slab(turn([[0, 0.028], [0.0095, 0.008], [0.007, -0.008], [-0.007, -0.008], [-0.0095, 0.008]], 0, 0, 0.122), 0.003, 'gem', { y: 0.0155 }); k.lathe([[-0.142, 0.0008], [-0.13, 0.008], [-0.116, 0.017], [-0.104, 0.015], [-0.094, 0.009]], 'metal', { n: 5 }); if (c.lv > 1) k.ring(0, -0.116, 0.021, 0.0028, 'trim'); if (c.lv > 2) for (const e of [1, -1]) k.slab(flip([[0.02 * c.w, 0.62], [0.052 * c.w, 0.79], [0.026 * c.w, 0.75]], e), 0.004, 'glow');
    },
    art(d, e, c) {
      const g = e.createLinearGradient(150, 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, this.glow); e.globalAlpha = 0.12 + c.lv * 0.08; e.fillStyle = g; e.fillRect(0, 0, W, H); e.globalAlpha = 1; both(d, e, this.glow, 2.6, [[30, MID], [470, MID]]);
      const r = rng(17); for (let i = 0; i < 7; i++) { const x = 40 + i * 58, top = i % 2 === 0, p: P2[] = [[x, top ? 0 : H], [x + 8 + r() * 8, top ? 14 : H - 14], [x + 4 + r() * 20, top ? 30 : H - 30], [x + 24, MID]]; line(d, c.lv > 0 ? '#e8bf5e' : '#6f7a92', c.lv > 0 ? 3 : 2, p); if (c.lv > 2) line(e, '#ffcf70', 2, p, 0.7); } if (c.lv > 2) runes(d, e, this.glow, 70, 330, MID - 24, 18, 40);
    },
  },
  // A dark street with nine lit windows.
  nightlamp: {
    steel: '#39456e', edge: '#c9d6ff', metal: '#4c567c', trim: '#d8b25e', dark: '#141a30', glow: '#ffd76a', core: '#fff6cf', grip: ['#222a48', '#d8b25e'], sheath: ['#1f2747', '#ffe08a'], tip: [1.02, 0.975],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0115, n: 10, front: wide(c, [[0, 0.04], [0.7, 0.04], [0.72, 0.034], [0.86, 0.034], [0.88, 0.024], [1, 0]]) }); hilt(k); collars(k); bow(k, c);
      for (let i = 0; i < 9; i++) { const r = (0.0125 - i * 0.0006) * (c.slim ? 0.62 : 1), z = 0.19 + i * (c.tip - 0.27) / 8.2; k.slab(turn(disc(r, 6), i * 0.4, 0, z), 0.0035, 'glow', { y: 0.0098 }); }
      k.lathe([[0.076, 0.014], [0.084, 0.03], [0.09, 0.03], [0.094, 0.021]], 'trim', { sides: 6 }); k.lathe([[0.094, 0.0185], [0.13, 0.0185]], 'gem', { sides: 6 }); k.lathe([[0.128, 0.022], [0.134, 0.031], [0.138, 0.03], [0.149, 0.014]], 'trim', { sides: 6 });
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; k.lathe([[0.09, 0.0026], [0.134, 0.0026]], 'metal', { sides: 4, x: Math.cos(a) * 0.0235, y: Math.sin(a) * 0.0235 }); }
      for (const e of [1, -1]) { k.sweep(grow(c, [[0.024 * e, 0.09], [0.07 * e, 0.084], [0.108 * e, 0.106], [0.11 * e, 0.134]]).map(([x, z], i) => [x, z, [0.008, 0.007, 0.0055, 0.004][i]]), 'metal', { n: 9 }); k.slab(grow(c, flip(turn(starShape(0.0165, 0.006), 0, 0.11, 0.145), e)), 0.006, c.lv > 1 ? 'glow' : 'trim'); if (c.lv > 1) { k.sweep(grow(c, [[0.06 * e, 0.086], [0.082 * e, 0.062], [0.078 * e, 0.04]]).map(([x, z], i) => [x, z, [0.005, 0.0042, 0.003][i]]), 'trim', { n: 5 }); k.slab(grow(c, flip(turn(diamond(0.007, 0.011), 0, 0.078, 0.032), e)), 0.006, 'glow'); } }
      k.lathe([[-0.142, 0.001], [-0.134, 0.012], [-0.128, 0.014]], 'trim', { sides: 6 }); k.lathe([[-0.128, 0.011], [-0.106, 0.011]], 'gem', { sides: 6 }); k.lathe([[-0.107, 0.0145], [-0.093, 0.009]], 'trim', { sides: 6 }); if (c.lv > 2) k.slab(turn(starShape(0.045, 0.012, 4), 0, 0, 0.112), 0.003, 'glow', { y: 0.029 });
    },
    art(d, e, c) {
      const at = (i: number) => ((0.09 + (i * (c.tip - 0.27)) / 8.2) / (c.tip - 0.1)) * W, r = rng(8); for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H; dot(d, '#dfe6ff', x, y, 0.7 + r() * 1.1, 0.9); dot(e, '#aebcff', x, y, 1 + r(), 0.5); } for (let i = 0; i < 9; i++) lamp(d, e, this.glow, at(i), MID, 15);
      line(d, this.trim, 2.2, [[10, MID - 34], [360, MID - 34], [380, MID], [360, MID + 34], [10, MID + 34]]); if (c.lv > 0) both(d, e, this.glow, 1.3, Array.from({ length: 9 }, (_, i) => [at(i), MID + (i % 2 ? 19 : -19)] as P2)); if (c.lv > 2) for (const s of [1, -1]) runes(d, e, this.glow, 40, 340, MID + s * 36, 15, 60 + s);
    },
    cover(d, e) { const r = rng(12); for (let i = 0; i < 26; i++) { const x = r() * W, y = 6 + r() * 52; dot(d, '#ffe08a', x, y, 1.6); dot(e, '#ffe08a', x, y, 2, 0.7); } },
  },
  // A traveller's curved sword with every path on it.
  waymark: {
    steel: '#cfae86', edge: '#fff0d8', metal: '#a8683a', trim: '#f0d9a8', dark: '#4a2c1c', glow: '#ff8a48', core: '#ffe0b8', grip: ['#3f5a58', '#f0d9a8'], sheath: ['#35524f', '#f0b070'], tip: [1.0, 0.965],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0105, n: 20, bend: [[0, 0], [0.45, 0.012 * c.w], [1, -0.03 * c.w]], front: wide(c, [[0, 0.03], [0.5, 0.034], [0.8, 0.038], [0.93, 0.024], [1, 0]]), back: wide(c, [[0, 0.028], [0.68, 0.026], [0.7, 0.032], [0.9, 0.02], [1, 0]]) }); hilt(k, 0.0138); collars(k); bow(k, c, 0.0034);
      const R = 0.043 * c.g ** 0.5; k.slab(turn(disc(R - 0.004, 14), 0, 0, 0.106), 0.0145, 'metal', { cap: 'emblem', face: true, inset: 0.86 }); k.ring(0, 0.106, R, 0.0058, 'trim', { flat: 2.2 });
      const n = c.lv > 1 ? 1.2 : 1; for (const e of [1, -1]) { k.slab(flip([[R, 0.12], [R + 0.03 * n, 0.112], [R + 0.075 * n * c.g, 0.106], [R + 0.03 * n, 0.1], [R, 0.092]], e), 0.0065, 'trim'); if (c.lv > 1) for (const s of [1, -1]) k.slab(flip(turn([[0, 0.007], [0.045 * c.g, 0], [0, -0.007]], s * 0.72, R * 0.76, 0.106 + s * R * 0.68), e), 0.005, 'metal'); }
      k.slab(turn(starShape(0.024, 0.007), 0, 0, 0.106), 0.0035, 'glow', { y: 0.0145 }); k.lathe([[-0.148, 0.0006], [-0.122, 0.011], [-0.112, 0.0175], [-0.098, 0.013], [-0.092, 0.006]], 'metal', { n: 7 }); k.lathe([[-0.116, 0.0185], [-0.11, 0.0185]], 'trim'); if (c.lv > 2) { k.ring(0, 0.106, R + 0.011, 0.0022, 'glow', { n: 18, sides: 4 }); k.slab([[0.0, 0.168], [0.007, 0.155], [0, 0.142], [-0.007, 0.155]], 0.0025, 'glow', { y: 0.0105 }); }
    },
    art(d, e, c) {
      const r = rng(23); for (let i = 0; i < 6; i++) for (let j = 1; j < 4; j++) { const x = 40 + i * 78 + r() * 24, y = 26 + r() * 60, q = j * (8 + r() * 3); line(d, '#8f6138', 1.4, curve((t) => { const a = t * Math.PI * 2; return [x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q * (0.8 + 0.12 * Math.sin(a * 3 + i))]; }, 22), 0.6); }
      const path: P2[] = [[0, MID]]; for (let x = 24; x < 480; x += 26) path.push([x, MID + (r() - 0.5) * 44]); if (c.lv > 0) both(d, e, this.glow, 2.4, path); else line(d, '#b5522a', 3, path); for (let i = 2; i < path.length; i += 3) { const [x, y] = path[i]; if (c.lv > 0) lamp(d, e, this.glow, x, y, 6); else dot(d, '#7c2f18', x, y, 7); }
      if (c.lv > 2) runes(d, e, this.glow, 60, 420, MID - 31, 18, 90);
    },
    emblem(d) { d.fillStyle = '#efe0bc'; d.fillRect(0, 0, 64, 64); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; line(d, '#7c4a2a', i % 4 ? 1 : 2.5, [[32 + Math.cos(a) * 20, 32 + Math.sin(a) * 20], [32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26]]); } line(d, '#7c4a2a', 1.5, curve((t) => [32 + Math.cos(t * 6.3) * 18, 32 + Math.sin(t * 6.3) * 18])); },
    cover(d) { line(d, '#f0b070', 2.4, curve((t) => [t * W, 32 + Math.sin(t * 24) * 12], 60), 0.8); },
  },
  // The first legendary sword: a rising sun behind the blade.
  dawnward: {
    steel: '#d9cdb4', edge: '#fffaf0', metal: '#d29a3c', trim: '#ffe2a0', dark: '#5a3218', glow: '#ffbe4a', core: '#fff3cf', grip: ['#7a2f22', '#ffd98a'], sheath: ['#8a3a26', '#ffd98a'], tip: [1.05, 0.97],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.012, fuller: 0.2, front: wide(c, [[0, 0.034], [0.05, 0.05], [0.1, 0.038], [0.5, 0.036], [0.78, 0.047], [0.88, 0.036], [1, 0]]) }); hilt(k, 0.014); collars(k, 0.019); bow(k, c, 0.0036);
      const n = c.lv > 1 ? 7 : 5, R = 0.05 * c.g; k.slab(turn(disc(R * 0.62, 18), 0, 0, 0.112), 0.017, 'gem'); k.ring(0, 0.112, R * 0.72, 0.0058, 'trim', { flat: 1.8 });
      for (const e of [1, -1]) { for (let i = 0; i < n; i++) { const a = -0.42 + i * (1.35 / (n - 1)), L = (0.105 - Math.abs(i - 1.5) * 0.013) * c.g; k.slab([[R * 0.7 * e * Math.cos(a) - 0.007 * Math.sin(a) * e, 0.112 + R * 0.7 * Math.sin(a) + 0.007 * Math.cos(a)], [(R * 0.7 + L) * e * Math.cos(a), 0.112 + (R * 0.7 + L) * Math.sin(a)], [R * 0.7 * e * Math.cos(a) + 0.007 * Math.sin(a) * e, 0.112 + R * 0.7 * Math.sin(a) - 0.007 * Math.cos(a)]], 0.007, i % 2 ? 'trim' : 'metal'); } }
      k.lathe([[-0.15, 0.001], [-0.138, 0.012], [-0.118, 0.022], [-0.1, 0.014], [-0.092, 0.008]], 'metal', { n: 7 }); k.slab(turn(starShape(0.02, 0.009), 0, 0, -0.118), 0.023, 'glow'); if (c.lv > 2) k.ring(0, 0.112, R * 1.05, 0.0024, 'glow', { n: 22, sides: 4 });
    },
    art(d, e, c) {
      channel(d, e, '#ffd27a', '#fff6dc', 24, 330, 9); for (let i = 0; i < 12; i++) { const x = 26 + i * 27, l = 26 - i * 1.4; for (const s of [1, -1]) line(d, this.trim, 2, [[x, MID + s * 12], [x + l * 0.7, MID + s * (12 + l)]], 0.9); } both(d, e, this.glow, 2, [[330, MID], [492, MID]]); for (const s of [1, -1]) runes(d, e, this.glow, 60, c.lv > 0 ? 420 : 260, MID + s * 34, 15, 70 + s);
    },
  },
  // The second: a wave held still, with a pearl in its curl.
  stillwater: {
    steel: '#a9cbd6', edge: '#f2ffff', metal: '#5d8a9c', trim: '#cfeef2', dark: '#163a4a', glow: '#5fe4ff', core: '#e8fdff', grip: ['#17455a', '#a9e8ee'], sheath: ['#1d566c', '#bff4f4'], tip: [1.05, 0.97],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0108, n: 22, bend: [[0, 0], [0.35, 0.016 * c.w], [0.7, -0.01 * c.w], [1, 0.006 * c.w]], front: wide(c, [[0, 0.036], [0.25, 0.03], [0.5, 0.041], [0.75, 0.031], [0.9, 0.027], [1, 0]]), back: wide(c, [[0, 0.036], [0.25, 0.04], [0.5, 0.03], [0.75, 0.036], [0.9, 0.024], [1, 0]]) }); hilt(k, 0.0136); collars(k, 0.0175); bow(k, c, 0.0032);
      for (const e of [1, -1]) { for (let j = 0; j < (c.lv > 1 ? 3 : 2); j++) { const q = 1 - j * 0.24, z = 0.108 - j * 0.017; k.sweep(grow(c, [[0.016 * e, z], [0.07 * e * q, z - 0.014], [0.122 * e * q, z + 0.012], [0.126 * e * q, z + 0.046], [0.1 * e * q, z + 0.05], [0.098 * e * q, z + 0.03]]).map(([x, y], i) => [x, y, [0.011, 0.0095, 0.0075, 0.0055, 0.004, 0.0012][i] * (1 - j * 0.2)]), j % 2 ? 'trim' : 'metal', { n: 14, flat: 0.8 }); } k.slab(grow(c, flip(turn(disc(0.0095, 12), 0, 0.111, 0.137), e)), 0.0085, 'glow'); }
      k.slab(turn(diamond(0.016, 0.026), 0, 0, 0.11), 0.0155, 'gem'); k.lathe([[-0.148, 0.001], [-0.136, 0.014], [-0.12, 0.0185], [-0.104, 0.014], [-0.093, 0.008]], 'gem', { n: 7 }); k.lathe([[-0.108, 0.0175], [-0.1, 0.0175]], 'trim'); if (c.lv > 2) k.ring(0, 0.11, 0.036 * c.g, 0.0022, 'glow', { n: 20, sides: 4 });
    },
    art(d, e, c) {
      for (let j = 0; j < 5; j++) { const p = curve((t) => [t * W, MID + (j - 2) * 15 + Math.sin(t * 13 + j * 0.9) * 8 * (1 - t * 0.5)], 60); if (j % 2) both(d, e, this.glow, 1.5, p); else line(d, '#e8fbff', 1.6, p, 0.6); } const r = rng(31); for (let i = 0; i < 24; i++) { const x = r() * W, y = 18 + r() * (H - 36); dot(d, '#ffffff', x, y, 1.6, 0.8); dot(e, this.glow, x, y, 2.2, 0.8); } if (c.lv > 1) runes(d, e, this.glow, 60, 400, MID - 34, 15, 77);
    },
  },
  // The harbour's: a wave that stopped with its crest already falling.
  heldtide: {
    steel: '#8fc0e2', edge: '#f4fdff', metal: '#4a6a8f', trim: '#dfeefa', dark: '#14304f', glow: '#4fb0ff', core: '#eaf8ff', grip: ['#173a5e', '#cfe6f6'], sheath: ['#1b4670', '#dff0fa'], tip: [1.05, 0.97],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.0122, n: 24, bend: [[0, 0], [0.5, -0.012 * c.w], [0.85, 0.004 * c.w], [1, 0.03 * c.w]], front: wide(c, [[0, 0.034], [0.2, 0.032], [0.4, 0.046], [0.44, 0.034], [0.64, 0.05], [0.68, 0.036], [0.86, 0.046], [0.9, 0.03], [1, 0]]), back: wide(c, [[0, 0.034], [0.4, 0.032], [0.8, 0.026], [1, 0]]) }); hilt(k, 0.0138); collars(k, 0.0178); bow(k, c, 0.0034);
      for (let j = 0; j < (c.lv > 1 ? 4 : 3); j++) { const q = 1 - j * 0.2; k.sweep(grow(c, [[-0.02, 0.086 + j * 0.008], [0.05 * q, 0.082 + j * 0.01], [0.124 * q, 0.11 + j * 0.006], [0.14 * q, 0.16], [0.108 * q, 0.182], [0.082 * q, 0.158], [0.096 * q, 0.142]]).map(([x, y], i) => [x, y, [0.01, 0.0115, 0.0095, 0.007, 0.005, 0.0034, 0.001][i] * (1 - j * 0.16)]), j % 2 ? 'trim' : 'metal', { n: 18, flat: 0.8 }); }
      k.sweep(grow(c, [[0.01, 0.1], [-0.06, 0.094], [-0.1, 0.07], [-0.098, 0.04]]).map(([x, y], i) => [x, y, [0.0115, 0.0095, 0.006, 0.0008][i]]), 'metal', { n: 9, flat: 0.8 }); k.slab(turn(disc(0.0165, 16), 0, 0, 0.112), 0.0165, 'gem');
      k.lathe([[-0.15, 0.001], [-0.138, 0.013], [-0.12, 0.0195], [-0.104, 0.015], [-0.093, 0.008]], 'gem', { n: 8 }); k.lathe([[-0.11, 0.018], [-0.102, 0.018]], 'trim'); if (c.lv > 2) for (let i = 0; i < 4; i++) k.slab(turn(diamond(0.005, 0.009), 0.4, 0.09 * c.g + i * 0.012, 0.2 + i * 0.016), 0.004, 'glow');
    },
    art(d, e, c) {
      for (let j = 0; j < 6; j++) { const p = curve((t) => [t * W, MID + (j - 2.5) * 13 + Math.abs(Math.sin(t * 11 + j * 0.5)) * -12 + 6], 70); if (j % 2) both(d, e, this.glow, 1.6, p); else line(d, '#f4fdff', 2, p, 0.55); } const r = rng(77); for (let i = 0; i < 40; i++) { const x = r() * W, y = 10 + r() * (H - 20); dot(d, '#ffffff', x, y, 0.8 + r() * 1.6, 0.85); if (i % 3 === 0) dot(e, this.core, x, y, 2, 0.8); } if (c.lv > 1) runes(d, e, this.glow, 60, 400, MID + 34, 15, 141);
    },
  },
  // The third: night, split down the middle by one star.
  nightfall: {
    steel: '#3b3558', edge: '#efe6ff', metal: '#8d86a8', trim: '#dcc8ff', dark: '#17122a', glow: '#a77bff', core: '#f6efff', grip: ['#1c1730', '#c9b4f4'], sheath: ['#201a38', '#c9b4f4'], tip: [1.05, 0.97],
    form(k, c) {
      k.blade({ z0: 0.1, z1: c.tip, th: 0.012, n: 14, front: wide(c, [[0, 0.03], [0.12, 0.03], [0.16, 0.05], [0.3, 0.036], [0.74, 0.034], [0.78, 0.044], [0.86, 0.033], [1, 0]]) }); hilt(k, 0.0138); collars(k, 0.018); bow(k, c, 0.0034);
      k.slab(turn(starShape(0.05 * c.g, 0.013 * c.g, 4), 0, 0, 0.112), 0.0165, 'glow'); k.slab(turn(starShape(0.036 * c.g, 0.012 * c.g, 4), Math.PI / 4, 0, 0.112), 0.0185, 'trim');
      for (const e of [1, -1]) { k.slab(grow(c, flip([[0.014, 0.122], [0.06, 0.112], [0.142, 0.158], [0.098, 0.1], [0.12, 0.062], [0.06, 0.09], [0.014, 0.096]], e)), 0.0095, 'metal'); k.slab(grow(c, flip([[0.05, 0.108], [0.12, 0.138], [0.08, 0.101]], e)), 0.0115, 'gem'); if (c.lv > 1) k.slab(grow(c, flip(turn(starShape(0.014, 0.004, 4), 0, 0.146, 0.176), e)), 0.004, 'glow'); }
      k.lathe([[-0.156, 0.0008], [-0.128, 0.013], [-0.112, 0.018], [-0.1, 0.012], [-0.092, 0.008]], 'metal', { sides: 6 }); k.lathe([[-0.118, 0.0192], [-0.108, 0.0192]], 'glow', { sides: 6 }); if (c.lv > 2) k.ring(0, 0.112, 0.062 * c.g, 0.0022, 'glow', { n: 24, sides: 4 });
    },
    art(d, e, c) {
      const r = rng(44); for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H, q = 0.7 + r() * 1.6; dot(d, '#efe6ff', x, y, q, 0.9); dot(e, '#c9b0ff', x, y, q, 0.8); } both(d, e, this.glow, 3, [[0, MID], [W, MID]]); for (const x of [60, 170, 300, 410]) { lamp(d, e, this.glow, x, MID, 11); both(d, e, '#e6d8ff', 1.2, [[x, MID - 34], [x, MID + 34]]); both(d, e, '#e6d8ff', 1.2, [[x - 24, MID], [x + 24, MID]]); } if (c.lv > 0) for (const s of [1, -1]) runes(d, e, this.glow, 80, 400, MID + s * 36, 14, 81 + s);
    },
  },
};

const metalCell = (c: C2, k: 'metal' | 'trim' | 'dark', col: string) => { const r = CELL[k], g = c.createLinearGradient(0, r.y, 0, r.y + r.h); g.addColorStop(0, shade(col, 0.42)); g.addColorStop(0.35, shade(col, 0.12)); g.addColorStop(0.55, col); g.addColorStop(0.62, shade(col, 0.5)); g.addColorStop(1, shade(col, -0.35)); c.fillStyle = g; c.fillRect(r.x, r.y, r.w, r.h); };
const within = (c: C2, k: keyof typeof CELL, f: () => void) => { const r = CELL[k]; c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); c.translate(r.x, r.y); f(); c.restore(); };
/** Paints the two pictures of one look: colours, and light. */
export function paintSword(id: string, c: Cast, d: C2, e: C2) {
  const D = DESIGNS[id]; e.fillStyle = '#000'; e.fillRect(0, 0, 512, 256); d.fillStyle = D.dark; d.fillRect(0, 0, 512, 256);
  const pair = (k: keyof typeof CELL, f: () => void) => within(d, k, () => within(e, k, f));
  pair('blade', () => {
    // Four ground facets, lighter towards the edges, with fine polishing lines.
    for (const [y0, y1, a, b] of [[0, 20, 0.55, 0.3], [20, MID, 0.12, -0.06], [MID, 92, -0.14, 0.02], [92, H, 0.12, 0.42]] as const) { const g = d.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, shade(D.steel, a)); g.addColorStop(1, shade(D.steel, b)); d.fillStyle = g; d.fillRect(0, y0, W, y1 - y0); }
    const r = rng(id.length * 13 + 1); for (let i = 0; i < 90; i++) { d.globalAlpha = 0.05; d.fillStyle = r() > 0.5 ? '#ffffff' : '#201830'; d.fillRect(r() * W, r() * H, 60 + r() * 160, 1); } d.globalAlpha = 1;
    D.art(d, e, c);
    if (c.lv > 0) { for (const y of [0, H - 7]) { d.fillStyle = D.edge; d.fillRect(0, y, W, 7); } for (const y of [13, H - 13]) line(d, D.trim, 2.4, [[0, y], [W, y]]); for (let x = 14; x < 130; x += 16) for (const s of [1, -1]) line(d, D.trim, 2, [[x, MID + s * 40], [x + 8, MID + s * 34], [x + 16, MID + s * 40]]); }
    if (c.lv > 2) for (const [y0, y1] of [[0, 17], [H, H - 17]]) { const g = e.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, D.glow); g.addColorStop(1, 'rgba(0,0,0,0)'); e.globalAlpha = 0.75; e.fillStyle = g; e.fillRect(0, Math.min(y0, y1), W, 17); e.globalAlpha = 1; }
  });
  pair('sheath', () => {
    const g = d.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, shade(D.sheath[0], -0.3)); g.addColorStop(0.5, shade(D.sheath[0], 0.14)); g.addColorStop(1, shade(D.sheath[0], -0.3)); d.fillStyle = g; d.fillRect(0, 0, W, 64);
    if (D.cover) D.cover(d, e, c); else for (let x = 0; x < W; x += 64) line(d, D.sheath[1], 2, [[x, 32], [x + 32, 12], [x + 64, 32], [x + 32, 52], [x, 32]], 0.55);
    if (c.lv > 0) for (const y of [3, 61]) line(d, D.trim, 3, [[0, y], [W, y]]); if (c.lv > 2) both(d, e, D.glow, 1.6, [[60, 32], [430, 32]]);
  });
  metalCell(d, 'metal', D.metal); metalCell(d, 'trim', D.trim); metalCell(d, 'dark', D.dark);
  for (const k of ['glow', 'gem'] as const) pair(k, () => { const b = k === 'gem' ? 0.55 + c.lv * 0.12 : 0.85; for (let i = 0; i < 8; i++) { const col = tint(D.glow, D.core, [0.1, 0.55, 0.25, 0.85, 0.35, 0.65, 0.2, 0.45][i] * 0.6); d.fillStyle = col; d.fillRect(i * 8, 0, 8, 64); e.globalAlpha = b; e.fillStyle = col; e.fillRect(i * 8, 0, 8, 64); } e.globalAlpha = 1; });
  if (D.emblem) pair('emblem', () => D.emblem!(d, e, c)); else within(d, 'emblem', () => { d.fillStyle = D.metal; d.fillRect(0, 0, 64, 64); });
  within(d, 'grip', () => { const [a, b] = D.grip, g = d.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, shade(a, 0.15)); g.addColorStop(0.5, shade(a, -0.15)); g.addColorStop(1, shade(a, 0.15)); d.fillStyle = g; d.fillRect(0, 0, 128, 64); for (let x = -64; x < 140; x += 21) { line(d, b, 3, [[x, 64], [x + 40, 0]]); if (c.lv > 1) line(d, b, 3, [[x, 0], [x + 40, 64]]); } });
}

/** Everything that follows from who carries it and how far it has been worked. */
export function cast(id: string, slim: boolean, lv: number): Cast {
  return { lv, slim, w: slim ? 0.46 : 1, g: slim ? 0.66 : 1, tip: DESIGNS[id].tip[slim ? 1 : 0] + (lv > 2 ? (slim ? 0.03 : 0.035) : 0) };
}
export const swordGlow = (id: string) => DESIGNS[id].glow;
