// node sandbox/io-render.mjs [wavDir] : renders every cue and theme offline and prints level and spectrum figures
import { chromium } from 'playwright'; import { writeFileSync, mkdirSync } from 'node:fs';
const dir = process.argv[2]; const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] }); const p = await b.newPage(); await p.routeWebSocket(/.*/, () => {}); // no live reload mid-render
p.on('pageerror', (e) => console.log('[pageerror]', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('[error]', m.text()));
await p.goto('http://localhost:5172/sandbox/io-audio.html'); await p.waitForFunction('window.__ready');
const rows = []; const add = (n, r) => { rows.push(r); console.log(n.padEnd(20), String(r.peak).padStart(6), String(r.rms).padStart(7), String(r.loudMax).padStart(7), String(r.loudAvg).padStart(7), String(r.centroid).padStart(6), r.bands.padStart(12), String(r.dc).padStart(8), String(r.jump).padStart(5), r.bad, r.ms ? r.ms + 'ms' : ''); };
console.log('name'.padEnd(20), '  peak     rms loudMax loudAvg  centr  lo/lm/hm/hi       dc  jump nan');
const n = await p.evaluate(() => CUES.length); for (let i = 0; i < n; i++) { const [l, r] = await p.evaluate(async (i) => [CUES[i][0], await cue(...CUES[i])], i); add(l, r); }
for (const f of [1, 22, 75]) add('ambience ' + f, await p.evaluate((f) => ambience(f), f));
for (const [id, t] of [['title', 0], ['town', 0], ['town', 0.5], ['lake', 0], ['nave', 0], ['boss1', 0], ['boss1', 0.5], ['boss1', 1], ['boss22', 0], ['boss22', 0.5], ['boss22', 1], ['boss75', 0], ['boss75', 0.5], ['boss75', 1], ['victory', 0]]) add(`${id} ${t}`, await p.evaluate(([i, t]) => theme(i, t), [id, t]));
for (const id of ['title', 'town', 'lake', 'nave', 'victory']) add(id + ' 2nd pass', await p.evaluate((i) => theme(i, 0, 20, 0, 1), id));
add('brawl', await p.evaluate(() => brawl()));
if (dir) { mkdirSync(dir, { recursive: true }); for (const l of ['title 0', 'town 0', 'lake 0', 'nave 0', 'boss1 1', 'boss22 1', 'boss75 1', 'victory 0', 'brawl']) writeFileSync(`${dir}/${l.replace(/ /g, '-')}.wav`, Buffer.from(await p.evaluate((l) => wav(l), l), 'base64')); }
console.log('worst peak', Math.max(...rows.map((r) => r.peak)), 'bad samples', rows.reduce((a, r) => a + r.bad, 0)); await b.close();
