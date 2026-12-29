import { lancet, pointed, wall } from './floor75arch';
import { hex, lerp, noise, type P, type RGB } from './floor22geo';
import { COLD, DARK, weather, type Kit } from './floor75-parts';

/** Outside of the refuge, the nave and the crossing, seen from the cloister. Never shown to the mirror and casts no shadow. */
export const BREACH = { z: -41.8, half: 3.45, top: 6.5 };
/** Lower edge of the masonry over the breach in the nave's west wall; 0 where the wall still stands. */
export const breachLo = (z: number) => { const t = (z - BREACH.z) / BREACH.half; return Math.abs(t) < 1 ? 1.6 + (BREACH.top - 1.6) * pointed(t) + (noise(z * 1.9, 3) - 0.5) * 0.7 : 0; };
const COLS = [-54.4, -46, -37.6, -29.2], W = -20.42, ROOF: RGB = hex('#39415a');

export function buildShell(k: Kit) {
  const G = k.stone, roof = (f: (u: number, v: number) => P, out: P, nu: number, nv: number, uv: [number, number]) => k.roof.at().tint(ROOF).sheet(nu, nv, f, out, { uv: (u, v) => [u * uv[0], v * uv[1]], col: weather(ROOF, 0.5) });
  // Aisle wall with its breach, windows and stepped buttresses.
  wall(G, [W, -57.6], [W, -29], (d) => breachLo(-57.6 + d), () => 12.4, [-1, 0, 0], { nu: 72, nv: 10, base: COLD }); wall(G, [W, -57.6], [W, -29], () => -6, () => 0, [-1, 0, 0], { nu: 12, nv: 3, base: DARK }); G.tint(COLD, 1.15).at().box(W - 0.05, 12.2, -43.3, 0.9, 0.5, 28.8);
  for (const [z0, z1] of [[-57.4, -46.2], [-37.4, -29.2]]) G.box(W - 0.12, 0, (z0 + z1) / 2, 0.5, 0.7, z1 - z0, { top: 0.7, topD: 1 });
  for (const z of [-50.2, -33.4]) lancet(k, G, W, 2.6, z, -1, 0, 3.0, 7.6, COLD);
  { const f: P[] = []; for (let q = 0; q <= 16; q++) { const t = lerp(-1, 1, q / 16); f.push([-20.2, 1.6 + (BREACH.top - 1.6) * pointed(t) + 0.05, BREACH.z + t * (BREACH.half + 0.1)]); } for (const s of [0, -0.42, 0.42]) G.tint(COLD, s ? 1.15 : 0.9).tube([[-20.2 + s, -0.2, BREACH.z - BREACH.half - 0.1], ...f.map((p): P => [p[0] + s, p[1], p[2]]), [-20.2 + s, -0.2, BREACH.z + BREACH.half + 0.1]], s ? 0.2 : 0.34, 7); G.tint(COLD, 0.9).at().box(-20.2, -0.5, BREACH.z, 0.62, 0.506, 7.2); }
  for (const z of COLS) {
    for (const [w, y0, h, d] of [[1.9, -5, 9.4, 1.5], [1.5, 4.4, 4.2, 1.3], [1.1, 8.6, 5.2, 1.1]] as const) G.at().tint(COLD, 0.98).box(W - w / 2, y0, z, w, h, d, { top: 0.93, topD: 1 }); G.lathe(W - 0.6, 13.8, z, [[0.62, 0], [0.5, 1.4], [0.68, 1.5], [0.06, 5.2], [0.22, 5.5], [0, 5.9]], 6, { flat: true, col: weather(COLD) });
    // Flying arch to the clerestory.
    const a: P[] = []; for (let q = 0; q <= 10; q++) { const t = q / 10; a.push([lerp(W - 0.5, -13.9, t), 12.6 + 6.2 * Math.sin(t * 1.45), z]); } G.tint(COLD, 1.05).tube(a, 0.34, 6); G.tube(a.map((p): P => [p[0], p[1] + 0.55, p[2]]), 0.2, 5);
    k.colliders.push({ x: W - 0.7, z, r: 1.15 });
  }
  roof((u, v) => [lerp(W - 0.2, -13.6, v), 12.7 + v * 2.2, lerp(-57.6, -29, u)], [-0.3, 1, 0], 24, 5, [14, 3]);
  wall(G, [-13.6, -57.6], [-13.6, -29], () => 14.4, () => 22.4, [-1, 0, 0], { nv: 6, base: COLD }); for (const z of [-50.2, -41.8, -33.4]) lancet(k, G, -13.6, 15.6, z, -1, 0, 2.6, 5.4, COLD); G.at().tint(COLD, 1.15).box(-13.8, 22.2, -43.3, 0.9, 0.5, 28.8);
  roof((u, v) => [lerp(-14.2, 0, v), 22.6 + 11 * v, lerp(-57.9, -24, u)], [-1, 0.8, 0], 26, 9, [17, 7]);
  // South face of the nave above the refuge.
  wall(G, [-20.5, -57.62], [0, -57.62], (d) => d > 4.3 ? 8.0 + 10.5 * (d - 3.7) / 16.8 : -6, (d) => d < 7 ? 12.6 + (d / 7) * 2 : 22.6 + 11 * (d - 7) / 13.5, [0, 0, -1], { nu: 48, nv: 12, base: COLD }); lancet(k, G, -7, 14.8, -57.65, 0, -1, 2.6, 6.5, COLD);
  G.at().tint(COLD, 1.1).box(-13.85, 13, -57.7, 1.1, 10.4, 0.9).tube([[-14.4, 22.6, -57.8], [-7, 28.2, -57.8], [0, 33.7, -57.8]], 0.32, 6);
  // The refuge: warm windows over the chasm.
  const X = -16.2; wall(G, [X, -101.9], [X, -57.6], () => -14, () => 8.2, [-1, 0, 0], { nv: 14, base: COLD }); G.at().tint(COLD, 1.15).box(X - 0.1, 8, -79.6, 0.8, 0.45, 44.6); for (let q = 0; q < 5; q++) lancet(k, G, X, 2.6, -97.1 + q * 8.85, -1, 0, 2.2, 4.6, COLD);
  for (let q = 0; q < 6; q++) { const z = -101.6 + q * 8.85; for (const [w, y0, h] of [[2.4, -16, 12], [1.7, -4, 7], [1.1, 3, 6]] as const) G.at().tint(COLD).box(X - w / 2, y0, z, w, h, 1.3, { top: 0.9, topD: 1 }); G.lathe(X - 0.6, 9, z, [[0.45, 0], [0.4, 0.9], [0.52, 1], [0, 3.6]], 6, { flat: true }); }
  roof((u, v) => [lerp(X - 0.6, 0, v), 8.3 + 10.5 * v, lerp(-102.2, -57.6, u)], [-1, 0.8, 0], 34, 9, [22, 7]);
  G.at().sheet(12, 8, (u, v) => { const x = lerp(X, 0, u); return [x, lerp(-14, 8.3 + 10.5 * u, v), -102]; }, [0, 0, -1], { uv: (_u, _v, p) => [p[0] * 0.15, p[1] * 0.15], col: weather(COLD) });
  G.sheet(26, 6, (u, v) => [X - v * 0.4 + (1 - v) * -1.6 * noise(u * 14, 2), lerp(-44, -13, v), lerp(-104, -56, u)], [-1, 0, 0], { uv: (_u, _v, p) => [p[2] * 0.15, p[1] * 0.15], col: weather(DARK, 0.6) });
  // The crossing: an eight-sided drum and dome, buttressed at each corner.
  const R = 36.4, ang = [-158, -126, -94, -62, -30].map((d) => d * Math.PI / 180), pt = (a: number, r = R): [number, number] => [Math.sin(a) * r, Math.cos(a) * r];
  for (let q = 0; q < 4; q++) { const a = pt(ang[q]), b = pt(ang[q + 1]), m = (ang[q] + ang[q + 1]) / 2, n: P = [Math.sin(m), 0, Math.cos(m)]; if (q === 0) { a[0] = -20.5; a[1] = -29; }
    wall(G, a, b, () => -44, () => 23.4, n, { nu: 14, nv: 26, base: COLD }); const c = pt(m, Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)), tx = n[2], tz = -n[0]; if (q > 0) for (const s of [-1, 1]) lancet(k, G, c[0] + tx * s * 3.7, 4.5, c[1] + tz * s * 3.7, n[0], n[2], 4.2, 13, COLD);
    const N = 9; k.roof.at().sheet(8, N, (u, v) => { const x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u), t = v; return [x * 1.02 * (1 - t), 23.4 + 17 * pointed(1 - t), z * 1.02 * (1 - t)]; }, (p) => [p[0], 20, p[2]], { uv: (u, v) => [u * 9, v * 11], col: weather(ROOF, 0.5) });
    G.at((a[0] + b[0]) / 2, 23.2, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])).tint(COLD, 1.2).box(0, 0, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), 0.8, 1.4); G.at(); }
  for (const a of ang.slice(1)) { const [x, z] = pt(a, R + 0.6); G.at().tint(COLD).lathe(x, -44, z, [[2.4, 0], [2.0, 44], [1.7, 58], [1.9, 58.4], [1.3, 68], [1.6, 68.6], [0, 78]], 8, { flat: true, col: weather(COLD) }); const r: P[] = []; for (let q = 0; q <= 14; q++) { const t = q / 14; r.push([x * (1 - t), 23.8 + 17 * pointed(1 - t), z * (1 - t)]); } G.tint(COLD, 1.1).tube(r, 0.42, 6); }
  G.at().tint(COLD).lathe(0, 39.6, 0, [[3.2, 0], [2.8, 1], [2.2, 1.4], [2.0, 7], [2.5, 7.6], [0.3, 20], [0.7, 20.6], [0, 23]], 8, { flat: true });
}
