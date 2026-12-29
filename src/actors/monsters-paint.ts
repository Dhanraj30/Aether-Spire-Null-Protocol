import { clamp, noise, Paint, rng } from './sculpt';

/** Shared painted cells for guardian and mob atlases. Albedo cells are near-grey and tinted by vertex colour. */
export const fill = (h: string): Paint => (c, s) => { c.fillStyle = h; c.fillRect(0, 0, s, s); };
export const flat = fill('#808080'), black = fill('#000000');
export const seq = (...p: Paint[]): Paint => (c, s, r) => p.forEach((f) => f(c, s, r));
/** Soft blotches of light and dark. */
export const mottle = (n: number, dark: string, light: string, a = 0.2): Paint => (c, s, r) => {
  for (let i = 0; i < n; i++) { const x = r() * s, y = r() * s, d = s * (0.04 + r() * 0.2), g = c.createRadialGradient(x, y, 0, x, y, d), t = r() < 0.55 ? dark : light; g.addColorStop(0, `rgba(${t},${a * (0.4 + r() * 0.6)})`); g.addColorStop(1, `rgba(${t},0)`); c.fillStyle = g; c.fillRect(x - d, y - d, d * 2, d * 2); }
};
export const strokes = (n: number, dark: string, light: string, a: number, l: [number, number], w: number, ang: [number, number], pLight = 0.5): Paint => (c, s, r) => {
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = r() * s, y = r() * s, t = ang[0] + r() * (ang[1] - ang[0]), k = s * (l[0] + r() * (l[1] - l[0])); c.strokeStyle = `rgba(${r() < pLight ? light : dark},${a * (0.4 + r() * 0.6)})`; c.lineWidth = s * w * (0.4 + r()); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(t) * k * 0.5 + (r() - 0.5) * k * 0.2, y + Math.sin(t) * k * 0.5, x + Math.cos(t) * k, y + Math.sin(t) * k); c.stroke(); }
};
/** Worn bright rim that fades inwards, as on handled metal. */
export const rimWear = (w = 0.05, a = 0.14): Paint => (c, s) => { c.lineJoin = 'round'; for (let k = 0; k < 6; k++) { c.strokeStyle = `rgba(255,248,238,${a})`; c.lineWidth = s * w * (1 - k * 0.16) * 2; c.strokeRect(0, 0, s, s); } };
export const metal = (base = '#bebebe', wear = 0.05): Paint => seq(fill(base), mottle(70, '58,38,42', '255,250,244', 0.26), strokes(260, '40,30,40', '255,255,255', 0.07, [0.2, 0.8], 0.002, [-0.06, 0.06]), strokes(70, '50,34,40', '255,250,240', 0.5, [0.02, 0.16], 0.0035, [-0.7, 0.4], 0.6), rimWear(wear));
export const metalH: Paint = seq(flat, mottle(60, '0,0,0', '255,255,255', 0.2), strokes(70, '20,20,20', '60,60,60', 0.6, [0.02, 0.16], 0.0035, [-0.7, 0.4]), (c, s) => {
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(10,10,10,.5)'; c.lineWidth = s * 0.008; c.strokeRect(s * 0.14, s * 0.14, s * 0.72, s * 0.72); c.strokeStyle = 'rgba(255,255,255,.3)'; c.strokeRect(s * 0.15, s * 0.15, s * 0.7, s * 0.7);
});
/** Branching cracks: bright core in a softer halo. */
export const cracks = (n: number, halo: string, core: string, w = 0.012): Paint => (c, s, r) => {
  const lines: [number, number][][] = [];
  const walk = (x: number, y: number, a: number, l: number, d: number) => {
    const p: [number, number][] = [[x, y]]; for (let i = 0; i < l; i++) { a += (r() - 0.5) * 1.5; x += Math.cos(a) * s * 0.045; y += Math.sin(a) * s * 0.045; p.push([x, y]); if (d < 2 && r() < 0.22) walk(x, y, a + (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.5), l * 0.55, d + 1); }
    lines.push(p);
  };
  for (let i = 0; i < n; i++) walk(r() * s, r() * s, r() * 6.3, 6 + r() * 7, 0);
  c.lineCap = c.lineJoin = 'round';
  for (const [st, k] of [[halo, 3.2], [core, 0.8]] as const) { c.strokeStyle = st; for (const p of lines) for (let i = 1; i < p.length; i++) { c.lineWidth = s * w * k * (1 - (i / p.length) * 0.75); c.beginPath(); c.moveTo(...p[i - 1]); c.lineTo(...p[i]); c.stroke(); } }
};
export const cloth: Paint = seq(fill('#d8d0cc'), strokes(80, '60,20,40', '255,240,220', 0.14, [0.5, 1.2], 0.02, [1.4, 1.75]), mottle(30, '40,14,26', '255,230,200', 0.2), (c, s) => {
  for (const x of [0.08, 0.92]) { c.strokeStyle = 'rgba(255,214,140,.6)'; c.lineWidth = s * 0.012; c.beginPath(); c.moveTo(x * s, 0); c.lineTo(x * s, s); c.stroke(); for (let y = 0; y < 14; y++) { c.fillStyle = 'rgba(255,214,140,.55)'; c.save(); c.translate(x * s, (y + 0.5) * s / 14); c.rotate(Math.PI / 4); c.fillRect(-s * 0.014, -s * 0.014, s * 0.028, s * 0.028); c.restore(); } }
});
export const clothH: Paint = seq(flat, strokes(60, '0,0,0', '255,255,255', 0.28, [0.5, 1.2], 0.03, [1.45, 1.7]));
/** Rows of overlapping rings; doubles as its own height map. */
export const mail: Paint = (c, s) => {
  c.fillStyle = '#8f8f8f'; c.fillRect(0, 0, s, s); const n = 6, k = s / n;
  for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const X = (x + (y & 1 ? 0.5 : 0) + 0.5) * k, Y = (y + 0.5) * k; c.lineWidth = k * 0.2; c.strokeStyle = '#4c4650'; c.beginPath(); c.arc(X, Y + k * 0.06, k * 0.44, 0, 7); c.stroke(); c.lineWidth = k * 0.13; c.strokeStyle = '#e6e0e2'; c.beginPath(); c.arc(X, Y, k * 0.44, 0.4, 2.8); c.stroke(); }
};
export const leather: Paint = seq(fill('#b0a8a8'), mottle(40, '60,40,40', '255,240,230', 0.25), (c, s, r) => { for (let i = 0; i < 700; i++) { c.fillStyle = r() < 0.5 ? 'rgba(60,40,40,.13)' : 'rgba(255,240,230,.1)'; c.beginPath(); c.ellipse(r() * s, r() * s, s * (0.006 + r() * 0.02), s * (0.006 + r() * 0.014), r() * 3, 0, 7); c.fill(); } });
/** Strands along v. */
export const fur: Paint = seq(fill('#c4bcb8'), strokes(420, '48,34,36', '255,246,234', 0.3, [0.15, 0.6], 0.006, [1.35, 1.8]));
export const furH: Paint = seq(flat, strokes(420, '0,0,0', '255,255,255', 0.35, [0.15, 0.6], 0.007, [1.35, 1.8]));
export const wood: Paint = seq(fill('#b8a89c'), strokes(260, '58,30,20', '255,226,190', 0.22, [0.3, 1], 0.004, [1.5, 1.64]), (c, s) => { for (let i = 1; i < 6; i++) { c.fillStyle = 'rgba(30,14,12,.75)'; c.fillRect(i * s / 6 - s * 0.006, 0, s * 0.012, s); } });
/** Irregular cells with borders: stained glass, scales, cracked mud. */
export const cells = (n: number, seed: number, cols: string[], line: string, w = 0.02, shade = 0.3): Paint => (c, s) => {
  const r = rng(seed), q: [number, number][] = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) q.push([(x + 0.15 + r() * 0.7) * s / n, (y + 0.15 + r() * 0.7) * s / n]);
  const st = Math.max(1, Math.round(s / 512));
  for (let y = 0; y < s; y += st) for (let x = 0; x < s; x += st) {
    let a = 1e9, b = 1e9, k = 0; const cx = Math.floor(x / s * n), cy = Math.floor(y / s * n);
    for (let j = Math.max(0, cy - 1); j <= Math.min(n - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(n - 1, cx + 1); i++) { const e = Math.hypot(q[j * n + i][0] - x, q[j * n + i][1] - y); if (e < a) { b = a; a = e; k = j * n + i; } else if (e < b) b = e; }
    const d = (b - a) / s; c.globalAlpha = 1; c.fillStyle = d < w ? line : cols[k % cols.length]; c.fillRect(x, y, st, st);
    if (d >= w && shade) { c.globalAlpha = shade * clamp(1 - (d - w) / (0.35 / n)); c.fillStyle = line; c.fillRect(x, y, st, st); }
  }
  c.globalAlpha = 1;
};
/** Rows of rounded overlapping scales, lit from the top of each scale. */
export const scales = (n: number, lo = 70, hi = 225): Paint => (c, s) => {
  c.fillStyle = `rgb(${lo},${lo},${lo})`; c.fillRect(0, 0, s, s); const k = s / n;
  for (let y = n; y >= -1; y--) for (let x = -1; x <= n; x++) {
    const X = (x + (y & 1 ? 0.5 : 0) + 0.5) * k, Y = (y + 0.35) * k, g = c.createRadialGradient(X, Y - k * 0.15, k * 0.08, X, Y, k * 0.62), v = 0.9 + 0.1 * noise(x * 3.1, y * 2.7, 1), h = Math.round(hi * v);
    g.addColorStop(0, `rgb(${h},${h},${h})`); g.addColorStop(0.75, `rgb(${Math.round((h + lo) * 0.55)},${Math.round((h + lo) * 0.55)},${Math.round((h + lo) * 0.55)})`); g.addColorStop(1, `rgb(${lo},${lo},${lo})`);
    c.fillStyle = g; c.beginPath(); c.moveTo(X - k * 0.5, Y - k * 0.45); c.lineTo(X + k * 0.5, Y - k * 0.45); c.quadraticCurveTo(X + k * 0.55, Y + k * 0.35, X, Y + k * 0.68); c.quadraticCurveTo(X - k * 0.55, Y + k * 0.35, X - k * 0.5, Y - k * 0.45); c.fill();
  }
};
/** Horizontal gradient: u runs from the back of a blade to its cutting edge. */
export const ramp = (stops: [number, string][]): Paint => (c, s) => { const g = c.createLinearGradient(0, 0, s, 0); for (const [t, k] of stops) g.addColorStop(t, k); c.fillStyle = g; c.fillRect(0, 0, s, s); };
export const ruby: Paint = seq(ramp([[0, '#d02a34'], [0.25, '#5a0814'], [0.55, '#3c0410'], [0.8, '#8c1020'], [1, '#ff6a5a']]), mottle(40, '20,0,10', '255,90,90', 0.25));
export const rubyHeat: Paint = seq(ramp([[0, '#7a0812'], [0.12, '#2a0204'], [0.5, '#140103'], [0.78, '#380308'], [0.93, '#a0101c'], [1, '#ff5a4c']]), cracks(6, 'rgba(200,10,24,.4)', '#ff5a4a', 0.006));
export const rubyH: Paint = seq(flat, cracks(8, 'rgba(60,60,60,.5)', 'rgba(20,20,20,.8)', 0.012));
