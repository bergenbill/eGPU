// node tests/tour.mjs <group>: screenshots of each corner of town
import { boot } from './harness.mjs';
const SPOTS = {
  a: [['nest', -50, 33, 2.6], ['farm', -40, -18, 0], ['paddies', -24, 12, 0], ['shrine', 0, -42, Math.PI]],
  b: [['gate', 0, -34, Math.PI], ['fish', -6.5, -22, 0], ['dangoshop', -5, -13, 0], ['ramen', 7, -24, 0]],
  c: [['koban', 8, -9, 0], ['busstop', 13, 7, 0], ['park', 18, 22, 0], ['pond', 26, 28, 0]],
  d: [['onsen', 41, -38, 0], ['grandma', 40, -10, 0], ['road', -14, 1, 0], ['bambooeast', 34, 8, 0]],
};
const grp = process.argv[2] || 'a';
const t = await boot({ w: 1100, h: 660 });
await t.ev(() => start());
for (const [name, x, z, yaw] of SPOTS[grp]) {
  await t.ev(([x, z, yaw]) => { document.getElementById('titlecard').className = ''; at(x, z, yaw); run(1.2); }, [x, z, yaw]);
  await t.shot('t_' + name);
}
if (t.errors.length) console.log(grp, t.errors);
await t.close();
