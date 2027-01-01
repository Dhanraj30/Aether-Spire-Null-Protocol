/**
 * Ground height under a point, for everything that is drawn. The simulation itself is flat: it only knows x and z.
 * Each floor sets its own function while it is loaded.
 */
type Height = (x: number, z: number) => number;
const flat: Height = () => 0;
let now: Height = flat;
export const groundAt: Height = (x, z) => now(x, z);
/** Height a body is measured from: the ground, or the body itself while it glides, because the land drops away below. */
export const baseOf = (e: { x: number; z: number; fly?: boolean; air?: number }): number => now(e.x, e.z) + (e.fly ? e.air ?? 0 : 0);
const ease = (u: number) => u * u * (3 - 2 * u);
/** How far a body is turned over by its tumble: forward (x) and sideways (z), and the height it turns about. */
export function turned(e: { tumble?: { kind: string; t: number; dur: number }; eyes?: boolean }): { x: number; z: number; y: number } {
  const q = e.tumble; TURN.x = TURN.z = 0; TURN.y = 1.05; if (!q || q.kind === 'plant' || e.eyes) return TURN;
  const a = Math.PI * 2 * ease(Math.max(0, Math.min(1, q.t / q.dur))); if (q.kind === 'left') TURN.z = a; else if (q.kind === 'right') TURN.z = -a; else TURN.x = a; if (q.kind === 'roll') TURN.y = 0.5; return TURN;
}
const TURN = { x: 0, z: 0, y: 1 };
export function setGround(h?: Height): void { now = h ?? flat; }
