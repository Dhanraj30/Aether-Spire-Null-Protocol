import { fbm, hex, lerp, mix3, noise, rng, smooth, type Geo, type P, type RGB } from './floor22geo';
import { barrel, lantern } from './floor22props';
import { LODGE, LODGE_PATH, lodgeLocal, lodgeWorld, lineD, tarnD, trailD, wildD, type Land } from './floor22-land';
import { raised, type VKit } from './floor22-village';
import type { Spot } from './floor22-plants';

/** Tarnlight Lodge: a round-log house on the tarn, in a clearing that keeps the last of the evening sun. */
const LOGS = hex('#b98a58'), TRIM = '#6f422a', DARK = '#4a2f22', PLANK = '#c08a52', ROOF = hex('#a8624a'), GLOW: RGB = [1, 0.7, 0.3], SUN: RGB = [1, 0.66, 0.26];
const FLOOR = 0.76, LR = 0.165;

/** A block of the house in its own frame: gables at +z and -z, eaves at +x and -x. */
interface Block { cx: number; cz: number; turn: number; w: number; d: number; h: number; pitch: number; ov: [number, number]; og: [number, number]; gables: number[] }
const MAIN: Block = { cx: 1.4, cz: 0, turn: 0, w: 4.6, d: 5.2, h: 3.65, pitch: 1.25, ov: [0.7, 0.7], og: [0.6, 0.85], gables: [-1, 1] };
/** Turned a quarter: its +z is the lodge's +x, its -x is the front. */
const WING: Block = { cx: -2.45, cz: -0.4, turn: Math.PI / 2, w: 4.0, d: 3.5, h: 3.1, pitch: 1.05, ov: [0.12, 0.65], og: [0.6, 0], gables: [-1] };
const DECK = { x0: -4.35, x1: 3.75, z: 4.25, step: -1.75 };

export function lodge(k: VKit, land: Land) {
  const r = rng(909), { x, z, yaw, y } = LODGE, W = k.wood, S = k.stone, G = k.glass, R = k.roof, C = k.cloth;
  const at = (g: Geo, b?: Block) => { if (!b) return g.at(x, 0, z, yaw); const [wx, wz] = lodgeWorld(b.cx, b.cz); return g.at(wx, 0, wz, yaw + b.turn); };
  const solid = (lx: number, lz: number, q: number) => { const [a, b] = lodgeWorld(lx, lz); k.colliders.push({ x: a, z: b, r: q }); };
  const deck = (x0: number, x1: number, z0: number, z1: number, h: number) => { land.decks.push({ x, z, sin: Math.sin(yaw), cos: Math.cos(yaw), x0, x1, z0, z1, y: y + h }); };
  const tone = (c: RGB, v: number): RGB => [c[0] * v, c[1] * v, c[2] * v];
  raised(k, y, () => {
    for (const b of [MAIN, WING]) walls(b);
    for (const b of [MAIN, WING]) roof(b);
    front(); veranda(); dormer(); shed(); chimney();
  });

  function walls(b: Block) {
    const hw = b.w / 2, hd = b.d / 2, n = Math.round((b.h - FLOOR + 0.2) / (LR * 1.82)), dy = (b.h - FLOOR + 0.2) / n;
    at(W, b).tint('#33221a').box(0, 0.2, 0, b.w - 0.12, b.h - 0.2, b.d - 0.12);
    for (let q = 0; q < n; q++) { const Y = FLOOR - 0.2 + LR + q * dy;
      for (const s of [-1, 1]) { const e = () => 0.3 + r() * 0.12; W.tint(tone(LOGS, 0.82 + r() * 0.28)).beam([-hw - e(), Y, s * hd], [hw + e(), Y, s * hd], LR * (0.94 + r() * 0.1), 8); W.tint(tone(LOGS, 0.82 + r() * 0.28)).beam([s * hw, Y + dy / 2, -hd - e()], [s * hw, Y + dy / 2, hd + e()], LR * (0.94 + r() * 0.1), 8); } }
    // The logs go on up into the gables, each a little shorter.
    const rise = hw * b.pitch; for (const s of b.gables) for (let Y = b.h + LR * 0.5; Y < b.h + rise - 0.16; Y += LR * 1.82) { const q = hw * (1 - (Y - b.h) / rise) - 0.04; W.tint(tone(LOGS, 0.82 + r() * 0.28)).beam([-q, Y, s * hd], [q, Y, s * hd], LR, 7); }
    for (const s of b.gables) W.tint('#33221a').flat([[-hw, b.h - 0.1, s * (hd - 0.05)], [hw, b.h - 0.1, s * (hd - 0.05)], [0, b.h + rise, s * (hd - 0.05)]], [0, 0, s]);
    // Fieldstone footing below the lowest log.
    at(S, b); for (const s of [-1, 1]) { for (let q = 0; q <= Math.ceil(b.w / 0.55); q++) stone(-hw + q * b.w / Math.ceil(b.w / 0.55), s * hd); for (let q = 1; q < Math.ceil(b.d / 0.55); q++) stone(s * hw, -hd + q * b.d / Math.ceil(b.d / 0.55)); }
    const nx = Math.ceil(b.w / 1.3), nz = Math.ceil(b.d / 1.3), c = Math.cos(b.turn), sn = Math.sin(b.turn); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (!i || !j || i === nx || j === nz) { const a = lerp(-hw + 0.75, hw - 0.75, i / nx), e = lerp(-hd + 0.75, hd - 0.75, j / nz); solid(b.cx + a * c + e * sn, b.cz - a * sn + e * c, 0.92); }
  }
  function stone(a: number, b: number) { S.tint(mix3(hex('#8f8b82'), hex('#b8a88e'), r())).rock(a, 0.24, b, 0.36, { sy: 1.05, sx: 1.1, seed: r() * 90, detail: 0, moss: hex('#8a9450') }); }

  function roof(b: Block) {
    const hw = b.w / 2, hd = b.d / 2, rise = hw * b.pitch, top = b.h + rise + 0.24, z0 = -hd - b.og[0], z1 = hd + b.og[1], sag = (v: number) => -Math.sin(v * Math.PI) * 0.09, yy = (d: number) => top - d * b.pitch + Math.pow(Math.max(0, d - hw * 0.6), 2) * 0.16;
    R.uv = 0.42; for (const s of [-1, 1]) { const run = hw + b.ov[s < 0 ? 0 : 1], sl = Math.hypot(run, run * b.pitch);
      at(R, b).sheet(8, 10, (u, v) => [s * u * run, yy(u * run) + sag(v), lerp(z0, z1, v)], [s * 0.8, 1, 0], { uv: (u, v) => [v * (z1 - z0) * 0.42, (1 - u) * sl * 0.42], col: (p) => { const m = noise(p[0] * 0.9 + 3, p[2] * 0.9 + b.cx), v = 0.84 + noise(p[0] * 2.6, p[2] * 2.6) * 0.34; return tone(m > 0.64 ? mix3(ROOF, hex('#98964c'), 0.55) : ROOF, v); } });
      at(W, b).tint('#5a3b29').sheet(4, 1, (u, v) => [s * u * run, yy(u * run) - 0.16 + sag(v), lerp(z0 + 0.03, z1 - 0.03, v)], [-s * 0.3, -1, 0]);
      W.tint(TRIM).beam([s * run, yy(run) - 0.08, z0], [s * run, yy(run) - 0.08, z1], 0.075, 6); if (b.ov[s < 0 ? 0 : 1] > 0.3) for (let q = 0; q <= Math.round(b.d / 0.75); q++) { const e = lerp(-hd + 0.1, hd - 0.1, q / Math.round(b.d / 0.75)); W.tint(PLANK, 0.7).beam([s * (hw - 0.1), yy(hw) - 0.26, e], [s * (run + 0.06), yy(run) - 0.22, e], 0.06, 5); }
      for (const g of b.gables) { const e = g < 0 ? z0 : z1; for (let q = 0; q < 6; q++) { const a = q / 6 * run, c = (q + 1) / 6 * run; W.tint(TRIM, 1.1).flat([[s * a, yy(a) + 0.06, e + g * 0.03], [s * c, yy(c) + 0.06, e + g * 0.03], [s * c, yy(c) - 0.24, e + g * 0.03], [s * a, yy(a) - 0.24, e + g * 0.03]], [0, 0, g]).flat([[s * a, yy(a) + 0.06, e + g * 0.03], [s * c, yy(c) + 0.06, e + g * 0.03], [s * c, yy(c) + 0.06, e - g * 0.1], [s * a, yy(a) + 0.06, e - g * 0.1]], [s, 1, 0]); }
        for (const t of [0.42, 0.9]) W.tint(tone(LOGS, 0.8)).beam([s * hw * t, b.h + rise * (1 - t) - 0.12, g * (hd - 0.2)], [s * hw * t, b.h + rise * (1 - t) - 0.12, e - g * 0.05], 0.1, 7); } }
    // Ridge: a split log pegged over the shingles.
    at(W, b).tint(TRIM, 0.95).beam([0, top + 0.05, z0 - 0.12], [0, top + 0.05, z1 + 0.12], 0.12, 7); for (let q = 0; q < 7; q++) { const e = lerp(z0 + 0.3, z1 - 0.3, q / 6); for (const s of [-1, 1]) W.tint(PLANK, 0.75).beam([-s * 0.12, top + 0.3, e], [s * 0.3, top - 0.24, e], 0.035, 4); }
  }

  /** Window in a wall that faces the lodge's front (+z), its side (dir 1: +x, -1: -x) or its back. */
  function win(q: number, Y: number, wall: number, w: number, h: number, dir: 0 | 1 | -1 | 2, flowers: boolean, bars = 2) {
    const turn = dir === 0 ? 0 : dir === 2 ? Math.PI : dir * Math.PI / 2, [wx, wz] = dir === 0 || dir === 2 ? lodgeWorld(q, wall) : lodgeWorld(wall, q), fr = (g: Geo) => g.at(wx, 0, wz, yaw + turn);
    fr(G).tint([1.06, 0.72, 0.34]).box(0, Y, LR + 0.01, w, h, 0.05); fr(W).tint(TRIM); for (const s of [-1, 1]) W.box(s * (w / 2 + 0.06), Y - 0.04, LR + 0.02, 0.13, h + 0.08, 0.16); W.box(0, Y + h, LR + 0.03, w + 0.4, 0.15, 0.22).box(0, Y - 0.12, LR + 0.06, w + 0.36, 0.11, 0.28);
    W.tint(PLANK, 1.05); for (let t = 1; t < bars; t++) W.box(-w / 2 + w * t / bars, Y, LR + 0.045, 0.045, h, 0.05); for (let t = 1; t < Math.round(h / 0.42); t++) W.box(0, Y + h * t / Math.round(h / 0.42) - 0.02, LR + 0.045, w, 0.04, 0.05);
    if (!flowers) return; W.tint(DARK, 1.2).box(0, Y - 0.42, LR + 0.17, w + 0.2, 0.27, 0.3); fr(C); for (let t = 0; t < 26; t++) { const a = (r() - 0.5) * (w + 0.12), e = LR + 0.17 + (r() - 0.5) * 0.32, u = Y - 0.17 + r() * 0.14, c = t % 5 < 2 ? '#8d9a3f' : ['#f6b73c', '#ef8a35', '#f4e0a4'][t % 3]; C.tint(c, 0.85 + r() * 0.3).lathe(a, t % 5 < 2 ? u - 0.1 - r() * 0.16 : u, e, [[0.03, 0], [0.085, 0.05], [0.055, 0.11], [0, 0.13]], 5); }
  }
  function front() {
    const F = MAIN.d / 2; // The hall: a tall pair of windows, a round one in the gable.
    win(0.42, FLOOR + 0.55, F, 0.95, 1.65, 0, true, 2); win(2.38, FLOOR + 0.55, F, 0.95, 1.65, 0, true, 2);
    const cy = MAIN.h + 1.15; at(G).tint([1.06, 0.72, 0.34]); const ring = (q: number, e: number): P[] => Array.from({ length: 16 }, (_, t): P => [MAIN.cx + Math.cos(t / 8 * Math.PI) * q, cy + Math.sin(t / 8 * Math.PI) * q, F + e]); G.flat(ring(0.5, LR + 0.03), [0, 0, 1]); at(W).tint(TRIM); const o = ring(0.55, LR + 0.05); W.tube([...o, o[0]], 0.085, 6); for (const [a, b] of [[0, 8], [4, 12], [2, 10], [6, 14]]) W.tint(PLANK).beam(o[a], o[b], 0.028, 4);
    // Beam ends and a brace that carries the deep front eave.
    for (const s of [-1, 1]) W.tint(tone(LOGS, 0.86)).beam([MAIN.cx + s * 2.0, 3.0, F + 0.1], [MAIN.cx + s * 2.0, 4.0, F + 0.8], 0.085, 6);
    win(-1.5, FLOOR + 0.85, MAIN.cx + MAIN.w / 2, 0.9, 1.05, 1, false); win(1.35, 0, 0, 0.01, 0.01, 2, false, 1);
    win(-2.6, FLOOR + 0.85, -(WING.cz - WING.w / 2), 0.9, 1.0, 2, false); win(-3.35, FLOOR + 0.75, WING.cz + WING.w / 2, 0.95, 1.1, 0, true); win(1.0, FLOOR + 0.8, -(WING.cx - WING.d / 2), 0.8, 1.05, -1, true);
    // Door of the wing, under the veranda.
    const D = WING.cz + WING.w / 2 + LR, dx = DECK.step; at(W); for (let q = 0; q < 5; q++) W.tint(mix3(hex('#7c3f28'), hex('#96502f'), r())).box(dx - 0.42 + q * 0.21, FLOOR, D, 0.2, 2.02, 0.09 + (q % 2) * 0.012); W.tint(TRIM); for (const s of [-1, 1]) W.box(dx + s * 0.62, FLOOR - 0.04, D + 0.03, 0.17, 2.16, 0.22); W.box(dx, FLOOR + 2.06, D + 0.04, 1.6, 0.2, 0.26); W.tint('#352a26'); for (const Y of [0.35, 1.55]) W.box(dx - 0.1, FLOOR + Y, D + 0.07, 0.8, 0.07, 0.03); at(G).tint([1.06, 0.74, 0.36]).box(dx, FLOOR + 1.28, D + 0.055, 0.34, 0.4, 0.04).box(dx + 0.36, FLOOR + 0.98, D + 0.09, 0.06, 0.06, 0.06);
    const [lx, lz] = lodgeWorld(dx + 1.0, D + 0.4); lantern(k, lx, FLOOR + 1.62, lz, 0.85);
  }
  function veranda() {
    const { x0, x1, z: z1, step } = DECK, back = WING.cz + WING.w / 2, F = MAIN.d / 2; at(W);
    // Planks run out from the walls; posts and cross-braces show below.
    for (let q = 0, n = Math.round((x1 - x0) / 0.27); q < n; q++) { const a = lerp(x0, x1, (q + 0.5) / n), b = a < MAIN.cx - MAIN.w / 2 ? back : F; W.tint(PLANK, 0.74 + r() * 0.26).box(a, FLOOR - 0.12, (b + z1) / 2, (x1 - x0) / n - 0.022, 0.12, z1 - b); }
    W.tint(DARK, 1.15).box((x0 + x1) / 2, FLOOR - 0.34, z1 - 0.1, x1 - x0, 0.22, 0.13); for (const s of [x0 + 0.06, x1 - 0.06]) W.box(s, FLOOR - 0.34, (F + z1) / 2, 0.12, 0.22, z1 - F); for (let q = 0; q <= 6; q++) { const a = lerp(x0 + 0.15, x1 - 0.15, q / 6); W.tint(tone(LOGS, 0.7)).beam([a, -0.4, z1 - 0.16], [a, FLOOR - 0.14, z1 - 0.16], 0.1, 6); at(S).tint('#9c958a').rock(a, 0.02, z1 - 0.16, 0.2, { detail: 0, seed: q }); at(W); }
    deck(x0, MAIN.cx - MAIN.w / 2, back, z1, FLOOR); deck(MAIN.cx - MAIN.w / 2, x1, F, z1, FLOOR);
    // Steps.
    for (let q = 0; q < 4; q++) { const h = FLOOR * (4 - q) / 5, e = z1 + q * 0.32; W.tint(PLANK, 0.8 + r() * 0.2).box(step, h - 0.09, e + 0.17, 1.75, 0.09, 0.36).tint(DARK, 1.1).box(step, h - 0.24, e + 0.05, 1.6, 0.15, 0.06); deck(step - 0.88, step + 0.88, e, e + 0.33, h); } for (const s of [-1, 1]) { W.tint(DARK, 1.2).beam([step + s * 0.82, FLOOR - 0.2, z1], [step + s * 0.82, -0.02, z1 + 1.35], 0.075, 4); W.tint(tone(LOGS, 0.9)).beam([step + s * 0.95, 0, z1 + 1.25], [step + s * 0.95, 0.98, z1 + 1.25], 0.06, 6).beam([step + s * 0.95, FLOOR + 0.92, z1 - 0.1], [step + s * 0.95, 0.94, z1 + 1.28], 0.05, 6); for (const e of [0.3, 0.75, 1.2]) solid(step + s * 1.05, z1 + e, 0.17); }
    // Railing of peeled poles, crossed between the posts.
    const rail = (a: [number, number], b: [number, number]) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.05)), p = (t: number, Y: number): P => [lerp(a[0], b[0], t), FLOOR + Y, lerp(a[1], b[1], t)]; W.tint(tone(LOGS, 0.98)).beam(p(0, 0.92), p(1, 0.92), 0.062, 7).beam(p(0, 0.16), p(1, 0.16), 0.045, 6); for (let q = 0; q <= n; q++) W.tint(tone(LOGS, 0.86)).beam(p(q / n, -0.1), p(q / n, 1.02), 0.065, 6); for (let q = 0; q < n; q++) W.tint(PLANK, 0.9).beam(p(q / n, 0.18), p((q + 1) / n, 0.88), 0.03, 5).beam(p((q + 1) / n, 0.18), p(q / n, 0.88), 0.03, 5); for (let q = 0, m = Math.ceil(L / 0.42); q <= m; q++) solid(lerp(a[0], b[0], q / m), lerp(a[1], b[1], q / m), 0.17); };
    const e = z1 - 0.1; rail([x0 + 0.08, e], [step - 0.95, e]); rail([step + 0.95, e], [x1 - 0.08, e]); rail([x1 - 0.08, F + 0.15], [x1 - 0.08, e]); rail([x0 + 0.08, back + 0.15], [x0 + 0.08, e]);
    // Low roof over the wing's half, on log posts with braces.
    const a0 = x0 - 0.3, a1 = MAIN.cx - MAIN.w / 2 + 0.05, y0 = 3.72, y1 = 2.98, zE = z1 + 0.4, sl = zE - back; at(R).sheet(6, 5, (u, v) => [lerp(a0, a1, u), lerp(y0, y1, v) - Math.sin(v * 3.14) * 0.05, lerp(back - 0.35, zE, v)], [0, 1, 0.3], { uv: (u, v) => [u * (a1 - a0) * 0.42, (1 - v) * sl * 0.42], col: (p) => tone(noise(p[0] * 0.9, p[2] * 0.9) > 0.62 ? mix3(ROOF, hex('#98964c'), 0.5) : ROOF, 0.88 + noise(p[0] * 2.4, p[2] * 2.4) * 0.3) }); at(W).tint('#5a3b29').flat([[a0, y0 - 0.14, back - 0.35], [a1, y0 - 0.14, back - 0.35], [a1, y1 - 0.12, zE], [a0, y1 - 0.12, zE]], [0, -1, 0]).tint(TRIM).beam([a0, y1 - 0.04, zE], [a1, y1 - 0.04, zE], 0.075, 6).beam([a0, y0 - 0.02, back - 0.3], [a0, y1 - 0.03, zE], 0.075, 6).beam([a1, y0 - 0.02, back - 0.3], [a1, y1 - 0.03, zE], 0.075, 6);
    for (const p of [x0 + 0.14, step - 0.98, step + 0.98]) { W.tint(tone(LOGS, 0.95)).beam([p, FLOOR - 0.1, e], [p, y1 - 0.02, e], 0.105, 8); for (const s of [-1, 1]) if (p + s * 0.5 > x0) W.tint(PLANK, 0.8).beam([p, y1 - 0.62, e], [p + s * 0.5, y1 - 0.12, e], 0.055, 5); solid(p, e, 0.2); } W.tint(tone(LOGS, 0.9)).beam([x0 - 0.2, y1 - 0.06, e], [a1, y1 - 0.06, e], 0.1, 8);
    // A bench and a small table in the sun, wood by the door.
    W.tint(PLANK).box(1.4, FLOOR + 0.42, F + 0.42, 1.35, 0.07, 0.4).box(1.4, FLOOR + 0.62, F + 0.24, 1.35, 0.3, 0.05); for (const s of [-0.55, 0.55]) W.tint(DARK, 1.2).box(1.4 + s, FLOOR, F + 0.42, 0.1, 0.42, 0.36); solid(1.4, F + 0.1, 0.4);
    const [hx, hz] = lodgeWorld(-1.75, z1 + 2.2); k.pools.push({ x: hx, y: 0.06, z: hz, s: 4.2, c: GLOW, a: 0.2 }); const [px, pz] = lodgeWorld(-2.6, 3.1); k.halos.push({ x: px, y: FLOOR + 1.3, z: pz, s: 3.6, c: GLOW, a: 0.05 }); k.lamps.push({ x: px, y: FLOOR + 1.5, z: pz, r: 5, k: 0.2, ch: 1 });
  }
  function dormer() { // One wide sloping dormer over the veranda.
    const zf = 1.05, y0 = 3.9, h = 0.92, w = 1.9, cx = -2.55; at(W); for (let q = 0; q < 4; q++) W.tint(tone(LOGS, 0.86 + r() * 0.24)).beam([cx - w / 2 - 0.12, y0 + q * 0.27, zf], [cx + w / 2 + 0.12, y0 + q * 0.27, zf], 0.14, 7); W.tint(tone(LOGS, 0.75)).box(cx, y0 - 0.35, zf - 0.75, w, h + 0.35, 1.4); for (const s of [-0.48, 0.48]) win(cx + s, y0 + 0.14, zf, 0.62, 0.6, 0, false, 2);
    at(R); const a = [cx - w / 2 - 0.32, cx + w / 2 + 0.32]; R.sheet(4, 4, (u, v) => [lerp(a[0], a[1], u), lerp(5.36, y0 + h + 0.1, v), lerp(-0.45, zf + 0.42, v)], [0, 1, 0.3], { uv: (u, v) => [u * 1.05, (1 - v) * 0.85], col: (p) => tone(ROOF, 0.9 + noise(p[0] * 2.4, p[2] * 2.4) * 0.3) }); at(W).tint(TRIM).beam([a[0], y0 + h + 0.06, zf + 0.42], [a[1], y0 + h + 0.06, zf + 0.42], 0.07, 6); for (const s of a) W.beam([s, 5.32, -0.45], [s, y0 + h + 0.06, zf + 0.42], 0.065, 6);
  }
  function shed() { // Third roof: a lean-to full of split wood on the weather side.
    const x0 = MAIN.cx + MAIN.w / 2 + 0.15, x1 = x0 + 1.15, a = -2.1, b = 1.7; at(W); for (const e of [a + 0.1, (a + b) / 2, b - 0.1]) W.tint(tone(LOGS, 0.82)).beam([x1 - 0.1, -0.2, e], [x1 - 0.1, 1.95, e], 0.09, 7); at(R).sheet(3, 6, (u, v) => [lerp(x0 - 0.05, x1 + 0.3, u), lerp(2.72, 1.95, u), lerp(a - 0.3, b + 0.3, v)], [0.4, 1, 0], { uv: (u, v) => [v * 1.8, (1 - u) * 0.7], col: (p) => tone(mix3(ROOF, hex('#98964c'), noise(p[0], p[2] * 1.2) * 0.6), 0.95) }); at(W).tint('#5a3b29').flat([[x0, 2.6, a - 0.3], [x0, 2.6, b + 0.3], [x1 + 0.3, 1.83, b + 0.3], [x1 + 0.3, 1.83, a - 0.3]], [0, -1, 0]).tint(TRIM).beam([x1 + 0.3, 1.91, a - 0.3], [x1 + 0.3, 1.91, b + 0.3], 0.065, 6);
    for (let q = 0; q < 7; q++) for (let e = 0; e < 13; e++) { const w = 0.1 + r() * 0.035; W.tint(mix3(hex('#d0a062'), hex('#8f5f3a'), r() * 0.8)).beam([x0 + 0.1, 0.16 + q * 0.225, a + 0.2 + e * 0.28 + (q % 2) * 0.1], [x1 - 0.22 + r() * 0.07, 0.16 + q * 0.225, a + 0.2 + e * 0.28 + (q % 2) * 0.1], w, 5); } for (const e of [-1.7, -0.8, 0.1, 1.0, 1.4]) solid(x0 + 0.55, e, 0.68);
    const [bx, bz] = lodgeWorld(x0 + 0.45, 2.35); barrel(k, bx, bz, 0.95);
  }
  function chimney() { // Fieldstone, against the wing's gable, wider at the hearth.
    const cx = WING.cx - WING.d / 2 - 0.5, cz = WING.cz - 0.75, top = 6.55; at(S); let Y = -0.2, q = 0; while (Y < top) { const s = Y < 2.3 ? 1.5 - Math.max(0, Y) * 0.12 : Math.max(0.86, 1.22 - (Y - 2.3) * 0.5), h = 0.3 + r() * 0.12; for (let e = 0; e < 2; e++) { const f = q % 2 ? 0.42 : 0.58; S.tint(mix3(hex('#958c80'), hex('#c7ae8c'), r())).box(cx + (r() - 0.5) * 0.04, Y, cz - s / 2 + s * (e ? f + (1 - f) / 2 : f / 2), Math.min(s, 1.1), h + 0.01, s * (e ? 1 - f : f) - 0.012, { jitter: 0.035 }); } Y += h; q++; } S.tint('#857c74').box(cx, Y, cz, 1.12, 0.16, 1.12); for (const s of [-1, 1]) S.tint('#a5937c').box(cx, Y + 0.14, cz + s * 0.32, 0.8, 0.32, 0.16); S.box(cx, Y + 0.44, cz, 1.0, 0.1, 1.0); solid(cx, cz, 0.8); const [sx, sz] = lodgeWorld(cx, cz); k.smoke.push({ x: sx, y: y + Y + 0.7, z: sz, k: 1.15 });
  }
}

/** Evening gold on whatever stands in the clearing: 1 in the middle, 0 at its rim. */
export const goldAt = (x: number, z: number) => smooth(13, 5, Math.hypot(x - LODGE.glade.x, z - LODGE.glade.z));
export const gild = (c: RGB, g: number): RGB => [c[0] * lerp(1, 1.24, g), c[1] * lerp(1, 0.98, g), c[2] * lerp(1, 0.62, g)];

export interface GladeLists { grass: Spot[]; shrub: Spot[]; bloom: Spot[]; fern: Spot[]; tree: Spot[][] }
/** Tall golden grass, shrubs, stepping stones, dark spruces and the light that falls on them. */
export function glade(k: VKit, land: Land, l: GladeLists, beam: (x: number, z: number, w: number, k: number) => void): { x: number; y: number; z: number; w: number; h: number; a: number }[] {
  const r = rng(515), g = LODGE.glade, gy = (x: number, z: number) => land.ground(x, z), clear = (x: number, z: number, pad: number) => { const q = lodgeLocal(x, z); return q.x > -5.2 - pad && q.x < 5.1 + pad && q.z > -3 - pad && q.z < 4.3 + pad || Math.abs(q.x - DECK.step) < 1 + pad && q.z > 0 && q.z < 6.2 + pad; };
  for (let q = 0; q < 9000 && l.grass.length < 1e6; q++) { if (q > 2600) break; const a = r() * 6.283, d = Math.sqrt(r()) * 10.5, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d; if (wildD(x, z) > 4 || clear(x, z, 0.12) || tarnD(x, z) < 5.6 || trailD(x, z) < 1.35 || lineD(LODGE_PATH, x, z) < 0.72 + r() * 0.3) continue; const n = fbm(x * 0.33 + 5, z * 0.33), e = goldAt(x, z); if (e < 0.05 || r() > 0.35 + n) continue; const v = 0.86 + r() * 0.3; l.grass.push({ x, y: gy(x, z) - 0.05, z, s: lerp(0.65, 1.0 + n * 0.75, e) * (0.8 + r() * 0.35), ry: r() * 6, c: [v * lerp(1, 2.15, e), v * lerp(1, 1.42, e), v * lerp(0.9, 0.62, e)] }); }
  const bush = (x: number, z: number, s: number) => { l.shrub.push({ x, y: gy(x, z) - 0.06, z, s, ry: r() * 6, c: [1.75, 1.25, 0.6] }); };
  for (const [lx, lz, s] of [[-4.6, 5.0, 1.0], [-3.6, 5.3, 0.8], [0.2, 5.0, 0.85], [1.4, 5.2, 1.05], [2.9, 4.9, 0.9], [4.4, 3.8, 1.0], [-5.6, 2.6, 1.0], [-5.7, 1.0, 0.85]] as const) { const [x, z] = lodgeWorld(lx, lz); bush(x, z, s); }
  for (const [x, z, s] of [[-73.2, -94.6, 1.15], [-72.5, -95.5, 0.9], [-65.4, -95.6, 1.2], [-64.5, -94.8, 0.95], [-63.6, -93.4, 1.25], [-63.0, -90.4, 1.0]] as const) { bush(x, z, s); l.fern.push({ x: x + 0.7, y: gy(x + 0.7, z + 0.3) - 0.04, z: z + 0.3, s: 0.9, ry: r() * 6, c: [1.5, 1.15, 0.65] }); }
  for (let q = 0; q < 46; q++) { const a = r() * 6.283, d = 2 + r() * 6, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d; if (wildD(x, z) > 0 || clear(x, z, 0.3) || lineD(LODGE_PATH, x, z) < 0.8 || trailD(x, z) < 1.4 || tarnD(x, z) < 6) continue; l.bloom.push({ x, y: gy(x, z), z, s: 1.1 + r() * 0.9, ry: r() * 6, c: [1.15, 0.95, 0.6] }); }
  // Dark spruces stand in rows behind the roofs and at the glade's open side.
  for (const [x, z, kd, s] of [[-63.4, -78.6, 4, 1.25], [-60.2, -91.4, 4, 1.2], [-59.7, -94.4, 2, 0.8], [-60.2, -97.6, 1, 0.62], [-62.0, -96.2, 4, 0.9], [-71.0, -78.3, 4, 1.15], [-65.4, -78.3, 4, 1.0]] as const) { l.tree[kd].push({ x, y: gy(x, z) - 0.25, z, s, ry: r() * 6, c: [0.92, 0.8, 0.62] }); if (wildD(x, z) < 1.4) k.colliders.push({ x, z, r: 0.45 }); }
  // Flat stones set into the grass, big ones by the steps.
  for (let q = 1; q < LODGE_PATH.length; q++) { const a = LODGE_PATH[q - 1], b = LODGE_PATH[q], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; for (let e = 0.2; e < L; e += 0.5) { const o = (r() - 0.5) * 0.75, x = a[0] + dx * e + dz * o, z = a[1] + dz * e - dx * o, s = 0.26 + r() * 0.17, top: P[] = [], low: P[] = []; if (trailD(x, z) < 0.7) continue; for (let t = 0; t < 7; t++) { const h = t / 7 * 6.283, d = s * (0.82 + r() * 0.3), px = x + Math.cos(h) * d * 1.15, pz = z + Math.sin(h) * d, y = gy(px, pz); top.push([px, y + 0.035, pz]); low.push([x + (px - x) * 1.12, y - 0.03, z + (pz - z) * 1.12]); } const c = mix3(hex('#b3a893'), hex('#d0bc98'), r()); k.stone.at().tint(c).flat(top, [0, 1, 0]).tint(c, 0.7); for (let t = 0; t < 7; t++) k.stone.flat([top[t], top[(t + 1) % 7], low[(t + 1) % 7], low[t]], [top[t][0] - x, 0.3, top[t][2] - z]); } }
  // Low sun: one large soft lamp out where the light comes from, and shafts between the trees.
  k.lamps.push({ x: g.x + 7, y: LODGE.y + 6.5, z: g.z - 5, r: 24, k: 0.75, ch: 1 }); for (const [lx, lz, w, q] of [[-3, 6, 1.6, 0.75], [1.5, 7.5, 2.2, 0.7], [4, 10, 1.4, 0.6], [-1, 11, 2.4, 0.65], [-5.4, 3, 1.3, 0.6], [2.6, 3.4, 1.2, 0.5]] as const) { const [x, z] = lodgeWorld(lx, lz); beam(x, z, w, q); }
  k.halos.push({ x: g.x + 2, y: LODGE.y + 2.4, z: g.z + 1, s: 11, c: SUN, a: 0.05 });
  const mist: { x: number; y: number; z: number; w: number; h: number; a: number }[] = []; for (const [lx, lz, w] of [[0, 8, 9], [-4, 6, 7], [4, 9, 8], [-7, 0, 6], [5, -5, 8], [-3, -5, 9]] as const) { const [x, z] = lodgeWorld(lx, lz); mist.push({ x, y: gy(x, z), z, w, h: 1.5, a: 0.34 }); } return mist;
}
