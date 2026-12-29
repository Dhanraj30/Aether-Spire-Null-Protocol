import { Color3, Vector3 } from '@babylonjs/core';

/**
 * Light from the actual sky, by direction: six colours (+x -x +y -y +z -z) that tint the painted ambient colours.
 * They are ratios around 1, so a floor's own shadow tint keeps its brightness and only gains direction.
 */
export const skyLight = {
  cube: Array.from({ length: 6 }, () => new Color3(1, 1, 1)),
  /** 0 under a roof .. 1 under the open sky. */
  amount: 1,
};
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
const lum = (c: Color3) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
/** Gathers the sky over the hemisphere each axis faces. sky(dir) is asked for directions above the horizon only. */
export function gatherSky(sky: (d: Vector3) => Color3, ground: Color3): void {
  const e = AX.map(() => new Color3(0, 0, 0)), w = AX.map(() => 0), d = new Vector3(), N = 400;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; d.set(Math.cos(a) * r, y, Math.sin(a) * r);
    const c = y > 0 ? sky(d) : ground;
    AX.forEach((n, k) => { const q = d.x * n[0] + d.y * n[1] + d.z * n[2]; if (q > 0) { e[k].addInPlace(c.scale(q)); w[k] += q; } });
  }
  e.forEach((c, k) => c.scaleInPlace(1 / w[k]));
  const side = [0, 1, 4, 5].reduce((s, k) => s.add(e[k].scale(0.25)), new Color3(0, 0, 0)), sl = lum(side);
  // Sides keep their own share of light and hue; up and down only take hue, their level is already in the painted colours.
  e.forEach((c, k) => {
    const o = skyLight.cube[k], vertical = k === 2 || k === 3, l = vertical ? lum(c) : sl, m = vertical ? 0.55 : 1.35;
    const f = (v: number, avg: number) => Math.min(1.5, Math.max(0.62, 1 + (v / Math.max(l, 1e-3) - (vertical ? 1 : avg / Math.max(sl, 1e-3))) * m));
    o.set(f(c.r, side.r), f(c.g, side.g), f(c.b, side.b));
  });
}
export function neutralSky(): void { for (const c of skyLight.cube) c.set(1, 1, 1); }
