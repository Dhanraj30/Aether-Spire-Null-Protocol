import type { Entity, SimState } from './types';

/**
 * How fast the whole fight runs while one of the big moves is shown. Everybody slows down together, so nothing about the
 * fight itself changes: only the picture gives the eye time to follow. Shares of the move's length: from, to, speed.
 */
const SHOW: Record<string, readonly [from: number, to: number, speed: number]> = {
  heavy: [0.4, 0.95, 0.42], slash: [0.08, 0.97, 0.6], zed: [0.05, 0.97, 0.66], cross: [0.05, 0.97, 0.8], burst: [0, 0.98, 0.56],
};
const SCENE = { vanish: 0.46, sky: 0.58, clash: 1 } as const, FINISHER = 0.7;
/** The speed the present moment asks for; 1 is normal. */
export function paceOf(s: Pick<SimState, 'timeScale' | 'finisher' | 'art'> & { player: Pick<Entity, 'action'> }): number {
  if (s.timeScale < 1) return 1; // already slow
  if (s.finisher) return FINISHER;
  if (s.art) return SCENE[s.art.kind];
  const a = s.player.action, w = a.name === 'skill' ? SHOW[a.variant ?? ''] : undefined, k = a.t / (a.dur || 1);
  return w && k >= w[0] && k < w[1] ? w[2] : 1;
}
export class Tempo {
  now = 1;
  /** Falls quickly and comes back gently. Time cannot slow down for one alone, so never with friends (`off`). */
  step(s: Parameters<typeof paceOf>[0], real: number, off: boolean): number {
    const to = off ? 1 : paceOf(s); this.now += (to - this.now) * (1 - Math.exp(-real * (to < this.now ? 24 : 8))); if (Math.abs(to - this.now) < 0.004) this.now = to; return this.now;
  }
}
