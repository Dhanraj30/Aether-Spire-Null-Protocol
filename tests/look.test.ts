import { describe, expect, it } from 'vitest';
import { BASE_LOOK, NAME_MAX, randomLook, swatches, tidyLook, tidyName, WHO, type Part } from '../src/core/look';
import { repaint, touched } from '../src/actors/repaint';

const px = (...c: number[][]) => new Uint8ClampedArray(c.flatMap((q) => [...q, 255]));
const PARTS: Part[] = ['hair', 'eye', 'skin', 'cloth'];
describe('character look', () => {
  it('cleans names', () => {
    expect(tidyName('  Ana  Maria ', 'Kael')).toBe('Ana Maria'); expect(tidyName('<b>x</b>', 'Kael')).toBe('bxb'); expect(tidyName('   ', 'Kael')).toBe('Kael'); expect(tidyName(7, 'Kael')).toBe('Kael');
    expect(tidyName('धनराज', 'Kael')).toBe('धनराज'); expect([...tidyName('x'.repeat(50), 'Kael')].length).toBe(NAME_MAX);
  });
  it('replaces damaged colours one by one', () => {
    expect(tidyLook({ hair: 'red', eye: '#ABCDEF', tall: 9 }, 'hero')).toEqual({ ...BASE_LOOK.hero, eye: '#abcdef' }); expect(tidyLook(null, 'vanguard')).toEqual(BASE_LOOK.vanguard);
  });
  it('offers each character\'s own colours first, and only valid ones', () => {
    for (const w of WHO) for (const p of PARTS) { const s = swatches(w, p); expect(s[0][1]).toBe(BASE_LOOK[w][p]); expect(new Set(s.map(([, c]) => c)).size).toBe(s.length); }
    for (let i = 0; i < 40; i++) for (const w of WHO) { const l = randomLook(w); expect(tidyLook(l, w)).toEqual(l); }
  });
});
describe('repainting', () => {
  it('leaves the original alone', () => {
    for (const w of WHO) for (const s of ['face', 'skin', 'hair', 'cloth', 'metal'] as const) { const a = px([53, 88, 143], [250, 216, 190], [120, 60, 30], [163, 33, 58]), b = a.slice(); repaint(a, w, s, BASE_LOOK[w]); expect(a).toEqual(b); expect(touched(w, BASE_LOOK[w], { ...BASE_LOOK[w] })).toEqual([]); }
  });
  it('changes the coat but not leather, trim or fingers', () => {
    const a = px([53, 88, 143], [120, 60, 30], [225, 225, 230], [250, 216, 190]); repaint(a, 'hero', 'cloth', { ...BASE_LOOK.hero, cloth: '#96263a' });
    expect(a[0]).toBeGreaterThan(a[2]); expect([...a.slice(4)]).toEqual([120, 60, 30, 255, 225, 225, 230, 255, 250, 216, 190, 255]);
  });
  it('darkens skin and keeps the white of the eye', () => {
    const a = px([250, 216, 190], [248, 248, 250]); repaint(a, 'vanguard', 'face', { ...BASE_LOOK.vanguard, skin: '#633a26' });
    expect(a[0]).toBeLessThan(140); expect([...a.slice(4, 7)]).toEqual([248, 248, 250]);
  });
  it('knows which sheets a change reaches', () => {
    expect(touched('hero', BASE_LOOK.hero, { ...BASE_LOOK.hero, eye: '#4f9a4a' })).toEqual(['face']);
    expect(touched('vanguard', BASE_LOOK.vanguard, { ...BASE_LOOK.vanguard, cloth: '#2f6a46' }).sort()).toEqual(['cloth', 'hair', 'metal']);
  });
});
