import type { Archetype, AttackId, Difficulty, FloorId, SkillId } from '../core/types';

export const TIME = { maxStep: 0.05, subStep: 1 / 60, assistScale: 0.3, assistReal: 0.3 };

export const PLAYER = {
  radius: 0.45, walk: 5, sprint: 7.5, recoverMove: 0.45, turn: 14,
  dodgeDist: 3.6, dodgeDur: 0.34, dodgeInvuln: 0.3, dodgeGap: 0.12, dodgeCancelRecover: 0.45,
  dashCap: 9, basicLunge: 2.4, emptyStep: 1.4, chase: 6,
  bufferTime: 1.3, recover: 0.9, recoverBasic: 0.25, recoverHeavy: 0.5, recoverWhiff: 0.55, recoverParry: 0.2,
  hurtDur: 0.22, staggerDur: 0.45, downTime: 3, townRegen: 0.15,
  healFrac: 0.45, potions: 3, maxPotions: 5, sealedPotion: 0.5,
  warps: 1, maxWarps: 3, warpChannel: 0.8, pickupReach: 1.1,
  parryExtend: 0.45, parryHold: 0.38, streakGoal: 15,
  burstInvuln: 0.9, lockRange: 11, lockBreak: 15, npcReach: 2.4, npcArc: 1.2,
  switchBonus: 1.6,
};
/** Damage per hit, reach beyond the target's body, half-arc in radians. */
export const SKILL_HIT: Record<SkillId, { dmg: number; reach: number; arc: number; meter: number }> = {
  basic:  { dmg: 4, reach: 2.4, arc: 1.2, meter: 0.012 },
  heavy:  { dmg: 15, reach: 2.9, arc: 1.3, meter: 0.02 },
  slash:  { dmg: 6, reach: 2.7, arc: 1.1, meter: 0.012 },
  zed:    { dmg: 4.9, reach: 2.7, arc: 1.5, meter: 0.01 },
  circle: { dmg: 12, reach: 3.4, arc: 3.2, meter: 0.02 },
  cross:  { dmg: 3.2, reach: 2.8, arc: 1.4, meter: 0.004 },
  burst:  { dmg: 7.5, reach: 5.0, arc: 3.2, meter: 0 },
};
/** Seconds from the start of a skill until it can be drawn again. Too early, it comes out as a plain cut. */
export const COOLDOWN: Partial<Record<SkillId, number>> = { slash: 1.8, zed: 2.2, cross: 7 };
export const STAMINA = { dodge: 0.22, heavy: 0.28, least: 0.08, regen: 0.36, wait: 0.7, perfect: 0.22, parry: 0.12 };
/** Chains: the last skill of a row lands harder. `gap` is the pause allowed between two of them. */
export const CHAIN = { gap: 1.9 };
export const COMBOS: { name: string; seq: SkillId[]; bonus: number }[] = [
  { name: 'Falling Star', seq: ['slash', 'zed', 'heavy'], bonus: 1.7 },
  { name: 'Twin Eclipse', seq: ['cross', 'heavy'], bonus: 1.6 },
  { name: 'Gatebreaker', seq: ['basic', 'basic', 'heavy'], bonus: 1.5 },
  { name: 'Rising Tide', seq: ['basic', 'slash', 'zed'], bonus: 1.3 },
];
/** Two as One: the partner's part in the burst, from a bond of 40 on. */
export const JOINT = { dash: 0.22, dur: 0.95, hits: [0.25, 0.5, 0.78], dmg: 5 };
export const FINISH = { stun: 7, reach: 14, dur: 2.7, blow: 0.8, dmg: 60, close: 0.22 };
/** How the two leads differ in the player's hands. */
export const LEADS: Partial<Record<Archetype, { damage: Partial<Record<SkillId, number>>; parry: number; stamina: number; reach: number }>> = {
  hero: { damage: {}, parry: 0, stamina: 1, reach: 0 },
  vanguard: { damage: { basic: 1.2, slash: 1.05, heavy: 0.8, circle: 1.15 }, parry: 0.06, stamina: 1.2, reach: 0.25 },
};
/** Crystals on the walkway, away from its centre line. */
export const PICKUPS: { kind: 'heal' | 'warp'; x: number; z: number }[] = [
  { kind: 'heal', x: -8.6, z: -44 }, { kind: 'heal', x: 8.6, z: -35 }, { kind: 'warp', x: -8.2, z: -25 },
];
export const METER = { perfectDodge: 0.2, parry: 0.05 };
export const DAMAGE = { variance: 0.08, open: 1.35, guarded: 0.4, whiffCounter: 0.5 };

export const PARTNER = {
  radius: 0.42, hp: 220, speed: 6.2, hitTaken: 0.5, dmg: 4, every: 2.3, reach: 1.9,
  switchDash: 0.09, guard: 1.6, aggro: 3, switchCooldown: 6, reviveTime: 6, reviveFrac: 0.6, regen: 3,
  evadeChance: 0.75, calloutGap: 2.6,
};

export type StrikeAt = 'self' | 'target' | 'near';
/** One telegraphed impact. Its telegraph appears at `delay` and lands `lead` seconds later. */
export interface StrikeDef {
  delay: number; lead: number; shape: 'circle' | 'ring' | 'cone' | 'line'; at: StrikeAt;
  radius?: number; inner?: number; angle?: number; width?: number; length?: number;
  dmg: number; hits?: number; gap?: number; heavy?: boolean;
  /** Seconds the area keeps following the target before it locks. */
  track?: number;
  /** Hit travels down the line together with the attacker. */
  sweep?: boolean;
  projectile?: 'spit' | 'nova';
  /** Aim at the side the player habitually dodges to: -1 left, 1 right. */
  side?: -1 | 1;
}
export interface AttackDef {
  key: string; id: AttackId; windup: number; dur: number; recover: number;
  min: number; max: number; weight: number; strikes: StrikeDef[]; leap?: boolean;
}
const rad = Math.PI / 180;

export const ATTACKS: Record<string, AttackDef> = {
  // floor 1 mob
  shardSwipe: { key: 'shardSwipe', id: 'swipe', windup: 0.95, dur: 0.3, recover: 0.8, min: 0, max: 2.6, weight: 3,
    strikes: [{ delay: 0, lead: 0.95, shape: 'cone', at: 'self', radius: 2.9, angle: 90 * rad, dmg: 8, track: 0.2 }] },
  shardLeap: { key: 'shardLeap', id: 'swipe', windup: 1.05, dur: 0.35, recover: 1, min: 2.5, max: 7, weight: 2, leap: true,
    strikes: [{ delay: 0, lead: 1.05, shape: 'circle', at: 'target', radius: 1.9, dmg: 10, track: 0.2 }] },
  // floor 22 mob
  bogTongue: { key: 'bogTongue', id: 'swipe', windup: 1, dur: 0.3, recover: 0.9, min: 1.5, max: 6.5, weight: 2,
    strikes: [{ delay: 0, lead: 1, shape: 'line', at: 'self', width: 1.3, length: 7, dmg: 12, track: 0.25 }] },
  bogStomp: { key: 'bogStomp', id: 'swipe', windup: 1.05, dur: 0.35, recover: 0.9, min: 0, max: 2.6, weight: 3,
    strikes: [{ delay: 0, lead: 1.05, shape: 'circle', at: 'self', radius: 3, dmg: 14 }] },
  // floor 41 mob
  wolfBite: { key: 'wolfBite', id: 'swipe', windup: 0.95, dur: 0.36, recover: 0.75, min: 0, max: 2.7, weight: 3,
    strikes: [{ delay: 0, lead: 0.95, shape: 'cone', at: 'self', radius: 3, angle: 80 * rad, dmg: 13, track: 0.25 }] },
  wolfPounce: { key: 'wolfPounce', id: 'swipe', windup: 1.05, dur: 0.4, recover: 1, min: 2.5, max: 7.5, weight: 3, leap: true,
    strikes: [{ delay: 0, lead: 1.05, shape: 'circle', at: 'target', radius: 2, dmg: 15, track: 0.25 }] },
  // floor 75 mob
  wispArc: { key: 'wispArc', id: 'swipe', windup: 0.95, dur: 0.45, recover: 0.8, min: 0, max: 3, weight: 3,
    strikes: [{ delay: 0, lead: 0.95, shape: 'cone', at: 'self', radius: 3.4, angle: 120 * rad, dmg: 9, hits: 2, gap: 0.26, track: 0.2 }] },
  wispHalo: { key: 'wispHalo', id: 'swipe', windup: 1.1, dur: 0.35, recover: 1, min: 1.5, max: 6, weight: 2,
    strikes: [{ delay: 0, lead: 1.1, shape: 'ring', at: 'self', inner: 1.9, radius: 5.5, dmg: 16 }] },

  // rare beasts of the wilds; as with the mobs, a windup of 1.02 s or more marks the second attack
  stagSweep: { key: 'stagSweep', id: 'swipe', windup: 0.98, dur: 0.4, recover: 0.9, min: 0, max: 3.6, weight: 3,
    strikes: [{ delay: 0, lead: 0.98, shape: 'cone', at: 'self', radius: 4.4, angle: 120 * rad, dmg: 14, track: 0.25 }] },
  stagCharge: { key: 'stagCharge', id: 'swipe', windup: 1.2, dur: 0.6, recover: 1.3, min: 3, max: 11, weight: 4,
    strikes: [{ delay: 0, lead: 1.2, shape: 'line', at: 'self', width: 2.4, length: 11, dmg: 18, heavy: true, sweep: true, track: 0.35 }] },
  mothDust: { key: 'mothDust', id: 'swipe', windup: 0.98, dur: 0.5, recover: 0.8, min: 0, max: 4.5, weight: 3,
    strikes: [{ delay: 0, lead: 0.98, shape: 'circle', at: 'self', radius: 4, dmg: 10, hits: 2, gap: 0.28 }] },
  mothFlare: { key: 'mothFlare', id: 'swipe', windup: 1.15, dur: 0.6, recover: 1.1, min: 2.5, max: 12, weight: 4,
    strikes: [
      { delay: 0, lead: 1.15, shape: 'circle', at: 'target', radius: 2.2, dmg: 18, track: 0.3, projectile: 'spit' },
      { delay: 0.45, lead: 1, shape: 'circle', at: 'near', radius: 2.2, dmg: 18, projectile: 'spit' },
    ] },
  bearMaul: { key: 'bearMaul', id: 'swipe', windup: 1, dur: 0.6, recover: 0.9, min: 0, max: 3.8, weight: 4,
    strikes: [{ delay: 0, lead: 1, shape: 'cone', at: 'self', radius: 4.6, angle: 130 * rad, dmg: 12, hits: 2, gap: 0.3, track: 0.25 }] },
  bearCrash: { key: 'bearCrash', id: 'swipe', windup: 1.2, dur: 0.7, recover: 1.3, min: 0, max: 8, weight: 3,
    strikes: [
      { delay: 0, lead: 1.2, shape: 'circle', at: 'self', radius: 3.6, dmg: 22, heavy: true },
      { delay: 0.5, lead: 1, shape: 'ring', at: 'self', inner: 3.6, radius: 7, dmg: 14 },
    ] },
  huskReap: { key: 'huskReap', id: 'swipe', windup: 1, dur: 0.55, recover: 0.9, min: 0, max: 4, weight: 4,
    strikes: [{ delay: 0, lead: 1, shape: 'cone', at: 'self', radius: 5, angle: 140 * rad, dmg: 13, hits: 2, gap: 0.3, track: 0.25 }] },
  huskVow: { key: 'huskVow', id: 'swipe', windup: 1.2, dur: 0.5, recover: 1.2, min: 2, max: 10, weight: 3,
    strikes: [{ delay: 0, lead: 1.2, shape: 'line', at: 'self', width: 2, length: 12, dmg: 26, heavy: true, track: 0.4 }] },

  // Ignis, axe
  cleave: { key: 'cleave', id: 'cleave', windup: 1.15, dur: 0.4, recover: 0.9, min: 0, max: 4.4, weight: 4,
    strikes: [{ delay: 0, lead: 1.15, shape: 'cone', at: 'self', radius: 5.6, angle: 130 * rad, dmg: 24, heavy: true, track: 0.35 }] },
  slam: { key: 'slam', id: 'slam', windup: 1.3, dur: 0.5, recover: 1.1, min: 0, max: 8, weight: 3, leap: true,
    strikes: [{ delay: 0, lead: 1.3, shape: 'circle', at: 'target', radius: 3.6, dmg: 28, heavy: true, track: 0.45 }] },
  charge: { key: 'charge', id: 'charge', windup: 1.2, dur: 0.6, recover: 1.1, min: 5, max: 40, weight: 4,
    strikes: [{ delay: 0, lead: 1.2, shape: 'line', at: 'self', width: 2.8, length: 13, dmg: 24, heavy: true, sweep: true, track: 0.4 }] },
  // Ignis, blades
  flurry: { key: 'flurry', id: 'flurry', windup: 0.95, dur: 1.2, recover: 0.8, min: 0, max: 4.2, weight: 5,
    strikes: [{ delay: 0, lead: 0.95, shape: 'cone', at: 'self', radius: 5, angle: 105 * rad, dmg: 9, hits: 5, gap: 0.22, track: 0.2 }] },
  spin: { key: 'spin', id: 'spin', windup: 1, dur: 1.05, recover: 0.9, min: 0, max: 4.5, weight: 4,
    strikes: [{ delay: 0, lead: 1, shape: 'circle', at: 'self', radius: 5, dmg: 10, hits: 4, gap: 0.26 }] },

  // Leviathan
  tail: { key: 'tail', id: 'tail', windup: 1.1, dur: 0.7, recover: 0.9, min: 0, max: 5, weight: 5,
    strikes: [{ delay: 0, lead: 1.1, shape: 'cone', at: 'self', radius: 7, angle: 170 * rad, dmg: 15, hits: 2, gap: 0.32, heavy: true, track: 0.25 }] },
  spit: { key: 'spit', id: 'spit', windup: 1.05, dur: 0.9, recover: 0.7, min: 3, max: 40, weight: 4,
    strikes: [
      { delay: 0, lead: 1.05, shape: 'circle', at: 'target', radius: 2.3, dmg: 17, projectile: 'spit', track: 0.2 },
      { delay: 0.35, lead: 1, shape: 'circle', at: 'target', radius: 2.3, dmg: 17, projectile: 'spit' },
      { delay: 0.7, lead: 1, shape: 'circle', at: 'near', radius: 2.3, dmg: 17, projectile: 'spit' },
    ] },
  tideLunge: { key: 'tideLunge', id: 'lunge', windup: 1.15, dur: 0.55, recover: 1.1, min: 4, max: 40, weight: 4,
    strikes: [{ delay: 0, lead: 1.15, shape: 'line', at: 'self', width: 3.2, length: 13, dmg: 27, heavy: true, sweep: true, track: 0.35 }] },
  wave: { key: 'wave', id: 'wave', windup: 1.1, dur: 1.4, recover: 0.9, min: 0, max: 40, weight: 2,
    strikes: [
      { delay: 0, lead: 1.1, shape: 'ring', at: 'self', inner: 0, radius: 4.5, dmg: 18 },
      { delay: 0.6, lead: 1.1, shape: 'ring', at: 'self', inner: 4.5, radius: 9, dmg: 18 },
      { delay: 1.2, lead: 1.1, shape: 'ring', at: 'self', inner: 9, radius: 14, dmg: 18 },
    ] },

  // Colossus: slow, wide and heavy. What he breaks off lands somewhere else a moment later.
  crush: { key: 'crush', id: 'crush', windup: 1.25, dur: 0.6, recover: 1.1, min: 0, max: 5.5, weight: 5,
    strikes: [{ delay: 0, lead: 1.25, shape: 'cone', at: 'self', radius: 7, angle: 110 * rad, dmg: 27, heavy: true, track: 0.35 }] },
  spires: { key: 'spires', id: 'spires', windup: 1.15, dur: 0.9, recover: 0.9, min: 2.5, max: 40, weight: 4,
    strikes: [
      { delay: 0, lead: 1.15, shape: 'line', at: 'self', width: 2.6, length: 15, dmg: 23, track: 0.3 },
      { delay: 0.7, lead: 1, shape: 'circle', at: 'target', radius: 2.6, dmg: 20 },
    ] },
  hail: { key: 'hail', id: 'hail', windup: 1.1, dur: 1.3, recover: 0.9, min: 3, max: 40, weight: 3,
    strikes: [
      { delay: 0, lead: 1.1, shape: 'circle', at: 'target', radius: 2.4, dmg: 18, projectile: 'spit', track: 0.2 },
      { delay: 0.3, lead: 1.1, shape: 'circle', at: 'near', radius: 2.4, dmg: 18, projectile: 'spit' },
      { delay: 0.6, lead: 1.1, shape: 'circle', at: 'target', radius: 2.4, dmg: 18, projectile: 'spit' },
      { delay: 0.9, lead: 1.1, shape: 'circle', at: 'near', radius: 2.4, dmg: 18, projectile: 'spit' },
    ] },
  quake: { key: 'quake', id: 'quake', windup: 1.25, dur: 1.2, recover: 1.2, min: 0, max: 12, weight: 3,
    strikes: [
      { delay: 0, lead: 1.25, shape: 'circle', at: 'self', radius: 4.6, dmg: 27, heavy: true },
      { delay: 0.85, lead: 1.1, shape: 'ring', at: 'self', inner: 4.6, radius: 10, dmg: 21 },
    ] },
  ram: { key: 'ram', id: 'ram', windup: 1.2, dur: 0.65, recover: 1.3, min: 5, max: 40, weight: 3,
    strikes: [{ delay: 0, lead: 1.2, shape: 'line', at: 'self', width: 3.4, length: 13, dmg: 27, heavy: true, sweep: true, track: 0.35 }] },

  // Sentinel
  greatcut: { key: 'greatcut', id: 'greatcut', windup: 1.1, dur: 0.75, recover: 0.8, min: 0, max: 5.5, weight: 5,
    strikes: [{ delay: 0, lead: 1.1, shape: 'cone', at: 'self', radius: 6.8, angle: 145 * rad, dmg: 16, hits: 2, gap: 0.34, heavy: true, track: 0.3 }] },
  pierce: { key: 'pierce', id: 'pierce', windup: 1, dur: 0.5, recover: 0.8, min: 2.5, max: 40, weight: 4,
    strikes: [{ delay: 0, lead: 1, shape: 'line', at: 'self', width: 2, length: 15, dmg: 28, heavy: true, sweep: true, track: 0.25 }] },
  nova: { key: 'nova', id: 'nova', windup: 1.15, dur: 1.1, recover: 0.9, min: 0, max: 12, weight: 3,
    strikes: [
      { delay: 0, lead: 1.15, shape: 'circle', at: 'self', radius: 5, dmg: 24, heavy: true },
      { delay: 0.8, lead: 1.1, shape: 'ring', at: 'self', inner: 5, radius: 10.5, dmg: 22, projectile: 'nova' },
    ] },
  riposte: { key: 'riposte', id: 'riposte', windup: 0.92, dur: 0.35, recover: 0.8, min: 0, max: 5, weight: 1,
    strikes: [{ delay: 0, lead: 0.92, shape: 'cone', at: 'self', radius: 6, angle: 80 * rad, dmg: 28, heavy: true, track: 0.2 }] },
  cage: { key: 'cage', id: 'cage', windup: 1.2, dur: 1.2, recover: 0.8, min: 0, max: 40, weight: 3,
    strikes: [
      { delay: 0, lead: 1.2, shape: 'ring', at: 'target', inner: 2, radius: 6, dmg: 20 },
      { delay: 0.95, lead: 1.1, shape: 'circle', at: 'target', radius: 2.6, dmg: 26, heavy: true },
    ] },
};

export interface MobDef { hp: number; radius: number; speed: number; aggro: number; leash: number; gap: [number, number]; range: number; attacks: string[] }
export const MOBS: Partial<Record<Archetype, MobDef>> = {
  shardling:  { hp: 28,  radius: 0.6,  speed: 2.9, aggro: 8.5, leash: 17, gap: [1.0, 2.0], range: 1.9, attacks: ['shardSwipe', 'shardLeap'] },
  bogcrawler: { hp: 56,  radius: 0.8,  speed: 2.4, aggro: 8.5, leash: 17, gap: [1.0, 2.1], range: 2.0, attacks: ['bogTongue', 'bogStomp'] },
  rimewolf:   { hp: 70,  radius: 0.7,  speed: 3.6, aggro: 9,   leash: 18, gap: [0.9, 1.9], range: 2.1, attacks: ['wolfBite', 'wolfPounce'] },
  gravewisp:  { hp: 84,  radius: 0.55, speed: 3.3, aggro: 9.5, leash: 18, gap: [0.9, 1.8], range: 2.2, attacks: ['wispArc', 'wispHalo'] },
  cragstag:    { hp: 190, radius: 0.95, speed: 3.6, aggro: 9, leash: 20, gap: [0.9, 1.7], range: 2.8, attacks: ['stagSweep', 'stagCharge'] },
  lanternmoth: { hp: 330, radius: 0.8,  speed: 3.4, aggro: 9, leash: 20, gap: [0.8, 1.6], range: 3.2, attacks: ['mothDust', 'mothFlare'] },
  hoarbear:    { hp: 425, radius: 1.1,  speed: 3.1, aggro: 9, leash: 20, gap: [0.9, 1.6], range: 3.0, attacks: ['bearMaul', 'bearCrash'] },
  oathhusk:    { hp: 520, radius: 0.8,  speed: 3.0, aggro: 9, leash: 20, gap: [0.8, 1.5], range: 3.0, attacks: ['huskReap', 'huskVow'] },
};
/** Seconds between path queries per walker; sooner only when a corner is reached. */
export const NAV = { repath: 0.3, repathMin: 0.12, cornerReach: 0.45, goalJump: 1.5 };
export const KNOCKBACK = { dist: 1.1, dur: 0.18 };
export const MOB_ATTACKERS = 2;
/**
 * hurt: damage taken. hp: enemy health. gap: pause between enemy attacks. hold: seconds added to every guardian warning.
 * Small enemies keep their warning length, because their animation is chosen by it.
 */
export const LEVELS: Record<Difficulty, { hurt: number; hp: number; gap: number; hold: number; attackers: number }> = {
  easy:   { hurt: 0.55, hp: 0.8, gap: 1.35, hold: 0.25, attackers: 1 },
  medium: { hurt: 1, hp: 1, gap: 1, hold: 0, attackers: MOB_ATTACKERS },
  hard:   { hurt: 1.2, hp: 1.12, gap: 0.85, hold: -0.08, attackers: 3 },
};
export const MOB_STAGGER = 1.5;

export interface BossPhaseDef { at: number; gap: [number, number]; speed: number; dmg: number; weights: Record<string, number> }
export interface BossDef { radius: number; range: number; turn: number; phases: BossPhaseDef[] }
export const BOSSES: Partial<Record<Archetype, BossDef>> = {
  ignis: { radius: 1.1, range: 2.6, turn: 4.5, phases: [
    { at: 1,   gap: [0.9, 1.6], speed: 2.8, dmg: 1,    weights: { cleave: 4, slam: 3, charge: 4 } },
    { at: 0.5, gap: [0.6, 1.1], speed: 4.2, dmg: 1.05, weights: { flurry: 5, spin: 4, charge: 3 } },
  ] },
  leviathan: { radius: 1.6, range: 3, turn: 3.6, phases: [
    { at: 1,   gap: [0.9, 1.6], speed: 2.6, dmg: 1.87,   weights: { tail: 5, spit: 4, tideLunge: 4, wave: 2 } },
    { at: 0.5, gap: [0.6, 1.2], speed: 3.2, dmg: 2.02, weights: { tail: 4, spit: 3, tideLunge: 3, wave: 6 } },
  ] },
  colossus: { radius: 1.7, range: 3.4, turn: 3.2, phases: [
    { at: 1,   gap: [1.0, 1.7], speed: 2.3, dmg: 2.2, weights: { crush: 5, spires: 4, hail: 2, quake: 2 } },
    { at: 0.5, gap: [0.6, 1.2], speed: 3.0, dmg: 2.4, weights: { crush: 4, spires: 4, hail: 3, quake: 4, ram: 4 } },
  ] },
  sentinel: { radius: 1.15, range: 3, turn: 4.5, phases: [
    { at: 1,    gap: [0.9, 1.5], speed: 2.9, dmg: 1.62,    weights: { greatcut: 5, pierce: 4, nova: 1 } },
    { at: 0.66, gap: [0.7, 1.2], speed: 3.3, dmg: 1.76, weights: { greatcut: 4, pierce: 3, nova: 3, cage: 3 } },
    { at: 0.33, gap: [0.45, 0.9], speed: 3.9, dmg: 1.9, weights: { greatcut: 4, pierce: 4, nova: 3, cage: 3, riposte: 2 } },
  ] },
};
export const BOSS = {
  phaseDur: 1.8, phaseArmor: 0.15, open: 1.4, openSwitch: 1.1, partnerTargetChance: 0.15,
  activateDepth: 5, leaveGrace: 1.5, leaveZ: -20.5,
};
export const ADAPT = {
  gain: 0.2, dodgeGain: 0.25, halfLife: 45, learn: 0.55, forget: 0.4, announceGap: 6,
  riposteCooldown: 7, holdExtra: 0.55,
};
/** Half width of the opening between field and arena. */
export const GATE_HALF = 4;
export const BASE_MODS = { maxHp: 120, parryWindow: 0.36, switchWindow: 1.1 };
/** The old one in the vault: one of the floor's mobs, grown large. */
export const ELDER = { hp: 5, size: 1.6 };
/** A rare beast or an elder is worth this many ordinary ones. */
export const RARE_XP = 5;
export const FLOOR_XP: Record<FloorId, { mob: number; boss: number }> = {
  1: { mob: 26, boss: 260 }, 22: { mob: 48, boss: 480 }, 41: { mob: 64, boss: 680 }, 75: { mob: 80, boss: 900 },
};
