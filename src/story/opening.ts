import type { Bus } from '../core/bus';
import { LAYOUT, MEET, NAMES, placeAt } from '../core/data';
import type { Shot } from '../core/cine';
import type { Entity } from '../core/types';
import type { Sim } from '../combat/sim';
import type { Growth } from '../growth/growth';
import type { Dialogue } from '../ui/types';
import { HOME, ledger, meeting, ON_THE_WAY } from './lines';

/** What the opening needs from the game. */
export interface Scene {
  film(shots: Shot[], done: () => void): void;
  talk(who: Entity, d: Dialogue): void;
  /** A film or a conversation is on. */
  busy(): boolean;
}
type Beat = 'arrive' | 'sign' | 'walk' | 'watch' | 'fight' | 'meet' | 'done';

/** From waking up in the square to walking on as two. One beat follows another; every beat can be picked up again from a saved climb. */
export class Opening {
  beat: Beat;
  private wait = 0; private quiet = 0; private spoken = 0; private last = '';
  constructor(private bus: Bus, private g: Growth, private sim: Sim, private scene: Scene) {
    this.beat = g.joined ? 'done' : g.flags.has('ledger') ? 'walk' : 'arrive'; this.wait = this.beat === 'arrive' ? 0 : 0.4;
  }
  private npc(name: string): Entity | undefined { return this.sim.state.entities.find((e) => e.name === name && e.kind === 'npc'); }

  update(dt: number): void {
    const { g, sim, scene } = this, s = sim.state, p = s.player, q = s.partner;
    if (this.beat === 'done') { this.along(dt); return; }
    if (scene.busy() || s.playerDown || (this.wait -= dt) > 0) return;
    switch (this.beat) {
      case 'arrive': this.beat = 'sign'; this.wait = 0.5; scene.film(ARRIVAL, () => { const n = this.npc(NAMES.registrar); if (n) scene.talk(n, ledger(g)); }); break;
      // Reached once the talk is over, however it ended.
      case 'sign': g.step('ledger'); this.beat = 'walk'; break;
      case 'walk':
        if (g.flags.has('ledger') && p.z > -62 && Math.abs(p.x) < 12) { this.beat = 'watch'; sim.hold(true); scene.film(onTheRoad(q.name, g.state.lead === 'hero'), () => {}); }
        break;
      case 'watch': this.beat = 'fight'; this.bus.emit('toast', { text: `Help ${q.name}. Drag to draw a cut, Space to dodge`, tone: 'info' }); break;
      case 'fight': {
        const near = s.entities.some((e) => e.kind === 'mob' && e.alive && Math.hypot(e.x - MEET.x, e.z - MEET.z) < 11);
        this.quiet = near ? 0 : this.quiet + dt;
        if (this.quiet > 0.9 && q.alive && Math.hypot(p.x - q.x, p.z - q.z) < 7) { sim.hold(false); this.beat = 'meet'; this.wait = 0.4; scene.talk(q, meeting(g)); }
        break;
      }
      case 'meet':
        sim.join(); g.step('joined'); this.beat = 'done'; this.spoken = 6;
        this.bus.emit('joined', { name: q.name }); break;
    }
  }
  /** The two talk as they walk, once at each place. */
  private along(dt: number): void {
    const { g, sim } = this, s = sim.state, p = s.player; if ((this.spoken -= dt) > 0 || s.alone) return;
    const id = placeAt(s.floor, p.x, p.z, s.zone).id;
    if (s.floor === 1 && id === 'village' && g.flags.has('opening') && !g.flags.has('home')) { g.step('home'); this.bus.emit('toast', { text: HOME(g), tone: 'gold' }); }
    if (id !== this.last) { this.last = id; this.said = 0; this.spoken = 1.6; return; }
    const l = ON_THE_WAY.find((w) => w.floor === s.floor && w.place === id), flag = `way-${s.floor}-${id}`; if (!l || g.flags.has(flag) || !s.partner.alive || s.partner.armed || this.scene.busy()) return;
    const n = this.said; this.said++; this.bus.emit('callout', { who: s.partner.name, text: l.text[n].replace('{me}', p.name), tone: 'calm' }); this.spoken = 4.5;
    if (this.said >= l.text.length) { g.flags.add(flag); this.said = 0; }
  }
  private said = 0;
}

const S = LAYOUT.spawn;
const ARRIVAL: Shot[] = [
  { from: [-15, 19, -112], to: [-5, 13, -103], look: [2, 9, -40], lookTo: [2, 6, -45], dur: 5.4, fov: 0.85, say: 'The Spire keeps one rule. It opens upwards, and only to those who walk.' },
  { from: [9, 3.4, -68], to: [6.4, 2.4, -71], look: [-2, 1.2, -84], dur: 4.2, fov: 0.7, say: 'Every climb begins here, in the Celestial Market, with a name in a book.' },
  { from: [S.x + 1.9, 1.35, S.z + 3.1], to: [S.x + 1.2, 1.5, S.z + 2.3], look: [S.x - 0.35, 1.35, S.z], dur: 3.4, fov: 0.62, say: 'Today it is yours.' },
];
const onTheRoad = (who: string, she: boolean): Shot[] => [
  { from: [5.4, 1.5, -52.5], to: [4.2, 1.25, -50.5], look: [MEET.x, 1.15, MEET.z], dur: 3.1, fov: 0.62, who, say: 'Behind me are houses. You can have the road, not the houses.' },
  { from: [-3.6, 2.7, -38.2], to: [-2.6, 2.3, -39.4], look: [MEET.x, 0.9, MEET.z - 1], dur: 2.9, fov: 0.74, who, say: `You, by the arch! Can you use that sword, or is it for show?` },
  { from: [0.9, 1.9, -61.5], to: [0.6, 1.8, -59.5], look: [MEET.x, 1, MEET.z], dur: 1.9, fov: 0.6, say: she ? 'She does not wait for an answer.' : 'He does not wait for an answer.' },
];
/** Where the two leads stand at the start of a climb that has no second line yet. */
export const POST = MEET;
