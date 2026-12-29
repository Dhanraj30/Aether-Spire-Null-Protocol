// node tools/probe.mjs <floor> <x> <z> <out.png> "<js>" : start the game, stand somewhere, run js, take a screenshot.
import { chromium } from 'playwright';
const [floor, x, z, out, js, port = '5170'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1344, height: 756 } });
p.on('pageerror', (e) => console.log('[pageerror]', e.stack?.slice(0, 500)));
try {
  await p.goto(`http://localhost:${port}/?floor=${floor}`); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 });
  await p.evaluate(() => void game.begin()); await p.waitForFunction('!!game.sim && !!game.world', null, { timeout: 60000 }); await p.waitForTimeout(2200);
  await p.evaluate(([x, z]) => { const s = game.sim.state; s.player.x = +x; s.player.z = +z; s.partner.x = +x + 1.8; s.partner.z = +z; s.player.yaw = 0; game.gcam.snap(s.player); }, [x, z]);
  await p.waitForTimeout(900); if (js) console.log(JSON.stringify(await p.evaluate(js), null, 1)); await p.waitForTimeout(150); await p.screenshot({ path: out });
} finally { await b.close(); }
