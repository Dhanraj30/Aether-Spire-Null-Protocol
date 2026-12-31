/** Whoever walks through grass: eight circles x, y, z, strength. main.ts fills them in every frame, the meadow's shader reads them. */
const N = 8, TRAIL = 3;
export const tread = { n: N, at: new Float32Array(N * 4) };
interface Walker { id: number | string; x: number; y: number; z: number; r: number }
const steps: { x: number; y: number; z: number; age: number }[] = [];

/** The player comes first and leaves a trail that rises again; then the others, nearest first. */
export function walk(player: Walker, others: Walker[], dt: number): void {
  const a = tread.at; a.fill(0); a.set([player.x, player.y, player.z, player.r], 0);
  for (const s of steps) s.age += dt; while (steps.length && (steps[0].age > 2.2 || steps.length > TRAIL)) steps.shift();
  const l = steps[steps.length - 1]; if (!l || Math.hypot(l.x - player.x, l.z - player.z) > 0.7) steps.push({ x: player.x, y: player.y, z: player.z, age: 0 });
  let i = 1; for (const s of steps) { if (i > TRAIL) break; const k = 1 - s.age / 2.2; a.set([s.x, s.y, s.z, player.r * 0.85 * k * k], i++ * 4); }
  i = 1 + TRAIL; const near = others.map((o) => ({ o, d: Math.hypot(o.x - player.x, o.z - player.z) })).filter((q) => q.d < 24).sort((p, q) => p.d - q.d);
  for (const { o } of near) { if (i >= N) break; a.set([o.x, o.y, o.z, o.r], i++ * 4); }
}
