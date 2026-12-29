// node tools/talk.mjs <port> <floor> <outdir> <name>[:lyra][:dx,dz] ... : opens a conversation with each person and saves a picture.
import { chromium } from 'playwright';
const [port, floor, out, ...who] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1344, height: 756 } }), seen = new Set();
const log = (k, t) => { if (!seen.has(t)) { seen.add(t); console.log(k, t); } };
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log(`[${m.type()}]`, m.text().slice(0, 400)); }); p.on('pageerror', (e) => log('[pageerror]', e.stack?.slice(0, 600)));
try {
  await p.goto(`http://localhost:${port}/?floor=${floor}`); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 });
  await p.evaluate(() => void game.begin()); await p.waitForFunction('game.sim && game.sim.state.time > 1', null, { timeout: 60000 });
  for (const w of who) {
    const [name, ...o] = w.split(':'), lyra = o.includes('lyra'), off = o.find((q) => q.includes(',')), tag = o.find((q) => q.startsWith('as='))?.slice(3) ?? name.toLowerCase().replace(/\W/g, '') + (lyra ? '-lyra' : '');
    const at = await p.evaluate(([name, off]) => { const n = game.sim.state.entities.find((e) => e.kind === 'npc' && e.name === name), [dx, dz] = off ? off.split(',').map(Number) : [Math.sin(n.yaw) * 1.7, Math.cos(n.yaw) * 1.7]; game.sim.place(n.x + dx, n.z + dz, Math.atan2(-dx, -dz)); game.gcam.snap(game.sim.state.player); return [n.x, n.z]; }, [name, off]);
    await p.waitForTimeout(500);
    if (lyra !== await p.evaluate(() => game.sim.state.player.archetype === 'vanguard')) { await p.keyboard.press('x'); await p.waitForTimeout(700); }
    const ms = await p.evaluate(() => { const t = performance.now(); game.interact(); return performance.now() - t; });
    await p.waitForTimeout(250); await p.screenshot({ path: `${out}/talk-${tag}-in.png` }); await p.waitForTimeout(1100); await p.screenshot({ path: `${out}/talk-${tag}.png` });
    console.log(tag, at, `frame ${ms.toFixed(1)} ms`, 'typing', await p.evaluate(() => game.ui.dialogueTyping));
    if (o.includes('end')) { for (let i = 0; i < 8 && !(await p.$('.as-chs')); i++) { await p.keyboard.press('e'); await p.waitForTimeout(120); } await p.waitForTimeout(600); await p.screenshot({ path: `${out}/talk-${tag}-choice.png` }); }
    await p.keyboard.press('Escape'); await p.waitForTimeout(220); await p.screenshot({ path: `${out}/talk-${tag}-out.png` }); await p.waitForTimeout(700);
    console.log('closed', await p.evaluate(() => !game.ui.dialogueOpen), 'fov', await p.evaluate(() => +game.gcam.cam.fov.toFixed(2)));
  }
} finally { await b.close(); }
