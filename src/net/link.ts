/** A wire between two players. `send` with fast = true may be lost on the way; everything else arrives, in order. */
export interface Link { send(msg: unknown, fast?: boolean): void; close(): void; onMessage: (msg: unknown) => void; onClose: () => void }

/** Keeps what arrives before anybody listens: one side is always a moment earlier than the other. */
function ear(): { link: Link; take(m: unknown): void } {
  let f: ((m: unknown) => void) | null = null; const early: unknown[] = [];
  const link: Link = { send() {}, close() {}, onClose() {}, get onMessage() { return f ?? (() => {}); }, set onMessage(g) { f = g; for (const m of early.splice(0)) g(m); } };
  return { link, take: (m) => { if (f) f(m); else if (early.length < 50) early.push(m); } };
}

/** Two ends in one program, for tests. */
export function pair(): [Link, Link] {
  const a = ear(), b = ear(); let open = true;
  const join = (x: typeof a, y: typeof a) => { x.link.send = (m) => { if (open) y.take(JSON.parse(JSON.stringify(m))); }; x.link.close = () => { if (open) { open = false; x.link.onClose(); y.link.onClose(); } }; }; join(a, b); join(b, a); return [a.link, b.link];
}

/**
 * A code holds only what the other computer needs to find this one: two passwords made for this meeting, a fingerprint and addresses.
 * The full description is rebuilt from a fixed text, so nothing else can be slipped in.
 */
interface Card { u: string; p: string; f: string; s: 'o' | 'a'; c: [string, number, 'host' | 'srflx'][] }
const MARK = 'AS1', MAX = 65536;
export function toCode(sdp: string, offer: boolean): string {
  const get = (r: RegExp) => r.exec(sdp)?.[1] ?? '', c: Card['c'] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim)) if (c.length < 6) c.push([m[1], +m[2], m[3] as 'host']);
  const card: Card = { u: get(/^a=ice-ufrag:(\S+)/m), p: get(/^a=ice-pwd:(\S+)/m), f: get(/^a=fingerprint:sha-256 (\S+)/im).replace(/:/g, ''), s: offer ? 'o' : 'a', c };
  return `${MARK}.${btoa([card.s, card.u, card.p, card.f, ...c.map((q) => q.join('|'))].join(' ')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
export function fromCode(code: string, offer: boolean): string | null {
  const t = code.replace(/\s+/g, ''); if (!t.startsWith(MARK + '.') || t.length > 1500) return null;
  let part: string[]; try { part = atob(t.slice(MARK.length + 1).replace(/-/g, '+').replace(/_/g, '/')).split(' '); } catch { return null; }
  const [s, u, p, f, ...rest] = part; if (s !== (offer ? 'o' : 'a') || !/^[\w+/-]{4,64}$/.test(u ?? '') || !/^[\w+/-]{22,128}$/.test(p ?? '') || !/^[0-9A-F]{64}$/i.test(f ?? '')) return null;
  const line: string[] = []; for (const q of rest.slice(0, 6)) { const [ip, port, type] = q.split('|'); if (!/^[0-9a-fA-F.:]{3,45}$|^[0-9a-f-]{36}\.local$/.test(ip) || !/^\d{1,5}$/.test(port) || +port > 65535 || (type !== 'host' && type !== 'srflx')) return null; line.push(`a=candidate:${line.length + 1} 1 udp ${2122260223 - line.length * 256} ${ip} ${port} typ ${type}${type === 'srflx' ? ' raddr 0.0.0.0 rport 0' : ''}`); }
  if (!line.length) return null;
  return ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...line, `a=ice-ufrag:${u}`, `a=ice-pwd:${p}`, `a=fingerprint:sha-256 ${f.match(/../g)!.join(':').toUpperCase()}`, `a=setup:${offer ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n');
}

/** The game's two channels over a connection: `deeds` all arrive, in order; `sight` may be lost on the way. Both sides use the same numbers. */
export function lay(pc: RTCPeerConnection, first: number): { link: Link; open: Promise<void> } {
  const sure = pc.createDataChannel('deeds', { negotiated: true, id: first }), fast = pc.createDataChannel('sight', { negotiated: true, id: first + 1, ordered: false, maxRetransmits: 0 }); let done = false;
  const { link, take: hear } = ear(); link.close = () => { if (done) return; done = true; pc.close(); link.onClose(); }; link.send = (m, quick) => { const c = quick ? fast : sure; if (c.readyState !== 'open' || (quick && c.bufferedAmount > MAX)) return; try { c.send(JSON.stringify(m)); } catch { /* closing */ } };
  const take = (e: MessageEvent) => { if (typeof e.data !== 'string' || e.data.length > MAX) return; let m: unknown; try { m = JSON.parse(e.data); } catch { return; } hear(m); }; sure.onmessage = fast.onmessage = take; sure.onclose = () => link.close();
  pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') link.close(); });
  const open = new Promise<void>((ok) => { let n = 0; sure.onopen = fast.onopen = () => { if (++n === 2) ok(); }; }); return { link, open };
}

/** Straight from browser to browser. No server of anybody's takes part: the two codes are carried by the players themselves. */
function wire(): { pc: RTCPeerConnection; link: Link; open: Promise<void>; code(offer: boolean): Promise<string> } {
  const pc = new RTCPeerConnection({ iceServers: [] }), { link, open } = lay(pc, 0);
  const code = async (offer: boolean) => { await pc.setLocalDescription(offer ? await pc.createOffer() : await pc.createAnswer()); if (pc.iceGatheringState !== 'complete') await Promise.race([new Promise<void>((d) => { pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') d(); }; }), new Promise<void>((d) => setTimeout(d, 3000))]); return toCode(pc.localDescription!.sdp, offer); };
  return { pc, link, open, code };
}
export interface Invite { code: string; link: Link; open: Promise<void>; /** False: that is not an answer to an invitation. */ answer(code: string): Promise<boolean> }
export async function invite(): Promise<Invite> {
  const w = wire(), code = await w.code(true);
  return { code, link: w.link, open: w.open, async answer(t) { const sdp = fromCode(t, false); if (!sdp || w.pc.signalingState !== 'have-local-offer') return false; try { await w.pc.setRemoteDescription({ type: 'answer', sdp }); return true; } catch { return false; } } };
}
export async function accept(t: string): Promise<{ code: string; link: Link; open: Promise<void> } | null> {
  const sdp = fromCode(t, true); if (!sdp) return null; const w = wire(); try { await w.pc.setRemoteDescription({ type: 'offer', sdp }); return { code: await w.code(false), link: w.link, open: w.open }; } catch { w.link.close(); return null; }
}
