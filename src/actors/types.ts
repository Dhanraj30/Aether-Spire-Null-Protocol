import type { AbstractMesh, TransformNode, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
/** A visible character. sync() is called every rendered frame and is the only thing that moves it. */
export interface ActorView {
  root: TransformNode;
  meshes: AbstractMesh[];
  height: number;
  /** dt is already time-scaled, so slow motion slows the pose too. */
  sync(e: Entity, dt: number, time: number): void;
  /** World-space blade segments, for trails. Empty when unarmed. Reuse the returned vectors. */
  blades(): { base: Vector3; tip: Vector3; color: string }[];
  /** White/crimson hit flash. */
  flash(color: string, dur: number): void;
  dispose(): void;
}
