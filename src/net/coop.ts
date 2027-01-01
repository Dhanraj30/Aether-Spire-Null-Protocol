import type { Bus } from '../core/bus';
import { tidyLook, tidyName, type LeadLook, type Who } from '../core/look';
import type { FloorId } from '../core/types';
import { FLOOR_ORDER } from '../core/data';
import { FRIENDS, type Side } from '../combat/friends';
import type { Sim } from '../combat/sim';
import type { Link } from './link';
import { num, packDeed, packMark, packShot, readAll, readBody, readDeed, readMark, readShot, type Body } from './wire';

export interface Card { name: string; names: [string, string]; looks: [LeadLook, LeadLook] }
export interface Place { floor: FloorId; gate: boolean; cleared: boolean }
interface Peer { id: string; link: Link; card: Card | null; heard: number }
const VERSION = 1, EVERY = 1 / 20, SILENT = 15, WHO: Who[] = ['hero', 'vanguard'];
export function readCard(v: unknown): Card { const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, n = Array.isArray(o.names) ? o.names : [], l = Array.isArray(o.looks) ? o.looks : []; return { name: tidyName(o.name, 'Friend'), names: [tidyName(n[0], 'Kael'), tidyName(n[1], 'Lyra')], looks: [tidyLook(l[0], WHO[0]), tidyLook(l[1], WHO[1])] }; }

/** A session with friends. One is the host; the others talk only to the host, who passes on what the rest must know. */
export class Coop {
  side: Side = 'solo';
  place: Place | null = null;
  private sim: Sim | null = null; private floor: FloorId = 1; private ready = false;
  private peers = new Map<string, Peer>(); private cards = new Map<string, Card>(); private me = 'h';
  private clock = 0; private due = 0; private beat = 0;
  /** A guest is told where the host is. */
  onPlace: (p: Place) => void = () => {};
  onChange: () => void = () => {};
  onEnd: () => void = () => {};
  constructor(private bus: Bus, private card: () => Card, private here: () => Place) {
    bus.on('hit', (e) => { if (this.side !== 'host' || !this.sim) return; const s = this.sim.state, f = this.sim.foeIndex(e.target); if (f < 0) return; const by = s.entities.find((q) => q.id === e.attacker), from = by?.friend ?? 'h', slot = by?.friend ? (this.sim.friends.groups.get(from)?.bodies[0]?.e === by ? 0 : 1) : by === s.player ? 0 : 1; this.tell({ k: 'd', from, floor: this.floor, d: { k: 'hit', f, n: e.amount, heavy: e.heavy, slot } }, from); });
  }
  get on(): boolean { return this.side !== 'solo'; }
  get guest(): boolean { return this.side === 'guest'; }
  get friends(): { id: string; card: Card }[] { return [...this.cards].map(([id, card]) => ({ id, card })); }
  get full(): boolean { return this.peers.size >= FRIENDS.max; }
  cardOf(id: string): Card | undefined { return this.cards.get(id); }

  /** Everybody arrives at the same spot of a floor; a guest takes a place beside it, never the same as another guest's. */
  private spot: [number, number] | null = null;
  aside(): void {
    const k = ['a', 'b', 'c'].indexOf(this.me); if (this.side !== 'guest' || !this.sim || k < 0) return; const p = this.sim.state.player; if (!this.spot || Math.hypot(p.x - this.spot[0], p.z - this.spot[1]) > 1) return; const side = k === 1 ? 0 : 2.8, on = k === 0 ? 0 : 2.8;
    this.sim.place(p.x + Math.cos(p.yaw) * side + Math.sin(p.yaw) * on, p.z - Math.sin(p.yaw) * side + Math.cos(p.yaw) * on, p.yaw);
  }
  /** The host opens the door to one more friend. */
  welcome(link: Link): boolean {
    if (this.side === 'guest' || this.full) { link.close(); return false; } this.side = 'host'; this.me = 'h';
    const id = ['a', 'b', 'c'].find((q) => !this.peers.has(q))!, peer: Peer = { id, link, card: null, heard: this.clock }; this.peers.set(id, peer); this.sim?.friends.setSide('host'); this.meetAll();
    link.onMessage = (m) => this.fromGuest(peer, m); link.onClose = () => this.gone(peer); link.send({ k: 'you', v: VERSION, id, card: this.card(), place: this.here() }); return true;
  }
  /** Becomes somebody's guest. */
  visit(link: Link): boolean {
    if (this.on) { link.close(); return false; } this.side = 'guest'; const peer: Peer = { id: 'h', link, card: null, heard: this.clock }; this.peers.set('h', peer); this.sim?.friends.setSide('guest');
    link.onMessage = (m) => this.fromHost(peer, m); link.onClose = () => this.gone(peer); link.send({ k: 'hi', v: VERSION, card: this.card() }); this.onChange(); return true;
  }
  leave(): void { for (const p of [...this.peers.values()]) { p.link.send({ k: 'bye' }); p.link.close(); } this.stop(); }
  private stop(): void { if (!this.on) return; const was = this.side; this.side = 'solo'; this.peers.clear(); this.cards.clear(); this.place = null; this.sim?.friends.setSide('solo'); this.onChange(); if (was === 'guest') this.onEnd(); }
  private gone(p: Peer): void {
    if (this.peers.get(p.id) !== p) return; this.peers.delete(p.id); const c = this.cards.get(p.id); this.cards.delete(p.id);
    if (this.side === 'guest') { this.bus.emit('toast', { text: 'The connection to your friend has ended.', tone: 'info' }); this.stop(); return; }
    this.sim?.friends.drop(p.id); if (c) { this.bus.emit('toast', { text: `${c.name} has left`, tone: 'info' }); this.tell({ k: 'gone', id: p.id }); } if (!this.peers.size) this.stop(); else this.onChange();
  }

  /** A new floor, a new fight. */
  bind(sim: Sim, floor: FloorId): void { this.sim = sim; this.floor = floor; this.ready = false; sim.friends.setSide(this.side); this.meetAll(); }
  /** The floor stands and the picture is open. */
  arrived(): void { this.ready = true; const p = this.sim?.state.player; this.spot = p ? [p.x, p.z] : null; this.aside(); if (this.side === 'host') this.tell({ k: 'place', place: this.here() }); }
  /** The gate was opened, or the floor cleared. */
  changed(): void { if (this.side === 'host' && this.ready) this.tell({ k: 'place', place: this.here() }); }
  private meetAll(): void { for (const [id, c] of this.cards) this.sim?.friends.meet(id, c.name, c.names); }
  private know(id: string, c: Card): void { const fresh = !this.cards.has(id); this.cards.set(id, c); this.sim?.friends.meet(id, c.name, c.names); if (fresh) this.bus.emit('toast', { text: `${c.name} is here`, tone: 'gold' }); this.onChange(); }
  private tell(m: unknown, except?: string, fast = false): void { for (const p of this.peers.values()) if (p.id !== except && (p.card || this.side === 'guest')) p.link.send(m, fast); }

  private fromGuest(p: Peer, v: unknown): void {
    if (!v || typeof v !== 'object') return; const o = v as Record<string, unknown>; p.heard = this.clock;
    if (o.k === 'hi') { if (o.v !== VERSION) { p.link.send({ k: 'old' }); p.link.close(); return; } p.card = readCard(o.card); this.know(p.id, p.card); this.tell({ k: 'who', id: p.id, card: p.card }, p.id); for (const [id, card] of this.cards) if (id !== p.id) p.link.send({ k: 'who', id, card }); return; }
    if (o.k === 'bye') { p.link.close(); return; } if (!p.card || !this.sim) return;
    if (o.k === 'd') { const d = readDeed(o.d); if (d && o.floor === this.floor && d.k !== 'land') this.sim.friends.hear(p.id, d); }
    else if (o.k === 's' && o.floor === this.floor) { const b = readAll(o.me, readBody, 2); if (b.length) this.sim.friends.show(p.id, b); }
    else if (o.k === 's') this.sim.friends.show(p.id, []); // still on the way
  }
  private last = -1;
  private fromHost(p: Peer, v: unknown): void {
    if (!v || typeof v !== 'object') return; const o = v as Record<string, unknown>; p.heard = this.clock;
    const place = (q: unknown): Place | null => { const w = (q ?? {}) as Record<string, unknown>, f = FLOOR_ORDER.find((x) => x === w.floor); return f ? { floor: f, gate: w.gate === true, cleared: w.cleared === true } : null; };
    const id = typeof o.id === 'string' && /^[habc]$/.test(o.id) ? o.id : null;
    switch (o.k) {
      case 'you': if (o.v !== VERSION || !id || id === 'h') { this.bus.emit('toast', { text: 'Your friend has another version of the game. Both reload the page.', tone: 'danger' }); p.link.close(); return; } this.me = id; this.last = -1; p.card = readCard(o.card); this.know('h', p.card); // falls through: the card comes with the place
      case 'place': { const w = place(o.place); if (w) { this.place = w; this.onPlace(w); } return; }
      case 'old': this.bus.emit('toast', { text: 'Your friend has another version of the game. Both reload the page.', tone: 'danger' }); return;
      case 'who': if (id && id !== this.me) this.know(id, readCard(o.card)); return;
      case 'gone': if (id) { const c = this.cards.get(id); this.cards.delete(id); this.sim?.friends.drop(id); if (c) this.bus.emit('toast', { text: `${c.name} has left`, tone: 'info' }); this.onChange(); } return;
      case 'bye': p.link.close(); return;
      case 'd': { const d = readDeed(o.d), from = typeof o.from === 'string' ? o.from : 'h'; if (d && this.sim && this.ready && o.floor === this.floor && (d.k === 'hit' || (d.k === 'land' && (!d.to || d.to === this.me)))) this.sim.friends.hear(from, d); return; }
      case 's': {
        const n = num(o.n, 0, 1e12); if (n === null || n <= this.last || o.floor !== this.floor || !this.sim || !this.ready) return; this.last = n;
        const g = (o.g ?? {}) as Record<string, unknown>; for (const id2 of this.cards.keys()) if (Object.hasOwn(g, id2)) this.sim.friends.show(id2, readAll<Body>(g[id2], readBody, 2));
        this.sim.friends.see(readAll(o.f, readBody, 120), readAll(o.t, readMark, 40), readAll(o.p, readShot, 60), num(o.w, 0, 15) ?? 0);
      }
    }
  }

  private n = 0;
  /** Called with real seconds, also while the window is hidden. */
  tick(dt: number): void {
    if (!this.on) return; this.clock += dt;
    for (const p of [...this.peers.values()]) if (this.clock - p.heard > SILENT) { p.link.send({ k: 'bye' }); p.link.close(); }
    if (!this.on) return; if ((this.beat -= dt) <= 0) { this.beat = 2; for (const p of this.peers.values()) p.link.send({ k: 'beat' }); }
    const { sim, floor } = this; if (!sim || !this.ready) return; const fr = sim.friends;
    for (const d of fr.out) this.tell({ k: 'd', from: 'h', floor, d: packDeed(d) }); fr.out.length = 0;
    if ((this.due -= dt) > 0) return; this.due = Math.max(0, this.due + EVERY);
    if (this.guest) { this.tell({ k: 's', floor, me: fr.mine() }, undefined, true); return; }
    const s = sim.state, g: Record<string, unknown> = { h: fr.mine() }; for (const [id, q] of fr.groups) g[id] = fr.rows(q);
    this.tell({ k: 's', floor, n: ++this.n, f: fr.monsters(), t: s.telegraphs.map(packMark), p: s.projectiles.map(packShot), w: fr.world(), g }, undefined, true);
  }
}
