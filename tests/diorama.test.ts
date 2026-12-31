import { describe, expect, it } from 'vitest';
import { LIMITS, PRESETS, diorama, reach, tidy } from '../src/core/diorama';
describe('diorama look', () => {
  it('keeps every preset inside the limits', () => { for (const p of Object.values(PRESETS)) expect(tidy(p)).toEqual(p); });
  it('survives broken saved values', () => { const t = tidy({ fov: 200, pitch: 'steep', blur: NaN, band: -1, keepFx: 'yes', extra: 1 }); expect(t).toEqual({ ...PRESETS.Tabletop, fov: 35, band: LIMITS.band[1] }); expect(tidy(null)).toEqual(PRESETS.Tabletop); });
  it('a longer lens stands further back for the same picture', () => { expect(reach({ fov: 25, frame: 11 })).toBeGreaterThan(reach({ fov: 35, frame: 11 })); expect(2 * reach({ fov: 28, frame: 11 }) * Math.tan(14 * Math.PI / 180)).toBeCloseTo(11); });
  it('goes round the presets, keeps the zoom, and becomes custom when tuned', () => { diorama.use('Tabletop'); diorama.zoom(1.2); expect(diorama.next()).toBe('Subtle'); expect(diorama.look.frame).toBeCloseTo(13.2); expect(diorama.next()).toBe('Off'); expect(diorama.look.blur).toBe(0); expect(diorama.next()).toBe('Tabletop'); diorama.change({ blur: 9 }); expect(diorama.name).toBe(null); expect(diorama.look.blur).toBe(2); expect(diorama.next()).toBe('Tabletop'); });
});
