import { B } from './rig';
import { D, Tailor, border, type Look, type Parts } from './people-body';
import { V, clamp01, cloth, flat, leather, metal, mix, rng, shade, sstep, tint } from './people-geo';

export interface Outfit { main: string; second: string; pants: string; leather: string; trim: string; seed: number; skirt?: boolean; vest?: boolean; hat?: boolean }
export function buildTownsfolk(l: Look, o: Outfit, role: 'smith' | 'merchant' | 'townsfolk' | 'guard' | 'climber'): Parts {
  const t = new Tailor(l), r = rng(o.seed), smith = role === 'smith', guard = role === 'guard', skin = l.face.skin;
  const boot = t.rect(120, 150, leather(o.leather, { stitch: false })), sole = t.rect(24, 12, leather('#3b2a24', { stitch: false })), cuff = t.rect(110, 30, leather(shade(o.leather, 0.14))), gold = t.rect(32, 32, metal('#c79a4c')), belt = t.rect(180, 26, leather(shade(o.leather, -0.15))), rim = t.rect(48, 10, flat(o.trim)), inner = t.rect(50, 50, cloth(shade(o.main, -0.3), { folds: 4 }));
  const steel = guard ? t.rect(200, 120, metal('#b0b8c1', '#8c97a4')) : boot;
  t.pants(t.rect(110, 180, cloth(o.pants, { folds: 12 })), 0.28, 0.011); t.boots(boot, sole, 0.36 + r() * 0.04, guard ? { cuff, plate: steel } : { cuff });
  const sc = smith ? '#d8c8ac' : o.second; t.torso(t.rect(200, 160, cloth(sc, { folds: 16 })), 0.94, 1.46, () => 0.009, { nu: 26, nv: 13 });
  const slv = t.rect(120, 160, cloth(guard ? '#6a7180' : sc, { folds: 14 })), cf = t.rect(110, 30, cloth(shade(sc, 0.12), { folds: 3 })), hand = t.rect(50, 50, guard ? leather('#66503f', { stitch: false }) : flat(skin));
  const C = (d: number, L: number, f: number, y = 1.0) => t.col(d, y, 0.014, L, f), hip = { parent: B.hips, segs: 2, legs: true, inner, rim, top: t.wTorso };
  if (guard) {
    t.torso(steel, 1.03, 1.43, () => 0.02, { nu: 26, nv: 10 });
    const blue = '#4470ad', tab = t.rect(130, 150, cloth(blue, { folds: 10, dark: 0.1, extra: (c, w, h) => { c.fillStyle = '#e6dcc0'; c.fillRect(0, 0, w * 0.06, h); c.fillRect(w * 0.94, 0, w * 0.06, h); c.beginPath(); c.moveTo(w * 0.5, h * 0.2); c.lineTo(w * 0.64, h * 0.52); c.lineTo(w * 0.56, h * 0.52); c.lineTo(w * 0.6, h * 0.8); c.lineTo(w * 0.4, h * 0.8); c.lineTo(w * 0.44, h * 0.52); c.lineTo(w * 0.36, h * 0.52); c.fill(); } })), low = t.rect(90, 120, cloth(blue, { folds: 9, dark: 0.3, extra: border('#e6dcc0', '#d2a64e', 0.07) }));
    for (const a0 of [0, Math.PI]) {
      t.to.surf(10, 9, (u, v) => { const y = mix(1.4, 1.0, v); return t.T(a0 + (u - 0.5) * 2 * Math.asin(Math.min(0.95, mix(0.085, 0.1, v) / t.torsoR(y).x)), y, 0.029); }, { rect: tab, w: t.wTorso });
      t.drape({ ...hip, cols: [-38, 0, 38].map((d) => C(a0 / D + d, 0.44, 0.1, 1.01)), stiff: 18, outer: low, nu: 12, nv: 9 });
    }
    t.belt(belt, () => 1.02, 0.02, 0.034); t.buckle(gold, t.T(0, 1.02, 0.042), V(0, 0, 1), 0.024, 0.024, t.wTorso);
    for (const s of [1, -1]) { t.sleeve(slv, s, 0.48, 0.006); t.armBand(steel, s, 0.31, 0.49, 0.012, 0.01); t.pauldron(steel, s, 2, 0.086); }
    // Kettle helmet, crown and brim in one sweep.
    t.to.surf(26, 14, (u, v) => { const a = u * Math.PI * 2, e = Math.min(1, v / 0.72) * 1.36, br = sstep(0.68, 1, v); return V(Math.sin(a) * (Math.sin(e) * 0.112 + br * 0.046), 1.655 + Math.cos(e) * 0.122 - br * 0.026, Math.cos(a) * (Math.sin(e) * 0.125 + br * 0.046)); }, { rect: steel, closed: true, w: () => [[B.head, 1]] });
    t.to.surf(26, 2, (u, v) => { const a = u * Math.PI * 2, k = mix(0.046, 0, v); return V(Math.sin(a) * (0.108 + k), 1.674 - k * 0.5, Math.cos(a) * (0.12 + k)); }, { rect: steel, closed: true, flip: true, w: () => [[B.head, 1]] });
    const M = t.wpn(1), n = B.wpnR; t.rod(M, [[-0.9, 0.012], [-0.4, 0.014], [0.5, 0.014], [1.02, 0.012]], t.rect(24, 120, leather('#80603f', { stitch: false })), n, 8, 5);
    t.rod(M, [[0.98, 0.015], [1.04, 0.02], [1.08, 0.012], [1.13, 0.034, 0.008], [1.2, 0.026, 0.008], [1.36, 0.001, 0.001]], steel, n, 10, 14);
    t.hands(hand, hand); return t.finish();
  }
  const bare = t.rect(60, 60, flat(skin)), rolled = smith || r() > 0.55;
  for (const s of [1, -1]) if (rolled) { t.sleeve(slv, s, 0.25, 0.014, { cuff: cf, cuffLen: 0.05 }); t.sleeve(bare, s, 0.525, 0.001, { from: 0.18 }); } else t.sleeve(slv, s, 0.485, 0.013, { cuff: cf, cuffLen: 0.05, puff: l.fem ? 0.008 : 0 });
  if (smith) {
    const ap = '#7f5237', low = t.rect(190, 190, leather(ap, { extra: (c, w, h) => { border(shade(ap, -0.35), shade(ap, 0.3), 0.03)(c, w, h); c.fillStyle = 'rgba(50,32,36,.28)'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(r() * w, h * (0.4 + r() * 0.5), 3 + r() * 9, 0, 7); c.fill(); } } }));
    t.to.surf(t.n(20), t.n(14), (u, v) => { const y = mix(1.36, 0.99, v), hw = mix(0.095, 0.2, sstep(0.1, 0.75, v)); return t.T((u - 0.5) * 2 * Math.asin(clamp01(Math.min(0.97, hw / (t.torsoR(y).x + 0.02)))), y, 0.021); }, { rect: t.rect(150, 130, leather(ap, { extra: (c, w, h) => { c.strokeStyle = shade(ap, -0.45); c.lineWidth = 3; c.strokeRect(w * 0.3, h * 0.45, w * 0.4, h * 0.4); } })), w: t.wTorso });
    for (const s of [1, -1]) t.strap(belt, [[30, 1.35], [42, 1.425], [90, 1.452], [140, 1.42], [190, 1.28], [238, 1.06]].map(([a, y]) => [a * s, y] as [number, number]), 0.015, 0.016);
    t.belt(belt, () => 1.0, 0.022, 0.026, 0.009); t.buckle(gold, t.T(0, 1.0, 0.036), V(0, 0, 1), 0.03, 0.028, t.wTorso);
    t.drape({ ...hip, cols: [C(-78, 0.4, 0.14), C(-38, 0.5, 0.12), C(0, 0.52, 0.12), C(38, 0.5, 0.12), C(78, 0.4, 0.14)], stiff: 24, outer: low, rim: belt, nu: 22, nv: 10, thick: 0.01 });
    const M = t.wpn(1), n = B.wpnR, e = (x: number) => Math.sign(x) * Math.abs(x) ** 0.45; t.rod(M, [[-0.09, 0.013], [0, 0.016], [0.26, 0.0135]], t.rect(24, 80, leather('#8f6a44', { stitch: false })), n, 9, 6);
    t.to.surf(16, 10, (u, v) => { const a = u * Math.PI * 2, k = v < 0.05 || v > 0.95 ? 0 : 0.86 + 0.2 * sstep(0.12, 0.4, Math.abs(v - 0.5)); return M(mix(-0.075, 0.095, v), e(Math.sin(a)) * 0.036 * k, 0.27 + e(Math.cos(a)) * 0.036 * k); }, { rect: t.rect(80, 60, metal('#8b8f98')), w: () => [[n, 1]], closed: true });
    t.hands(hand, hand); return t.finish();
  }
  t.torso(t.rect(260, 150, cloth(o.main, { folds: 18, extra: (c, w, h) => { c.fillStyle = o.trim; c.fillRect(0, h - 5, w, 5); c.strokeStyle = shade(o.main, -0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke(); } })), 0.985, 1.43, () => 0.02, { nu: 26, nv: 12, open: (v) => mix(26, o.vest ? 9 : 3, sstep(0, 0.7, v)) * D, edge: t.rect(100, 14, flat(o.trim)) });
  t.belt(belt, (a) => 1.01 + Math.sin(a) * 0.008, 0.019, 0.024); t.buckle(gold, t.T(0, 1.01, 0.031), V(0, 0, 1), 0.021, 0.021, t.wTorso);
  const L = o.skirt ? 0.68 : role === 'merchant' ? 0.42 : 0.2 + r() * 0.08, sk = t.rect(280, o.skirt ? 200 : 110, cloth(o.skirt ? tint(o.main, o.pants, 0.35) : o.main, { folds: 26, dark: 0.32, extra: border(o.trim, shade(o.trim, -0.4), 0.018, false) }));
  t.drape({ ...hip, cols: Array.from({ length: 8 }, (_, i) => C(i * 45, L, o.skirt ? 0.24 : 0.2)), closed: true, stiff: o.skirt ? 13 : 24, outer: sk, nu: 44, nv: 9, pleat: o.skirt ? 0.013 : 0.005 });
  if (o.skirt || role === 'merchant') t.drape({ ...hip, cols: [-26, 0, 26].map((d) => t.col(d, 0.998, 0.034, L * 0.8, o.skirt ? 0.28 : 0.23)), stiff: 15, outer: t.rect(100, 140, cloth('#e8dcc2', { folds: 9, extra: border(o.trim, shade(o.trim, -0.3), 0.04) })), nu: 9, nv: 8 });
  if (role === 'merchant' || r() > 0.5) t.neckRoll(t.rect(140, 40, cloth(o.trim, { folds: 8 })), 1.44, 0.082, 0.021, 0.024, -0.02, 1, 0.1);
  t.pouch(t.rect(70, 60, leather(shade(o.leather, 0.1))), t.T(1.6, 0.93, 0.05), V(1, 0, 0), 0.05, 0.052, 0.026);
  if (o.hat) t.to.surf(24, 12, (u, v) => { const a = u * Math.PI * 2, e = v * 1.62, sag = 1 + 0.16 * Math.sin(e) * Math.sin(a + 0.8); return V(Math.sin(a) * Math.sin(e) * 0.126 * sag, 1.69 + Math.cos(e) * 0.085, -0.012 + Math.cos(a) * Math.sin(e) * 0.134 * sag); }, { rect: t.rect(120, 60, cloth(o.trim, { folds: 9, extra: (c, w, h) => { c.fillStyle = shade(o.trim, -0.45); c.fillRect(0, h * 0.84, w, h * 0.1); } })), closed: true, w: () => [[B.head, 1]] });
  t.hands(hand, hand); return t.finish();
}
