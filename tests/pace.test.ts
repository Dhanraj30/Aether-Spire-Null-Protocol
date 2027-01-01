import { describe, expect, it } from 'vitest';
import { frames } from '../src/render/pace';
describe('frames worth drawing', () => {
  it('keeps fights quick and saves everywhere else', () => {
    expect(frames(false, false, false, true)).toBe(60); expect(frames(true, false, true, true)).toBe(60);
    expect(frames(true, false, false, true)).toBe(30); expect(frames(false, true, false, true)).toBe(30); expect(frames(false, false, true, false)).toBe(20);
  });
});
