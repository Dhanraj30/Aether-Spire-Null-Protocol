import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Pad, shape } from '../src/input/pad';
let pad: { connected: boolean; mapping: string; index: number; axes: number[]; buttons: { pressed: boolean }[] };
const press = (...on: number[]) => { pad.buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i) })); };
const keys: string[] = [];
beforeEach(() => {
  pad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: [] }; press(); keys.length = 0;
  vi.stubGlobal('navigator', { getGamepads: () => [pad] }); vi.stubGlobal('KeyboardEvent', class { key: string; constructor(_: string, o: { key: string }) { this.key = o.key; } });
  vi.stubGlobal('window', { dispatchEvent: (e: { key: string }) => keys.push(e.key) });
});
const make = (o: { ui?: boolean; near?: boolean } = {}) => { const got: string[] = [], p = new Pad({ onIntent: (i) => got.push(i.type), onSkill: (s) => got.push(s), near: () => !!o.near, inUi: () => !!o.ui }); p.poll(0.016); return { p, got }; };
describe('game controller', () => {
  it('ignores a resting stick and reaches full speed before the rim', () => { expect(shape(0.1, 0.1)).toEqual([0, 0]); expect(shape(0, 0.95)[1]).toBeCloseTo(1); expect(Math.hypot(...shape(0.4, 0))).toBeLessThan(0.3); });
  it('fires once per press', () => { const { p, got } = make(); press(2); p.poll(0.016); p.poll(0.016); press(); p.poll(0.016); press(2); p.poll(0.016); expect(got).toEqual(['basic', 'basic']); });
  it('uses the lower button on what is near, else jumps', () => { const a = make({ near: true }); press(0); a.p.poll(0.016); expect(a.got).toEqual(['interact']); press(); const b = make(); press(0); b.p.poll(0.016); expect(b.got).toEqual(['jump']); });
  it('stick up walks forward; sprint ends with the stick', () => { const { p } = make(); pad.axes = [0, -1, 0, 0]; press(10); p.poll(0.016); expect(p.out.y).toBeCloseTo(1); expect(p.out.sprint).toBe(true); pad.axes = [0, 0, 0, 0]; press(); p.poll(0.016); pad.axes = [0, -1, 0, 0]; p.poll(0.016); expect(p.out.sprint).toBe(false); });
  it('drives menus with keys and never fights through them', () => { const { p, got } = make({ ui: true }); press(0, 2); p.poll(0.016); press(); pad.axes = [0, 1, 0, 0]; p.poll(0.016); p.poll(0.016); expect(keys).toEqual(['Enter', 'ArrowDown']); expect(got).toEqual([]); expect(p.out.y).toBe(0); });
  it('taps Back to change who leads, holds it to change the view', () => { const { p, got } = make(); press(8); p.poll(0.1); press(); p.poll(0.016); expect(got).toEqual(['lead']); press(8); for (let i = 0; i < 9; i++) p.poll(0.1); press(); p.poll(0.016); expect(got).toEqual(['lead', 'view']); });
  it('tilts the view with the right stick', () => { const { p } = make(); pad.axes = [0, 0, 0, -1]; p.poll(0.016); expect(p.out.tilt).toBeGreaterThan(0); });
});
