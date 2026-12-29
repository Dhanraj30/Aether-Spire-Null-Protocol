// node tools/play.mjs <floor> <prefix> : plays the real game in a browser and saves screenshots of each stage.
import { chromium } from 'playwright';
const [floor = '1', prefix = 'shots/play', port = '5170'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1344, height: 756 } });
const seen = new Set();
p.on('console', (m) => { const t = m.text().slice(0, 600); if (['error', 'warning'].includes(m.type()) && !seen.has(t)) { seen.add(t); console.log(`[${m.type()}]`, t); } });
p.on('pageerror', (e) => { const t = e.stack?.slice(0, 700); if (!seen.has(t)) { seen.add(t); console.log('[pageerror]', t); } });
const fps = () => p.evaluate(() => new Promise((d) => { let c = 0, worst = 0, last = performance.now(); const t0 = last; const f = () => { const n = performance.now(); worst = Math.max(worst, n - last); last = n; c++; n - t0 > 1500 ? d(`${Math.round(c * 1000 / (n - t0))} fps, worst ${worst.toFixed(0)} ms, draws ${window.__draws()}`) : requestAnimationFrame(f); }; requestAnimationFrame(f); }));
const shot = async (n) => { await p.screenshot({ path: `${prefix}-${n}.png` }); console.log(n, await fps()); };
const put = (x, z, yaw = 0) => p.evaluate(([x, z, yaw]) => { const s = game.sim.state; for (const e of [s.player, s.partner]) { e.x = x + (e === s.partner ? 1.8 : 0); e.z = z; e.yaw = yaw; } game.gcam.snap(s.player); }, [x, z, yaw]);
try {
  await p.goto(`http://localhost:${port}/?floor=${floor}`); await p.waitForFunction('window.__ready === true', null, { timeout: 90000 });
  await p.waitForTimeout(1500); await shot('title');
  await p.evaluate(() => { for (const f of [1, 22, 75]) game.growth.flags.add(`find-f${f}-sigil`); void game.begin(); }); await p.waitForFunction('!!game.sim && !!game.world', null, { timeout: 90000 }); await p.waitForTimeout(3500);
  await shot('town');
  await p.keyboard.press('Tab'); await p.waitForTimeout(600); await shot('menu'); await p.keyboard.press('Tab');
  await put(0, -53); await p.waitForTimeout(900); await shot('field');
  await put(0, -12); await p.waitForTimeout(2500); await shot('boss');
  await p.mouse.move(560, 300); await p.mouse.down(); await p.mouse.move(760, 460, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(260); await p.screenshot({ path: `${prefix}-slash.png` });
  await p.waitForTimeout(1200); await p.keyboard.press('k'); await p.waitForTimeout(520); await p.screenshot({ path: `${prefix}-zed.png` });
  await p.waitForTimeout(500); await p.keyboard.press('1'); await p.waitForTimeout(350); await shot('switch');
  await p.evaluate(() => { const b = game.sim.state.entities.find((e) => e.kind === 'boss'); b.hp = Math.min(b.hp, 5); }); await p.waitForTimeout(200);
  for (let i = 0; i < 12 && !(await p.evaluate(() => game.sim.state.floorCleared)); i++) { await p.keyboard.press('j'); await p.waitForTimeout(700); }
  await p.waitForTimeout(500); await p.screenshot({ path: `${prefix}-shatter.png` }); await p.waitForTimeout(2500); await shot('cleared');
  console.log('cleared', await p.evaluate(() => game.sim.state.floorCleared), 'zone', await p.evaluate(() => game.sim.state.zone));
} finally { await b.close(); }
