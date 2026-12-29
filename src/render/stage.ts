import { shadowReach } from './toon';
import { type AbstractMesh, Engine, Scene, Color4, DirectionalLight, HemisphericLight, Vector3, Color3, ShadowGenerator, CascadedShadowGenerator } from '@babylonjs/core';
export interface Stage { engine: Engine; scene: Scene; sun: DirectionalLight; sky: HemisphericLight; shadows: ShadowGenerator }
/** Engine, scene, one shadow-casting sun, one fill light. Floors recolour these lights; they do not add suns. */
export function createStage(canvas: HTMLCanvasElement): Stage {
  const engine = new Engine(canvas, true, { stencil: true, powerPreference: 'high-performance' });
  const scene = new Scene(engine);
  // The game reads the pointer itself; Babylon would otherwise search the whole scene on every pointer move.
  scene.detachControl(); scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0.98, 0.76, 0.5, 1);
  scene.ambientColor = new Color3(0, 0, 0);
  const sun = new DirectionalLight('sun', new Vector3(-0.55, -0.62, -0.56).normalize(), scene);
  sun.position = new Vector3(40, 50, 40); sun.intensity = 0.95; sun.diffuse = Color3.FromHexString('#ffe0b0');
  const sky = new HemisphericLight('skyfill', Vector3.Up(), scene);
  sky.intensity = 0.28; sky.diffuse = Color3.FromHexString('#ffd9b8'); sky.groundColor = Color3.FromHexString('#6d5a78');
  sun.autoUpdateExtends = true; sun.shadowMinZ = 1; sun.shadowMaxZ = 160;
  const shadows = new CascadedShadowGenerator(2048, sun);
  shadows.numCascades = 2; shadows.lambda = 0.75; shadows.shadowMaxZ = 70; shadows.stabilizeCascades = true;
  shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM; shadows.bias = 0.006; shadows.normalBias = 0.02; shadows.darkness = 0.1;
  window.addEventListener('resize', () => engine.resize());
  scene.onBeforeRenderObservable.add(() => { const m = shadows.getShadowMap(); if (m && m.getCustomRenderList !== cull) m.getCustomRenderList = cull; });
  const cull = casterCull(shadows, scene);
  return { engine, scene, sun, sky, shadows };
}
/**
 * Each cascade draws only what can throw a shadow into its part of the view: meshes whose bounding sphere, swept along the
 * sunlight, touches the sphere around that slice of the camera's view.
 */
function casterCull(g: CascadedShadowGenerator, scene: Scene) {
  const lists: AbstractMesh[][] = [], C = new Vector3(), F = new Vector3(), L = new Vector3();
  return (layer: number, all: ReadonlyArray<AbstractMesh> | null, n: number): AbstractMesh[] | null => {
    const cam = scene.activeCamera; if (!all || !cam) return null;
    const out = (lists[layer] ??= []); out.length = 0;
    const z = (g as unknown as { _viewSpaceFrustumsZ?: number[] })._viewSpaceFrustumsZ, far = (z?.[layer] ?? g.shadowMaxZ) * 1.04, near = layer ? (z?.[layer - 1] ?? 0) * 0.82 : 0;
    const t = Math.tan(cam.fov / 2), a = scene.getEngine().getAspectRatio(cam), t2 = t * t * (1 + a * a), c = Math.min(far, (near + far) / 2 * (1 + t2)), R = Math.sqrt(Math.max((far - c) ** 2 + far * far * t2, (c - near) ** 2 + near * near * t2)) + 1;
    cam.getDirectionToRef(Vector3.LeftHandedForwardReadOnly, F); cam.globalPosition.addToRef(F.scaleInPlace(c), C); L.copyFrom((g.getLight() as DirectionalLight).direction).normalize();
    for (let i = 0; i < n; i++) {
      const m = all[i]; if (!m.isEnabled()) continue;
      // Bounds of skinned characters do not follow them: take their place and a generous size.
      const b = m.getBoundingInfo().boundingSphere, own = m.alwaysSelectAsActiveMesh, p = own ? m.getAbsolutePosition() : b.centerWorld, r = own ? Math.max(9, Math.min(60, b.radiusWorld)) : b.radiusWorld;
      const x = C.x - p.x, y = C.y - p.y, q = C.z - p.z, k = x * L.x + y * L.y + q * L.z, s = r + R; if (k < -s) continue;
      const u = x - L.x * k, v = y - L.y * k, w = q - L.z * k; if (u * u + v * v + w * w < s * s) out.push(m);
    }
    return out;
  };
}
/**
 * Ultra: a third cascade and a finer map, so edges stay smooth close up and shadows reach further.
 * Contact-hardening shadows were tried: a quarter of the frame rate, and long tower shadows faded away.
 */
export function setShadowQuality(stage: Stage, q: 'low' | 'high' | 'ultra') {
  const g = stage.shadows as CascadedShadowGenerator, ultra = q === 'ultra';
  shadowReach.start = ultra ? 90 : 56; shadowReach.end = ultra ? 110 : 70;
  g.numCascades = ultra ? 3 : 2; g.shadowMaxZ = ultra ? 110 : 70; g.mapSize = ultra ? 3072 : q === 'low' ? 1024 : 2048;
  g.filteringQuality = q === 'low' ? ShadowGenerator.QUALITY_LOW : ultra ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
}
