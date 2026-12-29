import type { ShapeId } from '../core/types';

/** Pure stroke recognition: no DOM, no clocks (times are passed in, in milliseconds). Screen space, y down. */
export interface Pt { x: number; y: number }
export interface Recognition {
  shape: ShapeId;
  /** 0..1. A 'basic' result reports how sure we are that a stroke happened at all, which is always 1. */
  confidence: number;
  /** Screen direction in radians: 0 = right, +PI/2 = down. Start to end, except circle: the opening tangent. */
  angle: number;
}

const N = 48;
const DEG = Math.PI / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** n points evenly spaced along the stroke, whatever the sampling rate was. */
export function resample(p: readonly Pt[], n = N): Pt[] {
  let len = 0;
  for (let i = 1; i < p.length; i++) len += dist(p[i - 1], p[i]);
  const out: Pt[] = [{ x: p[0].x, y: p[0].y }];
  if (len === 0) { while (out.length < n) out.push({ ...out[0] }); return out; }
  const step = len / (n - 1);
  let acc = 0, want = step;
  for (let i = 1; i < p.length; i++) {
    const d = dist(p[i - 1], p[i]);
    while (d > 0 && acc + d >= want && out.length < n - 1) {
      const k = (want - acc) / d;
      out.push({ x: p[i - 1].x + (p[i].x - p[i - 1].x) * k, y: p[i - 1].y + (p[i].y - p[i - 1].y) * k });
      want += step;
    }
    acc += d;
  }
  const e = p[p.length - 1];
  while (out.length < n) out.push({ x: e.x, y: e.y });
  return out;
}
function smooth(p: Pt[], passes: number): Pt[] {
  let a = p;
  for (let k = 0; k < passes; k++) {
    const b = a.map((q) => ({ ...q }));
    for (let i = 1; i < a.length - 1; i++) {
      b[i].x = (a[i - 1].x + 2 * a[i].x + a[i + 1].x) / 4;
      b[i].y = (a[i - 1].y + 2 * a[i].y + a[i + 1].y) / 4;
    }
    a = b;
  }
  return a;
}
/** Resampled twice: finger tremor inflates path length, so spacing is only even after the first smoothing. */
const clean = (p: readonly Pt[]) => smooth(resample(smooth(resample(p, 64), 3), N), 1);

/** Squared distance to the segment a-b. */
function seg2(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const k = l ? clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy) / l) : 0;
  return (p.x - a.x - dx * k) ** 2 + (p.y - a.y - dy * k) ** 2;
}

interface Line { a: Pt; b: Pt; len: number; angle: number; straight: number }
/** Wrists swing in arcs, so a clearly bowed cut still counts as a line. */
function asLine(p: Pt[]): Line | null {
  const a = p[0], b = p[p.length - 1], len = dist(a, b);
  if (len === 0) return null;
  // backtracking along the chord, not path length: sideways tremor doubles the length of a small, densely sampled line
  let dev = 0, back = 0;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  p.forEach((q, i) => {
    dev = Math.max(dev, Math.sqrt(seg2(q, a, b)));
    if (i) back += Math.max(0, -((q.x - p[i - 1].x) * ux + (q.y - p[i - 1].y) * uy));
  });
  if (back / len > 0.14 || dev / len > 0.21) return null;
  return { a, b, len, angle: Math.atan2(b.y - a.y, b.x - a.x), straight: clamp01(1 - dev / len / 0.21 * 0.5) };
}
/** Degrees away from the nearest perfect diagonal, 0..45. */
const offDiagonal = (angle: number) => Math.abs((((angle / DEG) % 90) + 90) % 90 - 45);
const DIAGONAL = 26;

function asCircle(p: Pt[]): Recognition | null {
  let cx = 0, cy = 0;
  for (const q of p) { cx += q.x; cy += q.y; }
  cx /= p.length; cy /= p.length;
  let mean = 0, wind = 0, travelled = 0, xx = 0, yy = 0, xy = 0;
  const r = p.map((q) => Math.hypot(q.x - cx, q.y - cy));
  for (const v of r) mean += v / r.length;
  let varr = 0;
  for (let i = 0; i < p.length; i++) {
    const x = p[i].x - cx, y = p[i].y - cy;
    varr += (r[i] - mean) ** 2 / p.length; xx += x * x; yy += y * y; xy += x * y;
    if (i) { const d = wrap(Math.atan2(y, x) - Math.atan2(p[i - 1].y - cy, p[i - 1].x - cx)); wind += d; travelled += Math.abs(d); }
  }
  const turn = Math.abs(wind) / DEG, cv = Math.sqrt(varr) / mean;
  const mid = (xx + yy) / 2, off = Math.hypot((xx - yy) / 2, xy), aspect = Math.sqrt(Math.max(0, mid - off) / (mid + off));
  const gap = dist(p[0], p[p.length - 1]) / (2 * mean);
  if (turn < 275 || turn > 800 || cv > 0.36 || aspect < 0.4 || Math.abs(wind) / travelled < 0.85) return null;
  if (turn < 360 && gap > 0.55) return null;
  return {
    shape: 'circle', angle: Math.atan2(p[3].y - p[0].y, p[3].x - p[0].x),
    confidence: clamp01(1 - cv * 0.9 - (turn < 360 ? gap * 0.4 : 0) - (1 - aspect) * 0.15),
  };
}

/** Best three-segment polyline through the stroke, then a check that the segments make a Z. Drawn from either end. */
function asZed(p: Pt[]): Recognition | null {
  const n = p.length, size = Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)) + Math.max(...p.map((q) => q.y)) - Math.min(...p.map((q) => q.y));
  // cost[i][j] = squared error of replacing points i..j by a straight segment
  const cost = (i: number, j: number) => { let c = 0; for (let k = i + 1; k < j; k++) c += seg2(p[k], p[i], p[j]); return c; };
  const tail: number[] = [];
  for (let j = 0; j < n; j++) tail[j] = cost(j, n - 1);
  let best = Infinity, bi = 0, bj = 0;
  for (let i = 5; i < n - 10; i++) {
    const head = cost(0, i); if (head >= best) continue;
    for (let j = i + 5; j < n - 5; j++) {
      if (head + tail[j] >= best) continue;
      const c = head + tail[j] + cost(i, j);
      if (c < best) { best = c; bi = i; bj = j; }
    }
  }
  const [a, b, c, d] = [p[0], p[bi], p[bj], p[n - 1]];
  const a1 = Math.atan2(b.y - a.y, b.x - a.x), a2 = Math.atan2(c.y - b.y, c.x - b.x), a3 = Math.atan2(d.y - c.y, d.x - c.x);
  const l1 = dist(a, b), l2 = dist(b, c), l3 = dist(c, d), total = l1 + l2 + l3;
  const err = Math.sqrt(best / n) / size;
  const tilt = (x: number) => Math.min(Math.abs(wrap(x)), Math.abs(wrap(x - Math.PI))) / DEG;
  const t1 = wrap(a2 - a1) / DEG, t2 = wrap(a3 - a2) / DEG;
  if (err > 0.06 || tilt(a1) > 44 || tilt(a3) > 44 || Math.abs(wrap(a1 - a3)) / DEG > 52) return null;
  if (t1 < 92 || t1 > 176 || t2 > -92 || t2 < -176) return null;
  if (Math.min(l1, l3) / total < 0.13 || l2 / total < 0.2) return null;
  return {
    shape: 'zed', angle: Math.atan2(d.y - a.y, d.x - a.x),
    confidence: clamp01(1 - err * 6 - (Math.abs(t1 - 137) + Math.abs(t2 + 137)) / 400 - Math.max(tilt(a1), tilt(a3)) / 200),
  };
}

/** Classify one stroke. Never returns 'cross': that takes two strokes, see isCross. */
export function recognize(points: readonly Pt[]): Recognition {
  if (points.length < 2) return { shape: 'basic', confidence: 1, angle: 0 };
  const p = clean(points);
  const line = asLine(p);
  if (line) {
    const off = offDiagonal(line.angle);
    if (off <= DIAGONAL) return { shape: 'slash', angle: line.angle, confidence: clamp01(line.straight * (1 - off / DIAGONAL * 0.4)) };
    return { shape: 'basic', confidence: 1, angle: line.angle };
  }
  const c = asCircle(p), z = asZed(p);
  if (c && (!z || c.confidence >= z.confidence)) return c;
  if (z) return z;
  const a = p[0], b = p[p.length - 1];
  return { shape: 'basic', confidence: 1, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** Do two strokes make an X? Both roughly straight, leaning opposite ways, and crossing near their middles. */
export function isCross(first: readonly Pt[], second: readonly Pt[]): Recognition | null {
  if (first.length < 2 || second.length < 2) return null;
  const a = asLine(clean(first)), b = asLine(clean(second));
  if (!a || !b) return null;
  // the second line may lean further than a lone slash could: the first has already shown the intent
  if (offDiagonal(a.angle) > DIAGONAL + 4 || offDiagonal(b.angle) > DIAGONAL + 10) return null;
  let between = Math.abs(wrap(a.angle - b.angle)) / DEG; if (between > 90) between = 180 - between;
  if (between < 42) return null;
  const long = Math.max(a.len, b.len), short = Math.min(a.len, b.len);
  if (short / long < 0.35) return null;
  const mid = Math.hypot((a.a.x + a.b.x - b.a.x - b.b.x) / 2, (a.a.y + a.b.y - b.a.y - b.b.y) / 2);
  if (mid > long * 0.5) return null;
  return { shape: 'cross', angle: b.angle, confidence: clamp01(1 - (90 - between) / 120 - mid / long * 0.7 - (1 - short / long) * 0.2) };
}

export interface Resolved extends Recognition { strokes: 1 | 2 }
/**
 * Decides when a stroke may fire.
 *
 * A slash is also the first half of an X. Sending the slash and then upgrading it would need the simulation to
 * cancel a skill already under way, so instead: while the X skill is locked nothing ever waits; once it is
 * unlocked, only a diagonal waits, and only while the evidence says a second stroke is coming. A trackpad user has
 * to move the pointer to the other corner to start it, so a pointer that stays still for STILL ms releases the slash.
 */
export class StrokeGate {
  crossEnabled = false;
  static readonly STILL = 170; static readonly MAX = 600; static readonly SECOND = 700;
  private held: { pts: Pt[]; r: Recognition; at: number } | null = null;
  private limit = 0; private travel = 0; private touch = false;

  get waiting(): boolean { return this.held !== null; }
  /** When to call poll() next, or null. */
  get deadline(): number | null { return this.held ? this.limit : null; }

  down(t: number): Resolved[] { const out = this.poll(t); if (this.held) this.limit = t + StrokeGate.SECOND; return out; }
  /** Pointer moved with no button held. */
  hover(moved: number): void {
    if (!this.held || this.touch) return;
    this.travel += moved;
    if (this.travel > 10) this.limit = this.held.at + StrokeGate.MAX;
  }
  stroke(pts: Pt[], t: number, touch = false): Resolved[] {
    const out: Resolved[] = [];
    if (this.held) {
      const x = isCross(this.held.pts, pts);
      if (x) { this.held = null; return [{ ...x, strokes: 2 }]; }
      out.push({ ...this.held.r, strokes: 1 }); this.held = null;
    }
    const r = recognize(pts);
    if (this.crossEnabled && r.shape === 'slash') {
      this.held = { pts, r, at: t }; this.travel = 0; this.touch = touch;
      // a finger leaves no hover trail, so it gets a fixed grace period
      this.limit = t + (touch ? 320 : StrokeGate.STILL);
    } else out.push({ ...r, strokes: 1 });
    return out;
  }
  poll(t: number): Resolved[] {
    if (!this.held || t < this.limit) return [];
    const r = this.held.r; this.held = null; return [{ ...r, strokes: 1 }];
  }
  reset(): void { this.held = null; }
}

/** The perfect version of a drawn shape, one polyline per stroke, fitted to where the player drew it. */
export function idealShape(shape: ShapeId, strokes: readonly (readonly Pt[])[], n = N): Pt[][] {
  const all = strokes.flat();
  const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x)), y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const line = (s: readonly Pt[], ox: number, oy: number, half: number): Pt[] => {
    const a = s[0], b = s[s.length - 1], g = Math.atan2(b.y - a.y, b.x - a.x);
    const dx = Math.cos(g) * half, dy = Math.sin(g) * half;
    return resample([{ x: ox - dx, y: oy - dy }, { x: ox + dx, y: oy + dy }], n);
  };
  if (shape === 'circle') {
    const s = strokes[0], r = Math.max(24, (x1 - x0 + y1 - y0) / 4), a0 = Math.atan2(s[0].y - cy, s[0].x - cx);
    let w = 0;
    for (let i = 1; i < s.length; i++) w += wrap(Math.atan2(s[i].y - cy, s[i].x - cx) - Math.atan2(s[i - 1].y - cy, s[i - 1].x - cx));
    return [Array.from({ length: n }, (_, i) => { const a = a0 + Math.sign(w || 1) * Math.PI * 2 * i / (n - 1); return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }; })];
  }
  if (shape === 'zed') {
    const w = Math.max(30, x1 - x0) / 2 * 1.05, h = Math.max(30, y1 - y0) / 2;
    const z = [{ x: cx - w, y: cy - h }, { x: cx + w, y: cy - h }, { x: cx - w, y: cy + h }, { x: cx + w, y: cy + h }];
    if (strokes[0][0].y > cy) z.reverse();
    return [resample(z, n)];
  }
  if (shape === 'cross') {
    const half = Math.max(...strokes.map((s) => dist(s[0], s[s.length - 1]))) * 0.56;
    return strokes.map((s) => line(s, cx, cy, half));
  }
  const s = strokes[0], half = dist(s[0], s[s.length - 1]) * 0.58;
  return [line(s, (s[0].x + s[s.length - 1].x) / 2, (s[0].y + s[s.length - 1].y) / 2, half)];
}
