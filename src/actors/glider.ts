import { Color3, Mesh, Matrix, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type Material } from '@babylonjs/core';
import { groundAt, turned } from '../core/height';
import type { Entity } from '../core/types';
import type { ActorView } from './types';
import type { Stage } from '../render/stage';
import { toon } from '../render/toon';
import { hex, Kit, mix, mul, type P3, type RGB } from '../world/floor1-geo';

/** A cloth wing on ash spars, in the colours of whoever hangs from it. */
export interface Glider { sync(e: Entity, a: ActorView | undefined, dt: number, time: number): void; dispose(): void }
const M = new Matrix(), HELD = new Vector3(), GRIP = new Vector3(), SPAN = 2.5, CREAM = hex('#f6e7c8'), WOOD = hex('#8a5c40'), GOLD = hex('#e6b45e');

/** A point of the wing: s from tip to tip, c from the front edge to the back. y = 0 at the middle of the front edge. */
const wing = (s: number, c: number): P3 => {
  const a = Math.abs(s), front = 0.62 - a * a * 0.72, long = 1.42 * (1 - a ** 2.6 * 0.72), scallop = 0.1 * Math.abs(Math.sin(a * 4 * Math.PI)) * c;
  return [s * SPAN * (1 - a * a * 0.05), 0.34 * (1 - a * a) - 0.34 + a * 0.16 + Math.sin(Math.min(1, c * 1.15) * Math.PI) * 0.15 * (1 - a * 0.5) - c * 0.12, front - c * (long - scallop)];
};
/** Two threads of white air that the wing tips draw when it goes fast, leans or rolls. */
function threads(stage: Stage) {
  const N = 30, { scene } = stage, m = new Mesh('glider-air', scene), d = new VertexData(), pos = new Float32Array(N * 12), col = new Float32Array(N * 16).fill(1), ix: number[] = [], tips = Array.from({ length: 2 }, () => Array.from({ length: N }, () => new Vector3())), str = new Float32Array(N), D = new Vector3(), T = new Vector3();
  for (let s = 0; s < 2; s++) for (let i = 0; i < N - 1; i++) { const a = (s * N + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  d.positions = pos; d.colors = col; d.indices = ix; d.applyToMesh(m, true); const mat = new StandardMaterial('glider-air', scene); mat.disableLighting = true; mat.emissiveColor = new Color3(1, 0.98, 0.94); mat.backFaceCulling = false; mat.disableDepthWrite = true; m.material = mat; m.hasVertexAlpha = true; m.alwaysSelectAsActiveMesh = true; m.isPickable = false; m.setEnabled(false);
  let n = 0;
  return {
    step(W: Matrix, k: number) {
      for (let s = 0; s < 2; s++) { const t = tips[s], o = t.pop()!; t.unshift(Vector3.TransformCoordinatesFromFloatsToRef((s ? 1 : -1) * SPAN * 0.95, -0.1, -0.5, W, o)); if (!n) for (const q of t) q.copyFrom(o); }
      str.copyWithin(1, 0); str[0] = n ? k : 0; n++; let most = 0; for (const v of str) most = Math.max(most, v); m.setEnabled(most > 0.02); if (most <= 0.02) return; const eye = scene.activeCamera!.globalPosition;
      for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) {
        const t = tips[s], p = t[i], a = t[Math.max(0, i - 1)], b = t[Math.min(N - 1, i + 1)]; a.subtractToRef(b, D); p.subtractToRef(eye, T); Vector3.CrossToRef(D, T, T); const f = 1 - i / (N - 1), w = (0.018 + 0.03 * (1 - f)) / (T.length() || 1), j = (s * N + i) * 2;
        for (const e of [0, 1]) { const g = e ? w : -w; pos[(j + e) * 3] = p.x + T.x * g; pos[(j + e) * 3 + 1] = p.y + T.y * g; pos[(j + e) * 3 + 2] = p.z + T.z * g; col[(j + e) * 4 + 3] = str[i] * f * 0.7; }
      }
      m.updateVerticesData(VertexBuffer.PositionKind, pos); m.updateVerticesData(VertexBuffer.ColorKind, col);
    },
    hide() { if (n) { n = 0; str.fill(0); m.setEnabled(false); } }, dispose() { m.dispose(); mat.dispose(); },
  };
}
export function createGlider(stage: Stage, color: string): Glider {
  const { scene, shadows } = stage, k = new Kit('glider'), root = new TransformNode('glider', scene), main = hex(color), dark = mul(main, 0.72);
  const mats: Record<string, Material> = { sail: toon(scene, 'glider-cloth', '#ffffff', { rim: 0.35, rough: 0.9 }), spar: toon(scene, 'glider-wood', '#ffffff', { rim: 0.3, rough: 0.6 }) };
  const dye = (u: number, v: number, under: boolean): RGB => { const a = Math.abs(u * 2 - 1); let c: RGB = a > 0.2 && a < 0.3 ? CREAM : a > 0.86 ? GOLD : v > 0.9 ? CREAM : mix(main, dark, a * 0.7); if (Math.abs(Math.hypot((u * 2 - 1) * 2.3, (v - 0.45) * 1.5) - 0.24) < 0.045) c = GOLD; return under ? mul(c, 0.78) : c; };
  for (const up of [1, -1]) k.surf('sail', 48, 12, (u, v) => { const p = wing(u * 2 - 1, v); p[1] += up * 0.008; return p; }, { side: [0, up, 0], ink: 0, tint: (u, v) => dye(u, v, up < 0) });
  const line = (f: (t: number) => P3, n: number, r: number, c: RGB) => { for (let i = 0; i < n; i++) k.rod('spar', f(i / n), f((i + 1) / n), r, 6, { color: c, ink: 0 }); };
  line((t) => wing(t * 2 - 1, 0), 16, 0.028, WOOD); for (const s of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) line((t) => { const p = wing(s, t); p[1] -= 0.02; return p; }, 6, 0.015, WOOD);
  // The bar hangs 0.55 below the wing; the hands close round it.
  const bar = -0.52; for (const s of [-1, 1]) { k.rod('spar', [s * 0.3, bar, 0.14], wing(s * 0.2, 0.08), 0.018, 6, { color: WOOD }); k.rod('spar', [s * 0.3, bar, 0.14], wing(s * 0.2, 0.75), 0.014, 6, { color: WOOD }); k.rod('spar', [s * 0.13, bar, 0.14], [s * 0.3, bar, 0.14], 0.026, 7, { color: mul(CREAM, 0.7) }); }
  k.rod('spar', [-0.42, bar, 0.14], [0.42, bar, 0.14], 0.019, 7, { color: WOOD });
  const meshes: Mesh[] = k.build(scene, mats, null, root).meshes; for (const m of meshes) { m.unfreezeWorldMatrix(); m.doNotSyncBoundingInfo = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = true; }
  const air = threads(stage); let out = 0, snap = 0, roll = 0, nose = 0, last = 0, shown = false; root.setEnabled(false);
  const show = (on: boolean) => { if (on === shown) return; shown = on; root.setEnabled(on); for (const m of meshes) { if (on) shadows.addShadowCaster(m, false); else shadows.removeShadowCaster(m, false); } };
  return {
    sync(e, a, dt, time) {
      // It waits for the somersault, then snaps open a little too far and settles.
      const q = e.tumble, to = e.glide && !(q?.kind === 'open' && q.t < q.dur * 0.55) ? 1 : 0, h = Math.min(dt, 0.04); if (to) { snap += ((1 - out) * 320 - snap * 21) * h; out = Math.max(0, out + snap * h); } else { snap = 0; out *= Math.exp(-dt * 16); }
      show(out > 0.03 && (!!e.fly || !to)); if (!shown) { air.hide(); return; }
      const y = groundAt(e.x, e.z) + (e.air ?? 0), sink = dt > 0 ? (y - last) / dt : 0, k = 1 - Math.exp(-dt * 5); last = y;
      roll += (-(e.bank ?? 0) * 0.42 - roll) * k; nose += (Math.max(-0.3, Math.min(0.3, -sink * 0.06)) + (e.dive ?? 0) * 0.16 - nose) * k; const o = turned(e), z = o.z, x = q?.kind === 'open' ? o.x - (o.x > 3.2 ? Math.PI * 2 : 0) : 0;
      root.rotation.set(nose + x + Math.sin(time * 2.3) * 0.012, e.yaw, roll + z + Math.sin(time * 1.3) * 0.02); root.scaling.set(out * (1 + 0.012 * Math.sin(time * 9)), 0.3 + 0.7 * out, 0.5 + 0.5 * out);
      // The bar lies in the hands, wherever the body swings.
      if (a?.grip) a.grip(GRIP); else GRIP.set(e.x, y + 1.9, e.z);
      Matrix.RotationYawPitchRollToRef(root.rotation.y, root.rotation.x, root.rotation.z, M); HELD.set(0, bar * root.scaling.y, 0.14 * root.scaling.z); Vector3.TransformCoordinatesToRef(HELD, M, HELD); GRIP.subtractToRef(HELD, root.position); root.computeWorldMatrix(true);
      if (dt > 0) air.step(root.getWorldMatrix(), !e.glide || out < 0.8 ? 0 : Math.min(1, Math.max(0, (e.speed - 9.3) / 3) + Math.abs(e.bank ?? 0) * 0.45 + (z ? 1 : 0)));
    },
    dispose() { show(false); air.dispose(); for (const m of meshes) m.dispose(); for (const m of Object.values(mats)) m.dispose(); root.dispose(); },
  };
}
