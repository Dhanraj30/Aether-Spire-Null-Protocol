// node sandbox/io-live.mjs : the live audio path under load, and the voice wrapper against a scripted recogniser
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'chromium', headless: true }); const p = await b.newPage(); await p.routeWebSocket(/.*/, () => {});
const err = []; p.on('pageerror', (e) => err.push(e.message)); let fail = 0; const ok = (n, v, x = '') => { if (!v) fail++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
await p.goto('http://localhost:5172/sandbox/io-live.html'); await p.waitForFunction('window.__ready');
ok('silent and context-free before unlock', await p.evaluate(() => { bus.emit('levelUp', { level: 2 }); audio.setMood('boss1', 1); audio.setTension(0.4); audio.heartbeat(true); audio.update(s, 0.016); return audio.ctx === null; }));
await p.evaluate(() => { go.onclick = async () => { const t = performance.now(); const q = audio.unlock(); window.sync = performance.now() - t; await q; window.unlocked = true; }; }); await p.click('#go'); await p.waitForFunction('window.unlocked');
ok('unlocks from a click', await p.evaluate(() => audio.ctx.state === 'running'), 'blocking setup ' + Math.round(await p.evaluate(() => window.sync)) + ' ms');
const run = await p.evaluate(async () => {
  const an = audio.ctx.createAnalyser(); an.fftSize = 32768; audio.g.master.connect(an); const buf = new Float32Array(32768); let peak = 0, worst = 0, sum = 0, n = 0, seq = 1;
  const tick = audio.tick; let tw = 0, tn = 0, ts = 0; // time the scheduler too, called by hand as well as by its timer
  const ev = [() => bus.emit('hit', { attacker: 1, target: 3, amount: 9, x: 3, y: 1, z: 1, heavy: seq % 2 === 0, skill: 'zed' }), () => bus.emit('parry', { x: 1, y: 1, z: 1, streak: seq % 15, by: 'player' }), () => bus.emit('playerHit', { amount: 30, hp: 50, by: 3 }), () => bus.emit('windup', { id: 3, attack: 'slam', dur: 1 }), () => bus.emit('death', { id: 9, archetype: 'shardling', kind: 'mob', x: 1, z: 1 }), () => bus.emit('step', { surface: 'stone' }), () => bus.emit('burst', {}), () => bus.emit('bossPhase', { id: 3, phase: 2 }), () => bus.emit('warp', { ok: false }), () => bus.emit('warp', { ok: true }), () => bus.emit('pickup', { id: 1, kind: 'heal', x: 0, z: 0 }), () => bus.emit('heal', { amount: 1, hp: 1 }), () => bus.emit('callout', { who: 'Lyra', text: 'Switch!', tone: 'warn' })];
  const moods = [['boss1', 1], ['boss75', 75], ['town', 22], ['field', 22], ['boss22', 22], ['victory', 22], ['title', 1]];
  audio.setSpeech(true);
  const t0 = performance.now(); let f = 0;
  while (performance.now() - t0 < 14000) {
    await new Promise(requestAnimationFrame); const a = performance.now();
    if (f % 5 === 0) ev[(f / 5) % ev.length](); if (f % 120 === 0) { const m = moods[(f / 120) % moods.length]; audio.setMood(...m); } if (f % 40 === 0) { s.timeScale = s.timeScale < 1 ? 1 : 0.3; s.player.action = { name: 'skill', variant: 'cross', t: 0, dur: 0.6, seq: seq++ }; s.entities[2].action = { name: 'attack', t: 0, dur: 1, seq }; }
    s.player.action.t += 0.016; audio.setTension((f % 200) / 200); audio.update(s, 0.016); const d = performance.now() - a; worst = Math.max(worst, d); sum += d; n++; f++;
    const c = performance.now(); tick(); const e = performance.now() - c; tw = Math.max(tw, e); ts += e; tn++;
    if (f % 20 === 0) { an.getFloatTimeDomainData(buf); for (const v of buf) { if (!Number.isFinite(v)) peak = NaN; peak = Math.max(peak, Math.abs(v)); } }
  }
  return { frames: f, avg: +(sum / n).toFixed(3), worst: +worst.toFixed(1), tickAvg: +(ts / tn).toFixed(3), tickWorst: +tw.toFixed(1), prePeak: peak, old: audio.old.length, state: audio.ctx.state };
});
ok('event storm', run.avg < 1 && run.state === 'running' && run.prePeak > 0.05, JSON.stringify(run));
ok('dispose is clean', await p.evaluate(() => { audio.dispose(); audio.dispose(); bus.emit('levelUp', { level: 3 }); audio.setMood('town', 1); return audio.ctx === null; }));
// voice
const v = await p.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}, make = () => { const c = [], st = []; return { c, st, v: new Voice({ onCommand: (x) => c.push(x), onStatus: (x, h) => st.push(h ? x + ':' + h : x) }) }; };
  window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; let m = make(); m.v.start(); m.v.stop(); out.unsupported = m.st;
  let last, starts = 0; class R { start() { starts++; last = this; setTimeout(() => this.onstart?.()); } abort() { setTimeout(() => this.onend?.()); } say(i, t) { const r = []; r[i] = Object.assign([{ transcript: t }], { isFinal: false }); this.onresult({ resultIndex: i, results: r }); } }
  window.webkitSpeechRecognition = R; spoken.until = 0; m = make(); m.v.start(); await wait(20); last.say(0, 'which'); last.say(0, 'switch'); last.say(0, 'switch heel'); out.commands = [...m.c];
  await wait(700); m.c.length = 0; spoken.text = 'Switch!'; spoken.until = performance.now() + 5000; last.say(1, 'switch'); await wait(700); last.say(2, 'switch'); out.echo = [...m.c];
  last.onend(); await wait(200); out.restarts = starts; last.onerror({ error: 'network' }); last.onend(); await wait(200); out.backedOff = starts; await wait(450); out.after = starts;
  last.onerror({ error: 'not-allowed' }); last.onend(); await wait(300); out.denied = [m.st.at(-1), starts]; m.v.stop(); m = make(); m.v.start(); await wait(20); m.v.stop(); await wait(20); out.stopped = m.st; return out;
});
ok('voice: unsupported reported, no throw', v.unsupported.join() === 'unsupported'); ok('voice: revised results fire once', v.commands.join() === 'switch,heal', v.commands.join()); ok('voice: ignores the partner once, then hears the player', v.echo.join() === 'switch', v.echo.join()); ok('voice: restarts, then backs off', v.restarts === 2 && v.backedOff === 2 && v.after === 3, JSON.stringify(v)); ok('voice: denied stops retrying', v.denied[0] === 'denied' && v.denied[1] === 3); ok('voice: stop', v.stopped.at(-1) === 'off');
ok('no page errors', !err.length, err.join(' | ')); console.log(fail ? fail + ' FAILED' : 'all passed'); await b.close();
