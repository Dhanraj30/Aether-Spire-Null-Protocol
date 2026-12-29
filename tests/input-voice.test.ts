import { describe, expect, it } from 'vitest';
import { CommandFilter, commandsIn } from '../src/input/voice';
describe('voice commands', () => {
  it('accepts near misses in short shouts', () => {
    for (const [t, c] of [['Switch!', 'switch'], ['which', 'switch'], ['swish', 'switch'], ["he'll", 'heal'], ['heel', 'heal'], ['first', 'burst'], ['Burst', 'burst']] as const) expect(commandsIn(t)).toEqual([c]);
  });
  it('wants the exact word inside a sentence', () => { expect(commandsIn('which one of these is the first')).toEqual([]); expect(commandsIn('okay now you should switch with me')).toEqual(['switch']); });
  it('fires once while an utterance is being revised', () => {
    const f = new CommandFilter();
    expect(f.next(0, 'sw', 0)).toEqual([]); expect(f.next(0, 'which', 100)).toEqual(['switch']);
    expect(f.next(0, 'switch', 200)).toEqual([]); expect(f.next(0, 'switch heal', 400)).toEqual(['heal']); expect(f.next(0, 'switch heal', 900)).toEqual([]);
  });
  it('accepts a repeat in a new utterance, but not an instant echo', () => {
    const f = new CommandFilter(); f.next(0, 'heal', 0); expect(f.next(1, 'heal', 200)).toEqual([]); expect(f.next(2, 'heal', 1200)).toEqual(['heal']);
  });
});
