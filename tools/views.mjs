// Pictures of the camera views: node tools/views.mjs <folder> <place,place…> <view,view…>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const [out = 'shots', places = 'town', views = 'first,diorama'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const AT = { town: [1, 0, -90, 0], village: [1, -98, -52, -1.5], forest: [1, -66, -103, 2.8], farm: [1, -133, -44, -1.62], abbey: [1, 'abbey'], crossroads: [1, 'crossroads'], fight: [1, 'fight'], dungeon: [1, 'dungeon'], gorge: [22, 0, -90, 0], hall: [75, 0, -90, 0] };
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
p.on('pageerror', (e) => console.log('[pageerror]', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });
let on = '';
try {
  for (const n of places.split(',')) {
    const [f, x, z, yaw] = AT[n], go = typeof x === 'string' && x !== 'fight' && x !== 'dungeon' ? `&go=${x}` : '', url = `http://localhost:5175/?floor=${f}${go}`;
    if (url !== on) { on = url; await p.goto(url); await p.waitForFunction('window.__ready === true', null, { timeout: 90000 }); await p.evaluate(() => void game.begin()); await p.waitForFunction('game.sim && game.sim.state.time > 1', null, { timeout: 90000 }); await p.evaluate(() => { game.pace.keepSharp(true); game.setWeather('clear', 0, 0); }); if (go) await p.waitForTimeout(7000); }
    if (typeof x === 'number') await p.evaluate(([x, z, yaw]) => { game.sim.place(x, z, yaw); game.gcam.snap(game.sim.state.player); game.view.reset(); }, [x, z, yaw]);
    if (x === 'fight') await p.evaluate(() => { const s = game.sim.state, m = s.entities.filter((e) => e.kind === 'mob' && e.alive && e.x > -60).sort((a, b) => Math.hypot(a.x, a.z + 60) - Math.hypot(b.x, b.z + 60))[0]; const a = Math.atan2(m.x, m.z + 60); game.sim.place(m.x - Math.sin(a) * 4, m.z - Math.cos(a) * 4, a); game.gcam.snap(s.player); game.view.reset(); });
    if (x === 'dungeon') { await p.evaluate(() => void game.passage('in')); await p.waitForTimeout(5000); }
    for (const v of views.split(',')) {
      await p.evaluate((v) => game.view.set(v), v); await p.waitForTimeout(x === 'fight' ? 900 : 1600);
      if (x === 'fight') { await p.keyboard.press('KeyJ'); await p.waitForTimeout(260); }
      const t = await p.evaluate(() => new Promise((d) => { let c = 0; const t0 = performance.now(), g = () => { c++; const t = performance.now() - t0; t > 700 ? d(Math.round(c / t * 1000)) : requestAnimationFrame(g); }; requestAnimationFrame(g); }));
      await p.screenshot({ path: `${out}/${n}-${v}.png` }); console.log(n, v, t + ' fps');
    }
  }
} finally { await b.close(); }
