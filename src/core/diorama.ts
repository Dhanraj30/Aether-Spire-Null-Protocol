/** Look of the diorama view. Only what this player sees: nothing here reaches the simulation. */
export interface DioramaLook {
  /** Degrees: how steeply the camera looks down, and its angle of view. A small angle flattens depth like a photo of a model. */ pitch: number; fov: number;
  /** Height of the picture in metres at the player: the zoom. Independent of fov, so changing the lens keeps the framing. */ frame: number;
  /** Half height of the sharp band, as a share of the picture; blur strength, 1 = 1.7% of the picture height. */ band: number; blur: number;
  /** 0: blur by height in the picture only. 1: by real distance from the player, like a true lens. */ depth: number;
  saturation: number; contrast: number; vignette: number; warmth: number;
  /** Effects, combat numbers and weather stay sharp; so does water. */ keepFx: boolean; keepWater: boolean;
}
type Num = { [K in keyof DioramaLook]: DioramaLook[K] extends number ? K : never }[keyof DioramaLook];
/** Label, smallest, largest, step. The tuning panel is built from this. */
export const LIMITS: Record<Num, [string, number, number, number]> = {
  pitch: ['Pitch', 35, 55, 1], fov: ['Lens angle', 25, 35, 0.5], frame: ['Zoom', 6, 19, 0.5], band: ['Sharp band', 0.03, 0.4, 0.01], blur: ['Blur', 0, 2, 0.05], depth: ['Band / true lens', 0, 1, 0.05],
  saturation: ['Saturation', 0, 0.5, 0.02], contrast: ['Contrast', 0, 0.5, 0.02], vignette: ['Vignette', 0, 0.8, 0.02], warmth: ['Warmth', 0, 0.6, 0.02],
};
export const PRESETS = {
  Tabletop: { pitch: 45, fov: 28, frame: 11, band: 0.13, blur: 1, depth: 0.45, saturation: 0.2, contrast: 0.22, vignette: 0.34, warmth: 0.16, keepFx: true, keepWater: true },
  Subtle: { pitch: 45, fov: 32, frame: 11, band: 0.2, blur: 0.5, depth: 0.3, saturation: 0.08, contrast: 0.08, vignette: 0.16, warmth: 0.06, keepFx: true, keepWater: true },
  /** The camera stays high; no blur, no colouring. */
  Off: { pitch: 45, fov: 32, frame: 11, band: 0.4, blur: 0, depth: 0, saturation: 0, contrast: 0, vignette: 0, warmth: 0, keepFx: true, keepWater: true },
} satisfies Record<string, DioramaLook>;
export type Preset = keyof typeof PRESETS;
export const PRESET_NAMES = Object.keys(PRESETS) as Preset[];

/** Takes only known fields of the right kind, inside their limits. */
export function tidy(raw: unknown, base: DioramaLook = PRESETS.Tabletop): DioramaLook {
  const o: DioramaLook = { ...base }, r = (raw ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(LIMITS) as Num[]) { const v = r[k], [, a, b] = LIMITS[k]; if (typeof v === 'number' && Number.isFinite(v)) o[k] = Math.max(a, Math.min(b, v)); }
  for (const k of ['keepFx', 'keepWater'] as const) if (typeof r[k] === 'boolean') o[k] = r[k] as boolean; return o;
}
/** Metres from the player at which a lens of this angle shows `frame` metres of height. */
export const reach = (l: Pick<DioramaLook, 'fov' | 'frame'>): number => l.frame / 2 / Math.tan((l.fov * Math.PI) / 360);

const STORE = 'aether-diorama';
/** The look in use. `name` is null once a value has been changed by hand. */
export const diorama = {
  look: { ...PRESETS.Tabletop } as DioramaLook, name: 'Tabletop' as Preset | null,
  use(p: Preset): void { this.look = { ...PRESETS[p], frame: this.look.frame }; this.name = p; this.save(); },
  next(): Preset { const p = PRESET_NAMES[(PRESET_NAMES.indexOf(this.name as Preset) + 1) % PRESET_NAMES.length]; this.use(p); return p; },
  change(v: Partial<DioramaLook>): void { this.look = tidy({ ...this.look, ...v }); this.name = null; this.save(); },
  zoom(by: number): void { this.look = tidy({ ...this.look, frame: this.look.frame * by }); },
  save(): void { try { localStorage.setItem(STORE, JSON.stringify({ name: this.name, ...this.look })); } catch { /* play on */ } },
  load(): void { try { const r = JSON.parse(localStorage.getItem(STORE) ?? 'null'); if (r) { this.name = PRESET_NAMES.includes(r.name) ? r.name : null; this.look = tidy(r); } } catch { /* unreadable: keep Tabletop */ } },
};
