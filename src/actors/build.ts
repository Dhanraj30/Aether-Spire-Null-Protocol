import type { BuildId } from '../core/types';

/**
 * Different bodies out of one: every corner is moved in the pose the body was modelled in, by the bones it hangs on.
 * Girth of chest, waist, hips, arms, legs and neck (1 = as modelled), sh: how far the arms stand out, belly: metres to the front, head: size of the head.
 */
export interface Build { sh: number; chest: number; waist: number; hip: number; arm: number; leg: number; neck: number; belly: number; head: number }
export const BUILDS: Record<BuildId, Build | null> = {
  plain: null,
  slim: { sh: 0.95, chest: 0.92, waist: 0.9, hip: 0.92, arm: 0.88, leg: 0.9, neck: 0.95, belly: 0, head: 1 },
  broad: { sh: 1.12, chest: 1.12, waist: 1.08, hip: 1.05, arm: 1.2, leg: 1.1, neck: 1.1, belly: 0, head: 0.98 },
  stout: { sh: 1.06, chest: 1.12, waist: 1.28, hip: 1.2, arm: 1.16, leg: 1.14, neck: 1.1, belly: 0.05, head: 1 },
  giant: { sh: 1.24, chest: 1.24, waist: 1.18, hip: 1.12, arm: 1.38, leg: 1.22, neck: 1.2, belly: 0.015, head: 0.93 },
  small: { sh: 0.98, chest: 1.02, waist: 1.06, hip: 1.1, arm: 1, leg: 1.04, neck: 0.98, belly: 0, head: 1.05 },
  reed: { sh: 0.9, chest: 0.85, waist: 0.82, hip: 0.86, arm: 0.78, leg: 0.84, neck: 0.9, belly: 0, head: 0.96 },
  lean: { sh: 1.04, chest: 0.96, waist: 0.88, hip: 0.92, arm: 0.96, leg: 0.93, neck: 0.97, belly: 0, head: 0.98 },
  wiry: { sh: 1, chest: 0.91, waist: 0.84, hip: 0.89, arm: 1, leg: 0.88, neck: 0.95, belly: 0, head: 1.05 },
  strong: { sh: 1.15, chest: 1.08, waist: 1.04, hip: 1.05, arm: 1.26, leg: 1.16, neck: 1.1, belly: 0, head: 0.96 },
};
/** Where the joints are in the pose the bodies were modelled in, metres. */
export interface Joints { arm: [number, number]; elbow: [number, number]; hand: [number, number] }
export const JOINTS: Record<'man' | 'woman', Joints> = { man: { arm: [0.17, 1.34], elbow: [0.33, 1.16], hand: [0.5, 0.98] }, woman: { arm: [0.15, 1.35], elbow: [0.32, 1.17], hand: [0.47, 1] } };
const mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Girth of the trunk at a height. */
export const girth = (b: Build, y: number) => { const row: [number, number][] = [[0.94, b.hip], [1.08, b.waist], [1.26, b.chest], [1.37, b.chest], [1.45, b.neck], [1.52, 1]]; if (y <= row[0][0]) return row[0][1]; for (let i = 1; i < row.length; i++) if (y < row[i][0]) return mix(row[i - 1][1], row[i][1], ease(row[i - 1][0], row[i][0], y)); return 1; };
/** part: what share of the corner hangs on the arms and on the legs, the rest on the trunk; loose: skirts and coat tails go with the hips, not with one leg. */
export function bend(b: Build, J: Joints, x: number, y: number, z: number, arm: number, leg: number, loose: boolean, out: number[]): void {
  const s = Math.sign(x) || 1, g = girth(b, y), zc = 0.02, trunk = 1 - arm - leg;
  let ox = x * g * trunk, oy = y * trunk, oz = (zc + (z - zc) * g + b.belly * Math.exp(-(((y - 1.07) / 0.11) ** 2)) * ease(0, 0.1, z)) * trunk;
  if (arm > 0) {
    // Thicker about the line from shoulder to wrist, back to its own size at the hand; the shoulder itself moves out.
    const ax = Math.abs(x), low = ax > J.elbow[0], p = low ? J.elbow : J.arm, q = low ? J.hand : J.elbow, dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(-0.5, Math.min(1, ((ax - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy))), cx = p[0] + dx * t, cy = p[1] + dy * t;
    const along = low ? 1 + t : Math.max(0, t), k = mix(b.arm, 1, ease(1.35, 1.95, along)), away = J.arm[0] * (b.sh - 1) * (1 - ease(0.2, 1.1, along));
    ox += s * (cx + (ax - cx) * k + away) * arm; oy += (cy + (y - cy) * k) * arm; oz += (z * k) * arm;
  }
  if (leg > 0) { const k = loose ? b.hip : mix(1, b.leg, ease(0.08, 0.3, y)), cx = loose ? 0 : s * 0.095 * mix(1, b.hip, 0.5); ox += (loose ? x * k : cx + (x - s * 0.095) * k) * leg; oy += y * leg; oz += (zc + (z - zc) * k) * leg; }
  out[0] = ox; out[1] = oy; out[2] = oz;
}
