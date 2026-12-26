// Quick look-dev: node tests/look.mjs name "js to run" ["js2"...] ; one shot after each snippet, tiled
import { boot } from './harness.mjs';
const [name, w, h, ...steps] = process.argv.slice(2);
const t = await boot({ w: +w, h: +h });
await t.ev(() => { start(); document.getElementById('titlecard').className = ''; });
let i = 0;
for (const s of steps) {
  const r = await t.ev(s);
  if (r !== undefined && r !== null) console.log(name, i, JSON.stringify(r));
  await t.page.waitForTimeout(120);
  await t.shot(`${name}${i++}`);
}
if (t.errors.length) console.log(name, t.errors);
await t.close();
