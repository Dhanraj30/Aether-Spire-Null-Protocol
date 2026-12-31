import { Vector3 } from '@babylonjs/core';

/**
 * Nothing with weight changes its speed from one frame to the next. When a pose, a place or a direction is told to jump, the difference
 * is kept as an offset that carries on with its old speed and dies away like a critically damped spring: exact for any frame length.
 */
export class Settle {
  x = 0; v = 0;
  /** rate: how fast the offset dies; it is down to 4 % after 5 / rate seconds. */
  step(rate: number, dt: number): number { const a = (this.v + rate * this.x) * dt, e = Math.exp(-rate * dt); this.v = (this.v - rate * a) * e; this.x = (this.x + a) * e; return this.x; }
  clear(): void { this.x = this.v = 0; }
}
/** The same for many numbers at once: x and v are parallel lists. */
export function settleAll(x: Float32Array, v: Float32Array, rate: number, dt: number): void {
  const e = Math.exp(-rate * dt); for (let i = 0; i < x.length; i++) { const a = (v[i] + rate * x[i]) * dt; v[i] = (v[i] - rate * a) * e; x[i] = (x[i] + a) * e; }
}

const A = new Vector3(), C = new Vector3();
/** Turn that takes direction a to direction b, as axis times angle. `via` says which way round when they are opposed. */
export function turnBetween(a: Vector3, b: Vector3, via: Vector3, out: Vector3): Vector3 {
  const d = Math.min(1, Math.max(-1, Vector3.Dot(a, b)));
  Vector3.CrossToRef(a, b, out);
  if (d < -0.8) { // nearly opposite: go round by `via` instead of straight through the body
    Vector3.CrossToRef(a, via, A); const k = (-0.8 - d) / 0.2; const l = out.length(), m = A.length(); if (l > 1e-5) out.scaleInPlace((1 - k) / l); if (m > 1e-5) out.addInPlace(A.scaleInPlace(k / m));
  }
  const n = out.length(); return n < 1e-6 ? out.setAll(0) : out.scaleInPlace(Math.acos(d) / n);
}
/** Turns v by axis times angle r, in place. */
export function turnBy(v: Vector3, r: Vector3): Vector3 {
  const t = r.length(); if (t < 1e-6) return v; const s = Math.sin(t) / t, c = Math.cos(t), k = ((1 - c) * Vector3.Dot(r, v)) / (t * t);
  Vector3.CrossToRef(r, v, C); return v.set(v.x * c + C.x * s + r.x * k, v.y * c + C.y * s + r.y * k, v.z * c + C.z * s + r.z * k);
}
/** A direction (blade or thumb) that has to catch up with where the pose wants it. */
export class Swing {
  private r = new Vector3(); private v = new Vector3(); private was = new Vector3(0, 0, 1); private spin = new Vector3(); private last = new Vector3(0, 0, 1); private a = new Vector3(); private b = new Vector3(); private wait = 0;
  constructor(private via: Vector3) {}
  /** p[i..i+2] is where the pose wants it; it is replaced by where it is. cut: a new move began. */
  step(p: Float32Array, i: number, cut: boolean, reset: boolean, rate: number, dt: number): void {
    const t = this.a.set(p[i], p[i + 1], p[i + 2]).normalize();
    if (reset) { this.r.setAll(0); this.v.setAll(0); this.spin.setAll(0); this.wait = 0; }
    else if (cut) { turnBy(this.b.copyFrom(this.was), this.a0.copyFrom(this.spin).scaleInPlace(dt)); turnBetween(t, this.b, this.via, this.r); this.wait = 1; }
    else {
      if (this.wait && dt > 0) { this.wait = 0; turnBetween(this.last, t, this.via, this.v); this.v.scaleInPlace(-1 / dt).addInPlace(this.spin); const l = this.v.length(); if (l > 14) this.v.scaleInPlace(14 / l); }
      const e = Math.exp(-rate * dt), { r, v } = this; this.a0.copyFrom(r).scaleInPlace(rate).addInPlace(v).scaleInPlace(dt);
      r.addInPlace(this.a0).scaleInPlace(e); v.subtractInPlace(this.a0.scaleInPlace(rate)).scaleInPlace(e);
    }
    this.last.copyFrom(t); turnBy(t, this.r);
    if (dt > 0) { turnBetween(this.was, t, this.via, this.spin); this.spin.scaleInPlace(reset ? 0 : 1 / dt); const l = this.spin.length(); if (l > 30) this.spin.scaleInPlace(30 / l); }
    this.was.copyFrom(t); p[i] = t.x; p[i + 1] = t.y; p[i + 2] = t.z;
  }
  private a0 = new Vector3();
}
