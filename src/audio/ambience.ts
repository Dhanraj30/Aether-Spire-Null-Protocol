import type { FloorId } from '../core/types';
import type { Graph } from './graph';
import { SPOTS, type SoundSpot, type SpotKind } from './spots';

/** Recordings in public/sound; SOURCES.txt there names where each comes from. The loops carry 0.25 s of overlap at both ends. */
type Loop = 'wind' | 'birds' | 'stream' | 'trickle' | 'frogs' | 'fire' | 'rain' | 'draught';
type Song = 'lark1' | 'lark2' | 'robin' | 'robin2' | 'sparrow' | 'vireo' | 'vireo2' | 'warbler' | 'hen1' | 'hen2';
const PAD = 0.25, store = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer | null>>>();
/** Fetched and decoded once, when first wanted. A sound that cannot be had stays silent; it is asked for again next time. */
function sample(ctx: BaseAudioContext, name: Loop | Song): Promise<AudioBuffer | null> {
  let m = store.get(ctx); if (!m) store.set(ctx, (m = new Map())); let p = m.get(name);
  if (!p) m.set(name, (p = fetch(`${import.meta.env.BASE_URL}sound/${name}.m4a`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch(() => { m!.delete(name); return null; })));
  return p;
}

/** Sounds that belong to a thing in the world: which recording, how fast it runs, its brightest tone and its loudness close by. */
const KIND: Record<Exclude<SpotKind, 'hens'>, { loop: Loop; rate: number; top: number; gain: number }> = {
  fire: { loop: 'fire', rate: 0.95, top: 7500, gain: 1.0 }, stream: { loop: 'stream', rate: 1, top: 9000, gain: 1.15 }, trickle: { loop: 'trickle', rate: 0.9, top: 8000, gain: 0.8 },
  fall: { loop: 'rain', rate: 0.62, top: 5200, gain: 1.7 }, lake: { loop: 'stream', rate: 0.55, top: 1500, gain: 0.9 }, frogs: { loop: 'frogs', rate: 0.94, top: 4200, gain: 0.34 },
  leaves: { loop: 'wind', rate: 1.12, top: 7000, gain: 0.8 }, wheat: { loop: 'wind', rate: 1.35, top: 6000, gain: 0.6 }, drips: { loop: 'trickle', rate: 0.6, top: 3200, gain: 0.5 },
};
interface Voice { src: AudioBufferSourceNode | null; gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; dead: boolean }
/** Where the listener is and what is going on around. */
export interface Scene { x: number; z: number; yaw: number; boss: boolean; rain: number; /** On the glider. */ fly?: boolean }

/** The sound of a floor: wind and birds everywhere, and fires, water and animals that grow as you walk up to them. */
export class Ambience {
  /** Spots the floor hands over; set once, before the first update. */
  extra: readonly SoundSpot[] = [];
  private out: GainNode; private beds = new Map<Loop, Voice>(); private near = new Map<number, Voice>(); private nextSong: number; private nextHen = 0; private at: Scene | null = null; private last = -1; private gone = false; private songs: Song[]; private all: SoundSpot[] | null = null;
  constructor(private g: Graph, readonly floor: FloorId, t: number, fade = 2.5) {
    this.out = g.ctx.createGain(); this.out.gain.setValueAtTime(0, t); this.out.gain.linearRampToValueAtTime(2.7, t + fade); this.out.connect(g.amb); this.nextSong = t + 2.5;
    this.songs = floor === 1 ? ['lark1', 'lark2', 'robin', 'sparrow', 'vireo', 'vireo2', 'warbler'] : floor === 22 ? ['robin', 'robin2', 'vireo2', 'warbler'] : [];
    this.mix();
  }
  private voice(loop: Loop, top: number, rate = 1): Voice {
    const c = this.g.ctx, v: Voice = { src: null, gain: c.createGain(), tone: c.createBiquadFilter(), pan: c.createStereoPanner(), dead: false }; v.gain.gain.value = 0; v.tone.type = 'lowpass'; v.tone.frequency.value = top; v.tone.Q.value = 0.3; v.tone.connect(v.gain).connect(v.pan).connect(this.out);
    void sample(c, loop).then((b) => { if (!b || v.dead || this.gone) return; const s = (v.src = c.createBufferSource()); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = b.duration - PAD; s.playbackRate.value = rate; s.connect(v.tone); s.start(0, PAD + Math.random() * (b.duration - 2 * PAD)); });
    return v;
  }
  private end(v: Voice): void { v.dead = true; const t = this.g.ctx.currentTime; v.gain.gain.setTargetAtTime(0, t, 0.3); v.src?.stop(t + 1.6); setTimeout(() => v.pan.disconnect(), 1900); }
  private bed(loop: Loop, gain: number, top = 9000): void {
    let v = this.beds.get(loop); if (gain < 0.01) { if (v) { this.beds.delete(loop); this.end(v); } return; }
    if (!v) this.beds.set(loop, (v = this.voice(loop, top))); const t = this.g.ctx.currentTime; v.gain.gain.setTargetAtTime(gain, t, 1.1); v.tone.frequency.setTargetAtTime(top, t, 1.1);
  }
  /** What is heard everywhere on the floor. */
  private mix(): void {
    const s = this.at, under = !!s && s.x > 150, calm = s?.boss ? 0.35 : 1, wet = under ? 0 : s?.rain ?? 0, dry = 1 - wet * 0.75;
    const wood = !!s && ((this.floor === 1 && s.z < -97 && s.x < -50 && s.x > -95) || (this.floor === 22 && s.x < -14 && s.z < -80));
    if (under) { this.bed('wind', 0); this.bed('birds', 0); this.bed('rain', 0); this.bed('draught', 0.8, 900); return; }
    this.bed('rain', wet * 0.95, 7000); this.bed('draught', this.floor === 75 ? 0.75 : 0, 1600);
    if (s?.fly) this.bed('wind', 1.15, 5200); else this.bed('wind', this.floor === 1 ? (wood ? 0.42 : 0.5) : this.floor === 22 ? (wood ? 0.7 : 0.55) : this.floor === 41 ? 0.8 : 0.2, this.floor === 75 ? 1400 : this.floor === 41 ? 2600 : wood ? 6000 : 3600);
    this.bed('birds', this.floor >= 41 ? 0 : (this.floor === 1 ? (wood ? 0.8 : 0.42) : wood ? 0.6 : 0.3) * calm * dry, wood ? 9000 : 6500);
  }
  /** Call every frame; it works a few times a second. */
  update(scene: Scene): void {
    const t = this.g.ctx.currentTime; if (t - this.last < 0.12) return; this.last = t; this.at = scene; this.mix();
    const spots = this.extra.length ? (this.all ??= [...SPOTS[this.floor], ...this.extra]) : SPOTS[this.floor];
    spots.forEach((p, i) => {
      if (p.kind === 'hens') return; const d = Math.hypot(p.x - scene.x, p.z - scene.z); let v = this.near.get(i);
      if (d > p.r * 1.08) { if (v) { this.near.delete(i); this.end(v); } return; }
      const k = KIND[p.kind], n = Math.max(0, 1 - d / p.r); if (!v) this.near.set(i, (v = this.voice(k.loop, k.top, k.rate * (0.96 + ((i * 0.618) % 1) * 0.08))));
      v.gain.gain.setTargetAtTime(k.gain * (p.gain ?? 1) * n * n, t, 0.18); v.tone.frequency.setTargetAtTime(k.top * (0.25 + 0.75 * n), t, 0.18); v.pan.pan.setTargetAtTime(this.side(p.x, p.z, scene), t, 0.12);
    });
    if (t > this.nextHen) { this.nextHen = t + 0.8 + Math.random() * 3.4; for (const p of spots) { if (p.kind !== 'hens') continue; const n = 1 - Math.hypot(p.x - scene.x, p.z - scene.z) / p.r; if (n > 0) this.song(Math.random() < 0.5 ? 'hen1' : 'hen2', t, 0.2 * n * n, this.side(p.x, p.z, scene), 0.9 + Math.random() * 0.25); } }
  }
  /** Left or right of where the camera looks; straight ahead and very close things stay in the middle. */
  private side(x: number, z: number, s: Scene): number { const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); return ((dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw)) / Math.max(d, 3)) * 0.75; }
  private song(name: Song, t: number, gain: number, side: number, rate = 1): void {
    const c = this.g.ctx; void sample(c, name).then((b) => {
      if (!b || this.gone) return; const s = c.createBufferSource(), v = c.createGain(), p = c.createStereoPanner(), w = c.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = gain; p.pan.value = side; w.gain.value = 0.35;
      s.connect(v).connect(p).connect(this.out); p.connect(w).connect(this.g.verb); s.onended = () => { p.disconnect(); w.disconnect(); }; s.start(Math.max(t, c.currentTime));
    });
  }
  /** Now and then a single bird sings nearby, never in a fight, in the rain or below ground. */
  schedule(until: number): void {
    if (this.nextSong > until) return; const t = this.nextSong, s = this.at; this.nextSong = Math.max(t, this.g.ctx.currentTime) + 4 + Math.random() * 8;
    if (!this.songs.length || (s && (s.boss || s.rain > 0.2 || s.x > 150))) return;
    this.song(this.songs[Math.floor(Math.random() * this.songs.length)], t, 0.035 + Math.random() * 0.06, Math.random() * 1.6 - 0.8, 0.96 + Math.random() * 0.08);
  }
  release(secs: number): void { const t = this.g.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, secs / 4); for (const v of [...this.beds.values(), ...this.near.values()]) { v.dead = true; v.src?.stop(t + secs * 1.5); } this.beds.clear(); this.near.clear(); this.gone = true; }
  drop(): void { this.out.disconnect(); }
}
