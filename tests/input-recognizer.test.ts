import { describe, expect, it } from 'vitest';
import { StrokeGate, idealShape, isCross, recognize, type Pt } from '../src/input/recognizer';
import { NEGATIVE, NORMAL, SLOPPY, circle, crossPair, draw, rng, slash, zed, type Hand } from './input-strokes';

const COLS = ['basic', 'slash', 'zed', 'circle', 'cross'] as const;
type Row = Record<(typeof COLS)[number], number>;
const row = (): Row => ({ basic: 0, slash: 0, zed: 0, circle: 0, cross: 0 });
/** Everything goes through the gate, as in the game: a cross is two strokes, the rest are one. */
function confusion(hand: Hand, n: number, seed: number) {
  const r = rng(seed), out: Record<string, Row> = {};
  const single = (name: string, make: () => Pt[]) => {
    const t = (out[name] = row());
    for (let i = 0; i < n; i++) { const g = new StrokeGate(); g.crossEnabled = true; const a = g.stroke(make(), 0), b = g.poll(Infinity); t[[...a, ...b][0].shape]++; }
  };
  single('slash', () => draw(slash(r), r, hand, false));
  single('zed', () => draw(zed(r), r, hand));
  single('circle', () => draw(circle(r), r, hand));
  const t = (out.cross = row());
  for (let i = 0; i < n; i++) {
    const g = new StrokeGate(); g.crossEnabled = true; const [a, b] = crossPair(r, hand);
    const res = [...g.stroke(a, 0), ...(g.hover(60), g.down(300)), ...g.stroke(b, 450), ...g.poll(Infinity)];
    t[res.length === 1 && res[0].shape === 'cross' ? 'cross' : res.find((x) => x.shape !== 'slash')?.shape ?? 'slash']++;
  }
  for (const k of Object.keys(NEGATIVE)) single('- ' + k, () => draw(NEGATIVE[k](r), r, hand, k !== 'horizontal' && k !== 'vertical'));
  return out;
}
const show = (title: string, m: Record<string, Row>) => console.log(`\n${title}\n${'drawn'.padEnd(14)}${COLS.map((c) => c.padStart(8)).join('')}\n${Object.entries(m).map(([k, v]) => k.padEnd(14) + COLS.map((c) => String(v[c]).padStart(8)).join('')).join('\n')}`);

describe('stroke recogniser', () => {
  it('reads normal strokes at 95% or better', () => {
    const n = 500, m = confusion(NORMAL, n, 11); show(`normal hand, ${n} each`, m);
    for (const s of ['slash', 'zed', 'circle', 'cross'] as const) expect(m[s][s] / n, s).toBeGreaterThanOrEqual(0.95);
    for (const k of Object.keys(m).filter((x) => x.startsWith('-'))) expect(m[k].basic / n, k).toBeGreaterThanOrEqual(0.9);
  });
  it('still copes with a sloppy hand', () => {
    const n = 500, m = confusion(SLOPPY, n, 77); show(`sloppy hand, ${n} each`, m);
    for (const s of ['slash', 'zed', 'circle', 'cross'] as const) expect(m[s][s] / n, s).toBeGreaterThanOrEqual(0.85);
  });
  it('reports the stroke angle with y pointing down', () => {
    const line = (dx: number, dy: number) => recognize([{ x: 0, y: 0 }, { x: dx / 2, y: dy / 2 }, { x: dx, y: dy }]).angle;
    expect(line(100, 100)).toBeCloseTo(Math.PI / 4, 2); expect(line(-100, 100)).toBeCloseTo(Math.PI * 3 / 4, 2);
    expect(line(100, 0)).toBeCloseTo(0, 2); expect(line(0, 100)).toBeCloseTo(Math.PI / 2, 2);
  });
  it('survives degenerate input', () => {
    for (const p of [[], [{ x: 1, y: 1 }], [{ x: 1, y: 1 }, { x: 1, y: 1 }], Array(300).fill({ x: 5, y: 5 })] as Pt[][]) expect(recognize(p).shape).toBe('basic');
  });
});

describe('stroke gate', () => {
  const a: Pt[] = [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 100 }], b: Pt[] = [{ x: 100, y: 0 }, { x: 50, y: 50 }, { x: 0, y: 100 }];
  const flat: Pt[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
  it('never delays anything while cross is locked', () => { const g = new StrokeGate(); expect(g.stroke(a, 0).map((x) => x.shape)).toEqual(['slash']); expect(g.waiting).toBe(false); });
  it('releases a slash quickly when the pointer stays still', () => {
    const g = new StrokeGate(); g.crossEnabled = true; expect(g.stroke(a, 0)).toEqual([]); expect(g.poll(StrokeGate.STILL - 1)).toEqual([]);
    expect(g.poll(StrokeGate.STILL)[0].shape).toBe('slash');
  });
  it('waits longer when the pointer is travelling to the other corner', () => {
    const g = new StrokeGate(); g.crossEnabled = true; g.stroke(a, 0); g.hover(40); expect(g.poll(400)).toEqual([]);
    expect(g.down(420)).toEqual([]); expect(g.stroke(b, 600)).toMatchObject([{ shape: 'cross', strokes: 2 }]);
  });
  it('keeps both strokes, in order, when they do not cross', () => {
    const g = new StrokeGate(); g.crossEnabled = true; g.stroke(a, 0); g.hover(40); g.down(200);
    expect(g.stroke(flat, 300).map((x) => x.shape)).toEqual(['slash', 'basic']);
  });
  it('needs the lines to meet', () => { expect(isCross(a, b)).not.toBeNull(); expect(isCross(a, b.map((p) => ({ x: p.x + 150, y: p.y })))).toBeNull(); expect(isCross(a, a)).toBeNull(); });
  it('fits an ideal rune to every shape', () => {
    for (const s of ['slash', 'zed', 'circle'] as const) { const q = idealShape(s, [a]); expect(q).toHaveLength(1); expect(q[0].every((p) => Number.isFinite(p.x + p.y))).toBe(true); }
    expect(idealShape('cross', [a, b])).toHaveLength(2);
  });
});
