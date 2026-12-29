import { Vector3 } from '@babylonjs/core';
import { B } from './rig';

/**
 * Where swords rest when they are not in the hand. Bind-pose model space, rigid on `bone`.
 * A scabbard is modelled round the blade in the weapon's own frame (x cutting edge, y out of the palm, z along the
 * blade), so a sword is sheathed when its weapon bone maps  z -> dir,  x -> edge  and  the point z = SEAT -> mouth.
 * The right hand's frame is mirrored (x cross y = -z), the left hand's is not: `y` is worked out for that.
 */
export interface Sheath { bone: number; weapon: number; mouth: Vector3; dir: Vector3; edge: Vector3; y: Vector3; origin: Vector3 }
/** The guard sits on the mouth here; every blade is made to fit. */
export const SEAT = 0.15;
const make = (bone: number, weapon: number, mouth: Vector3, end: Vector3, edgeNear: Vector3): Sheath => {
  const dir = end.subtract(mouth).normalize(), edge = edgeNear.subtract(dir.scale(Vector3.Dot(edgeNear, dir))).normalize();
  const y = weapon === B.wpnR ? Vector3.Cross(edge, dir) : Vector3.Cross(dir, edge);
  return { bone, weapon, mouth, dir, edge, y, origin: mouth.subtract(dir.scale(SEAT)) };
};
export const SHEATH = {
  /** Kael: over the back, hilt at the right shoulder. */
  hero: make(B.chest, B.wpnR, new Vector3(0.155, 1.5, -0.168), new Vector3(-0.285, 0.7, -0.262), new Vector3(-0.875, 0.483, 0)),
  /** Kael's second blade (Twin-Fang): the mirror image, one thickness further out. Hilt at the left shoulder. */
  heroOff: make(B.chest, B.wpnL, new Vector3(-0.155, 1.5, -0.205), new Vector3(0.285, 0.7, -0.305), new Vector3(0.875, 0.483, 0)),
  /** Lyra: at the left hip, hilt forward for a cross draw. */
  vanguard: make(B.hips, B.wpnR, new Vector3(-0.185, 1.0, 0.07), new Vector3(-0.375, 0.49, -0.585), new Vector3(0, 1, 0)),
};
