import { Bind, Clay, Col, smooth, V } from './sculpt';

/** Smooth hand-over between two joints across a hinge plane. */
export const hinge = (a: number, b: number, at: V, dir: V, w: number): Bind => (p) => { const t = smooth(-w, w, (p[0] - at[0]) * dir[0] + (p[1] - at[1]) * dir[1] + (p[2] - at[2]) * dir[2]); return [a, 1 - t, b, t]; };
/** Armoured fist closed round a grip that runs along local Z. Also used by the sentinel. */
export function hand(c: Clay, wr: V, fist: number, bw: number, b1: number, b2: number, col: { palm: Col; plate: Col; edge: Col; claw?: Col }, s: number) {
  const g = fist * s, y = wr[1], x = wr[0], z = wr[2], w = fist * 0.62;
  c.set({ bone: bw, cell: 0 });
  c.loft([[x + 0.02, y + 0.03, z], [x + 0.045, y - g * 0.5, z], [x + 0.05, y - g * 0.95, z]], { rx: [fist * 0.36, fist * 0.36, fist * 0.25], rf: [fist * 0.5, w, w * 1.02], pow: 3, seg: 10, rings: 5, col: col.palm });
  c.shell((u, v) => [x + fist * (0.42 + 0.12 * (1 - u * u)) + 0.02, y + 0.02 - v * g * 0.95, z + u * w * 1.05], { nu: 4, nv: 3, th: 0.025, trim: 0.016, trimH: 0.008, bevel: 0.008, col: col.plate, trimCol: col.edge, out: [1, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const fz = z + (i - 1.5) * w * 0.5, r = fist * 0.16;
    c.loft([[x + 0.055, y - g * 0.86, fz], [x + 0.05, y - g * 1.28, fz], [x - 0.02, y - g * 1.52, fz]], { rx: r * 1.05, pow: 3, seg: 7, rings: 3, bone: b1, cap: 'flat', col: col.plate });
    c.loft([[x - 0.0, y - g * 1.52, fz], [x - 0.1, y - g * 1.42, fz], [x - 0.11, y - g * 1.05, fz]], { rx: [r, r * 0.95, r * 0.6], pow: 3, seg: 7, rings: 3, bone: b2, cap: 'flat', col: col.palm });
    c.horn([[x + 0.07, y - g * 0.86, fz], [x + 0.11, y - g * 0.9, fz], [x + 0.14, y - g * 1.0, fz]], r * 0.8, { facets: 4, rings: 3, bone: bw, col: col.edge });
  }
  if (col.claw) for (let i = 0; i < 4; i++) { const fz = z + (i - 1.5) * w * 0.5; c.horn([[x - 0.1, y - g * 1.12, fz], [x - 0.09, y - g * 0.86, fz], [x - 0.04, y - g * 0.66, fz]], fist * 0.13, { rings: 4, seg: 6, bone: b2, col: col.claw }); }
  c.loft([[x - 0.02, y - g * 0.35, z + w * 0.8], [x - 0.09, y - g * 0.75, z + w * 1.15], [x - 0.08, y - g * 1.1, z + w * 0.9]], { rx: [fist * 0.2, fist * 0.18, fist * 0.12], pow: 3, seg: 7, rings: 4, bone: bw, col: col.plate });
}

