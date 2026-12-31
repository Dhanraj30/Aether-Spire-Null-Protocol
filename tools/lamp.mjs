// node tools/lamp.mjs <port> <outdir>: plays the Climber's quest at the crossroads and the abbey, breaks the jars, and takes pictures on the way.
import { chromium } from 'playwright';
const [port, out] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1344, height: 756 }, deviceScaleFactor: 2 }), seen = new Set();
const log = (k, t) => { if (!seen.has(t)) { seen.add(t); console.log(k, t); } };
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) log(`[${m.type()}]`, m.text().slice(0, 300)); });
p.on('pageerror', (e) => log('[pageerror]', e.stack?.slice(0, 500)));
const wait = (ms) => p.waitForTimeout(ms), shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const at = (x, z, yaw) => p.evaluate(([x, z, yaw]) => { game.sim.place(x, z, yaw); game.gcam.snap(game.sim.state.player); }, [x, z, yaw]);
const quest = () => p.evaluate(() => JSON.stringify([...game.growth.flags].filter((f) => /^lamp/.test(f))));
const fps = () => p.evaluate(() => new Promise((d) => {
  let c = 0; const t0 = performance.now();
  const f = () => { c++; const t = performance.now() - t0; if (t > 1500) d(`${Math.round(c * 1000 / t)} fps, ${window.__draws()} draws`); else requestAnimationFrame(f); }; f();
}));
/** Talks until choices appear, takes one, and reads on to the end. */
const talk = async (pick, name) => {
  await p.evaluate(() => void game.interact()); await wait(1300); await shot(name);
  for (let i = 0; i < 14 && await p.evaluate(() => game.ui.dialogueOpen); i++) {
    const c = await p.$$('.as-ch'); if (c.length) await c[pick].click(); else await p.keyboard.press('e'); await wait(160);
  }
  console.log('dialogue closed', await p.evaluate(() => !game.ui.dialogueOpen), await quest());
};
try {
  await p.goto(`http://localhost:${port}/?go=crossroads`);
  await p.waitForFunction('window.__ready === true', null, { timeout: 40000 }); await p.evaluate(() => void game.begin()); await p.waitForFunction('game.sim && game.sim.state.time > 1 && game.world.settled()', null, { timeout: 40000 });
  await wait(1500); await p.evaluate(() => game.pace.keepSharp(true));
  const c = await p.evaluate(() => { const n = game.sim.state.entities.find((e) => e.name === 'The Climber'); return [n.x, n.z, n.yaw]; });
  const f = (d, s = 0) => [c[0] + Math.sin(c[2]) * d + Math.cos(c[2]) * s, c[1] + Math.cos(c[2]) * d - Math.sin(c[2]) * s];
  await at(...f(3.4, 0.9), c[2] + Math.PI); await wait(2500); await shot('q1-cross'); console.log('crossroads', await fps());
  await at(...f(1.7), c[2] + Math.PI); await wait(300); await talk(0, 'q2-talk');
  await at(-107.2, -162.3, 1.2); await wait(1800); await shot('q3-chapel'); console.log('chapel', await fps(), 'found before', await p.evaluate(() => game.growth.hasFound('f1-abbey')));
  await at(-107, -161.2, 1.8); await wait(300); await p.evaluate(() => void game.interact()); await wait(900); await shot('q4-chest'); for (let i = 0; i < 10 && await p.evaluate(() => game.ui.dialogueOpen); i++) { await p.keyboard.press('e'); await wait(200); }
  console.log('found after', await p.evaluate(() => game.growth.hasFound('f1-abbey')));
  await p.evaluate(() => { window.__jars = []; const w = game.world, old = w.strike; w.strike = (...a) => { const n = old(...a); window.__jars.push(n); return n; }; });
  for (const [x, z] of [[-108, -167], [-100.5, -162], [-111, -171]]) for (const y of [0, 2.1, 4.2]) {
    await at(x, z, y); await p.evaluate(() => game.push({ type: 'strike', shape: 'slash', angle: 0 })); await wait(420);
  }
  console.log('jars broken per swing', await p.evaluate(() => JSON.stringify(window.__jars))); await shot('q5-jars');
  await at(...f(1.7), c[2] + Math.PI); await wait(300); await talk(0, 'q6-thanks');
} finally { await b.close(); }
