// node tests/strip.mjs name frames dt "setup js" ["per-frame js"]  → film strip
import { boot, OUT } from './harness.mjs';
import { execFileSync } from 'child_process';
import path from 'path';
const [name, frames, dt, setup, each = ''] = process.argv.slice(2);
const t = await boot({ w: 620, h: 460 });
await t.ev(() => { start(); document.getElementById('titlecard').className = '';  window.log = []; window.K = (c) => { press(c); run(0.05); release(c); }; const E = G.events; const o = E.emit.bind(E); E.emit = (n, e) => { if (!['step', 'footstep'].includes(n)) log.push(G.time.toFixed(1) + ' ' + n + (e && e.npc ? ':' + e.npc.id : '')); return o(n, e); }; });
await t.ev(setup);
const names = [];
for (let i = 0; i < +frames; i++) {
  await t.ev(`{ const i=${i}; ${each}; } run(${dt})`);
  await t.page.waitForTimeout(60);
  await t.shot(`${name}_${i}`);
  names.push(`${name}_${i}`);
}
console.log(name, JSON.stringify(await t.ev(() => log.slice(-40))), t.errors.length ? t.errors : '');
await t.close();
execFileSync('python3', [path.join(OUT, '../tile.py'), name, '5', '0.66', ...names]);
