import type { CommandId } from '../core/types';
import { spoken } from '../audio/spoken';

/** What recognisers actually return for a shouted command. Real words come first, then the usual mishearings. */
const WORDS: Record<CommandId, string[]> = {
  switch: ['switch', 'switched', 'switches', 'switching', 'swish', 'which', 'witch', 'stitch', 'swift', 'twitch', 'swich', 'sweet', 'snitch', 'swap'],
  heal: ['heal', 'heals', 'healed', 'healing', 'heel', 'heels', "he'll", 'hill', 'hell', 'hail', 'hale', 'hero', 'potion', 'eel', 'kneel'],
  burst: ['burst', 'bursts', 'birst', 'first', 'bust', 'birth', 'worst', 'verse', 'purse', 'bursting', 'burr', 'thirst', 'brest', 'burt', 'cascade'],
};
const LOOKUP = new Map<string, CommandId>();
for (const id of Object.keys(WORDS) as CommandId[]) for (const w of WORDS[id]) LOOKUP.set(w, id);

/** Commands heard in a phrase, in order. Long sentences only count exact words: near misses are for short shouts. */
export function commandsIn(text: string): CommandId[] {
  const words = text.toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
  const strict = words.length > 4;
  const out: CommandId[] = [];
  for (const w of words) { const c = LOOKUP.get(w); if (c && (!strict || w.startsWith(c))) out.push(c); }
  return out;
}

/** Turns a stream of growing, self-correcting interim results into single commands. Pure, clock passed in. */
export class CommandFilter {
  private fired: number[] = []; private last: Partial<Record<CommandId, number>> = {};
  /** index: which utterance of the session. Call with every interim and final result. */
  next(index: number, text: string, t: number): CommandId[] {
    const found = commandsIn(text), done = this.fired[index] ?? 0, out: CommandId[] = [];
    for (let i = done; i < found.length; i++) {
      const c = found[i]; if (t - (this.last[c] ?? -1e9) < 650) continue;
      this.last[c] = t; out.push(c);
    }
    this.fired[index] = Math.max(done, found.length);
    return out;
  }
  newSession(): void { this.fired = []; }
}

interface Recogniser {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onstart: (() => void) | null; onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  start(): void; abort(): void;
}
export interface VoiceOptions { onCommand(c: CommandId): void; onStatus(s: 'off' | 'listening' | 'unsupported' | 'denied', heard?: string): void }

/**
 * Optional spoken commands through the browser's own recogniser. Nothing touches the microphone until start().
 * Some browsers send the audio to their vendor's servers to recognise it, which is why this stays opt-in.
 */
export class Voice {
  private r: Recogniser | null = null; private want = false; private live = false;
  private fails = 0; private timer = 0; private filter = new CommandFilter();
  constructor(private o: VoiceOptions) {}

  start(): void {
    if (this.want) return;
    const w = window as unknown as Record<string, (new () => Recogniser) | undefined>, C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!C) { this.o.onStatus('unsupported'); return; }
    this.want = true; this.fails = 0;
    try { this.r = this.build(new C()); } catch { this.want = false; this.o.onStatus('unsupported'); return; }
    this.open();
  }
  stop(): void {
    const was = this.want; this.want = false; clearTimeout(this.timer);
    try { this.r?.abort(); } catch { /* already stopped */ }
    this.r = null; this.live = false; if (was) this.o.onStatus('off');
  }

  private open(): void {
    if (!this.want || !this.r || this.live) return;
    try { this.r.start(); } catch { this.retry(); }
  }
  /** Recognisers end by themselves after silence. Restart at once if healthy, slower and slower if it keeps failing. */
  private retry(): void {
    if (!this.want) return;
    if (this.fails > 7) { this.stop(); return; }
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.open(), this.fails ? Math.min(8000, 250 * 2 ** this.fails) : 120);
  }
  private build(r: Recogniser): Recogniser {
    r.lang = 'en-US'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 3;
    r.onstart = () => { this.live = true; this.filter.newSession(); if (this.want) this.o.onStatus('listening'); };
    r.onend = () => { this.live = false; this.retry(); };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.want = false; clearTimeout(this.timer); this.o.onStatus('denied'); }
      else if (e.error === 'language-not-supported') { this.want = false; this.o.onStatus('unsupported'); }
      else if (e.error !== 'no-speech' && e.error !== 'aborted') this.fails++;
    };
    r.onresult = (e) => {
      this.fails = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const alts = Array.from(e.results[i], (a) => a.transcript);
        const text = alts.find((a) => commandsIn(a).length) ?? alts[0] ?? '';
        const t = performance.now(), echo = t < spoken.until ? commandsIn(spoken.text) : [];
        if (this.want) this.o.onStatus('listening', text.trim());
        for (const c of this.filter.next(i, text, t)) {
          // the speakers can only echo a line once; a second match is the player shouting along
          if (echo.includes(c)) { spoken.until = 0; echo.length = 0; continue; }
          if (this.want) this.o.onCommand(c);
        }
      }
    };
    return r;
  }
}
