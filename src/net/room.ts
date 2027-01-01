import type { DataConnection, Peer } from 'peerjs';
import { lay, type Link } from './link';

/**
 * Finding each other over the internet, by a short code. The free public PeerJS service, through its own client, carries the greeting;
 * Google's free address server tells each browser how it is seen from outside. From then on the game runs straight between the browsers.
 * No name and nothing about the player is given to either. There is no relay: some strict networks cannot be crossed.
 */
const ICE: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', LONG = 8, SPREAD = 'c7f1-', READY = 'ready';
export type Trouble = 'service' | 'nobody' | 'blocked';
const random = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => LETTERS[b % 32]).join('');
export const showCode = (c: string): string => `${c.slice(0, 4)}-${c.slice(4)}`;
/** What somebody typed, or null: small letters, spaces and the hyphen do not matter. */
export function tidyCode(t: string): string | null { const c = t.toUpperCase().replace(/[\s-]/g, ''); return c.length === LONG && [...c].every((q) => LETTERS.includes(q)) ? c : null; }

const within = <T>(p: Promise<T>, ms: number, or: T): Promise<T> => Promise.race([p, new Promise<T>((d) => setTimeout(() => d(or), ms))]);
/** Signs in at the service; null if it does not answer. */
async function sign(id: string): Promise<Peer | null> {
  let peer: Peer; try { const { Peer: P } = await import('peerjs'); peer = new P(id, { debug: 0, config: { iceServers: ICE } }); } catch { return null; }
  const ok = await within(new Promise<boolean>((d) => { peer.on('open', () => d(true)); peer.on('error', () => d(false)); }), 10000, false); if (!ok) { peer.destroy(); return null; } return peer;
}
/** Lays the game's channels over a fresh connection. Each side says when its own are there, so that no first word is lost. */
function over(c: DataConnection): Promise<Link | null> {
  return new Promise((ok) => {
    let l: ReturnType<typeof lay> | null = null, heard = false; const both = () => { if (l && heard) { const { link, open } = l; void open.then(() => ok(link)); } };
    const begin = () => { if (l || !c.peerConnection) return; l = lay(c.peerConnection, 100); void c.send(READY); both(); };
    c.on('data', (m) => { if (m === READY) { heard = true; both(); } }); c.on('error', () => ok(null)); c.on('close', () => { l?.link.close(); ok(null); }); if (c.open) begin(); else c.on('open', begin);
  });
}

export interface Room { code: string; close(): void }
/** Opens a door. Everybody who knows the code may knock; `come` gets each one as soon as they are connected. */
export async function openRoom(come: (l: Link) => void, may: () => boolean, ended: () => void): Promise<Room | null> {
  const code = random(LONG), peer = await sign(SPREAD + code); if (!peer) return null; let closed = false, tries = 0, knocking = 0, again: ReturnType<typeof setTimeout> | undefined;
  const shut = () => { closed = true; clearTimeout(again); peer.disconnect(); };
  peer.on('connection', async (c) => { if (closed || knocking >= 3 || !may()) { c.close(); return; } knocking++; const l = await within(over(c), 25000, null); knocking--; if (!l) c.close(); else if (closed) l.close(); else come(l); });
  // The line to the service may drop during a long evening. The players who are in do not need it.
  peer.on('open', () => { tries = 0; }); peer.on('error', () => {});
  peer.on('disconnected', () => { if (closed) return; if (++tries > 6) { shut(); ended(); return; } clearTimeout(again); again = setTimeout(() => { if (!closed && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 1500 * tries); });
  peer.on('close', () => { if (!closed) { shut(); ended(); } });
  return { code, close: shut };
}
/** Knocks at somebody's door. */
export async function enterRoom(code: string): Promise<Link | Trouble> {
  const peer = await sign(SPREAD + random(16)); if (!peer) return 'service';
  const no = new Promise<Trouble>((ok) => peer.on('error', (e) => ok(e.type === 'peer-unavailable' ? 'nobody' : e.type === 'webrtc' || e.type === 'browser-incompatible' ? 'blocked' : 'service')));
  const c = peer.connect(SPREAD + code, { reliable: true, serialization: 'json' }); if (!c) { peer.destroy(); return 'service'; }
  const r = await within<Link | Trouble>(Promise.race([over(c).then((l) => l ?? 'blocked' as const), no]), 30000, 'blocked');
  // Signing off leaves a connection that stands; `destroy` would cut it.
  if (typeof r === 'string') peer.destroy(); else peer.disconnect(); return r;
}
