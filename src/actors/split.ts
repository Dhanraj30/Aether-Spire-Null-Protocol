import { Mesh, VertexBuffer } from '@babylonjs/core';
import type { AbstractMesh, ShadowGenerator } from '@babylonjs/core';

const ARM = /(arm|hand)/i;
/**
 * Seen through the character's own eyes only arms and hands belong in the picture, not collar and throat. Each part of the body is cut in
 * two along its bones: the arms stay in the given mesh, the rest becomes a mesh of its own, which is returned.
 * A part without arms is returned as it is.
 */
export function splitArms(m: Mesh, shadows: ShadowGenerator): AbstractMesh | null {
  const bones = m.skeleton?.bones, idx = m.getIndices(), at = m.getVerticesData(VertexBuffer.MatricesIndicesKind), w = m.getVerticesData(VertexBuffer.MatricesWeightsKind);
  if (!bones || !idx || !at || !w) return null;
  const arm = bones.map((b) => ARM.test(b.name) && !/shoulder|clav/i.test(b.name)), n = w.length / 4, on = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let k = 0; for (let j = 0; j < 4; j++) if (arm[at[i * 4 + j]]) k += w[i * 4 + j]; on[i] = k > 0.6 ? 1 : 0; }
  const a: number[] = [], b: number[] = []; for (let i = 0; i < idx.length; i += 3) (on[idx[i]] && on[idx[i + 1]] && on[idx[i + 2]] ? a : b).push(idx[i], idx[i + 1], idx[i + 2]);
  if (!a.length) return m; if (!b.length) return null;
  const rest = m.clone(m.name + '-rest', m.parent, true); rest.makeGeometryUnique(); m.makeGeometryUnique(); rest.setIndices(b); m.setIndices(a);
  rest.skeleton = m.skeleton; rest.material = m.material; rest.isPickable = false; rest.receiveShadows = m.receiveShadows; rest.alwaysSelectAsActiveMesh = true;
  rest.renderOutline = m.renderOutline; rest.outlineWidth = m.outlineWidth; rest.outlineColor = m.outlineColor.clone(); shadows.addShadowCaster(rest, false); return rest;
}
