/** The middle line of a forest path: a smooth curve through the given points, sampled every half metre. Plain numbers. */
export interface Way {
  line: { x: number; z: number; s: number }[]; len: number;
  /** Metres off the line (positive to the right) and metres along it. */ at(x: number, z: number): { d: number; s: number };
  /** The point s metres along and d metres to the right, and the way's direction there. */ along(s: number, d: number): [x: number, z: number, yaw: number];
}
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function wayOf(P: readonly (readonly [number, number])[]): Way {
  const line: Way['line'] = [], pt = (k: number) => P[clamp(k, 0, P.length - 1)]; let len = 0;
  for (let k = 0; k < P.length - 1; k++) {
    const [a, b, c, d] = [pt(k - 1), pt(k), pt(k + 1), pt(k + 2)], n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.5));
    for (let q = 0; q < n + (k === P.length - 2 ? 1 : 0); q++) { const t = q / n, f = (i: 0 | 1) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t), x = f(0), z = f(1), l = line[line.length - 1]; if (l) len += Math.hypot(x - l.x, z - l.z); line.push({ x, z, s: len }); }
  }
  return {
    line, len,
    at(x, z) { let b = 0, m = 1e9; for (let k = 0; k < line.length; k += 6) { const q = (line[k].x - x) ** 2 + (line[k].z - z) ** 2; if (q < m) { m = q; b = k; } } let d = 1e9, s = 0; for (let k = Math.max(1, b - 7); k <= Math.min(line.length - 1, b + 7); k++) { const A = line[k - 1], B = line[k], dx = B.x - A.x, dz = B.z - A.z, L = dx * dx + dz * dz || 1, t = clamp(((x - A.x) * dx + (z - A.z) * dz) / L), q = Math.hypot(x - A.x - dx * t, z - A.z - dz * t); if (q < Math.abs(d)) { d = q * (dx * (z - A.z) - dz * (x - A.x) > 0 ? -1 : 1); s = lerp(A.s, B.s, t); } } return { d, s }; },
    along(s, d) { const k = clamp(Math.round((s / len) * (line.length - 1)), 1, line.length - 1); let i = k; while (i > 1 && line[i - 1].s > s) i--; while (i < line.length - 1 && line[i].s < s) i++; const A = line[i - 1], B = line[i], n = Math.hypot(B.x - A.x, B.z - A.z) || 1, dx = (B.x - A.x) / n, dz = (B.z - A.z) / n, q = clamp(s - A.s, -2, n + 2); return [A.x + dx * q + dz * d, A.z + dz * q - dx * d, Math.atan2(dx, dz)]; },
  };
}
/** Fetches a file; two more tries when the connection fails, stalls or is cut off. */
export async function grab(url: string): Promise<Blob> {
  for (let k = 0; ; k++) try { const r = await fetch(url, { signal: AbortSignal.timeout(25000), cache: k ? 'reload' : 'default' }); if (!r.ok) throw new Error(`${r.status} ${url}`); return await r.blob(); } catch (e) { if (k >= 2) throw e; await new Promise((d) => setTimeout(d, 700 + k * 1800)); }
}
