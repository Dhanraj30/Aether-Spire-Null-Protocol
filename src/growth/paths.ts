import type { Perks, SkillId } from '../core/types';

/** Weapon paths. A path works while a blade that belongs to it is in hand. */
export type PathId = 'edge' | 'wind' | 'oath';
export interface PathNode {
  id: string; name: string; desc: string; cost: number; tier: 1 | 2 | 3;
  damage?: Partial<Record<SkillId, number>>; perks?: Partial<Perks>; parry?: number; hp?: number;
}
export const PATHS: Record<PathId, { name: string; about: string; nodes: PathNode[] }> = {
  edge: { name: 'Path of the Edge', about: 'Long cuts, chained.', nodes: [
    { id: 'e1', tier: 1, cost: 1, name: 'Long Line', desc: 'Meteor Line cuts 15 % deeper', damage: { slash: 0.15 } },
    { id: 'e2', tier: 1, cost: 1, name: 'Third Arc', desc: 'Tri-Arc Rush cuts 15 % deeper', damage: { zed: 0.15 } },
    { id: 'e3', tier: 2, cost: 1, name: 'Follow Through', desc: 'Breaking Blow lands 25 % harder', damage: { heavy: 0.25 } },
    { id: 'e4', tier: 2, cost: 1, name: 'Even Breath', desc: 'Skills are ready 20 % sooner', perks: { cooldown: 0.2 } },
    { id: 'e5', tier: 3, cost: 2, name: 'Falling Star', desc: 'The last skill of a combo gains another 30 %', perks: { combo: 0.3 } },
  ] },
  wind: { name: 'Path of the Wind', about: 'Never where the blow lands.', nodes: [
    { id: 'w1', tier: 1, cost: 1, name: 'Light Step', desc: 'Dodging costs 25 % less stamina', perks: { dodgeCost: 0.25 } },
    { id: 'w2', tier: 1, cost: 1, name: 'Quick Hands', desc: 'Quick Cut lands 25 % harder', damage: { basic: 0.25 } },
    { id: 'w3', tier: 2, cost: 1, name: 'Deep Breath', desc: 'Stamina returns 30 % faster', perks: { stamina: 0.3 } },
    { id: 'w4', tier: 2, cost: 1, name: 'Slipstream', desc: 'After a perfect dodge the next strike gains 40 %', perks: { slipstream: 0.4 } },
    { id: 'w5', tier: 3, cost: 2, name: 'Second Wind', desc: 'A perfect dodge heals 4 % of your health', perks: { secondWind: 0.04 } },
  ] },
  oath: { name: 'Path of the Oath', about: 'Stand, and answer.', nodes: [
    { id: 'o1', tier: 1, cost: 1, name: 'Steady Guard', desc: 'Aegis Ring stays up a little longer', parry: 0.04 },
    { id: 'o2', tier: 1, cost: 1, name: 'Thick Cloth', desc: '20 more health', hp: 20 },
    { id: 'o3', tier: 2, cost: 1, name: 'The Answer', desc: 'Counters land 30 % harder', damage: { circle: 0.3 } },
    { id: 'o4', tier: 2, cost: 1, name: 'Shared Burden', desc: 'The strike after a switch gains another 30 %', perks: { switchBonus: 0.3 } },
    { id: 'o5', tier: 3, cost: 2, name: 'The Vow', desc: 'Null Cascade charges 30 % faster', perks: { burst: 0.3 } },
  ] },
};
export const PATH_OF: Record<string, PathId> = {
  wayfarer: 'edge', cinderbrand: 'edge', nulledge: 'edge', rimeheart: 'oath', driftfang: 'wind', waymark: 'edge',
  hartsong: 'wind', tidewake: 'wind', duskwing: 'wind',
  unsigned: 'oath', lastlight: 'oath', nightlamp: 'oath',
};
export const NODES: Record<string, PathNode & { path: PathId }> = Object.fromEntries((Object.keys(PATHS) as PathId[]).flatMap((path) => PATHS[path].nodes.map((n) => [n.id, { ...n, path }])));
/** The upper tiers open one after the other. */
export const opened = (id: string, has: string[]): boolean => { const n = NODES[id]; return n.tier === 1 || has.some((h) => NODES[h]?.path === n.path && NODES[h].tier === n.tier - 1); };
export const spent = (has: string[]): number => has.reduce((a, h) => a + (NODES[h]?.cost ?? 0), 0);
