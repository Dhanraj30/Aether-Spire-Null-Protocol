import type { FloorId } from '../core/types';

/** The three signs, by stone: DUNGEON.stones[k] carries sign k. */
export const SIGNS = ['the flame', 'the wave', 'the star'] as const;
/** The order in which each floor's seal wants its stones woken. The seal itself shows it, one sign after another. */
export const ORDER: Record<FloorId, readonly number[]> = { 1: [1, 0, 2], 22: [2, 0, 1], 41: [1, 2, 0], 75: [0, 2, 1] };

/** The seal of one floor: three stones, woken in the right order. A wrong one lets all of them sleep again. */
export class Seal {
  lit: number[] = [];
  constructor(readonly floor: FloorId, public open = false) { if (open) this.lit = [...ORDER[floor]]; }
  touch(k: number): 'lit' | 'open' | 'wrong' | 'idle' {
    if (this.open || this.lit.includes(k)) return 'idle';
    if (ORDER[this.floor][this.lit.length] !== k) { this.lit = []; return 'wrong'; }
    this.lit.push(k); if (this.lit.length < 3) return 'lit'; this.open = true; return 'open';
  }
}
