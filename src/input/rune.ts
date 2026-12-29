import type { ShapeId } from '../core/types';
import { idealShape, resample, type Pt } from './recognizer';

const N = 56, MAX_SPARKS = 220;
const SNAP = 0.09, HOLD = 0.10, DISSOLVE = 0.42, FADE = 0.28;
type Phase = 'draw' | 'held' | 'snap' | 'fade';
interface Stroke {
  raw: Pt[]; from: Pt[]; to: Pt[]; phase: Phase; age: number; width: number;
  shape: ShapeId; tint: 0 | 1; burst: boolean; lead: boolean; seed: number;
}
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; tint: 0 | 1 }
const TINT = [
  { halo: '111,233,245', body: '#6fe9f5', under: '10,58,84' },
  { halo: '160,107,255', body: '#b48bff', under: '44,20,96' },
] as const;
/** offset from the blade in widths, start and end along it, opacity */
const FIL = [[1.25, 0.16, 0.82, 0.85], [1.85, 0.34, 0.95, 0.5], [2.5, 0.5, 0.88, 0.28], [-1.2, 0.3, 0.9, 0.6], [-1.75, 0.08, 0.6, 0.3]] as const;
const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const ease = (x: number) => 1 - (1 - x) ** 3;

/**
 * Full-screen overlay that shows the player's own stroke as a blade of light.
 * It only runs a frame loop while something is visible; idle, the canvas is display:none and costs nothing.
 */
export class RuneCanvas {
  readonly el = document.createElement('canvas');
  private c: CanvasRenderingContext2D;
  private strokes: Stroke[] = [];
  private sparks: Spark[] = [];
  private pool: Spark[] = [];
  private raf = 0; private last = 0; private dpr = 1; private w = 0; private h = 0;
  private sprites: HTMLCanvasElement[]; private shades: HTMLCanvasElement[];

  constructor(parent: HTMLElement) {
    this.el.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;display:none;z-index:5';
    this.el.setAttribute('aria-hidden', 'true');
    this.c = this.el.getContext('2d')!;
    parent.append(this.el);
    const dot = (rgb: string, a: number, b: number) => {
      const s = document.createElement('canvas'); s.width = s.height = 96;
      const g = s.getContext('2d')!, r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
      r.addColorStop(0, `rgba(${rgb},${a})`); r.addColorStop(0.3, `rgba(${rgb},${b})`); r.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = r; g.fillRect(0, 0, 96, 96); return s;
    };
    this.sprites = TINT.map((t) => dot(t.halo, 0.55, 0.2));
    this.shades = TINT.map((t) => dot(t.under, 0.3, 0.16));
  }

  begin(x: number, y: number): void {
    this.wake();
    this.strokes.push({ raw: [{ x, y }], from: [], to: [], phase: 'draw', age: 0, width: 5, shape: 'basic', tint: 0, burst: false, lead: true, seed: Math.random() * 99 });
  }
  point(x: number, y: number): void {
    const s = this.strokes.at(-1); if (!s || s.phase !== 'draw') return;
    const p = s.raw[s.raw.length - 1], d = Math.hypot(x - p.x, y - p.y);
    if (d < 1.5) return;
    s.raw.push({ x, y });
    if (Math.random() < Math.min(0.9, d / 12)) this.spark(x, y, (x - p.x) * 4, (y - p.y) * 4, 0, 0.7);
  }
  /** Stroke finished; it stays lit until resolve() says what it was. */
  end(): void { const s = this.strokes.at(-1); if (s?.phase === 'draw') { s.phase = 'held'; s.age = 0; } }
  /** Settle the oldest unresolved strokes: 2 for a cross, otherwise 1. */
  resolve(shape: ShapeId): void {
    const open = this.strokes.filter((s) => s.phase === 'held').slice(0, shape === 'cross' ? 2 : 1);
    if (!open.length) return;
    const drawn = open.map((s) => s.raw);
    const ok = shape !== 'basic' && open.every((s) => s.raw.length > 1);
    const ideal = ok ? idealShape(shape, drawn, N) : [];
    open.forEach((s, i) => {
      s.shape = shape; s.age = 0; s.phase = ok ? 'snap' : 'fade'; s.lead = i === 0;
      if (shape === 'cross') s.tint = i as 0 | 1;
      s.width = this.widthOf(s.raw);
      s.from = resample(s.raw, N); if (ok) s.to = ideal[i];
    });
  }
  /** Drop whatever is being drawn (focus lost, pointer cancelled). */
  cancel(): void { for (const s of this.strokes) if (s.phase === 'draw' || s.phase === 'held') { s.from = resample(s.raw, N); s.phase = 'fade'; s.age = 0; } }
  /** Show a finished rune with no drawing, for the keyboard skills. */
  stamp(shape: ShapeId, angle: number): void {
    this.wake();
    const r = Math.min(innerWidth, innerHeight) * 0.17, cx = innerWidth / 2, cy = innerHeight * 0.46;
    const line = (a: number): Pt[] => [{ x: cx - Math.cos(a) * r, y: cy - Math.sin(a) * r }, { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }];
    const src: Pt[][] = shape === 'circle' ? [Array.from({ length: 24 }, (_, i) => ({ x: cx + Math.cos(i / 23 * 6.283 - 1.57) * r * 0.8, y: cy + Math.sin(i / 23 * 6.283 - 1.57) * r * 0.8 }))]
      : shape === 'zed' ? [[{ x: cx - r, y: cy - r * 0.7 }, { x: cx + r, y: cy - r * 0.7 }, { x: cx - r, y: cy + r * 0.7 }, { x: cx + r, y: cy + r * 0.7 }]]
      : shape === 'cross' ? [line(Math.PI / 4), line(Math.PI * 3 / 4)] : [line(angle)];
    for (const p of src) { this.begin(p[0].x, p[0].y); const s = this.strokes.at(-1)!; s.raw = resample(p, N); this.end(); }
    this.resolve(shape);
  }
  dispose(): void { cancelAnimationFrame(this.raf); this.el.remove(); this.strokes = []; this.sparks = []; }

  private widthOf(p: Pt[]): number {
    let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
    return Math.min(15, Math.max(5.5, l * 0.032));
  }
  private wake(): void {
    if (this.raf) return;
    this.dpr = Math.min(2, devicePixelRatio || 1); this.w = innerWidth; this.h = innerHeight;
    this.el.width = this.w * this.dpr; this.el.height = this.h * this.dpr; this.el.style.display = 'block';
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)); this.last = now;
    const c = this.c;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h);
    for (const s of this.strokes) { s.age += dt; this.drawStroke(s); }
    this.strokes = this.strokes.filter((s) => !(s.phase === 'fade' && s.age > FADE) && !(s.phase === 'snap' && s.age > SNAP + HOLD + DISSOLVE));
    this.drawSparks(dt);
    if (this.strokes.length || this.sparks.length) this.raf = requestAnimationFrame(this.frame);
    else { this.raf = 0; this.el.style.display = 'none'; this.el.width = this.el.height = 1; }
  };

  private spark(x: number, y: number, vx: number, vy: number, tint: 0 | 1, power = 1): void {
    if (this.sparks.length >= MAX_SPARKS) return;
    const s = this.pool.pop() ?? ({} as Spark), a = Math.random() * 6.283, v = (30 + Math.random() * 150) * power;
    s.x = x; s.y = y; s.vx = vx + Math.cos(a) * v; s.vy = vy + Math.sin(a) * v;
    s.max = s.life = 0.22 + Math.random() * 0.42; s.size = 0.9 + Math.random() ** 3 * 3.4; s.tint = tint;
    this.sparks.push(s);
  }
  private drawSparks(dt: number): void {
    const c = this.c; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    let k = 0;
    for (const s of this.sparks) {
      s.life -= dt; if (s.life <= 0) { this.pool.push(s); continue; }
      s.vx *= 1 - 3.2 * dt; s.vy = s.vy * (1 - 3.2 * dt) + 90 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const a = s.life / s.max, r = s.size * 7;
      c.globalAlpha = a * 0.7; c.drawImage(this.sprites[s.tint], s.x - r, s.y - r, r * 2, r * 2);
      c.globalAlpha = a; c.strokeStyle = a > 0.45 ? '#f4feff' : TINT[s.tint].body; c.lineWidth = s.size * (0.4 + a * 0.6);
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * 0.06, s.y - s.vy * 0.06); c.stroke();
      this.sparks[k++] = s;
    }
    this.sparks.length = k; c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  private drawStroke(s: Stroke): void {
    const c = this.c;
    if (s.phase === 'draw' || s.phase === 'held') {
      if (s.raw.length < 2) { this.halo(s.raw, 5, 0.8, s.tint, 1); return; }
      s.width += (this.widthOf(s.raw) - s.width) * 0.25;
      const p = this.soften(s.raw);
      this.blade(p, s.width * (s.phase === 'held' ? 1 + 0.12 * Math.sin(s.age * 26) : 1), 1, s.tint, s.phase === 'draw' ? 'head' : 'both');
      if (s.phase === 'draw') { const e = p[p.length - 1], r = s.width * 3.4; c.globalCompositeOperation = 'lighter'; c.drawImage(this.sprites[s.tint], e.x - r, e.y - r, r * 2, r * 2); c.globalCompositeOperation = 'source-over'; }
      return;
    }
    if (s.phase === 'fade') { const k = 1 - Math.min(1, s.age / FADE); this.blade(s.from, s.width * k, k * 0.8, s.tint, 'both'); return; }

    const k = ease(Math.min(1, s.age / SNAP));
    const p = s.from.map((a, i) => ({ x: a.x + (s.to[i].x - a.x) * k, y: a.y + (s.to[i].y - a.y) * k }));
    const after = s.age - SNAP, gone = Math.min(1, Math.max(0, (after - HOLD) / DISSOLVE));
    if (k >= 1 && !s.burst) {
      s.burst = true;
      for (let i = 0; i < N; i++) { const q = p[i], r = p[Math.max(0, i - 1)]; this.spark(q.x, q.y, (q.x - r.x) * 6, (q.y - r.y) * 6, s.tint, 1.1); }
    }
    const flash = after < 0 ? 0 : Math.max(0, 1 - after / 0.16);
    if (after >= 0) { this.echo(p, s, after); this.ornaments(p, s, after, gone); }
    this.blade(p, s.width * (1 + flash * 0.9) * (1 - gone * 0.55), 1 - gone * gone * 0.6, s.tint, s.shape === 'circle' ? 'none' : 'both', gone, s.seed);
    if (flash > 0 && s.lead) {
      const box = bounds(p), r = Math.max(box.w, box.h) * 0.85;
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = flash * 0.55;
      c.drawImage(this.sprites[s.tint], box.x - r, box.y - r, r * 2, r * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    if (gone > 0 && gone < 0.85) for (let n = 0; n < 2; n++) { const q = p[Math.floor(Math.random() * N)]; this.spark(q.x, q.y, 0, -20, s.tint, 0.5); }
  }

  /** Thin copy of the rune that swells outward as it is accepted. */
  private echo(p: Pt[], s: Stroke, after: number): void {
    const k = Math.min(1, after / 0.38); if (k >= 1) return;
    const c = this.c, b = bounds(p), g = 1 + ease(k) * 0.24;
    c.globalAlpha = (1 - k) * 0.75; c.strokeStyle = TINT[s.tint].body; c.lineWidth = 1.6; c.lineJoin = 'round';
    c.beginPath(); p.forEach((q, i) => { const x = b.x + (q.x - b.x) * g, y = b.y + (q.y - b.y) * g; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.globalAlpha = 1;
  }
  /** Small diamonds at the ends and corners, echoing the frame corners of the HUD panels. */
  private ornaments(p: Pt[], s: Stroke, after: number, gone: number): void {
    const c = this.c, at = s.shape === 'zed' ? cornersOf(p) : s.shape === 'circle' ? [0, N >> 2, N >> 1, (N * 3) >> 2] : [0, N - 1];
    const k = ease(Math.min(1, after / 0.12)), r = s.width * 0.95 * k * (1 - gone);
    if (r <= 0.2) return;
    c.lineWidth = 1.6; c.strokeStyle = '#eafdff'; c.fillStyle = TINT[s.tint].body;
    for (const i of at) {
      const q = p[i];
      c.globalAlpha = 0.95 * (1 - gone);
      c.beginPath(); c.moveTo(q.x, q.y - r * 1.35); c.lineTo(q.x + r, q.y); c.lineTo(q.x, q.y + r * 1.35); c.lineTo(q.x - r, q.y); c.closePath(); c.fill(); c.stroke();
    }
    c.globalAlpha = 1;
  }

  private soften(p: Pt[]): Pt[] {
    const q = p.length > 200 ? resample(p, 160) : p, o: Pt[] = [q[0]];
    for (let i = 1; i < q.length - 1; i++) o.push({ x: (q[i - 1].x + q[i].x * 2 + q[i + 1].x) / 4, y: (q[i - 1].y + q[i].y * 2 + q[i + 1].y) / 4 });
    o.push(q[q.length - 1]); return resample(o, Math.max(N, Math.min(160, q.length)));
  }
  private halo(p: Pt[], width: number, alpha: number, tint: 0 | 1, step: number, taper?: (u: number) => number): void {
    const c = this.c; c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < p.length; i += step) {
      const r = width * 4.6 * (taper ? 0.35 + 0.65 * taper(i / (p.length - 1)) : 1);
      c.globalAlpha = alpha; c.drawImage(this.sprites[tint], p[i].x - r, p[i].y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  /** Fine parallel lines of light that ride beside the blade, each covering its own stretch of the stroke. */
  private filaments(p: Pt[], nx: Float32Array, ny: Float32Array, width: number, alpha: number, tint: 0 | 1, w: (u: number) => number): void {
    const c = this.c, n = p.length; c.strokeStyle = TINT[tint].body; c.lineCap = 'round';
    for (let k = 0; k < FIL.length; k++) {
      const [off, a, b, op] = FIL[k], i0 = Math.floor(a * (n - 1)), i1 = Math.floor(b * (n - 1));
      c.globalAlpha = alpha * op; c.lineWidth = Math.max(0.8, width * 0.1); c.beginPath();
      for (let i = i0; i <= i1; i++) {
        const u = (i - i0) / Math.max(1, i1 - i0), h = width * off * (0.35 + 0.65 * w(i / (n - 1))) * (0.72 + 0.28 * Math.sin(Math.PI * u));
        const x = p[i].x + nx[i] * h, y = p[i].y + ny[i] * h; i > i0 ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  /** Tapered ribbon in passes: dark glow (keeps it readable on a bright sky), halo, colour, white core. */
  private blade(p: Pt[], width: number, alpha: number, tint: 0 | 1, taper: 'head' | 'both' | 'none', gone = 0, seed = 0): void {
    if (p.length < 2 || width < 0.2) return;
    const c = this.c, n = p.length;
    const w = taper === 'none' ? () => 0.72 : taper === 'head'
      ? (u: number) => Math.pow(u, 0.75) * (u > 0.94 ? 1 - (u - 0.94) / 0.06 * 0.55 : 1)
      : (u: number) => Math.pow(Math.sin(Math.PI * Math.pow(u, 1.25)), 0.72);
    const nx = new Float32Array(n), ny = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      nx[i] = -(b.y - a.y) / l; ny[i] = (b.x - a.x) / l;
    }
    // dissolving: the ribbon burns through at smooth random places, leaving tapering slivers
    const live = (i: number) => {
      const k = i / 3.3, f = k - Math.floor(k), e = f * f * (3 - 2 * f), v = hash(Math.floor(k) + seed) * (1 - e) + hash(Math.floor(k) + 1 + seed) * e;
      return Math.max(0, 1 - Math.max(0, gone * 1.35 - v * 0.8) / 0.45);
    };
    const ribbon = (scale: number) => {
      c.beginPath();
      if (gone <= 0) {
        for (let i = 0; i < n; i++) { const h = width * scale * w(i / (n - 1)) / 2; i ? c.lineTo(p[i].x + nx[i] * h, p[i].y + ny[i] * h) : c.moveTo(p[i].x + nx[i] * h, p[i].y + ny[i] * h); }
        for (let i = n - 1; i >= 0; i--) { const h = width * scale * w(i / (n - 1)) / 2; c.lineTo(p[i].x - nx[i] * h, p[i].y - ny[i] * h); }
      } else for (let i = 0; i < n - 1; i++) {
        const h0 = width * scale * w(i / (n - 1)) / 2 * live(i), h1 = width * scale * w((i + 1) / (n - 1)) / 2 * live(i + 1);
        if (h0 + h1 < 0.15) continue;
        const a = p[i], b = p[i + 1];
        c.moveTo(a.x + nx[i] * h0, a.y + ny[i] * h0); c.lineTo(b.x + nx[i + 1] * h1, b.y + ny[i + 1] * h1); c.lineTo(b.x - nx[i + 1] * h1, b.y - ny[i + 1] * h1); c.lineTo(a.x - nx[i] * h0, a.y - ny[i] * h0);
      }
      c.closePath(); c.fill();
    };
    const step = Math.max(1, Math.round(n / 48));
    for (let i = 0; i < n; i += step) { const h = width * 1.9 * (0.62 + 0.38 * w(i / (n - 1))); c.globalAlpha = alpha * (1 - gone); c.drawImage(this.shades[tint], p[i].x - h, p[i].y - h, h * 2, h * 2); }
    this.halo(p, width, alpha * 0.34 * (1 - gone), tint, step, w);
    this.filaments(p, nx, ny, width, alpha * (1 - gone), tint, w);
    c.globalAlpha = alpha * 0.5; c.fillStyle = TINT[tint].body; ribbon(1.55);
    c.globalAlpha = alpha; ribbon(1);
    c.fillStyle = '#f6feff'; ribbon(0.56);
    c.globalAlpha = 1;
  }
}
function bounds(p: Pt[]) {
  let a = Infinity, b = Infinity, d = -Infinity, e = -Infinity;
  for (const q of p) { a = Math.min(a, q.x); b = Math.min(b, q.y); d = Math.max(d, q.x); e = Math.max(e, q.y); }
  return { x: (a + d) / 2, y: (b + e) / 2, w: d - a, h: e - b };
}
function cornersOf(p: Pt[]): number[] {
  const sorted = p.map((_, i) => i), dir = Math.sign(p[3].x - p[0].x) || 1;
  const pick = (half: number[]) => half.reduce((m, i) => ((p[i].x - p[m].x) * dir > 0 ? i : m), half[0]);
  const first = pick(sorted.slice(0, p.length >> 1));
  const rest = sorted.slice(p.length >> 1), second = rest.reduce((m, i) => ((p[i].x - p[m].x) * dir < 0 ? i : m), rest[0]);
  return [0, first, second, p.length - 1];
}
