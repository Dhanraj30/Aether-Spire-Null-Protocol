import { Color3, Mesh, MeshBuilder, StandardMaterial, Texture } from '@babylonjs/core';
import type { FloorId } from '../core/types';
import type { Stage } from '../render/stage';

/**
 * Optional 360 degree sky picture (2:1 panorama): public/sky/floor1.jpg, floor22.jpg or floor75.jpg (.png works too).
 * Without one the painted sky stays. Lighting and fog are not changed by the picture.
 */
export async function skyImage(stage: Stage, floor: FloorId): Promise<{ dispose(): void } | null> {
  for (const ext of ['jpg', 'png']) {
    const url = `${import.meta.env.BASE_URL}sky/floor${floor}.${ext}`, r = await fetch(url).catch(() => null);
    if (!r?.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) { void r?.body?.cancel(); continue; }
    const { scene } = stage, src = URL.createObjectURL(await r.blob());
    const tex = await new Promise<Texture | null>((ok) => { const t: Texture = new Texture(src, scene, { onLoad: () => ok(t), onError: () => ok(null) }); }); URL.revokeObjectURL(src);
    if (!tex) { console.warn(`[sky] floor${floor}.${ext} could not be read, painted sky kept`); continue; }
    const mat = new StandardMaterial('skyImage', scene); mat.disableLighting = true; mat.emissiveTexture = tex; mat.diffuseColor = mat.specularColor = Color3.Black(); mat.backFaceCulling = false; mat.disableDepthWrite = true; mat.fogEnabled = false;
    // Drawn first, like the painted dome it replaces.
    mat.uniqueId = -1;
    const dome = MeshBuilder.CreateSphere('skyImage', { diameter: 1000, segments: 24, sideOrientation: Mesh.DOUBLESIDE }, scene);
    dome.material = mat; dome.infiniteDistance = true; dome.isPickable = false; dome.applyFog = false; dome.alwaysSelectAsActiveMesh = true;
    const old = scene.getMeshByName('skyDome'); old?.setEnabled(false);
    return { dispose() { dome.dispose(); mat.dispose(); tex.dispose(); if (old && !old.isDisposed()) old.setEnabled(true); } };
  }
  return null;
}
