import { describe, expect, it } from 'vitest';
import { paceOf, Tempo } from '../src/core/tempo';
const st = (variant: string, k: number, more: object = {}) => ({ timeScale: 1, player: { action: { name: 'skill', variant, t: k, dur: 1, seq: 1 } }, ...more }) as unknown as Parameters<typeof paceOf>[0];
describe('tempo', () => {
  it('slows the blow of a heavy attack, not its start, and never a plain cut', () => { expect(paceOf(st('heavy', 0.1))).toBe(1); expect(paceOf(st('heavy', 0.6))).toBeLessThan(0.5); expect(paceOf(st('basic', 0.5))).toBe(1); expect(paceOf(st('circle', 0.5))).toBe(1); });
  it('leaves the clash at full speed: it is a contest of quick hands', () => { expect(paceOf(st('clash', 0.5, { art: { kind: 'clash' } }))).toBe(1); expect(paceOf(st('vanish', 0.5, { art: { kind: 'vanish' } }))).toBeLessThan(0.6); });
  it('does not slow down twice', () => expect(paceOf(st('burst', 0.5, { timeScale: 0.3 }))).toBe(1));
  it('comes back to exactly normal, and never leaves it with friends', () => {
    const t = new Tempo(); for (let i = 0; i < 20; i++) t.step(st('heavy', 0.6), 1 / 60, false); expect(t.now).toBeLessThan(0.45);
    for (let i = 0; i < 90; i++) t.step(st('basic', 0.6), 1 / 60, false); expect(t.now).toBe(1); expect(new Tempo().step(st('heavy', 0.6), 1 / 60, true)).toBe(1);
  });
});
