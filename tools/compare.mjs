// node tools/compare.mjs <port> <outdir> <floor> <name:x,z,yaw[,camTurn]>... : each place in the real game with the character light, near camera and sharper picture off, then on. Same browser, sharp picture held.
import { chromium } from 'playwright';
const [port, out, floor, ...spots] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1344, height: 756 }, deviceScaleFactor: 2 }), seen = new Set();
const log = (k, t) => { if (!seen.has(t)) { seen.add(t); console.log(k, t); } };
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log(`[${m.type()}]`, m.text().slice(0, 500)); }); p.on('pageerror', (e) => log('[pageerror]', e.stack?.slice(0, 600)));
try {
  await p.goto(`http://localhost:${port}/?floor=${floor}`); await p.waitForFunction('window.__ready === true', null, { timeout: 90000 });
  await p.evaluate(() => void game.begin()); await p.waitForFunction('game.sim && game.sim.state.time > 1', null, { timeout: 90000 });
  await p.evaluate(() => game.pace.keepSharp(true));
  for (const s of spots) {
    const [name, v] = s.split(':'), [x, z, yaw, turn = 0] = v.split(',').map(Number);
    for (const on of [false, true]) {
      await p.evaluate(([x, z, yaw, turn, on]) => { game.gfx.set('figure', on ? undefined : 0); game.stage.engine.setHardwareScalingLevel(on ? 1 / 1.5 : 1 / 1.25); game.gcam.roam = on ? { dist: 4, height: 2.02 } : { dist: 5, height: 2.35 }; game.sim.place(x, z, yaw); const g = game.gcam; g.snap(game.sim.state.player); g.yaw += turn; }, [x, z, yaw, turn, on]);
      await p.waitForTimeout(2600); await p.screenshot({ path: `${out}/${name}-${on ? 'after' : 'before'}.png` });
    }
    const f = await p.evaluate(() => new Promise((d) => { let c = 0; const t0 = performance.now(); const f = () => { c++; const t = performance.now() - t0; t > 1500 ? d(Math.round(c * 1000 / t)) : requestAnimationFrame(f); }; f(); }));
    console.log(name, 'fps', f);
  }
} finally { await b.close(); }
