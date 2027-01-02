import { ART } from '../combat/arts';
import { SKILLS } from '../core/data';
import type { ActionName, SkillId } from '../core/types';

/**
 * A pose is a flat list of numbers: hands and blade directions in chest space (origin between the shoulders),
 * feet and hips in root space. Limbs are solved by IK, so a sword cut is authored as the path of the blade.
 * +x is the character's right, +z forward. Positive yaw turns right, positive pitch leans forward.
 */
const NAMES = [
  'HX', 'HY', 'HZ', 'HYAW', 'HPIT', 'HROL', 'SYAW', 'SPIT', 'SROL', 'GYAW', 'GPIT', 'GROL', 'GAZE',
  'RX', 'RY', 'RZ', 'RDX', 'RDY', 'RDZ', 'REL', 'RCURL', 'LX', 'LY', 'LZ', 'LDX', 'LDY', 'LDZ', 'LEL', 'LCURL',
  'FRX', 'FRY', 'FRZ', 'FRYAW', 'FRPIT', 'FLX', 'FLY', 'FLZ', 'FLYAW', 'FLPIT', 'KNEE', 'LIFT', 'SPIN', 'AIR',
] as const;
type Name = (typeof NAMES)[number];
export const F = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Name, number>;
export const FIELDS = NAMES.length;
export type Pose = Partial<Record<Name, number>>;
const put = (t: Float32Array, p: Pose) => { for (const k in p) t[F[k as Name]] = p[k as Name]!; };

export type WeaponKind = 'blade' | 'rapier' | 'hammer' | 'spear' | 'staff' | 'bow' | 'tome' | 'none';
/**
 * How someone walks and runs. pace / stride: step length walking / running, low: how deep the hips sit, bounce: rise and fall,
 * lean: hips and chest tipped forward when running, dash: more of it when sprinting, twist: shoulders against hips (walking, running),
 * knee: foot height in the swing, sway: hips from side to side, line: how far apart the feet land when walking, toes: feet turned out.
 */
export interface Gait { pace: number; stride: number; low: number; bounce: number; lean: readonly [number, number]; dash: number; twist: readonly [number, number]; knee: number; sway: number; line: number; toes: number }
export interface Style {
  /** The left hand stays where rest() puts it: it holds a strap. */
  strap: boolean;
  /** Put away on the back by the gear itself, without a scabbard. */
  stows: boolean;
  /** A war hammer behind a shield: overhead blows, not thrusts. */
  heavy: boolean;
  id: string; weapon: WeaponKind; armed: boolean; hw: number; scale: number; base: Float32Array; gait: Gait;
  rest(t: Float32Array, combat: boolean, dual?: boolean): void;
  carry(t: Float32Array, run: number, dual?: boolean): void;
  swing(t: Float32Array, run: number, c: number, mid: number, dual?: boolean, fast?: number, late?: number): void;
  /** Both arms with the weapon put away; run and c as in swing(). late: the same swing a moment later, for forearms and hands. */
  stroll(t: Float32Array, run: number, c: number, mid: number, fast: number, late?: number): void;
  /** A small habit while standing about; g goes 0 -> 1 -> 0. */
  fidget(t: Float32Array, g: number): void;
}
const GAITS: Record<'kael' | 'lyra' | 'plain', Gait> = {
  // Long, driving strides with the chest open.
  kael: { pace: 1.12, stride: 1.18, low: 0.055, bounce: 0.042, lean: [0.085, 0.085], dash: 0.12, twist: [0.32, 0.46], knee: 0.43, sway: 1, line: 0.9, toes: 0.07 },
  // Light and quick, one foot almost in front of the other.
  lyra: { pace: 1.02, stride: 0.95, low: 0.035, bounce: 0.04, lean: [0.05, 0.055], dash: 0.09, twist: [0.24, 0.34], knee: 0.34, sway: 1.25, line: 0.35, toes: 0.02 },
  plain: { pace: 1, stride: 1, low: 0.055, bounce: 0.036, lean: [0.08, 0.1], dash: 0.08, twist: [0.24, 0.42], knee: 0.3, sway: 0.9, line: 0.9, toes: 0.09 },
};
/** Someone who walks in the mountains all day: long, low and even. */
const HIKER: Gait = { ...GAITS.plain, pace: 1.14, stride: 1.1, sway: 1.05, line: 0.95, toes: 0.12, bounce: 0.034 };
/** Townsfolk each walk their own way: brisk or slow, broad or narrow, rolling or stiff. */
function own(n: number): Gait { const r = (k: number) => { const x = Math.sin(n * 91.7 + k * 37.3) * 9631.7; return (x - Math.floor(x)) * 2 - 1; }, g = GAITS.plain; return { ...g, pace: 1 + 0.12 * r(1), stride: 1 + 0.08 * r(2), sway: 1 + 0.4 * r(3), line: 0.8 + 0.3 * r(4), toes: 0.09 + 0.07 * r(5), twist: [0.26 + 0.09 * r(6), 0.42], bounce: g.bounce + 0.006 * r(7) }; }
/** The second blade while its owner stands or runs: low, outside, mirrored to the first. */
const twinRest: Pose = { LX: -0.27, LY: -0.46, LZ: 0.03, LDX: -0.42, LDY: -0.62, LDZ: 0.66, LCURL: 1, LEL: 0.1 }, twinGuard: Pose = { LX: -0.3, LY: -0.24, LZ: 0.24, LDX: -0.18, LDY: 0.42, LDZ: 0.9, LCURL: 1, LEL: 0.2 };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** An arm hanging from the shoulder: a is the swing of the upper arm (forward is positive), b the bend of the elbow. s = 1 right, -1 left. */
function hang(t: Float32Array, s: number, x: number, a: number, b: number, curl: number) {
  const o = s > 0 ? F.RX : F.LX, f = a + b;
  t[o] = s * x; t[o + 1] = -(Math.cos(a) * 0.268 + Math.cos(f) * 0.247) + 0.02; t[o + 2] = Math.sin(a) * 0.268 + Math.sin(f) * 0.247;
  t[o + 3] = -0.2 * s; t[o + 4] = Math.sin(f); t[o + 5] = Math.cos(f); t[o + 6] = 0; t[o + 7] = curl;
}
/** One free arm in step; f = 1 when it is right in front. Walking it swings loosely, running it pumps at a right angle, sprinting it is swept low and back; easy = 1 is the unhurried stride with the arms hanging low and loose. */
function pump(t: Float32Array, s: number, hx: number, f: number, run: number, fast: number, size: number, back: number, out: number, easy = 0, late = f) {
  const front = Math.max(0, f), g = f < 0 ? f * back : f;
  const a = mix(-0.03 + 0.35 * size * g, mix(mix(-0.2 + 0.62 * g, -0.06 + 0.5 * g, easy), -0.5 + 0.52 * g, fast), run), h = Math.max(0, late), b = mix(0.22 + 0.2 * size * h + 0.06 * late, mix(mix(1.52 + 0.18 * late, 0.72 + 0.32 * late, easy), 0.95 + 0.22 * late, fast), run);
  hang(t, s, hx + mix(out, out - 0.045 + 0.045 * fast - front * mix(0.075, 0.03, Math.max(fast, easy)), run), a, b, mix(0.35 + 0.08 * late, mix(0.8, 0.5 + 0.08 * late, easy) - 0.25 * fast * (1 - easy), run));
  // The hand hangs from the wrist and trails the forearm.
  const o = s > 0 ? F.RX : F.LX, d = a + b + 0.35 * (late - f); t[o + 4] = Math.sin(d); t[o + 5] = Math.cos(d);
}

export function makeStyle(weapon: WeaponKind, o: { hw: number; sh: number; scale: number; fem?: boolean; variant?: number; strap?: boolean; flag?: boolean; heavy?: boolean }): Style {
  const { hw, sh } = o, vr = o.variant ?? 0, base = new Float32Array(FIELDS), hx = sh + 0.05;
  put(base, { GAZE: 0.8, RCURL: weapon === 'none' ? 0.35 : 1, LCURL: 0.35, RX: hx, RY: -0.485, RZ: 0.05, RDZ: 1, RDY: -0.1, LX: -hx - 0.01, LY: -0.465, LZ: 0.06, LDZ: 1, LDY: -0.1, LDX: 0.25, RDX: -0.25, FRX: hw, FLX: -hw });
  const relaxed: Pose = { HX: 0.022, HROL: 0.035, SROL: -0.05, FRX: hw + 0.02, FRYAW: 0.2, FRZ: -0.03, FLX: -hw - 0.045, FLYAW: -0.42, FLZ: 0.07, HY: -0.008, KNEE: 0.05, SPIT: -0.02, GPIT: 0.02 };
  if (o.fem) Object.assign(relaxed, { FRX: hw, FLX: -hw - 0.02, HROL: 0.055, SROL: -0.075, FLZ: 0.1 });
  /** The flat of the blade lies on the shoulder, the hand in front of it. */
  const shouldered: Pose = { RX: 0.19, RY: -0.13, RZ: 0.24, RDX: 0.16, RDY: 0.6, RDZ: -0.78, REL: 0.12 };
  if (weapon === 'blade') Object.assign(relaxed, shouldered);
  if (weapon === 'rapier') Object.assign(relaxed, { RX: hx + 0.05, RY: -0.47, RZ: 0.02, RDX: 0.35, RDY: -0.68, RDZ: 0.55, LX: -hx - 0.02, LY: -0.44, LZ: 0.1, LDX: 0.3, LDY: 0.35, LDZ: 0.9 });
  /** The book floats over the left hand, the right is free to point. */
  const reading: Pose = { LX: -0.22, LY: -0.27, LZ: 0.27, LDX: 0.3, LDY: 0.45, LDZ: 0.8, LCURL: 0.05, LEL: 0.15 };
  if (weapon === 'tome') Object.assign(relaxed, reading, { RX: 0.02, RY: -0.3, RZ: -0.14, RDX: -0.9, RDY: 0.1, RDZ: -0.3, RCURL: 0.5, REL: 0.3 });
  if (o.heavy) Object.assign(relaxed, { RX: 0.25, RY: -0.16, RZ: 0.2, RDX: 0.1, RDY: 0.62, RDZ: -0.76, REL: 0.15 });
  const long = weapon === 'spear' || weapon === 'staff';
  /** The bow hangs in the left fist, slanted so that neither end touches the ground. */
  const slung: Pose = { LX: -hx - 0.05, LY: -0.42, LZ: 0.1, LDX: -0.12, LDY: 0.5, LDZ: 0.85, LCURL: 1, LEL: 0.15 };
  if (weapon === 'bow') Object.assign(relaxed, slung, { RCURL: 0.35 });
  if (long) Object.assign(relaxed, { RX: hx + 0.1, RY: -0.24, RZ: 0.2, RDX: 0.02, RDY: 1, RDZ: 0, HX: 0, HROL: 0, SROL: 0, LX: -hx - 0.02, LY: -0.47 });
  // The staff stands on the ground: both hands on it, or one and the other at the belt.
  if (weapon === 'staff') Object.assign(relaxed, o.fem && !o.flag ? { RX: 0.07, RY: -0.24, RZ: 0.33, RDX: 0.03, RDY: 1, RDZ: -0.05, LX: -0.03, LY: -0.15, LZ: 0.3, LDX: 0.35, LDY: 0.93, LDZ: -0.05, LCURL: 0.95 } : { RX: hx + 0.09, RY: -0.22, RZ: 0.26, LX: -hx + 0.02, LY: -0.37, LZ: 0.03, LDX: 0.7, LDY: 0.1, LDZ: 0.5, LEL: 0.55, LCURL: 0.6 });
  if (weapon === 'hammer') Object.assign(relaxed, { RX: hx + 0.1, RY: -0.46, RZ: 0.08, RDX: 0.15, RDY: -0.5, RDZ: 0.85, LX: -hx - 0.02, LY: -0.4, LZ: -0.02, LEL: 0.2 });
  if (weapon === 'none') {
    if (o.strap) Object.assign(relaxed, { LX: -0.09, LY: -0.18, LZ: 0.095, LDX: 0.35, LDY: 0.9, LDZ: 0.05, LEL: 0.05, LCURL: 1 }); // left hand on the strap across the chest
    else if (vr % 3 === 0) Object.assign(relaxed, { LX: -hx + 0.02, LY: -0.37, LZ: 0.03, LDX: 0.7, LDY: 0.1, LDZ: 0.5, LEL: 0.55, LCURL: 0.6 });                          // hand on hip
    else if (vr % 3 === 1) Object.assign(relaxed, { RX: 0.04, RY: -0.37, RZ: 0.25, RDX: -0.1, RDY: 1, RDZ: 0.2, LX: -0.06, LY: -0.4, LZ: 0.27, LDX: 0.1, LDY: 1, LDZ: 0.2 });       // hands folded
    else Object.assign(relaxed, { RX: 0.12, RY: -0.24, RZ: 0.3, RDX: -0.5, RDY: 0.9, RDZ: 0.1, REL: 0.1 });
  }
  const guard: Pose = weapon === 'rapier'
    ? { HY: -0.1, HYAW: 0.38, SYAW: 0.1, SPIT: 0.1, FLX: -0.13, FLZ: 0.3, FLYAW: -0.05, FRX: 0.17, FRZ: -0.26, FRYAW: 0.85, KNEE: 0.12, HZ: 0,
        RX: 0.3, RY: -0.22, RZ: 0.06, RDX: -0.12, RDY: 0.12, RDZ: 1, REL: 0.15, LX: -0.12, LY: -0.2, LZ: 0.32, LDX: 0.25, LDY: 1, LDZ: 0.1, LCURL: 0.9,
        // A fencer: sword side to the enemy, the point at the height of the eyes, the shield drawn in before the heart.
        ...(o.fem && { HY: -0.13, HYAW: -0.42, SYAW: -0.12, SPIT: 0.05, FRX: 0.13, FRZ: 0.33, FRYAW: 0.04, FLX: -0.17, FLZ: -0.27, FLYAW: -1, RX: 0.2, RY: -0.15, RZ: 0.38, RDX: 0.34, RDY: 0.2, RDZ: 0.92, REL: 0.1, LX: -0.16, LY: -0.24, LZ: 0.25 }) }
    : { HY: -0.15, HYAW: 0.3, SYAW: 0.16, SPIT: 0.2, HPIT: 0.05, FLX: -0.21, FLZ: 0.31, FLYAW: -0.12, FRX: 0.27, FRZ: -0.31, FRYAW: 0.75, KNEE: 0.2,
        // Both hands on the hilt beside the right hip, the point at the enemy's throat.
        RX: 0.13, RY: -0.3, RZ: 0.3, RDX: -0.42, RDY: 0.42, RDZ: 0.8, REL: 0.25, LX: 0.15, LY: -0.35, LZ: 0.215, LDX: -0.42, LDY: 0.42, LDZ: 0.8, LCURL: 1, LEL: 0.12 };
  /** With two blades: one drawn back beside the cheek, level, the other low in front. */
  const ox: Pose = { RX: 0.27, RY: -0.02, RZ: 0.06, RDX: -0.42, RDY: 0.34, RDZ: 0.84, REL: 0.75 };
  if (weapon === 'staff') Object.assign(guard, { HY: -0.08, SPIT: 0.1, KNEE: 0.1, RX: 0.2, RY: -0.12, RZ: 0.31, RDX: 0.42, RDY: 0.82, RDZ: 0.38, REL: 0.3, LX: 0.02, LY: -0.43, LZ: 0.19, LDX: 0.42, LDY: 0.82, LDZ: 0.38, LCURL: 1, LEL: 0.2 });
  if (weapon === 'bow') Object.assign(guard, { HY: -0.09, SPIT: 0.08, KNEE: 0.1, HYAW: 0.45, LX: -0.32, LY: -0.26, LZ: 0.3, LDX: 0.25, LDY: 0.9, LDZ: 0.25, LCURL: 1, LEL: 0.2, RX: -0.02, RY: -0.3, RZ: 0.3, RDX: -0.4, RDY: 0.7, RDZ: 0.3, RCURL: 0.7 });
  if (weapon === 'tome') Object.assign(guard, reading, { HY: -0.05, HYAW: -0.25, SPIT: 0.02, KNEE: 0.06, LY: -0.2, RX: 0.34, RY: -0.02, RZ: 0.24, RDX: 0.15, RDY: 0.95, RDZ: 0.2, REL: 0.4, RCURL: 0.1 });
  if (o.heavy) Object.assign(guard, { HY: -0.14, FLX: -0.19, FRX: 0.24, RX: 0.33, RY: -0.04, RZ: 0.0, RDX: 0.12, RDY: 0.86, RDZ: -0.48, REL: 0.45 });
  return {
    heavy: !!o.heavy, strap: !!o.strap, id: weapon + (o.fem ? 'f' : '') + (o.flag ? 'b' : '') + (o.heavy ? 'h' : '') + (o.strap ? 's' : ''), weapon, armed: weapon === 'blade' || weapon === 'rapier' || weapon === 'staff' || weapon === 'bow' || weapon === 'tome', stows: weapon === 'bow' || weapon === 'tome', hw, scale: o.scale, base,
    gait: weapon === 'blade' ? GAITS.kael : o.heavy ? { ...GAITS.plain, pace: 1.1, stride: 1.02, low: 0.07, bounce: 0.026, twist: [0.3, 0.4], line: 1.2, toes: 0.16, sway: 1.5 } : weapon === 'rapier' ? GAITS.lyra : o.strap ? HIKER : own(vr),
    rest(t, combat, dual) { t.set(base); put(t, relaxed); if (combat) put(t, guard); if (dual) put(t, combat ? { ...ox, ...twinGuard } : twinRest); },
    carry(t, run, dual) {
      // Kael trails the blade low and wide; Lyra runs with the point up at her shoulder, clear of everyone.
      if (weapon === 'blade') put(t, dual ? { RX: mix(hx + 0.05, hx + 0.12, run), RY: mix(-0.47, -0.4, run), RZ: mix(0.02, -0.17, run), RDX: mix(0.35, 0.46, run), RDY: mix(-0.46, -0.5, run), RDZ: mix(0.8, -0.8, run), REL: 0.15 * run }
        : { RX: mix(0.19, hx + 0.12, run), RY: mix(-0.13, -0.4, run), RZ: mix(0.24, -0.17, run), RDX: mix(0.16, 0.46, run), RDY: mix(0.6, -0.5, run), RDZ: mix(-0.78, -0.8, run), REL: 0.12 });
      else if (o.heavy) put(t, { RX: mix(0.25, 0.28, run), RY: mix(-0.16, -0.13, run), RZ: 0.18, RDX: 0.1, RDY: 0.62, RDZ: -0.76, REL: 0.15 + 0.1 * run });
      else if (weapon === 'rapier') put(t, { RX: mix(hx + 0.05, hx + 0.09, run), RY: mix(-0.47, -0.31, run), RZ: mix(0.02, 0.13, run), RDX: mix(0.3, 0.42, run), RDY: mix(-0.66, 0.84, run), RDZ: mix(0.62, 0.3, run), REL: 0.12 * run });
      // Walking, the staff is a walking stick; running, it lies level in the hand, and a banner leans on the shoulder.
      else if (weapon === 'staff') put(t, o.flag ? { RX: mix(hx + 0.08, 0.2, run), RY: mix(-0.24, -0.2, run), RZ: mix(0.24, 0.28, run), RDX: mix(0.02, 0.12, run), RDY: 1, RDZ: mix(0.05, -0.55, run) } : { RX: hx + mix(0.08, 0.06, run), RY: mix(-0.24, -0.42, run), RZ: mix(0.24, 0.03, run), RDX: mix(0.02, 0.06, run), RDY: mix(1, 0.24, run), RDZ: mix(0.08, 0.97, run) });
      else if (long) put(t, { RX: hx + 0.08, RY: -0.26, RZ: 0.18, RDX: 0.02, RDY: 1, RDZ: 0.06 });
      else if (weapon === 'none' || weapon === 'bow' || weapon === 'tome') put(t, { RX: mix(hx, hx + 0.02, run), RY: mix(-0.485, -0.3, run), RZ: mix(0.03, 0.05, run), RDX: -0.2, RDY: mix(-0.1, 0.75, run), RDZ: mix(1, 0.4, run) });
      if (dual) put(t, { LX: mix(-0.27, -0.33, run), LY: mix(-0.46, -0.38, run), LZ: mix(0.03, -0.12, run), LDX: mix(-0.42, -0.46, run), LDY: mix(-0.48, -0.5, run), LDZ: mix(0.78, -0.8, run), LCURL: 1, LEL: 0.15 });
    },
    swing(t, run, c, mid, dual, fast = 0, late = c) {
      const armed = weapon !== 'none' && weapon !== 'bow' && weapon !== 'tome', shield = weapon === 'rapier';
      // Left arm swings with the right foot (c > 0 when the right foot is forward).
      if (dual) { t[F.LZ] += c * mix(0.1, 0.05, run); t[F.LY] += mid * 0.012; }
      else if (shield) {
        // The shield rides in front of the heart and hardly moves.
        put(t, { LX: mix(-hx - 0.02, -0.19, run), LY: mix(-0.4, -0.235, run), LZ: mix(0.12, 0.25, run), LDX: 0.28, LDY: mix(0.45, 1, run), LDZ: mix(0.85, 0.16, run), LCURL: 0.9, LEL: 0.05 });
        t[F.LZ] += c * mix(0.075, 0.035, run); t[F.LX] += c * 0.02 * run; t[F.LY] += mid * 0.01;
      } else if (weapon === 'bow') { put(t, slung); t[F.LZ] += c * 0.06; t[F.LY] += run * 0.06; t[F.LDY] -= 0.2 * run; }
      else if (weapon === 'tome') { put(t, reading); t[F.LZ] += c * 0.03; t[F.LY] += mid * 0.01 + 0.03 * run; }
      else pump(t, -1, hx, c, run, fast, armed ? 0.85 : 0.72, 1, 0.02, 0, late);
      if (weapon === 'staff') { t[F.RZ] -= c * (o.flag ? 0.02 : mix(0.06, 0.05, run)); t[F.RDZ] += c * 0.12 * (1 - run); }
      if (long) return;
      if (!armed) { pump(t, 1, hx, -c, run, fast, 0.72, 1, 0.02, 0, -late); return; }
      t[F.RZ] -= mix(0.13, shield ? 0.07 : 0.085, run) * c; t[F.RY] += mid * 0.012 + run * Math.abs(c) * 0.012;
      // The heavier the blade, the later its point follows the hand.
      t[F.RDY] += late * (shield ? 0.03 : 0.07) - mid * 0.05 * run - (shield ? 0 : 0.16 * fast); t[F.RDX] += shield ? 0 : c * 0.06 * run;
    },
    stroll(t, run, c, mid, fast, late = c) {
      const easy = 1 - fast;
      if (weapon === 'rapier') {
        // The cape is behind the right arm, the scabbard and the shield are on the left one: it rests near the hilt, then rides close to the ribs.
        pump(t, 1, hx, -c, run, fast * 0.7, 0.85, 0.72, mix(0.02, 0.045, run), easy, -late);
        hang(t, -1, mix(hx + 0.05, hx - 0.005, run), mix(-0.12 + 0.1 * c, -0.12 + 0.13 * c, run), mix(0.72 + 0.05 * late, mix(1.12, 1.25, fast), run), mix(0.6, 0.85, run)); t[F.LEL] = 0.12;
      } else { pump(t, 1, hx, -c, run, fast, 1, 1, 0.03, easy, -late); pump(t, -1, hx, c, run, fast, 1, 1, 0.03, easy, late); }
      t[F.RY] += mid * 0.008; t[F.LY] += mid * 0.008;
    },
    fidget(t, g) {
      const m = (i: number, v: number) => { t[i] += (v - t[i]) * g; };
      if (weapon === 'blade') { m(F.RX, hx + 0.03); m(F.RY, -0.36); m(F.RZ, 0.2); m(F.RDX, 0.25); m(F.RDY, 0.42); m(F.RDZ, 0.85); m(F.RCURL, 0.8); t[F.GPIT] += 0.13 * g; t[F.GYAW] += 0.2 * g; }
      else if (weapon === 'rapier') { m(F.LX, -0.17); m(F.LY, -0.27); m(F.LZ, 0.27); m(F.LDY, 0.9); m(F.LDZ, 0.3); t[F.GPIT] += 0.12 * g; t[F.GYAW] -= 0.18 * g; }
    },
  };
}

/** Per-field keyframes with monotone cubic interpolation: no overshoot, peak speed exactly on the hit. */
export class Clip {
  private tr: ([number, number][] | undefined)[] = []; private tan: (Float32Array | undefined)[] = [];
  upper = false; loop = 0;
  set(time: number, p: Pose): this {
    for (const k in p) {
      const i = F[k as Name], a = (this.tr[i] ??= []), v = p[k as Name]!; let j = a.length;
      while (j > 0 && a[j - 1][0] > time + 1e-5) j--;
      if (j > 0 && Math.abs(a[j - 1][0] - time) <= 1e-5) a[j - 1][1] = v; else a.splice(j, 0, [time, v]);
    }
    return this;
  }
  has(k: Name) { return !!this.tr[F[k]]; }
  /** Leaves these fields to whatever the pose underneath does. */
  drop(from: Name, to: Name): this { for (let i = F[from]; i <= F[to]; i++) this.tr[i] = undefined; return this; }
  sample(u: number, out: Float32Array) {
    for (let f = 0; f < FIELDS; f++) {
      const a = this.tr[f]; if (!a) continue;
      const n = a.length;
      if (u <= a[0][0] || n === 1) { const w = n === 1 || a[0][0] <= 0 ? 1 : ease(u / a[0][0]); out[f] += (a[0][1] - out[f]) * w; continue; }
      if (u >= a[n - 1][0]) { out[f] = a[n - 1][1]; continue; }
      const m = (this.tan[f] ??= tangents(a)); let i = 0; while (a[i + 1][0] < u) i++;
      const h = a[i + 1][0] - a[i][0], s = (u - a[i][0]) / h, s2 = s * s, s3 = s2 * s;
      out[f] = (2 * s3 - 3 * s2 + 1) * a[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * a[i + 1][1] + (s3 - s2) * h * m[i + 1];
    }
  }
}
const ease = (t: number) => t * t * (3 - 2 * t);
function tangents(a: [number, number][]) {
  const n = a.length, d: number[] = [], m = new Float32Array(n);
  for (let i = 0; i < n - 1; i++) d.push((a[i + 1][1] - a[i][1]) / (a[i + 1][0] - a[i][0]));
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) {
    const h0 = a[i][0] - a[i - 1][0], h1 = a[i + 1][0] - a[i][0], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return m;
}

interface CutOpts { hand?: 1 | -1; power?: number; lead?: number; tail?: number; from?: number; to?: number; reach?: number; body?: boolean; end?: boolean; stop?: number }
/**
 * One sword stroke. (ax, ay) is where the blade comes from, seen from behind the character; it crosses straight
 * ahead exactly at `hit` and leaves on the opposite side. The hand leads, the blade whips through after it.
 */
function cut(c: Clip, hit: number, ax: number, ay: number, o: CutOpts = {}) {
  const s = o.hand ?? 1, pw = o.power ?? 1, lead = o.lead ?? 0.16, tail = o.tail ?? 0.12, L = s > 0 ? 'R' : 'L', n = Math.hypot(ax, ay); ax /= n; ay /= n;
  const from = o.from ?? 128, to = o.to ?? 112, reach = o.reach ?? 1;
  // [time, blade angle, hand angle, chest twist, pitch]. The arm coils and waits, the blade leaves last and arrives fastest.
  const k: [number, number, number, number, number][] = [
    [hit - lead, -from, -98, 0.66, -0.18], [hit - lead * 0.52, -from * 0.96, -82, 0.6, -0.13], [hit - lead * 0.24, -from * 0.56, -32, 0.16, 0], [hit, 0, 18, -0.14, 0.15],
    [hit + tail * 0.4, to * 0.72, 64, -0.46, 0.21], [hit + tail, to, 90, -0.57, 0.2]];
  // A blow straight down is caught in front of the feet instead of swinging on between the legs.
  if (o.stop) { k[4][2] = o.stop * 0.8; k[5][2] = o.stop; }
  if (o.end) k.push([1, to * 1.05, o.stop ?? 93, -0.52, 0.17]);
  for (const [t, b, h, tw, pi] of k) {
    const br = (b * Math.PI) / 180, hr = (h * Math.PI) / 180, sb = Math.sin(br), ch = Math.cos(hr), sh = Math.sin(hr);
    const x = 0.05 * s - ax * sh * 0.27, wide = x * s > 0 ? 1.15 : 0.8;
    c.set(t, {
      [L + 'X']: x * wide + 0.03 * s, [L + 'Y']: -0.13 - ay * sh * 0.3, [L + 'Z']: 0.1 + Math.max(0, ch) * 0.36 * reach,
      [L + 'DX']: -ax * sb, [L + 'DY']: -ay * sb + 0.04, [L + 'DZ']: Math.cos(br), [L + 'EL']: 0.15 + (ay * -sh > 0.2 ? 0.35 : 0), [L + 'CURL']: 1,
    } as Pose);
    if (o.body !== false) c.set(t, { SYAW: ax * tw * pw, SPIT: 0.07 + ay * pi * pw, SROL: -ax * ay * tw * 0.12 });
  }
  // The hips start the turn and have finished it before the blade lands.
  if (o.body !== false) for (const [t, y] of [[hit - lead, 0.33], [hit - lead * 0.55, 0.2], [hit - lead * 0.2, -0.13], [hit, -0.17], [hit + tail, -0.27]] as const) c.set(t, { HYAW: ax * y * pw });
}
type V3 = readonly [number, number, number];
/**
 * Fencing poses are given relative to where the character faces, not to the chest, so the point stays on its target
 * while the body turns behind it. body: [hip turn, chest turn, forward lean, hip height, hip shift].
 */
function fence(c: Clip, t: number, body: readonly [number, number, number, number, number], hand: V3, dir: V3, el = 0.2) {
  const [hy, sy, pit, h, z] = body, a = hy + sy, ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(pit), sp = Math.sin(pit);
  const to = (v: V3): V3 => { const x = v[0] * ca - v[2] * sa, q = v[0] * sa + v[2] * ca; return [x, v[1] * cp + q * sp, -v[1] * sp + q * cp]; };
  const p = to(hand), d = to(dir), n = Math.hypot(...d);
  c.set(t, { HYAW: hy, SYAW: sy, SPIT: pit, HY: h, HZ: z, RX: p[0], RY: p[1], RZ: p[2], RDX: d[0] / n, RDY: d[1] / n, RDZ: d[2] / n, REL: el, RCURL: 1 });
}
interface StabOpts { lead: number; hold?: number; x?: number; y?: number; deep?: number; high?: number }
/** One thrust: drawn back behind the shield, hips first, arm last, the point stays on its line and is held there for a beat. */
function stab(c: Clip, hit: number, o: StabOpts) {
  const { lead, hold = 0.06, x = 0, y = 0, deep: d = 1, high = 0 } = o;
  const aim: V3 = [x * 0.5 - 0.03, y * 0.45, 1];
  fence(c, hit - lead, [0.08 + 0.24 * d, 0.16 + 0.34 * d, 0.03 - 0.05 * d, -0.1 - 0.05 * d, -0.02 - 0.07 * d], [0.25, -0.13 + high, -0.02 - 0.12 * d], [aim[0] - 0.08, aim[1] - high * 0.5, 1], 0.4 + high);
  fence(c, hit - lead * 0.3, [-0.1 * d, 0.02 + 0.12 * d, 0.05 + 0.06 * d, -0.11 - 0.1 * d, 0.02 + 0.06 * d], [0.2, -0.12 + high * 0.8, 0.1 - 0.02 * d], [aim[0] - 0.03, aim[1] - high * 0.4, 1], 0.35 + high * 0.6);
  const end = [-0.18 - 0.2 * d, -0.12 - 0.3 * d, 0.08 + 0.15 * d, -0.12 - 0.15 * d, 0.05 + 0.14 * d] as const, h: V3 = [0.08 + x * 0.22, -0.05 + y * 0.28 + high * 0.15, 0.42 + 0.14 * d];
  fence(c, hit, end, h, aim, 0.15); fence(c, hit + hold, [end[0], end[1] - 0.03, end[2] + 0.015, end[3] - 0.01, end[4] + 0.01], [h[0], h[1] - 0.005, h[2] - 0.01], aim, 0.15);
}
/** Feet, given as [right x, right z, left x, left z]; a foot that travels between keys is lifted halfway. */
function feet(c: Clip, keys: [number, number, number, number, number, Pose?][]) {
  let p: (typeof keys)[number] | undefined;
  for (const k of keys) {
    const [t, rx, rz, lx, lz, extra] = k;
    const back = (z: number, oz: number) => (z < oz - 0.25 ? 0.5 : 0);
    c.set(t, { FRX: rx, FRZ: rz, FLX: lx, FLZ: lz, FRY: 0, FLY: 0, FRPIT: back(rz, lz), FLPIT: back(lz, rz), FRYAW: rz < lz ? 0.6 : 0.1, FLYAW: lz < rz ? -0.6 : -0.1, ...extra });
    if (p) {
      const m = (p[0] + t) / 2;
      if (Math.hypot(rx - p[1], rz - p[2]) > 0.1) c.set(m, { FRY: 0.07 });
      if (Math.hypot(lx - p[3], lz - p[4]) > 0.1) c.set(m, { FLY: 0.07 });
    }
    p = k;
  }
}
/** Free left hand counterbalances the cut, or keeps the shield up. */
function offhand(c: Clip, shield: boolean, keys: [number, number][]) {
  for (const [t, k] of keys) c.set(t, shield
    ? { LX: -0.14 - 0.08 * k, LY: -0.2, LZ: 0.3 - 0.1 * k, LDX: 0.25, LDY: 1, LDZ: 0.1, LCURL: 0.9, LEL: 0.1 }
    : { LX: -0.34 - 0.12 * k, LY: -0.18 - 0.08 * k, LZ: 0.24 - 0.34 * k, LDX: 0.2, LDY: 0.8, LDZ: 0.4, LCURL: 0.1, LEL: 0.25 });
}
const twin: Pose = { LX: -0.34, LY: -0.3, LZ: -0.02, LDX: -0.55, LDY: -0.2, LDZ: -0.6, LCURL: 1, LEL: 0.2 };

const at = (s: SkillId, i: number) => (i + 1) / (SKILLS[s].hits + 1);
function skill(id: SkillId, st: Style, dual: boolean, seq: number): Clip {
  if (st.weapon === 'rapier') return rapier(id, seq);
  const c = new Clip(), h = (i: number) => at(id, i);
  const off = (k: [number, number][]) => { if (dual && id !== 'cross') { for (const [t, v] of k) c.set(t, { ...twin, LZ: -0.02 - 0.12 * v, LX: -0.34 - 0.06 * v }); } else offhand(c, false, k); };
  switch (id) {
    case 'basic': {
      const v = seq % 3, a = [[0.85, 0.5], [-0.95, 0.15], [0.6, -0.8]][v];
      cut(c, 0.5, a[0], a[1], { lead: 0.3, tail: 0.24, power: 0.9, to: v === 2 ? 84 : 112, stop: v === 2 ? 52 : undefined, end: true }); off([[0.2, 0.2], [0.6, 1]]);
      const r = v === 1 ? -1 : 1;
      feet(c, r > 0 ? [[0.1, 0.2, -0.2, -0.17, 0.2], [0.46, 0.17, 0.32, -0.2, -0.22], [1, 0.17, 0.32, -0.2, -0.22]] : [[0.1, 0.2, 0.2, -0.17, -0.2], [0.46, 0.22, -0.24, -0.15, 0.34], [1, 0.22, -0.24, -0.15, 0.34]]);
      c.set(0.18, { HY: -0.1, HZ: -0.05 }).set(0.5, { HY: -0.15, HZ: 0.08 }).set(1, { HY: -0.1, HZ: 0.05 }); break;
    }
    case 'heavy':
      // A drawn cut: folded over the hilt at the left hip, perfectly still, then one line from hip to sky; the arm stays where it ended.
      c.set(0.14, { HY: -0.26, HZ: -0.06, SYAW: -0.46, HYAW: -0.2, SPIT: 0.36, GPIT: -0.16, RX: -0.1, RY: -0.31, RZ: 0.17, RDX: -0.45, RDY: -0.2, RDZ: -0.87, REL: 0.3, RCURL: 1 })
        .set(0.5, { HY: -0.38, HZ: -0.12, SYAW: -0.62, HYAW: -0.28, SPIT: 0.46, GPIT: -0.24, RX: -0.12, RY: -0.31, RZ: 0.15, RDX: -0.45, RDY: -0.2, RDZ: -0.87, REL: 0.3, RCURL: 1 });
      cut(c, 0.62, -1, -0.3, { lead: 0.09, tail: 0.09, power: 1.6, from: 140, to: 122, reach: 1.1, end: true }); off([[0.14, 0.1], [0.5, 0], [0.66, 1], [1, 0.8]]);
      feet(c, [[0.1, 0.2, 0.12, -0.2, -0.24], [0.46, 0.2, 0.14, -0.22, -0.34], [0.6, 0.22, 0.56, -0.28, -0.42], [1, 0.22, 0.56, -0.28, -0.42]]);
      c.set(0.62, { HY: -0.34, HZ: 0.16, SPIT: 0.22, GPIT: -0.06 }).set(0.78, { HY: -0.35, HZ: 0.18, SPIT: 0.16 }).set(1, { HY: -0.24, HZ: 0.12, SPIT: 0.14, GPIT: 0 }); break;
    case 'slash':
      cut(c, h(0), 0.62, 0.78, { lead: 0.24, tail: 0.14, power: 1.25, from: 142, to: 120 });
      cut(c, h(1), -0.72, 0.7, { lead: 0.15, tail: 0.17, power: 1.35, to: 118, end: true }); off([[0.1, 0], [0.4, 1], [0.7, 0.2], [0.9, 0.9]]);
      feet(c, [[0.09, 0.24, -0.26, -0.17, 0.16], [0.31, 0.24, 0.42, -0.22, -0.28], [0.5, 0.24, 0.42, -0.24, -0.26], [0.65, 0.27, -0.1, -0.18, 0.56], [1, 0.27, -0.1, -0.18, 0.56]]);
      c.set(0.09, { HY: -0.04, HZ: -0.1 }).set(0.34, { HY: -0.2, HZ: 0.12 }).set(0.52, { HY: -0.07, HZ: 0.14 }).set(0.7, { HY: -0.26, HZ: 0.24 }).set(1, { HY: -0.22, HZ: 0.22 }); break;
    case 'zed':
      cut(c, h(0), -1, 0.12, { lead: 0.13, tail: 0.07, power: 0.8 });
      cut(c, h(1), 0.72, 0.7, { lead: 0.1, tail: 0.075, power: 0.95 });
      cut(c, h(2), -1, -0.08, { lead: 0.1, tail: 0.07, power: 0.9 });
      cut(c, h(3), 0.9, -0.42, { lead: 0.11, tail: 0.13, power: 1.2, to: 122, end: true }); off([[0.1, 0.3], [0.2, 1], [0.4, 0.2], [0.6, 1], [0.8, 0.5], [0.95, 1]]);
      feet(c, [[0.05, 0.2, -0.15, -0.18, 0.18], [0.18, 0.2, -0.2, -0.16, 0.34], [0.38, 0.16, 0.4, -0.2, -0.18], [0.58, 0.22, -0.16, -0.16, 0.42], [0.69, 0.2, 0.06, -0.2, 0.1], [0.8, 0.18, 0.5, -0.26, -0.3], [1, 0.18, 0.5, -0.26, -0.3]]);
      c.set(0.06, { HY: -0.1, HZ: -0.04, SPIN: 0 }).set(0.2, { HY: -0.15, HZ: 0.08 }).set(0.4, { HY: -0.18, HZ: 0.1 }).set(0.6, { HY: -0.14, HZ: 0.12, SPIN: 0, LIFT: 0 })
        .set(0.69, { LIFT: 0.14, HY: -0.08 }).set(0.78, { SPIN: -Math.PI * 2, LIFT: 0 }).set(0.82, { HY: -0.27, HZ: 0.14 }).set(1, { HY: -0.18, HZ: 0.12, SPIN: -Math.PI * 2 }); break;
    case 'circle': {
      // Blade wheels once in front as a guard, then answers with a flat counter cut.
      for (let i = 0; i <= 9; i++) {
        const a = Math.PI * (0.75 - (i / 9) * 2.05);
        c.set(0.02 + i * 0.034, { RX: 0.07 + Math.cos(a) * 0.07, RY: -0.14 + Math.sin(a) * 0.07, RZ: 0.4, RDX: Math.cos(a), RDY: Math.sin(a), RDZ: 0.32, RCURL: 1, REL: 0.3 });
      }
      c.set(0.04, { SYAW: 0.1, HYAW: 0.05, SPIT: 0.04, HY: -0.12, HZ: -0.04 }).set(0.3, { SYAW: 0.25, HYAW: 0.1, SPIT: 0.02 });
      cut(c, h(0), 1, -0.12, { lead: 0.115, tail: 0.2, power: 1.25, to: 122, end: true }); off([[0.1, 0], [0.32, 0.1], [0.56, 1]]);
      feet(c, [[0.05, 0.24, -0.2, -0.2, 0.22], [0.34, 0.26, -0.26, -0.2, 0.22], [0.5, 0.2, 0.46, -0.24, -0.24], [1, 0.2, 0.46, -0.24, -0.24]]);
      c.set(0.36, { HY: -0.18, HZ: -0.1 }).set(0.5, { HY: -0.22, HZ: 0.14 }).set(1, { HY: -0.16, HZ: 0.12 }); break;
    }
    case 'cross': {
      const T = Math.PI * 2, o = { lead: 0.062, tail: 0.046, body: false };
      const lines: [number, number][] = [[0.7, 0.7], [-0.7, 0.7], [0.75, -0.66], [-0.75, -0.66], [1, 0.05], [-1, -0.05], [1, 0.1], [-1, 0.1],
        [0.5, 0.86], [-0.5, 0.86], [0.95, 0.3], [-0.95, 0.3], [1, 0], [-1, 0], [0.72, 0.7], [-0.72, 0.7]];
      lines.forEach(([x, y], i) => cut(c, h(i) - (i === 14 ? 0 : 0), x, y, { ...o, hand: i % 2 ? -1 : 1, lead: i < 2 ? 0.045 : o.lead, power: 1 }));
      // Torso drives alternate cuts; two full turns carry the flat ones.
      lines.forEach(([x, y], i) => c.set(h(i), { SYAW: (i % 2 ? 1 : -1) * 0.38, SPIT: 0.14 + y * 0.08, SROL: (i % 2 ? -1 : 1) * 0.05, HYAW: (i % 2 ? 1 : -1) * 0.14, HY: -0.17 - (i % 4 === 1 ? 0.05 : 0) }) && x);
      c.set(0, { SPIN: 0 }).set(h(3) + 0.01, { SPIN: 0 }).set(h(7), { SPIN: -T }).set(h(10), { SPIN: -T }).set(h(13) + 0.012, { SPIN: -2 * T }).set(1, { SPIN: -2 * T });
      feet(c, [[0.02, 0.22, -0.18, -0.2, 0.2], [0.13, 0.18, 0.3, -0.22, -0.2], [0.23, 0.24, -0.2, -0.18, 0.32], [0.31, 0.2, 0.12, -0.22, -0.06], [0.39, 0.24, -0.08, -0.2, 0.14], [0.47, 0.18, 0.28, -0.22, -0.2],
        [0.6, 0.24, -0.18, -0.18, 0.34], [0.69, 0.2, 0.14, -0.22, -0.08], [0.77, 0.24, -0.1, -0.2, 0.12], [0.87, 0.24, 0.42, -0.26, -0.3], [1, 0.24, 0.42, -0.26, -0.3]]);
      c.set(h(13), { LIFT: 0 }).set(h(13) + 0.02, { LIFT: 0.07 }).set(h(14), { LIFT: 0 }).set(h(15), { HY: -0.27, HZ: 0.14, SPIT: 0.34, SYAW: 0 }).set(1, { HY: -0.2, HZ: 0.12, SPIT: 0.22, SYAW: 0 });
      break;
    }
    case 'burst': {
      const w = dual ? { lead: 0.07, tail: 0.05 } : { lead: 0.062, tail: 0.045 }, T = Math.PI * 2;
      const lines: [number, number][] = [[0.8, 0.6], [-0.9, -0.4], [0.4, -0.92], [1, 0.1], [-1, 0.2], [1, -0.1], [-0.6, 0.8], [0.12, 1]];
      lines.forEach(([x, y], i) => cut(c, h(i), x, y, i === 7 ? { lead: 0.066, tail: 0.05, power: 0.7, from: 150, to: 46, stop: 38, end: true } : { ...w, power: 0.85 }));
      off([[0.05, 0], [h(0), 1], [h(1), 0.2], [h(2), 1], [h(4), 0.7], [h(6), 0.4], [h(7), 1]]);
      feet(c, [[0.03, 0.22, -0.22, -0.2, 0.2], [h(0), 0.18, 0.36, -0.22, -0.22], [h(1), 0.24, -0.2, -0.16, 0.38], [h(2) - 0.02, 0.18, 0.2, -0.18, 0.02]]);
      c.set(0.3, { LIFT: 0, AIR: 0, SPIN: 0, HY: -0.24 }).set(0.36, { AIR: 1, FRPIT: 0.9, FLPIT: 0.9, FLY: 0, FRY: 0 }).set(0.42, { LIFT: 0.42, HY: -0.02 }).set(0.6, { LIFT: 1.25, FRY: 0.36, FRZ: 0.16, FRX: 0.16, FLY: 0.2, FLZ: -0.3, FLX: -0.14, FRPIT: 0.5, FLPIT: 1.1 })
        .set(0.74, { LIFT: 1.12, SPIN: -T, FRY: 0.3, FLY: 0.26 }).set(0.865, { LIFT: 0.02, FRY: 0, FLY: 0, FRZ: 0.42, FRX: 0.22, FLZ: -0.34, FLX: -0.26, FRPIT: 0, FLPIT: 0.6, AIR: 1 })
        .set(0.885, { LIFT: 0, AIR: 0, HY: -0.34, HZ: 0.1 }).set(1, { HY: -0.26, HZ: 0.1, SPIN: -T });
      c.set(h(7), { SPIT: 0.42 }).set(0.94, { SPIT: 0.5 }).set(1, { SPIT: 0.4 });
    }
  }
  return c;
}

/**
 * Off the ground after 9 % (JUMP in combat/jump.ts), highest in the middle, down at the end; the height itself comes from
 * the simulation. variant: run or stand, the foot that leads and lands, and an A when the sword is out.
 */
function jump(variant: string, st: Style, dual: boolean): Clip {
  const c = new Clip(), run = variant.startsWith('run'), armed = variant.endsWith('A'), r = /RA?$/.test(variant), hw = st.hw, k = r ? 1 : -1, sh = st.weapon === 'rapier', soft = sh ? 0.85 : 1;
  /** Leading and trailing foot: forward, up, pitch. */
  const legs = (t: number, a: V3, b: V3, wide = 0.02) => { const [R, L] = r ? [a, b] : [b, a]; c.set(t, { FRX: hw + wide, FRZ: R[0], FRY: R[1], FRPIT: R[2], FLX: -hw - wide, FLZ: L[0], FLY: L[1], FLPIT: L[2], FRYAW: 0.08, FLYAW: -0.08 }); };
  /** Free arms, k > 0: the arm beside the leading leg goes back, the other forward. */
  const arms = (t: number, fwd: number, up: number, wide: number, twist = 0) => {
    const z = twist * k; c.set(t, { RX: st.base[F.RX] + wide, RY: -0.46 + up, RZ: fwd - z, RDX: -0.3, RDY: 0.2 + up, RDZ: 0.8, RCURL: 0.3, REL: 0.1 + wide, LX: st.base[F.LX] - wide, LY: -0.46 + up, LZ: fwd + z, LDX: 0.3, LDY: 0.2 + up, LDZ: 0.8, LCURL: 0.3, LEL: 0.1 + wide });
  };
  c.set(0.075, { AIR: 0 }).set(0.092, { AIR: 1 });
  if (run) {
    c.set(0.08, { HY: -0.15 * soft, SPIT: 0.27, HPIT: 0.08, SYAW: 0, HYAW: 0, HZ: 0.02, HX: 0, HROL: 0, SROL: 0, KNEE: 0.05 }).set(0.2, { HY: 0.005, SPIT: 0.07, HPIT: 0.05, HYAW: -0.14 * k, SYAW: 0.3 * k })
      .set(0.52, { HY: -0.02, SPIT: 0.17, HPIT: 0.07, HYAW: -0.18 * k, SYAW: 0.34 * k, GPIT: 0.02 }).set(0.86, { HY: -0.01, SPIT: 0.24, HPIT: 0.05, HYAW: -0.12 * k, SYAW: 0.2 * k, GPIT: 0.1 }).set(1, { HY: -0.03, SPIT: 0.22, HYAW: -0.1 * k, SYAW: 0.16 * k });
    legs(0.2, [0.24, 0.3, 0.35], [-0.42, 0.03, 1.15]); legs(0.5, [0.4, 0.33 * soft, 0], [-0.4, 0.34 * soft, 1.35]); legs(0.84, [0.32, 0.05, -0.22], [-0.3, 0.26, 1.15]); legs(1, [0.27, 0, -0.12], [-0.26, 0.17, 0.95]);
    arms(0.08, -0.06, 0.04, 0.02, 0.1); arms(0.24, 0.1, 0.24, 0.05, 0.27); arms(0.55, 0.06, 0.26, 0.13, 0.27); arms(0.86, 0.06, 0.16, 0.12, 0.17); arms(1, 0.06, 0.1, 0.06, 0.16);
  } else {
    c.set(0.08, { HY: -0.25 * soft, SPIT: 0.36, HPIT: 0.12, HZ: -0.05, HX: 0, HROL: 0, SROL: 0, HYAW: 0, SYAW: 0, KNEE: 0.12, GPIT: -0.05 }).set(0.19, { HY: 0.02, SPIT: -0.04, HPIT: 0, HZ: 0.01, GPIT: -0.06 })
      .set(0.5, { HY: -0.02, SPIT: 0.14, HPIT: 0.06, HYAW: -0.06 * k, SYAW: 0.08 * k, GPIT: 0.05 }).set(0.86, { HY: -0.005, SPIT: 0.13, HPIT: 0.03, GPIT: 0.16 }).set(1, { HY: -0.04, SPIT: 0.17, HYAW: 0, SYAW: 0 });
    legs(0.2, [-0.02, 0.03, 0.95], [-0.08, 0.02, 1.05]); legs(0.5, [0.15, 0.29 * soft, 0.35], [-0.08, 0.24 * soft, 0.85]); legs(0.85, [0.07, 0.04, 0.32], [-0.03, 0.03, 0.42], 0.04); legs(1, [0.05, 0, 0.16], [-0.04, 0, 0.2], 0.05);
    arms(0.08, -0.24, 0.05, 0.04); arms(0.22, 0.25, 0.3, 0.06); arms(0.52, 0.12, 0.25, 0.17); arms(0.86, 0.08, 0.15, 0.17); arms(1, 0.08, 0.06, 0.1);
  }
  if (armed || sh) {
    // Whatever is carried stays clear of the legs.
    const L: Pose | null = dual && armed ? { LX: -0.4, LY: -0.27, LZ: -0.08, LDX: -0.55, LDY: -0.22, LDZ: -0.75, LCURL: 1, LEL: 0.3 } : sh && armed ? { LX: -0.23, LY: -0.18, LZ: 0.27, LDX: 0.2, LDY: 1, LDZ: 0.12, LCURL: 0.9, LEL: 0.2 } : null;
    const R: Pose | null = !armed ? null : sh ? { RX: 0.36, RY: -0.24, RZ: 0.0, RDX: 0.42, RDY: 0.5, RDZ: 0.65, RCURL: 1, REL: 0.25 } : { RX: 0.42, RY: -0.26, RZ: -0.1, RDX: 0.55, RDY: -0.22, RDZ: -0.75, RCURL: 1, REL: 0.3 };
    for (const t of [0.08, 0.2, 0.22, 0.24, 0.52, 0.55, 0.86, 1]) { const q = t < 0.1 ? -0.06 : t > 0.8 ? -0.05 : 0.04; if (R) c.set(t, { ...R, RY: R.RY! + q }); if (L) c.set(t, { ...L, LY: L.LY! + q }); }
  }
  return c;
}

function other(name: ActionName, st: Style, dual: boolean, seq: number, variant?: string): Clip | null {
  const c = new Clip(), sh = st.weapon === 'rapier', hw = st.hw;
  switch (name) {
    case 'dodge': {
      // A low leap that keeps the shape of its direction: diving forward, springing back, or thrown to one side.
      const k = variant === 'left' ? -1 : variant === 'right' ? 1 : 0, back = variant === 'back';
      if (k) c.set(0.08, { HY: -0.22, HX: 0.05 * k, HROL: -0.1 * k, SROL: 0.06 * k, SPIT: 0.2 })
        .set(0.4, { HY: -0.14, HX: 0, HROL: -0.24 * k, SROL: -0.2 * k, GROL: 0.22 * k, HYAW: 0.3 * k, SYAW: -0.12 * k, SPIT: 0.2, HPIT: 0.06, FRX: k > 0 ? 0.46 : 0.42, FLX: k > 0 ? -0.42 : -0.46, FRZ: k > 0 ? 0.08 : -0.12, FLZ: k > 0 ? -0.12 : 0.08, FRY: k > 0 ? 0.12 : 0.03, FLY: k > 0 ? 0.03 : 0.12, FRPIT: k > 0 ? -0.1 : 0.8, FLPIT: k > 0 ? 0.8 : -0.1, FRYAW: 0.35 * k + 0.1, FLYAW: 0.35 * k - 0.1 })
        .set(0.84, { HY: -0.27, HX: -0.06 * k, HROL: 0.08 * k, SROL: 0.1 * k, GROL: 0, HYAW: 0.1 * k, SYAW: 0, SPIT: 0.26, FRX: 0.27, FLX: -0.27, FRZ: -0.14, FLZ: 0.14, FRY: 0, FLY: 0, FRPIT: 0.1, FLPIT: 0 }).set(1, { HY: -0.21, HX: 0, HROL: 0, SROL: 0, SPIT: 0.18 });
      else if (back) c.set(0.08, { HY: -0.24, SPIT: 0.3, HPIT: 0.08 })
        .set(0.4, { HY: -0.13, HZ: 0.02, HPIT: -0.16, SPIT: 0.2, GPIT: 0.02, HYAW: 0.25, SYAW: -0.05, FRX: hw + 0.08, FLX: -hw - 0.06, FRZ: -0.2, FLZ: 0.42, FRY: 0.1, FLY: 0.16, FRPIT: 0.6, FLPIT: -0.3 })
        .set(0.84, { HY: -0.29, HZ: -0.04, HPIT: 0.06, SPIT: 0.32, FRX: hw + 0.16, FLX: -hw - 0.1, FRZ: -0.38, FLZ: 0.26, FRY: 0, FLY: 0, FRPIT: 0.35, FLPIT: 0 }).set(1, { HY: -0.21, HZ: 0, SPIT: 0.22, HPIT: 0.02 });
      else c.set(0.08, { HY: -0.25, HPIT: 0.2, SPIT: 0.36 })
        .set(0.4, { HY: -0.16, HZ: 0.04, HPIT: 0.36, SPIT: 0.36, GPIT: -0.04, HYAW: 0.14, SYAW: -0.1, FRX: hw + 0.04, FLX: -hw - 0.04, FRZ: -0.52, FLZ: 0.36, FRY: 0.2, FLY: 0.12, FRPIT: 1.25, FLPIT: 0.1 })
        .set(0.84, { HY: -0.3, HZ: 0, HPIT: 0.14, SPIT: 0.36, FRX: hw + 0.12, FLX: -hw - 0.1, FRZ: -0.3, FLZ: 0.36, FRY: 0, FLY: 0, FRPIT: 0.5, FLPIT: 0 }).set(1, { HY: -0.2, HPIT: 0.04, SPIT: 0.2 });
      c.set(0.06, { LIFT: 0, AIR: 0 }).set(0.1, { AIR: 1 }).set(0.42, { LIFT: 0.13 }).set(0.85, { LIFT: 0 }).set(0.88, { AIR: 0 });
      if (sh) { guardArm(c, [[0.3, k < 0 ? -0.6 : 0], [1, 0]]); c.set(0.3, { RX: 0.36, RY: -0.3, RZ: -0.1, RDX: 0.45, RDY: -0.3, RDZ: -0.8, REL: 0.35 }).set(0.75, { RX: 0.34, RY: -0.28, RZ: -0.02, RDX: 0.5, RDY: -0.1, RDZ: 0.3 }).set(1, { RX: 0.3, RY: -0.22, RZ: 0.06, RDX: -0.05, RDY: 0.1, RDZ: 1 }); return c; }
      c.set(0.3, { RX: 0.42, RY: -0.27, RZ: -0.14, RDX: 0.55, RDY: -0.25, RDZ: -0.75, REL: 0.35 }); c.set(0.3, dual ? { ...twin, LX: -0.4, LZ: -0.12 } : { LX: -0.32, LY: -0.16, LZ: back ? 0.32 : 0.14, LDX: 0.3, LDY: 0.9, LDZ: 0.2, LCURL: 0.1, LEL: 0.3 }); return c;
    }
    case 'jump': return jump(variant ?? 'standR', st, dual);
    case 'parry':
      c.upper = true;
      if (sh) c.set(0.16, { HYAW: 0.5, SYAW: 0.3, HY: -0.14, HZ: -0.05, LX: -0.16, LY: -0.12, LZ: 0.24 })
        .set(0.36, { HYAW: 0.72, SYAW: 0.18, SPIT: 0.24, HROL: 0.03, HY: -0.24, HZ: 0.2, FLX: -0.1, FLZ: 0.56, FRX: 0.16, FRZ: -0.42, FRPIT: 0.7, FLPIT: 0, FRYAW: 0.7, LX: -0.36, LY: -0.05, LZ: 0.32, LDX: 0.05, LDY: 1, LDZ: 0.12, LCURL: 1, LEL: 0.5,
          RX: 0.4, RY: -0.34, RZ: -0.2, RDX: 0.5, RDY: -0.35, RDZ: -0.75, GYAW: -0.1 })
        .set(0.55, { HZ: 0.15, LZ: 0.27 }).set(1, { HZ: 0.17, HY: -0.2 });
      else {
        // Blade across the body with the free hand behind it: braced, driven back by the blow, pushing through.
        const wall: Pose = { RX: 0.15, RY: -0.09, RZ: 0.37, RDX: -0.82, RDY: 0.5, RDZ: 0.16, REL: 0.45, RCURL: 1, LX: dual ? -0.13 : -0.25, LY: -0.05, LZ: 0.36, LDX: dual ? 0.8 : 0.4, LDY: dual ? 0.5 : 0.8, LDZ: 0.1, LCURL: dual ? 1 : 0.05, LEL: 0.35 };
        c.set(0.14, { ...wall, HY: -0.17, HYAW: 0.22, SYAW: 0.08, SPIT: 0.14, HPIT: 0.04, HZ: 0.03, FRX: 0.25, FRZ: -0.34, FRYAW: 0.7, FRPIT: 0.15, FLX: -0.19, FLZ: 0.28 })
          .set(0.36, { HY: -0.24, HZ: -0.12, SPIT: -0.03, SYAW: 0.2, RZ: 0.27, RY: -0.05, LZ: 0.29, GPIT: 0.06, FRPIT: 0.45 }).set(0.75, { HY: -0.2, HZ: 0, SPIT: 0.15, SYAW: 0.06, RZ: 0.39, RY: -0.09, LZ: 0.37, GPIT: 0, FRPIT: 0.25 });
      }
      return c;
    case 'hurt': {
      // The blow goes through the body from the chest down; the head whips after it, the hips give and one foot steps to catch the weight.
      const k = seq % 2 ? 1 : -1; c.upper = true;
      c.set(0.12, { GPIT: 0.1, GROL: -0.06 * k, HX: 0 }).set(0.3, { HX: 0.03 * k, HROL: 0.07 * k, KNEE: 0.12, SPIT: -0.26, SYAW: 0.5 * k, HYAW: 0.24 * k, SROL: 0.2 * k, HZ: -0.15, HY: -0.15, HPIT: -0.12, GPIT: -0.14, GROL: 0.24 * k, GYAW: 0.2 * k, GAZE: 0.35, RX: 0.42, RY: -0.24, RZ: 0.1, LX: -0.36, LY: -0.14, LZ: 0.28, FRX: hw + 0.1, FRZ: -0.3, FRPIT: 0.4, FLX: -hw - 0.06, FLZ: 0.16 })
        .set(1, { HX: 0, HROL: 0, SPIT: 0.14, SYAW: 0.1 * k, HYAW: 0.22, SROL: 0, HZ: -0.05, HY: -0.17, HPIT: 0.04, GPIT: 0.05, GROL: 0, GYAW: 0, GAZE: 0.8, FRZ: -0.26, FRPIT: 0.2, FLZ: 0.2 }); return c;
    }
    case 'stagger':
      c.set(0.15, { SPIT: -0.36, SYAW: 0.42, HZ: -0.2, HY: -0.12, HPIT: -0.1, GPIT: -0.24, GAZE: 0.3, FRZ: -0.44, FRPIT: 0.5, FRX: hw + 0.12, FLZ: 0.1, RX: 0.46, RY: -0.12, RZ: -0.04, LX: -0.46, LY: -0.1, LZ: 0.1, RDX: 0.75, RDY: 0.2, RDZ: 0.1 })
        .set(0.4, { SPIT: 0.5, SYAW: -0.12, HZ: -0.1, HY: -0.26, HPIT: 0.2, GPIT: 0.5, RX: 0.34, RY: -0.4, RZ: 0.14, RDX: 0.55, RDY: -0.5, RDZ: 0.6, LX: -0.16, LY: -0.36, LZ: 0.26, FRZ: -0.3, FLZ: 0.24, FLX: -hw - 0.1, SROL: 0.1 })
        .set(0.7, { SROL: -0.1, HY: -0.23, SPIT: 0.42 }).set(1, { SPIT: 0.24, HY: -0.14, HPIT: 0.06, GPIT: 0.1, GAZE: 0.8, SROL: 0 }); return c;
    case 'recover': return null; // the body simply comes back to its guard, see Rig.update
    case 'downed': {
      // One knee down, leaning on the planted blade.
      const kneel: Pose = { HY: -0.44, HZ: -0.04, HYAW: 0.1, SPIT: 0.5, HPIT: 0.16, SROL: 0.07, GPIT: 0.55, GAZE: 0.55, FLX: -hw - 0.06, FLZ: 0.3, FLYAW: -0.1, FLPIT: 0, FRX: hw + 0.03, FRZ: -0.36, FRPIT: 1.25, FRYAW: 0.05, KNEE: 0.02,
        RX: 0.25, RY: -0.24, RZ: 0.42, RDX: 0.05, RDY: -0.86, RDZ: -0.5, REL: 0.35, LX: -0.12, LY: -0.42, LZ: 0.32, LDX: 0.8, LDY: 0.3, LDZ: 0.3, LCURL: 0.4 };
      if (!st.armed || st.weapon === 'bow') Object.assign(kneel, { RX: 0.14, RY: -0.44, RZ: 0.3, RDX: -0.7, RDY: 0.3, RDZ: 0.3 });
      return c.set(0.5, kneel).set(1, { SPIT: 0.54 });
    }
    case 'death':
      return c.set(0.14, { SPIT: -0.25, HY: -0.06, GAZE: 0.3, GPIT: -0.2 })
        .set(0.42, { HY: -0.47, HZ: -0.05, HPIT: 0.1, SPIT: 0.4, GPIT: 0.5, GAZE: 0.1, FRX: hw + 0.04, FLX: -hw - 0.04, FRZ: -0.38, FLZ: -0.36, FRPIT: 1.3, FLPIT: 1.3, FRY: 0, FLY: 0, RX: 0.34, RY: -0.44, RZ: 0.12, RDX: 0.6, RDY: -0.3, RDZ: 0.7, LX: -0.3, LY: -0.46, LZ: 0.12, AIR: 0 })
        .set(0.5, { AIR: 1 }).set(0.78, { HY: -0.8, HZ: -0.1, HPIT: 1.42, SPIT: 0.1, HROL: 0.06, SROL: 0.05, GYAW: 0.6, GPIT: -0.1, GAZE: 0, FRZ: -0.86, FLZ: -0.8, FRPIT: 1.5, FLPIT: 1.5, FRY: 0.02, FLY: 0.02, RX: 0.34, RY: 0.12, RZ: 0.06, RDX: 0.3, RDY: 0.9, RDZ: 0.1, LX: -0.4, LY: -0.16, LZ: 0.06, LDX: 0.7, LDY: 0.6, LDZ: 0, RCURL: 0.7 })
        .set(1, { HY: -0.81 });
    case 'heal':
      c.upper = true;
      return c.set(0.25, { LX: -0.07, LY: -0.16, LZ: 0.27, LDX: 0.75, LDY: 0.65, LDZ: 0.1, LCURL: 0.2, LEL: 0.25, SPIT: -0.02, GPIT: 0.14 }).set(0.55, { LX: -0.1, LY: 0.08, LZ: 0.34, LDX: 0.5, LDY: 0.85, SPIT: -0.12, GPIT: -0.24, HY: 0 })
        .set(0.8, { LX: -0.1, LY: 0.06, LZ: 0.34, SPIT: -0.1, GPIT: -0.2 }).set(1, { LX: -0.24, LY: -0.4, LZ: 0.12, LDX: 0.3, LDY: 0.3, LDZ: 0.9, SPIT: 0, GPIT: 0, LCURL: 0.35 });
    case 'talk': {
      const done = (c: Clip) => (st.strap ? c.drop('LX', 'LCURL') : c);
      c.upper = true; c.loop = 5.2;
      const way = seq % 3;
      if (way) {
        // Two other ways to talk: weighing one thing against another, or counting on the hand; with longer rests in between.
        const low: Pose = { LX: -0.2, LY: -0.33, LZ: 0.25, LDX: 0.1, LDY: 0.8, LDZ: 0.5, LCURL: 0.4 }, open: Pose = { LX: -0.27, LY: -0.23, LZ: 0.3, LDX: -0.9, LDY: 0.35, LDZ: 0.2, LCURL: 0.05 }, r = st.weapon === 'none'; c.loop = way === 1 ? 6.4 : 7.3;
        const R = (t: number, x: number, y: number, dx: number) => { if (r) c.set(t, { RX: x, RY: y, RZ: 0.28, RDX: dx, RDY: 0.75, RDZ: 0.3, RCURL: 0.25 }); };
        if (way === 1) {
          c.set(0, { ...low, SYAW: 0, SPIT: 0, GPIT: 0.02, GROL: 0 }).set(0.16, { ...open, SYAW: 0.09, GROL: -0.05, GPIT: 0.06 }).set(0.3, { ...open, LY: -0.26 }).set(0.44, { ...low, SYAW: -0.09, GROL: 0.06 }).set(0.6, { ...low, GPIT: 0.08 }).set(0.74, { ...open, LY: -0.27, SYAW: 0.03, SPIT: 0.04, GROL: 0, GPIT: -0.03 }).set(1, { ...low, SYAW: 0, SPIT: 0, GPIT: 0.02 });
          R(0, 0.2, -0.34, 0); R(0.3, 0.18, -0.33, 0.1); R(0.46, 0.29, -0.21, 0.85); R(0.58, 0.28, -0.25, 0.8); R(0.76, 0.27, -0.26, 0.7); R(1, 0.2, -0.34, 0);
        } else {
          const palm: Pose = { LX: -0.09, LY: -0.25, LZ: 0.3, LDX: -0.6, LDY: 0.5, LDZ: 0.4, LCURL: 0.1 };
          c.set(0, { ...low, GPIT: 0.02, SPIT: 0, SYAW: 0 }).set(0.14, { ...palm, GPIT: 0.14, SPIT: 0.03 }).set(0.5, { ...palm, LY: -0.24, GPIT: 0.12, SYAW: 0.03 }).set(0.64, { ...open, GPIT: -0.05, SPIT: -0.02, SYAW: -0.05 }).set(0.8, { ...low, GPIT: 0.05 }).set(1, { ...low, GPIT: 0.02, SPIT: 0, SYAW: 0 });
          R(0, 0.22, -0.36, -0.1); R(0.14, 0.06, -0.2, -0.5); for (const t of [0.22, 0.32, 0.42]) { R(t, 0.05, -0.235, -0.5); R(t + 0.05, 0.07, -0.19, -0.5); } R(0.64, 0.28, -0.24, 0.7); R(0.82, 0.22, -0.36, -0.1); R(1, 0.22, -0.36, -0.1);
        }
        return done(c);
      }
      const L: Pose[] = [{ LX: -0.2, LY: -0.24, LZ: 0.3, LDX: -0.5, LDY: 0.7, LDZ: 0.3, LCURL: 0.15 }, { LX: -0.3, LY: -0.18, LZ: 0.31, LDX: -0.8, LDY: 0.5, LDZ: 0.2, LCURL: 0 }, { LX: -0.12, LY: -0.2, LZ: 0.3, LDX: 0.1, LDY: 0.95, LDZ: 0.2, LCURL: 0.3 }];
      c.set(0, { ...L[0], SYAW: 0.03, GPIT: 0.02, GROL: 0 }).set(0.18, { ...L[1], SYAW: -0.1, GPIT: 0.09, GROL: 0.05 }).set(0.32, { ...L[1], LY: -0.22 }).set(0.5, { ...L[2], SYAW: 0.08, GPIT: -0.04, GROL: -0.05 }).set(0.62, { ...L[2], LY: -0.16, GPIT: 0.09 }).set(0.8, { ...L[0], SYAW: 0.02, GROL: 0.03 }).set(1, { ...L[0], SYAW: 0.03, GPIT: 0.02, GROL: 0 });
      if (st.weapon === 'none') c.set(0, { RX: 0.16, RY: -0.28, RZ: 0.28, RDX: 0.3, RDY: 0.9, RDZ: 0.2, RCURL: 0.2 }).set(0.3, { RX: 0.29, RY: -0.2, RZ: 0.31, RDX: 0.75 }).set(0.6, { RX: 0.13, RY: -0.27, RZ: 0.28, RDX: 0 }).set(1, { RX: 0.16, RY: -0.28, RZ: 0.28, RDX: 0.3 });
      return done(c);
    }
    case 'work':
      // Anvil strike: face of the anvil about 0.6 m ahead and 0.8 m up.
      c.loop = 1.25;
      return c.set(0, { HY: -0.06, HZ: -0.02, SPIT: 0.22, SYAW: -0.12, HYAW: 0.1, GPIT: 0.34, FRX: hw + 0.1, FRZ: -0.16, FRYAW: 0.4, FLX: -hw - 0.08, FLZ: 0.16, LX: -0.1, LY: -0.42, LZ: 0.33, LDX: 0.6, LDY: 0.6, LDZ: 0.4, LCURL: 1, RX: 0.13, RY: -0.36, RZ: 0.4, RDX: -0.1, RDY: 0.02, RDZ: 1, RCURL: 1 })
        .set(0.1, { RY: -0.3, RDY: 0.24, SPIT: 0.2 }).set(0.5, { RX: 0.27, RY: 0.12, RZ: 0.02, RDX: 0.12, RDY: 0.95, RDZ: -0.5, REL: 0.5, SPIT: 0.02, SYAW: 0.26, HY: -0.02 }).set(0.6, { RX: 0.27, RY: 0.14, RZ: 0.0, RDY: 0.95, RDZ: -0.6, SPIT: 0, SYAW: 0.28 })
        .set(0.7, { RX: 0.22, RY: 0.04, RZ: 0.28, RDX: 0, RDY: 0.75, RDZ: 0.6, SPIT: 0.14 }).set(0.78, { RX: 0.13, RY: -0.37, RZ: 0.41, RDX: -0.1, RDY: -0.02, RDZ: 1, REL: 0.1, SPIT: 0.27, SYAW: -0.14, HY: -0.08 })
        .set(0.84, { RY: -0.33, RDY: 0.12 }).set(0.9, { RY: -0.36, RDY: 0.02 }).set(1, { RX: 0.13, RY: -0.36, RZ: 0.4, RDX: -0.1, RDY: 0.02, RDZ: 1, SPIT: 0.22, SYAW: -0.12, HY: -0.06 });
    case 'dash':
      c.set(0.06, { LIFT: 0 }).set(0.3, { LIFT: 0.07 }).set(0.8, { LIFT: 0.05 }).set(1, { LIFT: 0 });
      c.set(0.25, { HY: -0.2, HPIT: 0.26, SPIT: 0.42, HYAW: 0.2, SYAW: 0.2, FLX: -0.12, FLZ: 0.45, FRX: 0.15, FRZ: -0.55, FRPIT: 1, FRY: 0.1, FLY: 0.03, RX: 0.36, RY: -0.24, RZ: -0.16, RDX: 0.05, RDY: 0.0, RDZ: 1, REL: 0.3, GPIT: -0.05 }).set(0.75, { FLZ: 0.5, FRZ: -0.6 }).set(1, { HY: -0.2, SPIT: 0.3 });
      if (sh) c.set(0.25, { LX: -0.2, LY: -0.12, LZ: 0.36, LDX: 0.15, LDY: 1, LDZ: 0.1, LCURL: 1 }); else c.set(0.25, { RDX: 0.4, RDY: -0.1, RDZ: -0.9, LX: -0.3, LY: -0.2, LZ: 0.25 });
      return c;
    case 'phase': case 'windup':
      return c.set(1, { HY: -0.14, HZ: -0.08, HYAW: 0.4, SYAW: 0.4, RX: 0.3, RY: 0.02, RZ: -0.1, RDX: 0.35, RDY: 0.7, RDZ: -0.55, REL: 0.4, FRX: 0.22, FRZ: -0.28, FLX: -0.18, FLZ: 0.24 });
    case 'attack':
      if (st.weapon === 'staff') return variant === 'bless' ? bless(c, hw) : cast(c, hw);
      if (st.weapon === 'bow') return loose(c, hw);
      if (st.weapon === 'tome') return hurl(c, hw);
      if (st.heavy) return smash(c, hw);
      if (variant && variant in SKILLS) return skill(variant as SkillId, st, dual, seq);
            return skill('basic', st, dual, seq);
  }
  return null;
}

/** The staff is drawn back, then driven out at the enemy; the spell leaves at 0.55. */
function cast(c: Clip, hw: number): Clip {
  return c.set(0.3, { HY: -0.1, HZ: -0.08, HYAW: 0.5, SYAW: 0.45, SPIT: -0.05, FRX: hw + 0.1, FRZ: -0.3, FRYAW: 0.7, FLX: -hw - 0.05, FLZ: 0.26, RX: 0.34, RY: -0.06, RZ: 0.02, RDX: 0.1, RDY: 0.95, RDZ: -0.3, REL: 0.5, LX: -0.14, LY: -0.12, LZ: 0.4, LDX: 0.4, LDY: 0.8, LDZ: 0.3, LCURL: 0.05, LEL: 0.3 })
    .set(0.55, { HY: -0.2, HZ: 0.12, HYAW: 0, SYAW: -0.35, SPIT: 0.22, FLZ: 0.44, FRZ: -0.4, FRPIT: 0.6, RX: 0.1, RY: -0.12, RZ: 0.5, RDX: -0.05, RDY: 0.62, RDZ: 0.8, LX: -0.36, LY: -0.24, LZ: 0.04 })
    .set(0.75, { RZ: 0.47, SPIT: 0.19 }).set(1, { HY: -0.1, HZ: 0, SYAW: 0, SPIT: 0.1, FRPIT: 0.1, RX: 0.27, RY: -0.2, RZ: 0.28, RDX: -0.1, RDY: 1, RDZ: 0.1 });
}
/** The staff is lifted high with an open hand beside it: healing and the standard bearer's call. It takes hold at 0.55. */
function bless(c: Clip, hw: number): Clip {
  return c.set(0.2, { HY: -0.13, SPIT: 0.16, GPIT: 0.2, FRX: hw + 0.04, FLX: -hw - 0.04, RX: 0.2, RY: -0.3, RZ: 0.28, RDX: 0, RDY: 1, RDZ: 0.05, LX: -0.16, LY: -0.28, LZ: 0.28, LCURL: 0.3 })
    .set(0.55, { HY: 0.01, SPIT: -0.14, GPIT: -0.24, RX: 0.22, RY: 0.16, RZ: 0.24, RDX: -0.06, RDY: 1, RDZ: 0.08, REL: 0.4, LX: -0.4, LY: 0.05, LZ: 0.18, LDX: -0.6, LDY: 0.75, LDZ: 0.2, LCURL: 0, LEL: 0.3 })
    .set(0.8, { RY: 0.14, SPIT: -0.11, GPIT: -0.18 }).set(1, { HY: -0.05, SPIT: 0.06, GPIT: 0, RX: 0.27, RY: -0.2, RZ: 0.26, LX: -0.24, LY: -0.34, LZ: 0.24, LCURL: 0.3 });
}
/** A page turns, the free hand gathers the crystals behind the head and throws them. They leave at 0.55. */
function hurl(c: Clip, hw: number): Clip {
  return c.set(0.3, { HY: -0.06, HZ: -0.06, HYAW: 0.45, SYAW: 0.5, SPIT: -0.08, FRX: hw + 0.06, FRZ: -0.26, FRYAW: 0.7, FLX: -hw - 0.03, FLZ: 0.24, RX: 0.36, RY: 0.12, RZ: -0.06, RDX: 0.2, RDY: 0.95, RDZ: -0.25, REL: 0.7, RCURL: 0.3, LX: -0.24, LY: -0.14, LZ: 0.32, LCURL: 0.05 })
    .set(0.55, { HY: -0.15, HZ: 0.1, HYAW: -0.1, SYAW: -0.45, SPIT: 0.16, FLZ: 0.38, FRZ: -0.34, FRPIT: 0.6, RX: 0.12, RY: 0.0, RZ: 0.53, RDX: 0, RDY: 0.75, RDZ: 0.65, REL: 0.3, RCURL: 0, LX: -0.36, LY: -0.18, LZ: 0.14 })
    .set(0.76, { RZ: 0.5, RY: 0.03, SPIT: 0.13 }).set(1, { HY: -0.05, HZ: 0, HYAW: -0.25, SYAW: 0, SPIT: 0.02, FRPIT: 0, RX: 0.34, RY: -0.02, RZ: 0.24, RDX: 0.15, RDY: 0.95, RDZ: 0.2, LX: -0.22, LY: -0.2, LZ: 0.27, RCURL: 0.1 });
}
/** Up from behind the shoulder and down with the whole weight. It lands at 0.55. */
function smash(c: Clip, hw: number): Clip {
  const wall: Pose = { LX: -0.24, LY: -0.18, LZ: 0.3, LDX: 0.2, LDY: 1, LDZ: 0.1, LCURL: 0.9, LEL: 0.2 };
  return c.set(0.34, { ...wall, HY: -0.03, HZ: -0.08, HYAW: 0.4, SYAW: 0.45, SPIT: -0.16, FRX: hw + 0.13, FRZ: -0.3, FRYAW: 0.7, FLX: -hw - 0.1, FLZ: 0.28, RX: 0.28, RY: 0.2, RZ: -0.04, RDX: 0.05, RDY: 0.72, RDZ: -0.7, REL: 0.8 })
    .set(0.46, { RX: 0.22, RY: 0.16, RZ: 0.3, RDX: 0, RDY: 0.9, RDZ: 0.45, SPIT: 0.14, SYAW: 0, HZ: 0.08 })
    .set(0.55, { LX: -0.34, LZ: 0.16, HY: -0.28, HZ: 0.16, HYAW: -0.1, SYAW: -0.3, SPIT: 0.5, FLZ: 0.46, FRZ: -0.42, FRPIT: 0.7, KNEE: 0.2, RX: 0.1, RY: -0.3, RZ: 0.48, RDX: -0.08, RDY: -0.3, RDZ: 0.95, REL: 0.15 })
    .set(0.62, { RY: -0.27, RDY: -0.2 }).set(0.74, { SPIT: 0.45, HY: -0.26 }).set(1, { ...wall, HY: -0.14, HZ: 0, HYAW: 0.3, SYAW: 0.1, SPIT: 0.12, FRPIT: 0.1, RX: 0.33, RY: -0.04, RZ: 0, RDX: 0.12, RDY: 0.86, RDZ: -0.48, REL: 0.45 });
}
/** Side on, bow arm straight at the enemy, the string to the cheek. The arrow flies at 0.6. */
function loose(c: Clip, hw: number): Clip {
  const aim: Pose = { HYAW: 0.85, SYAW: 0.35, SPIT: 0.02, HY: -0.08, KNEE: 0.06, FRX: hw + 0.1, FRZ: -0.22, FRYAW: 1.2, FLX: -hw - 0.04, FLZ: 0.24, FLYAW: 0.3, LX: -0.62, LY: 0, LZ: 0.18, LDX: 0.06, LDY: 1, LDZ: 0, LCURL: 1, LEL: 0.1 };
  return c.set(0.16, { ...aim, LX: -0.5, LY: -0.08, LZ: 0.26, RX: -0.3, RY: -0.1, RZ: 0.28, RDX: -0.2, RDY: 0.2, RDZ: 0.9, RCURL: 0.85 })
    .set(0.45, { ...aim, RX: 0.03, RY: 0.03, RZ: 0.15, REL: 0.75, RCURL: 1 }).set(0.6, { RX: 0.05, LX: -0.63 }).set(0.68, { RX: 0.24, RY: 0.02, RZ: 0.02, RCURL: 0.1, LY: -0.03 }).set(1, { HYAW: 0.45, SYAW: 0.16, LX: -0.34, LY: -0.24, LZ: 0.3, RX: 0.1, RY: -0.28, RZ: 0.26, RCURL: 0.5 });
}

/** The finishing moves. The blow lands at 0.8 (combat/tuning FINISH). */
function finish(boss: string, st: Style, dual: boolean): Clip {
  const c = new Clip(), hw = st.hw, T = Math.PI * 2;
  c.set(0.06, { HY: -0.14, SPIT: 0.22 }).set(0.2, { HY: -0.18, SPIT: 0.2 });
  if (boss === 'ignis' || boss === 'colossus') {
    // Two short cuts, then up over the axe and straight down.
    cut(c, 0.3, 1, 0.1, { lead: 0.07, tail: 0.05, power: 1 }); cut(c, 0.43, -0.8, 0.6, { lead: 0.07, tail: 0.05, power: 1.1 });
    cut(c, 0.8, 0.12, 1, { lead: 0.16, tail: 0.08, power: 1.5, from: 158, to: 48, stop: 38, end: true });
    feet(c, [[0.05, 0.2, -0.2, -0.18, 0.2], [0.3, 0.18, 0.38, -0.22, -0.22], [0.43, 0.24, -0.16, -0.16, 0.42], [0.52, 0.2, 0.1, -0.18, 0.02]]);
    c.set(0.52, { LIFT: 0, AIR: 0, SPIN: 0, HY: -0.32 }).set(0.56, { AIR: 1, FLPIT: 0.9, FRPIT: 0.9 }).set(0.68, { LIFT: 1.55, SPIN: -T, HY: -0.02, FRY: 0.36, FLY: 0.24, FRZ: 0.16, FLZ: -0.3, FLPIT: 1.1, FRPIT: 0.5 })
      .set(0.74, { LIFT: 1.5 }).set(0.8, { LIFT: 0.04, FRY: 0, FLY: 0, FRZ: 0.44, FRX: hw + 0.12, FLZ: -0.36, FLX: -hw - 0.14, FRPIT: 0, FLPIT: 0.6 }).set(0.82, { LIFT: 0, AIR: 0, HY: -0.38, HZ: 0.12, SPIT: 0.5 });
  } else if (boss === 'leviathan') {
    // Wave after wave: four turning cuts that rise, and the last one opens the tide.
    [[1, 0.05], [-1, 0.3], [0.9, 0.6], [-0.9, -0.5]].forEach(([x, y], i) => cut(c, 0.27 + i * 0.115, x, y, { lead: 0.07, tail: 0.04, power: 1 }));
    cut(c, 0.8, 0.95, -0.55, { lead: 0.12, tail: 0.1, power: 1.5, to: 130 });
    feet(c, [[0.05, 0.2, -0.2, -0.18, 0.2], [0.27, 0.18, 0.36, -0.22, -0.2], [0.39, 0.24, -0.14, -0.16, 0.38], [0.5, 0.18, 0.36, -0.22, -0.2], [0.62, 0.24, -0.2, -0.18, 0.3], [0.78, 0.2, 0.52, -0.26, -0.34], [1, 0.2, 0.52, -0.26, -0.34]]);
    c.set(0.2, { SPIN: 0 }).set(0.42, { SPIN: -T }).set(0.64, { SPIN: -2 * T, HY: -0.3, HZ: -0.1 }).set(0.8, { HY: -0.16, HZ: 0.2, SPIT: -0.1 });
  } else {
    // Stillness, one breath, and a single stroke in passing.
    c.set(0.3, { HY: -0.3, HZ: -0.08, SYAW: 0.6, HYAW: 0.3, SPIT: 0.24, GPIT: 0.12, FRX: hw + 0.12, FRZ: -0.36, FLX: -hw - 0.04, FLZ: 0.34, FRPIT: 0.4, RX: 0.2, RY: -0.36, RZ: -0.06, RDX: 0.3, RDY: -0.15, RDZ: -0.95, REL: 0.2, LX: -0.05, LY: -0.34, LZ: 0.2 })
      .set(0.7, { HY: -0.34, HZ: -0.1, SYAW: 0.66, SPIT: 0.28 });
    cut(c, 0.8, 1, 0.06, { lead: 0.07, tail: 0.1, power: 1.6, to: 136 });
    feet(c, [[0.05, 0.2, -0.2, -0.18, 0.2], [0.74, 0.24, -0.36, -0.2, 0.34], [0.8, 0.22, 0.6, -0.26, -0.42], [1, 0.22, 0.6, -0.26, -0.42]]);
    c.set(0.82, { HY: -0.3, HZ: 0.2 });
  }
  if (!dual) offhand(c, st.weapon === 'rapier', [[0.24, 0.2], [0.7, 0], [0.84, 1]]);
  return c.set(1, { HY: -0.2, SPIT: 0.18 });
}

/** The moves of combat/arts.ts; the times are its shares of the whole. */
function art(kind: string, st: Style, dual: boolean): Clip {
  const c = new Clip(), hw = st.hw, T = Math.PI * 2, shield = st.weapon === 'rapier';
  if (kind === 'vanish') {
    // Folded over the hilt, gone, and out on the other side with the arm still stretched. Then nothing moves until the cuts open.
    c.set(0.02, { HY: -0.3, HZ: -0.06, SYAW: -0.5, HYAW: -0.2, SPIT: 0.42, GPIT: -0.2, RX: -0.1, RY: -0.3, RZ: 0.16, RDX: -0.45, RDY: -0.12, RDZ: -0.88, REL: 0.3, RCURL: 1 }).set(0.14, { HY: -0.4, HZ: -0.1, SYAW: -0.58, SPIT: 0.5 });
    cut(c, 0.21, -1, 0.1, { lead: 0.05, tail: 0.05, power: 1.5, to: 118 });
    feet(c, [[0.04, hw + 0.08, 0.3, -hw - 0.1, -0.34], [0.14, hw + 0.08, 0.34, -hw - 0.1, -0.38], [0.24, hw + 0.06, 0.52, -hw - 0.12, -0.46], [0.78, hw + 0.06, 0.52, -hw - 0.12, -0.46], [1, hw + 0.02, 0.16, -hw - 0.02, -0.16]]);
    c.set(0.24, { HY: -0.4, HZ: 0.16, SPIT: 0.36, GPIT: -0.1 }).set(0.74, { HY: -0.36, HZ: 0.14, SPIT: 0.3, SYAW: 0.34, RDX: 0.94, RDY: -0.24, RDZ: 0.2, RX: 0.4, RY: -0.2, RZ: 0.22, RCURL: 1 }).set(0.86, { HY: -0.22, SPIT: 0.14, GPIT: 0 }).set(1, { HY: -0.1, HZ: 0, SPIT: 0.08, SYAW: 0.1 });
  } else if (kind === 'sky') {
    cut(c, 0.1, 0.25, -0.97, { lead: 0.08, tail: 0.08, power: 1.5, from: 120, to: 130 });
    cut(c, 0.34, 1, 0.12, { lead: 0.07, tail: 0.05, power: 1.1 }); cut(c, 0.46, -1, 0.2, { lead: 0.06, tail: 0.05, power: 1.1 }); cut(c, 0.58, 0.8, -0.5, { lead: 0.06, tail: 0.05, power: 1.1 });
    cut(c, 0.84, 0.1, 1, { lead: 0.15, tail: 0.05, power: 1.6, from: 160, to: 46, stop: 38, end: true });
    feet(c, [[0.02, hw + 0.06, 0.2, -hw - 0.06, -0.3], [0.1, hw + 0.06, 0.32, -hw - 0.08, -0.3]]);
    c.set(0.05, { HY: -0.36, SPIT: 0.4 }).set(0.1, { HY: -0.04, SPIT: -0.16, AIR: 0, SPIN: 0 }).set(0.13, { AIR: 1, FRPIT: 0.9, FLPIT: 1 })
      .set(0.28, { HY: 0, FRX: 0.16, FRY: 0.34, FRZ: 0.2, FLX: -0.14, FLY: 0.14, FLZ: -0.3, FRPIT: 0.5, FLPIT: 1.1, SPIT: 0.1, SPIN: 0 }).set(0.34, { SPIN: 0 }).set(0.46, { SPIN: -T * 0.5 }).set(0.58, { SPIN: -T })
      .set(0.7, { SPIT: -0.34, FRY: 0.42, FLY: 0.4, FRZ: -0.16, FLZ: -0.34, FRPIT: 1, FLPIT: 1.2, SPIN: -T }).set(0.83, { FRY: 0.05, FLY: 0.05, FRZ: 0.4, FRX: hw + 0.12, FLZ: -0.38, FLX: -hw - 0.14, FRPIT: 0.1, FLPIT: 0.6, SPIT: 0.3 })
      .set(0.85, { AIR: 0, FRY: 0, FLY: 0, FRPIT: 0, HY: -0.42, HZ: 0.12, SPIT: 0.56 }).set(0.93, { HY: -0.4, SPIT: 0.5 }).set(1, { HY: -0.2, SPIT: 0.2, SPIN: -T });
  } else {
    // Blade across the front, back leg driven into the ground; the lock trembles.
    for (let i = 0; i <= 24; i++) { const t = 0.03 + (i / 24) * 0.97, j = i % 2 ? 1 : -1, w = Math.sin(i * 1.7); c.set(t, { RX: 0.07 + j * 0.008, RY: 0 + w * 0.02, RZ: 0.4 + j * 0.01, RDX: -0.72 + w * 0.05, RDY: 0.66 + j * 0.03, RDZ: 0.2, REL: 0.5, RCURL: 1, SYAW: -0.12 + j * 0.012, HYAW: 0.1, SPIT: 0.34 + w * 0.03, GPIT: -0.24, HY: -0.24 + j * 0.006, HZ: 0.12, ...(shield || dual ? {} : { LX: -0.05 + j * 0.008, LY: -0.06, LZ: 0.4, LDX: 0.5, LDY: 0.6, LDZ: 0.3, LCURL: 0.9, LEL: 0.5 }) }); }
    feet(c, [[0.03, hw + 0.1, 0.34, -hw - 0.1, -0.5], [1, hw + 0.1, 0.34, -hw - 0.1, -0.5]]);
  }
  if (!dual && (shield || kind !== 'clash')) offhand(c, shield, kind === 'vanish' ? [[0.05, 0.2], [0.24, 1], [0.74, 1], [1, 0]] : kind === 'sky' ? [[0.05, 0], [0.12, 1], [0.34, 0.4], [0.58, 1], [0.72, 0], [0.86, 1]] : [[0.05, 0.1], [1, 0.1]]);
  return c;
}

const cache = new Map<string, Clip | null>();
export function choreography(name: ActionName, variant: string | undefined, st: Style, dual: boolean, seq: number): Clip | null {
  if (name === 'idle' || name === 'move') return null;
  if (name === 'recover') return null;
  const key = `${name}|${variant ?? ''}|${st.id}|${st.hw}|${dual ? 1 : 0}|${Math.abs(seq) % 6}`;
  let c = cache.get(key);
  if (c === undefined) {
    const id = (variant && variant in SKILLS ? variant : 'basic') as SkillId;
    c = name === 'skill' && variant && variant in ART ? art(variant, st, dual) : name === 'skill' && variant?.startsWith('finish-') ? (st.weapon === 'rapier' ? rapierFinish : finish)(variant.slice(7), st, dual) : name === 'skill' ? skill(id, st, dual, Math.abs(seq)) : other(name, st, dual, Math.abs(seq), variant); cache.set(key, c);
  }
  return c;
}

// ---------------------------------------------------------------- Lyra
/** Shield arm: 0 across the front, 1 drawn back to the hip so the sword side can go forward, -1 driven out ahead. */
function guardArm(c: Clip, keys: [number, number][]) {
  for (const [t, k] of keys) {
    const b = Math.max(0, k), f = Math.max(0, -k);
    c.set(t, { LX: -0.15 - 0.15 * b - 0.04 * f, LY: -0.2 - 0.07 * b + 0.07 * f, LZ: 0.31 - 0.23 * b + 0.12 * f, LDX: 0.25 - 0.15 * f, LDY: 1, LDZ: 0.1 + 0.2 * b, LCURL: 0.95, LEL: 0.08 + 0.3 * f });
  }
}
/** Her own skills: the point does the work, the shield opens and closes each phrase. Hit times are those of SKILLS. */
function rapier(id: SkillId, seq: number): Clip {
  const c = new Clip(), h = (i: number) => at(id, i), T = Math.PI * 2;
  switch (id) {
    case 'basic': {
      const v = seq % 3;
      if (v === 1) {
        // Backhand flick of the point from behind the shield, stepping off the line.
        cut(c, 0.5, -0.97, 0.22, { lead: 0.3, tail: 0.2, power: 0.7, from: 96, to: 66, reach: 1.12, end: true }); guardArm(c, [[0.2, 0], [0.5, 0.7], [0.75, 1], [1, 0.6]]);
        feet(c, [[0.1, 0.18, -0.24, -0.12, 0.22], [0.45, 0.26, 0.26, -0.13, -0.18], [1, 0.26, 0.26, -0.13, -0.18]]);
        c.set(0.18, { HY: -0.1, HZ: -0.03 }).set(0.5, { HY: -0.13, HZ: 0.07 }).set(1, { HY: -0.1, HZ: 0.05 });
      } else {
        stab(c, 0.5, v ? { lead: 0.32, hold: 0.2, y: -0.2, high: 0.2, deep: 0.8 } : { lead: 0.32, hold: 0.2, x: 0.05, y: 0.06, deep: 0.85 });
        guardArm(c, [[0.18, -0.2], [0.36, 0.2], [0.52, 1], [0.8, 0.9], [1, 0.5]]);
        feet(c, [[0.1, 0.17, -0.27, -0.12, 0.2], [0.46, 0.1, 0.44, -0.15, -0.28], [1, 0.1, 0.44, -0.15, -0.28]]);
        fence(c, 1, [-0.18, -0.16, 0.12, -0.17, 0.1], [0.17, -0.12, 0.34], [-0.03, 0.06, 1]);
      }
      break;
    }
    case 'heavy':
      // The great blade goes up over her shoulder and comes down into the ground; she stands wide over it, the other arm flung back.
      fence(c, 0.14, [0.3, 0.3, 0.02, -0.14, -0.06], [0.28, -0.04, 0], [0.1, 0.6, -0.5], 0.6);
      fence(c, 0.42, [0.34, 0.42, -0.16, -0.08, -0.1], [0.2, 0.22, -0.02], [0.05, 0.75, -0.75], 0.9);
      fence(c, 0.52, [0.12, 0.2, 0, -0.12, 0.02], [0.16, 0.26, 0.2], [0, 0.6, 0.8], 0.6);
      fence(c, 0.62, [-0.24, -0.3, 0.42, -0.38, 0.14], [0.12, -0.26, 0.46], [0.1, -0.9, 0.5], 0.3);
      fence(c, 0.84, [-0.28, -0.34, 0.44, -0.4, 0.15], [0.12, -0.28, 0.46], [0.1, -0.92, 0.46], 0.3);
      fence(c, 1, [-0.26, -0.24, 0.24, -0.26, 0.12], [0.15, -0.16, 0.4], [0, -0.2, 1], 0.2);
      guardArm(c, [[0.14, 0], [0.42, -0.6]]); for (const t of [0.63, 0.84]) c.set(t, { LX: -0.44, LY: -0.1, LZ: -0.16, LDX: -0.3, LDY: 0.9, LDZ: 0.3, LCURL: 1, LEL: 0.5 }); guardArm(c, [[1, 0.6]]);
      feet(c, [[0.1, 0.18, -0.24, -0.13, 0.2], [0.42, 0.2, -0.28, -0.16, 0.16], [0.6, 0.3, 0.42, -0.36, -0.3], [0.86, 0.3, 0.42, -0.36, -0.3], [1, 0.2, 0.42, -0.2, -0.28]]);
      c.set(0.34, { LIFT: 0 }).set(0.48, { LIFT: 0.22 }).set(0.6, { LIFT: 0 }).set(0.63, { GPIT: -0.2, FLPIT: 0.35 }).set(0.84, { GPIT: -0.2 }).set(1, { GPIT: 0 }); break;
    case 'slash':
      // A falling flick to open the guard, and the lunge through the gap.
      cut(c, h(0), 0.7, 0.7, { lead: 0.24, tail: 0.1, power: 0.9, from: 118, to: 72, reach: 1.1 });
      stab(c, h(1), { lead: 0.17, hold: 0.14, y: -0.08, deep: 1.1 });
      fence(c, 1, [-0.26, -0.24, 0.18, -0.22, 0.15], [0.14, -0.1, 0.42], [-0.02, 0.04, 1]);
      guardArm(c, [[0.08, 0], [0.3, 0.6], [0.48, -0.5], [0.66, 1], [0.85, 1], [1, 0.6]]);
      feet(c, [[0.08, 0.18, -0.26, -0.13, 0.2], [0.3, 0.17, 0.26, -0.15, -0.2], [0.48, 0.16, 0.12, -0.14, -0.2], [0.65, 0.09, 0.56, -0.14, -0.34], [1, 0.09, 0.56, -0.14, -0.34]]);
      c.set(0.09, { HY: -0.07, HZ: -0.07 }).set(0.33, { HY: -0.15, HZ: 0.08 }); break;
    case 'zed':
      // High, low, middle; then she turns behind the shield and the blade comes round last.
      stab(c, h(0), { lead: 0.13, hold: 0.025, x: 0.18, y: 0.26, deep: 0.55 }); stab(c, h(1), { lead: 0.12, hold: 0.025, x: -0.16, y: -0.3, deep: 0.75 }); stab(c, h(2), { lead: 0.12, hold: 0.03, y: 0.04, deep: 0.95 });
      cut(c, h(3), 1, 0.08, { lead: 0.1, tail: 0.12, power: 0.95, from: 112, to: 84, reach: 1.1, end: true });
      guardArm(c, [[0.06, 0], [h(0), 0.6], [0.29, 0], [h(1), 0.8], [0.49, 0], [h(2), 1], [0.7, -0.7], [h(3), 0.4], [0.92, 0.9], [1, 0.7]]);
      feet(c, [[0.05, 0.17, -0.2, -0.13, 0.2], [0.18, 0.12, 0.3, -0.15, -0.16], [0.29, 0.14, 0.14, -0.15, -0.18], [0.385, 0.12, 0.42, -0.15, -0.22], [0.49, 0.14, 0.18, -0.15, -0.2], [0.585, 0.1, 0.48, -0.15, -0.3], [0.69, 0.15, 0.04, -0.13, 0.04], [0.79, 0.2, 0.36, -0.17, -0.26], [1, 0.2, 0.36, -0.17, -0.26]]);
      c.set(0.625, { SPIN: 0, LIFT: 0 }).set(0.7, { LIFT: 0.12, HY: -0.07 }).set(0.785, { SPIN: -T, LIFT: 0 }).set(0.84, { HY: -0.23, HZ: 0.1 }).set(1, { HY: -0.17, HZ: 0.08, SPIN: -T }); break;
    case 'circle':
      // Shield sweeps the blow aside in a full arc, the answer goes in behind it.
      guardArm(c, [[0.04, 0]]);
      c.set(0.1, { LX: -0.02, LY: -0.24, LZ: 0.34 }).set(0.2, { LX: -0.1, LY: 0.0, LZ: 0.4, LEL: 0.4 }).set(0.3, { LX: -0.3, LY: -0.04, LZ: 0.36, LEL: 0.45 }).set(0.38, { LX: -0.36, LY: -0.18, LZ: 0.26, LDX: 0.1, LDY: 1, LDZ: 0.2 });
      fence(c, 0.12, [0.42, 0.3, 0.06, -0.16, -0.02], [0.28, -0.14, -0.08], [-0.05, 0.05, 1], 0.4); fence(c, 0.28, [0.3, 0.42, 0.02, -0.17, -0.05], [0.28, -0.08, -0.14], [-0.08, 0.03, 1], 0.5);
      stab(c, h(0), { lead: 0.15, hold: 0.2, y: 0.05, deep: 1.05 }); guardArm(c, [[0.52, 1], [0.75, 1], [1, 0.5]]); fence(c, 1, [-0.2, -0.18, 0.14, -0.18, 0.12], [0.16, -0.12, 0.36], [-0.03, 0.06, 1]);
      feet(c, [[0.05, 0.18, -0.24, -0.12, 0.24], [0.33, 0.18, -0.28, -0.12, 0.28], [0.48, 0.09, 0.54, -0.14, -0.32], [1, 0.09, 0.54, -0.14, -0.32]]); break;
    case 'cross': {
      // Sixteen thrusts that draw a star: short ones on the points, a long one at the end of each half, a shield turn between.
      for (let i = 0; i < 16; i++) {
        const last = i === 7 || i === 15, a = i * T * 0.4; stab(c, h(i), { lead: 0.036, hold: last ? 0.012 : 0.004, x: last ? 0 : Math.sin(a) * 0.5, y: last ? 0 : Math.cos(a) * 0.42, deep: last ? 1.1 : 0.32 });
      }
      fence(c, 1, [-0.3, -0.26, 0.2, -0.24, 0.16], [0.13, -0.1, 0.44], [-0.02, 0.03, 1]);
      guardArm(c, [[0.02, 0.3], [h(6), 0.4], [h(7), 1], [h(8) - 0.02, -0.4], [h(9), 0.4], [h(14), 0.4], [h(15), 1], [1, 0.7]]);
      feet(c, [[0.03, 0.14, 0.2, -0.15, -0.16], [0.17, 0.14, 0.2, -0.15, -0.16], [0.24, 0.16, 0.3, -0.14, -0.1], [0.4, 0.16, 0.3, -0.14, -0.1], [h(7), 0.09, 0.54, -0.14, -0.32], [h(8), 0.15, 0.2, -0.14, -0.16], [0.66, 0.15, 0.2, -0.14, -0.16], [0.73, 0.14, 0.3, -0.15, -0.1], [0.87, 0.14, 0.3, -0.15, -0.1], [h(15), 0.08, 0.58, -0.14, -0.36], [1, 0.08, 0.58, -0.14, -0.36]]); break;
    }
    case 'burst':
      stab(c, h(0), { lead: 0.09, hold: 0.012, x: 0.14, y: 0.2, deep: 0.6 }); stab(c, h(1), { lead: 0.075, hold: 0.012, x: -0.14, y: -0.24, deep: 0.75 }); stab(c, h(2), { lead: 0.075, hold: 0.012, y: 0.1, deep: 0.95 });
      cut(c, h(3), 1, 0.1, { lead: 0.06, tail: 0.045, power: 0.8, from: 112, to: 92 }); cut(c, h(4), -1, 0.15, { lead: 0.06, tail: 0.045, power: 0.8, from: 100, to: 86 }); cut(c, h(5), 1, -0.1, { lead: 0.06, tail: 0.04, power: 0.8, from: 108, to: 88 });
      // The last two fall from above: the second with her whole weight behind the point.
      fence(c, h(6) - 0.03, [0.2, 0.25, 0.1, -0.05, 0], [0.24, 0.12, 0.0], [-0.05, -0.5, 1], 0.7); fence(c, h(6), [-0.1, -0.2, 0.26, -0.05, 0.05], [0.1, -0.04, 0.5], [0, -0.42, 1], 0.4);
      fence(c, h(7) - 0.05, [0.3, 0.3, 0.05, -0.08, -0.02], [0.24, 0.24, 0.04], [-0.05, -0.62, 1], 0.9); fence(c, h(7), [-0.4, -0.3, 0.4, -0.34, 0.16], [0.08, -0.12, 0.5], [0, -0.36, 1], 0.2); fence(c, 0.95, [-0.42, -0.33, 0.42, -0.37, 0.17], [0.08, -0.13, 0.5], [0, -0.36, 1], 0.2); fence(c, 1, [-0.36, -0.28, 0.34, -0.33, 0.15], [0.1, -0.13, 0.46], [0, -0.26, 1], 0.2);
      guardArm(c, [[0.03, 0], [h(0), 0.7], [h(1), 0.7], [h(2), 1], [0.38, -0.6], [h(4), 0.1], [h(5), 0.6], [h(6), 0.5], [h(7) - 0.04, -0.7], [h(7), 1], [1, 0.8]]);
      feet(c, [[0.02, 0.17, -0.2, -0.13, 0.18], [h(0), 0.12, 0.32, -0.15, -0.18], [h(1), 0.12, 0.44, -0.15, -0.2], [h(2), 0.12, 0.4, -0.15, -0.2]]); leap(c, 1.25); break;
  }
  return c;
}
/** The jump inside a Burst: up at 0.36, one full turn, down at 0.87. */
function leap(c: Clip, high: number) {
  c.set(0.345, { LIFT: 0, AIR: 0, SPIN: 0, HY: -0.24 }).set(0.36, { AIR: 1, FRPIT: 0.9, FLPIT: 0.9, FLY: 0, FRY: 0 }).set(0.42, { LIFT: high * 0.36, HY: -0.02 }).set(0.6, { LIFT: high, FRY: 0.36, FRZ: 0.16, FRX: 0.13, FLY: 0.2, FLZ: -0.3, FLX: -0.13, FRPIT: 0.5, FLPIT: 1.1 })
    .set(0.74, { LIFT: high * 0.9, SPIN: -Math.PI * 2, FRY: 0.3, FLY: 0.26 }).set(0.87, { LIFT: 0.02, FRY: 0, FLY: 0, FRZ: 0.46, FRX: 0.14, FLZ: -0.34, FLX: -0.18, FRPIT: 0, FLPIT: 0.7, AIR: 1 }).set(0.885, { LIFT: 0, AIR: 0 }).set(1, { SPIN: -Math.PI * 2 });
}
/** Her finishing moves; the blow lands at 0.8. */
function rapierFinish(boss: string, st: Style): Clip {
  const c = new Clip(), hw = st.hw, T = Math.PI * 2;
  fence(c, 0.05, [0.35, 0.15, 0.08, -0.12, -0.02], [0.27, -0.16, 0.0], [-0.05, 0.06, 1], 0.3);
  if (boss === 'ignis' || boss === 'colossus') {
    // Two thrusts to turn the axe, over it off the shield, and straight down through the crown.
    stab(c, 0.28, { lead: 0.1, hold: 0.03, x: 0.12, y: 0.1, deep: 0.8 }); stab(c, 0.43, { lead: 0.09, hold: 0.03, x: -0.12, y: 0.24, deep: 1 });
    fence(c, 0.62, [0.2, 0.25, 0, -0.06, 0], [0.26, 0.12, 0.0], [0.1, 0.55, 0.8], 0.7); fence(c, 0.72, [0.3, 0.35, -0.08, -0.04, -0.02], [0.25, 0.25, 0.02], [-0.04, -0.7, 1], 1);
    fence(c, 0.8, [-0.36, -0.3, 0.46, -0.32, 0.16], [0.08, -0.12, 0.48], [0, -0.42, 1], 0.2); fence(c, 0.9, [-0.4, -0.32, 0.5, -0.38, 0.18], [0.08, -0.14, 0.48], [0, -0.42, 1], 0.2);
    feet(c, [[0.05, 0.17, -0.24, -0.13, 0.2], [0.27, 0.12, 0.38, -0.15, -0.2], [0.35, 0.13, 0.2, -0.15, -0.2], [0.42, 0.1, 0.46, -0.15, -0.26], [0.53, 0.14, 0.1, -0.14, -0.02]]);
    c.set(0.54, { LIFT: 0, AIR: 0, SPIN: 0, HY: -0.32 }).set(0.56, { AIR: 1, FLPIT: 0.9, FRPIT: 0.9 }).set(0.68, { LIFT: 1.55, SPIN: -T, HY: -0.02, FRY: 0.36, FLY: 0.24, FRZ: 0.16, FLZ: -0.3, FLPIT: 1.1, FRPIT: 0.5 })
      .set(0.74, { LIFT: 1.45 }).set(0.8, { LIFT: 0.03, FRY: 0, FLY: 0, FRZ: 0.46, FRX: 0.13, FLZ: -0.36, FLX: -0.17, FRPIT: 0, FLPIT: 0.7 }).set(0.815, { LIFT: 0, AIR: 0 });
    guardArm(c, [[0.05, 0], [0.28, 0.8], [0.35, 0], [0.43, 1], [0.56, -1], [0.74, -0.8], [0.8, 0.9]]);
  } else if (boss === 'leviathan') {
    // Turns with the waves behind her shield, two rings of steel, and parts the third.
    cut(c, 0.27, 1, 0.1, { lead: 0.1, tail: 0.05, power: 0.9, from: 112, to: 90 }); cut(c, 0.42, 1, 0.3, { lead: 0.07, tail: 0.05, power: 0.9, from: 112, to: 90 }); cut(c, 0.57, 1, 0.5, { lead: 0.07, tail: 0.05, power: 0.9, from: 112, to: 80 });
    fence(c, 0.68, [0.5, 0.4, 0.14, -0.33, -0.1], [0.27, -0.3, -0.12], [-0.08, 0.2, 1], 0.4); fence(c, 0.75, [0.2, 0.36, 0.14, -0.32, 0], [0.24, -0.26, 0.02], [-0.05, 0.3, 1], 0.4);
    fence(c, 0.8, [-0.4, -0.36, 0.04, -0.2, 0.22], [0.07, 0.12, 0.52], [0, 0.42, 1], 0.2); fence(c, 0.9, [-0.42, -0.4, 0.02, -0.19, 0.24], [0.07, 0.15, 0.51], [0, 0.45, 1], 0.2);
    feet(c, [[0.05, 0.17, -0.24, -0.13, 0.2], [0.27, 0.18, 0.3, -0.16, -0.2], [0.35, 0.15, 0.06, -0.14, 0.04], [0.42, 0.18, 0.3, -0.16, -0.2], [0.5, 0.15, 0.06, -0.14, 0.04], [0.57, 0.18, 0.3, -0.16, -0.2], [0.68, 0.18, -0.34, -0.13, 0.32], [0.79, 0.09, 0.56, -0.15, -0.36], [1, 0.09, 0.56, -0.15, -0.36]]);
    c.set(0.3, { SPIN: 0, LIFT: 0 }).set(0.35, { LIFT: 0.1 }).set(0.41, { SPIN: -T, LIFT: 0 }).set(0.45, { SPIN: -T, LIFT: 0 }).set(0.5, { LIFT: 0.14 }).set(0.56, { SPIN: -2 * T, LIFT: 0 }).set(1, { SPIN: -2 * T });
    guardArm(c, [[0.05, 0], [0.27, 0.6], [0.35, -0.7], [0.42, 0.6], [0.5, -0.7], [0.57, 0.6], [0.68, -0.4], [0.8, 1]]);
  } else {
    // A salute, one breath behind the shield, and a single straight line.
    fence(c, 0.18, [0.1, 0.06, 0.02, -0.04, 0], [0.13, -0.12, 0.3], [0.05, 1, 0.1], 0.2); fence(c, 0.3, [0.1, 0.06, 0.02, -0.04, 0], [0.13, -0.1, 0.3], [0.05, 1, 0.06], 0.2);
    fence(c, 0.44, [0.52, 0.4, 0.08, -0.24, -0.06], [0.27, -0.01, -0.18], [-0.1, 0, 1], 0.7); fence(c, 0.73, [0.56, 0.44, 0.1, -0.31, -0.09], [0.27, 0, -0.21], [-0.11, 0, 1], 0.7);
    fence(c, 0.8, [-0.52, -0.42, 0.3, -0.33, 0.26], [0.07, -0.02, 0.57], [-0.02, 0, 1], 0.1); fence(c, 0.92, [-0.54, -0.46, 0.33, -0.36, 0.29], [0.07, -0.03, 0.57], [-0.02, -0.01, 1], 0.1);
    feet(c, [[0.05, hw + 0.03, -0.1, -hw, 0.06], [0.3, hw + 0.03, -0.1, -hw, 0.06], [0.42, 0.18, -0.34, -0.12, 0.32], [0.735, 0.18, -0.34, -0.12, 0.32], [0.795, 0.08, 0.62, -0.14, -0.38], [1, 0.08, 0.62, -0.14, -0.38]]);
    guardArm(c, [[0.05, 0.2], [0.18, 0.6], [0.3, 0.6], [0.44, -0.8], [0.73, -0.9], [0.8, 1]]);
  }
  guardArm(c, [[1, 0.6]]); fence(c, 1, [-0.3, -0.26, 0.2, -0.26, 0.18], [0.13, -0.12, 0.42], [-0.02, 0.05, 1]); return c;
}
