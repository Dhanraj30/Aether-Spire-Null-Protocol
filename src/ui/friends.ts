import './friends.css';
import { type Camera, Matrix, Vector3 } from '@babylonjs/core';
import type { Entity } from '../core/types';
import type { Coop } from '../net/coop';
import { accept, invite, type Invite } from '../net/link';
import { enterRoom, openRoom, showCode, tidyCode, type Room } from '../net/room';

/** Inviting and joining: over the internet with one short code, or on one Wi-Fi with two long ones and no service at all. */
export class FriendsPanel {
  private el = document.createElement('div'); open = false; private page: 'start' | 'room' | 'enter' | 'host' | 'join' = 'start'; private room: Room | null = null; private inv: Invite | null = null; private note = ''; private run = 0;
  constructor(host: HTMLElement, private coop: Coop, private o: { may(): string | null; closed(): void }) {
    this.el.className = 'as-fr'; this.el.dataset.ui = '1'; this.el.innerHTML = '<div role="dialog" aria-modal="true" aria-label="Play with friends"></div>'; host.append(this.el);
    // While somebody types here, the game does not listen.
    for (const n of ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'wheel']) this.el.addEventListener(n, (e) => { if (n === 'keydown' && (e as KeyboardEvent).key === 'Escape') this.toggle(false); e.stopPropagation(); });
    this.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target as HTMLElement).matches('input')) this.box.querySelector<HTMLElement>('[data-a=enter]')?.click(); });
    this.el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b) void this.act(b.dataset.a!, b); else if (e.target === this.el) this.toggle(false); });
  }
  toggle(on = !this.open): void { if (on === this.open) return; this.open = on; this.el.classList.toggle('on', on); if (on) { this.note = ''; if (!this.inv) this.page = this.room && !this.coop.on ? 'room' : 'start'; this.draw(); } else this.o.closed(); }
  /** Somebody came or went. */
  refresh(): void { if (this.coop.guest) this.shut(); if (this.open && !this.inv && !['join', 'enter', 'room'].includes(this.page)) this.draw(); }
  private shut(): void { this.room?.close(); this.room = null; }
  private get box(): HTMLElement { return this.el.firstElementChild as HTMLElement; }
  private say(t: string): void { this.note = t; const q = this.box.querySelector('.say'); if (q) q.textContent = t; }
  private draw(): void {
    const c = this.coop, on = c.on, close = '<button class="q" data-a="close">Close</button>', say = '<div class="say" role="status"></div>'; let h = '<h3>Play with friends</h3>';
    if (this.page === 'host') h += `<ol><li>Send this code to your friend, in any chat.<textarea readonly data-t="mine" aria-label="Your invitation code"></textarea><button data-a="copy">Copy the code</button></li><li>They send a code back. Paste it here.<textarea data-t="theirs" aria-label="Your friend's answer" spellcheck="false"></textarea><button data-a="connect">Connect</button></li></ol>${say}<button class="q" data-a="back">Back</button>`;
    else if (this.page === 'join') h += `<ol><li>Paste the code your friend sent you.<textarea data-t="theirs" aria-label="Your friend's invitation" spellcheck="false"></textarea><button data-a="answer">Make my answer</button></li><li data-two hidden>Send this answer back. You join as soon as your friend pastes it.<textarea readonly data-t="mine" aria-label="Your answer code"></textarea><button data-a="copy">Copy the answer</button></li></ol>${say}<button class="q" data-a="back">Back</button>`;
    else if (this.page === 'room') h += `<p>Send this code to your friends, in any chat. The door stays open while you play.</p><output class="code" data-code></output>${say}<button data-a="code">Copy the code</button><button class="q" data-a="shut">Close the door</button>${close}`;
    else if (this.page === 'enter') h += `<p>Type the code your friend sent you.</p><input data-t="code" aria-label="Your friend's code" placeholder="ABCD-2345" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false">${say}<button data-a="enter">Join</button><button class="q" data-a="back">Back</button>`;
    else if (on) h += `<ul>${c.friends.map(() => '<li></li>').join('')}</ul>${c.guest ? '<p>You are a guest. Your friend chooses the floor, and everything you win is yours to keep.</p>' : ''}${say}${c.guest || c.full ? '' : `<button data-a="room">${this.room ? 'Show the code' : 'Invite one more'}</button>`}<button class="q" data-a="leave">${c.guest ? 'Leave' : 'End the visit'}</button>${close}`;
    else h += `<p>Up to four players fight side by side, each with their own partner.</p>${say}<button data-a="room">Invite a friend</button><button data-a="go">Join a friend</button>${close}<p class="fine">This uses the free connection services of PeerJS and Google. They, and the friends you play with, can see your internet address.</p><p class="fine">On the same Wi-Fi you can also connect without any service: <button class="t" data-a="host">invite</button> or <button class="t" data-a="join">join</button>.</p>`;
    this.box.innerHTML = h; [...this.box.querySelectorAll('ul li')].forEach((li, i) => { const q = c.friends[i]; li.textContent = `${q.card.name}${q.id === 'h' ? ', host' : ''}`; }); if (this.room) { const q = this.box.querySelector('[data-code]'); if (q) q.textContent = showCode(this.room.code); } this.say(this.note); this.box.querySelector<HTMLElement>('input,textarea:not([readonly]),button')?.focus();
  }
  private area(n: string): HTMLTextAreaElement { return this.box.querySelector<HTMLTextAreaElement>(`[data-t="${n}"]`)!; }
  private drop(): void { this.run++; if (this.inv) { const l = this.inv.link; this.inv = null; l.close(); } }
  private async act(a: string, b: HTMLButtonElement): Promise<void> {
    const why = ['host', 'join', 'room', 'go', 'enter'].includes(a) ? this.o.may() : null; if (why) { this.say(why); return; } const mine = a === 'close' || a === 'copy' ? this.run : ++this.run;
    switch (a) {
      case 'close': this.toggle(false); return;
      case 'back': this.drop(); this.page = 'start'; this.note = ''; this.draw(); return;
      case 'leave': this.shut(); this.coop.leave(); this.page = 'start'; this.draw(); return;
      case 'copy': { const t = this.area('mine'); t.select(); try { await navigator.clipboard.writeText(t.value); this.say('Copied.'); } catch { this.say('Press Cmd+C or Ctrl+C to copy.'); } return; }
      case 'go': this.page = 'enter'; this.note = ''; this.draw(); return;
      case 'shut': this.shut(); this.page = 'start'; this.note = ''; this.draw(); return;
      case 'code': if (this.room) try { await navigator.clipboard.writeText(showCode(this.room.code)); this.say('Copied.'); } catch { this.say('Select the code and copy it.'); } return;
      case 'room': {
        const run = this.run; this.page = 'room'; this.note = this.room ? 'Waiting for friends…' : 'Opening the door…'; this.draw(); if (this.room) return;
        const r = await openRoom((l) => { if (this.coop.welcome(l)) { this.page = 'start'; this.note = ''; if (this.open) this.toggle(false); } if (this.coop.full) this.shut(); }, () => !this.coop.guest && !this.coop.full, () => { this.room = null; if (this.open && this.page === 'room') { this.page = 'start'; this.note = 'The connection service has gone. Invite again for a new code.'; this.draw(); } });
        if (run !== this.run || this.coop.guest) { r?.close(); return; } if (!r) { this.page = 'start'; this.note = 'The connection service does not answer. Try again in a minute, or use the same Wi-Fi.'; this.draw(); return; }
        this.room = r; this.note = 'Waiting for friends…'; this.draw(); return;
      }
      case 'enter': {
        const code = tidyCode(this.box.querySelector('input')!.value); if (!code) { this.say('A code has eight letters and numbers, like ABCD-2345.'); return; } b.disabled = true; this.say('Knocking…');
        const r = await enterRoom(code).catch(() => 'service' as const); if (mine !== this.run) { if (typeof r !== 'string') r.close(); return; } b.disabled = false;
        if (r === 'nobody') this.say('Nobody answers at this code. Is your friend still waiting?'); else if (r === 'service') this.say('The connection service does not answer. Try again in a minute, or use the same Wi-Fi.'); else if (r === 'blocked') this.say('Found your friend, but one of the two networks blocks the connection. Try another network.'); else { this.page = 'start'; this.note = ''; if (this.coop.visit(r)) this.toggle(false); } return;
      }
      case 'join': this.page = 'join'; this.note = ''; this.draw(); return;
      case 'host': {
        this.drop(); const run = this.run; this.page = 'host'; this.note = 'Making a code…'; this.draw();
        try { const i = await invite(); if (run !== this.run) { i.link.close(); return; } this.inv = i; this.area('mine').value = i.code; this.say(''); void i.open.then(() => { if (this.inv !== i) return; this.inv = null; this.page = 'start'; this.note = ''; if (this.coop.welcome(i.link)) this.toggle(false); }); } catch { this.say('This browser cannot connect to other players.'); } return;
      }
      case 'connect': { const i = this.inv; if (!i) return; const ok = await i.answer(this.area('theirs').value); if (!ok) { this.say('That is not an answer to this code. Ask your friend to copy it again.'); return; } this.wait(mine); return; }
      case 'answer': {
        b.disabled = true; this.say('Making your answer…'); const r = await accept(this.area('theirs').value).catch(() => null); if (mine !== this.run) { r?.link.close(); return; } b.disabled = false;
        if (!r) { this.say('That is not an invitation. Ask your friend to copy the whole code.'); return; }
        this.box.querySelector<HTMLElement>('[data-two]')!.hidden = false; this.area('mine').value = r.code; this.say('Waiting for your friend…'); void r.open.then(() => { this.page = 'start'; this.note = ''; if (this.coop.visit(r.link)) this.toggle(false); }); return;
      }
    }
  }
  private wait(run: number): void { this.say('Connecting…'); setTimeout(() => { if (this.open && run === this.run && this.inv) this.say('No connection yet. Are both computers on the same Wi-Fi? If so, go back and try with a new code.'); }, 12000); }
}

/** The friends' names above their heads. */
export class Tags {
  private tags = new Map<number, HTMLElement>(); private v = new Vector3(); private at = new Vector3();
  constructor(private host: HTMLElement) {}
  update(list: Entity[], height: (e: Entity) => number, cam: Camera, hide: boolean): void {
    for (const [id, t] of this.tags) if (!list.some((e) => e.id === id)) { t.remove(); this.tags.delete(id); }
    const en = cam.getEngine(), w = innerWidth, h = innerHeight; for (const e of list) {
      let t = this.tags.get(e.id); if (!t) { t = document.createElement('div'); t.className = 'as-tag'; this.host.append(t); this.tags.set(e.id, t); } if (t.textContent !== e.name) t.textContent = e.name;
      this.at.set(e.x, height(e) + (e.air ?? 0) + (e.alive ? 2.05 : 1), e.z); Vector3.ProjectToRef(this.at, Matrix.IdentityReadOnly, cam.getScene().getTransformMatrix(), cam.viewport.toGlobal(en.getRenderWidth(), en.getRenderHeight()), this.v);
      const x = this.v.x * (w / en.getRenderWidth()), y = this.v.y * (h / en.getRenderHeight()), far = Vector3.Distance(cam.globalPosition, this.at), on = !hide && this.v.z > 0 && this.v.z < 1 && far < 60 && x > 0 && x < w && y > 0 && y < h;
      t.style.display = on ? '' : 'none'; if (on) { t.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; t.classList.toggle('down', !e.alive); }
    }
  }
}
