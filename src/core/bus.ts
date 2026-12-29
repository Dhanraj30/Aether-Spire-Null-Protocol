import type { GameEvents } from './types';
type Fn<T> = (e: T) => void;
export class Bus {
  private m = new Map<keyof GameEvents, Set<Fn<any>>>();
  on<K extends keyof GameEvents>(k: K, f: Fn<GameEvents[K]>): () => void {
    let s = this.m.get(k); if (!s) this.m.set(k, (s = new Set()));
    s.add(f); return () => s!.delete(f);
  }
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]): void { this.m.get(k)?.forEach((f) => f(e)); }
}
