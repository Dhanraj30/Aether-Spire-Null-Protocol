import type { Entity } from '../core/types';

/** near: an aware enemy this close draws the blade; keep: it has to be further off than this before calm begins. */
export const ARMED = { near: 11, keep: 15, linger: 4.5 };
const FIGHTING = new Set(['skill', 'attack', 'windup', 'parry', 'dodge', 'dash', 'hurt', 'stagger', 'downed', 'death']);

/** What the rule looks at. foe: distance to the nearest enemy that has noticed someone, Infinity without one. */
export interface Threat { who: Entity; locked: boolean; boss: boolean; finisher: boolean; foe: number }

/**
 * Seconds until the sword may go back into its scabbard; above zero it is out. Any sign of a fight fills the time up
 * again, so it is never put away in the middle of one, and the wider `keep` range stops it flickering at the edge.
 */
export function readiness(left: number, t: Threat, dt: number): number {
  const range = left > 0 ? ARMED.keep : ARMED.near;
  if (t.locked || t.boss || t.finisher || t.foe < range || FIGHTING.has(t.who.action.name)) return ARMED.linger;
  return Math.max(0, left - dt);
}
