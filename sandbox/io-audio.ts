import { Ambience } from '../src/audio/ambience';
import { GameAudio, type Mood } from '../src/audio/audio';
import { Graph } from '../src/audio/graph';
import { Player } from '../src/audio/music';
import { THEMES, type ThemeId } from '../src/audio/score';
import { SFX, type SfxName } from '../src/audio/sfx';
import { Bus } from '../src/core/bus';
import type { FloorId } from '../src/core/types';

const SR = 44100;
/** Frequency-domain power of one 4096 window, by a plain radix-2 FFT. */
function power(x: Float32Array, at: number): Float64Array {
  const n = 4096, re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; } }
  for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l; for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + l / 2, r = re[q] * c - im[q] * s, m = re[q] * s + im[q] * c; re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m; } }
  return Float64Array.from({ length: n / 2 }, (_, i) => re[i] ** 2 + im[i] ** 2);
}
const aw = (f: number) => { const q = f * f, r = (12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); return (r * 1.2589) ** 2; };
const db = (x: number) => Math.round(200 * Math.log10(Math.max(1e-6, x))) / 10;
export function measure(b: AudioBuffer) {
  const L = b.getChannelData(0), R = b.getChannelData(1); let peak = 0, sum = 0, bad = 0, dc = 0, jump = 0;
  for (let i = 0; i < L.length; i++) { const v = (L[i] + R[i]) / 2; if (!Number.isFinite(L[i] + R[i])) bad++; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += (L[i] ** 2 + R[i] ** 2) / 2; dc += v; if (i) jump = Math.max(jump, Math.abs(L[i] - L[i - 1])); }
  // loudness: A-weighted level of each 93 ms window; report the loudest and the mean
  const mono = L.map((v, i) => (v + R[i]) / 2); let max = 0, tot = 0, n = 0, cn = 0, cd = 0; const bands = [0, 0, 0, 0];
  for (let i = 0; i + 4096 <= Math.max(4096, L.length); i += 2048) { const p = power(mono, i); let e = 0; p.forEach((v, k) => { const f = k * SR / 4096; e += v * aw(f); cn += v * f; cd += v; bands[f < 150 ? 0 : f < 800 ? 1 : f < 4000 ? 2 : 3] += v; }); e = e * 2 / (4096 * 4096 * 0.375); max = Math.max(max, e); tot += e; n++; }
  const all = bands.reduce((a, v) => a + v, 0);
  return { peak: +peak.toFixed(3), rms: db(Math.sqrt(sum / L.length)), loudMax: db(Math.sqrt(max)), loudAvg: db(Math.sqrt(tot / n)), centroid: Math.round(cn / cd), bands: bands.map((v) => Math.round(100 * v / all)).join('/'), dc: +(dc / L.length).toFixed(4), jump: +jump.toFixed(2), bad };
}
const off = (secs: number) => new OfflineAudioContext(2, Math.ceil(secs * SR), SR);
const CUES: [string, SfxName, object?, number?][] = [
  ['clash light', 'clash'], ['clash heavy', 'clash', { heavy: true }], ['hit crystal', 'clash', { mat: 'crystal' }], ['hit wet', 'clash', { mat: 'wet' }], ['hit spirit', 'clash', { mat: 'spirit' }], ['whoosh light', 'whoosh', { weight: 0.2 }], ['whoosh heavy', 'whoosh', { weight: 1 }],
  ['parry 1', 'parry', { streak: 1 }], ['parry 8', 'parry', { streak: 8 }], ['parry 15', 'parry', { streak: 15 }], ['shatter mob', 'shatter'], ['shatter boss', 'shatter', { big: true }, 4], ['assist on', 'assistOn'], ['assist off', 'assistOff'],
  ['warn light', 'telegraph', { weight: 'light', dur: 0.6 }], ['warn heavy', 'telegraph', { weight: 'heavy', dur: 1.1 }], ['warn magic', 'telegraph', { weight: 'magic', dur: 1 }], ['warn trap', 'telegraph', { weight: 'trap', dur: 1.4 }],
  ['dodge', 'dodge'], ['dodge perfect', 'dodge', { perfect: true }], ['step stone', 'step', { surface: 'stone' }], ['step grass', 'step', { surface: 'grass' }], ['step wood', 'step', { surface: 'wood' }], ['hurt', 'hurt'], ['hurt hard', 'hurt', { hard: true }], ['heal', 'heal'], ['burst', 'burst', {}, 4], ['switch', 'swap'], ['switch fail', 'swap', { success: false }],
  ['roar 1', 'roar', { floor: 1 }, 3], ['roar 22', 'roar', { floor: 22 }, 3], ['roar 75', 'roar', { floor: 75 }, 3], ['adapt', 'adapt'], ['down', 'down', {}, 4], ['respawn', 'respawn'], ['seal', 'seal', { on: true }], ['unseal', 'seal', { on: false }], ['level up', 'levelUp'], ['skill up', 'skillUp'], ['quest new', 'quest', {}], ['quest done', 'quest', { done: true }], ['unlock', 'unlock', {}, 4], ['karma good', 'karma', {}], ['karma bad', 'karma', { bad: true }],
  ['pickup', 'pickup', { kind: 'heal' }], ['pickup warp', 'pickup', { kind: 'warp' }], ['warp', 'warp', {}, 4], ['warp cracked', 'crack'],
  ['hover', 'hover'], ['click', 'click'], ['menu open', 'menu', { open: true }], ['menu close', 'menu', { open: false }], ['comm', 'comm', {}], ['rune', 'rune'], ['town hit', 'thud'], ['heartbeat', 'heartbeat'],
];
const master = (g: Graph) => { g.master.gain.value = 1.12 * 0.8 ** 1.5; }; // the default volume setting
const kept: Record<string, AudioBuffer> = {};
async function cue(label: string, name: SfxName, o?: object, secs = 2.5) { const c = off(secs), g = new Graph(c); master(g); (SFX[name] as any)(g, 0.02, o); return measure((kept[label] = await c.startRendering())); }
async function theme(id: ThemeId, tension: number, secs = 20, floor: FloorId | 0 = 0, pass = 0) {
  const t0 = performance.now(), c = off(secs), g = new Graph(c); master(g); g.hall(THEMES[id].hall, 0);
  const th = THEMES[id], p = new Player(g, id, 0.05, tension, 0.05); if (pass) for (const s of (p as any).strips) s.pass = pass, (p as any).start = 0.05 - pass * th.bar * th.bars * th.unit;
  p.schedule(secs); if (floor) { const a = new Ambience(g, floor, 0, 0.1); a.schedule(secs); }
  const b = await c.startRendering(); kept[`${id} ${tension}${pass ? ' p' + pass : ''}`] = b; return { ...measure(b), ms: Math.round(performance.now() - t0) };
}
async function ambience(floor: FloorId) { const c = off(12), g = new Graph(c); master(g); g.hall(floor === 1 ? 0 : floor === 22 ? 1 : 2, 0); const a = new Ambience(g, floor, 0, 0.1); a.schedule(12); return measure((kept['amb ' + floor] = await c.startRendering())); }
/** Worst case: boss music at full tension with a pile of combat on top. */
async function brawl() { const c = off(10), g = new Graph(c); master(g); g.hall(2, 0); const p = new Player(g, 'boss75', 0.05, 1, 0.05); p.schedule(10); let t = 0.5; const names: [SfxName, object][] = [['clash', { heavy: true }], ['parry', { streak: 9 }], ['shatter', { big: true }], ['burst', {}], ['roar', { floor: 75 }], ['clash', {}], ['hurt', { hard: true }], ['telegraph', { weight: 'heavy', dur: 1 }]]; for (let i = 0; t < 9; i++, t += 0.09) (SFX[names[i % names.length][0]] as any)(g, t, names[i % names.length][1]); return measure((kept.brawl = await c.startRendering())); }
/** 16-bit WAV as base64, so a render can be listened to. */
function wav(label: string): string { const b = kept[label], n = b.length, d = new DataView(new ArrayBuffer(44 + n * 4)), s = (o: number, t: string) => [...t].forEach((ch, i) => d.setUint8(o + i, ch.charCodeAt(0))); s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, SR, true); d.setUint32(28, SR * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true); for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) d.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, b.getChannelData(c)[i])) * 32767, true); let o = ''; const u = new Uint8Array(d.buffer); for (let i = 0; i < u.length; i += 8192) o += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(o); }

// live bench for a person with ears
const bus = new Bus(), audio = new GameAudio(bus), box = document.getElementById('b')!; let live: Graph | null = null;
const button = (t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.style.margin = '3px'; b.onclick = f; box.append(b); };
for (const [m, f] of [['title', 1], ['town', 1], ['field', 1], ['boss1', 1], ['town', 22], ['boss22', 22], ['town', 75], ['boss75', 75], ['victory', 1]] as [Mood, FloorId][]) button(`${m} ${f}`, async () => { await audio.unlock(); audio.setMood(m, f); });
for (const x of [0, 0.35, 0.65, 1]) button('tension ' + x, () => audio.setTension(x)); box.append(document.createElement('hr'));
for (const [l, n, o] of CUES) button(l, () => { live ??= new Graph(new AudioContext()); (SFX[n] as any)(live, live.ctx.currentTime + 0.01, o); });
Object.assign(window, { CUES, cue, theme, ambience, brawl, wav, audio, bus, __ready: true });
