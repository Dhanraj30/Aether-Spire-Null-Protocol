import type { Mesh } from '@babylonjs/core';
import type { Stage } from '../render/stage';
import type { Circle, Sole } from '../core/types';
/** One built floor. Must honour LAYOUT and FLOORS[id] in core/data.ts: y = 0 in town, on the road and in the arena, clear walkable paths. */
export interface FloorWorld {
  /** Obstacles the player cannot walk through. Keep the arena interior and the field centre clear. */
  colliders: Circle[];
  /** Ground height, when the floor has hills. Must match the drawn ground within a few centimetres on walkable land. */
  height?(x: number, z: number): number;
  /** Per-frame animation: water, clouds, flames, banners. */
  update(dt: number, time: number): void;
  /** Arena barrier at LAYOUT.gateZ: shown while the guardian is alive and the player is inside. */
  setSealed(on: boolean): void;
  /** Guardian defeated: relight / clear the floor and open the way up. */
  setCleared(on: boolean): void;
  dispose(): void;
  /** Centre of the town's teleport gate (it needs its own collider). */
  portal?: { x: number; z: number };
  /** What one walks on here, above ground. */
  sole(x: number, z: number): Sole;
  /** False while a part that streams in is still on its way; it only starts once the camera is near. */
  settled?(): boolean;
  /** Things with a sound of their own, besides those listed in audio/spots.ts. */
  sounds?: readonly { kind: string; x: number; z: number; r: number }[];
}
export type BuildFloor = (stage: Stage) => Promise<FloorWorld>;
export type { Mesh };
