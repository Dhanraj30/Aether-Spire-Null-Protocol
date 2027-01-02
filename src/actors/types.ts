import type { AbstractMesh, TransformNode, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
/** A visible character. sync() is called every rendered frame and is the only thing that moves it. */
export interface ActorView {
  root: TransformNode;
  meshes: AbstractMesh[];
  height: number;
  /** dt is already time-scaled, so slow motion slows the pose too. */
  sync(e: Entity, dt: number, time: number): void;
  /** How many times a foot has touched down while walking; odd and even are the two feet. People only. */
  steps?(): number;
  /** World-space point between the two palms, for what both hands hold. People only. */
  grip?(out: Vector3): Vector3;
  /** World-space blade segments, for trails. Empty when unarmed. Reuse the returned vectors. */
  blades(): { base: Vector3; tip: Vector3; color: string }[];
  /** White/crimson hit flash. */
  flash(color: string, dur: number): void;
  dispose(): void;
}
