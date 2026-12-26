// Draw calls, triangles and CPU time per simulated frame, in the busiest spots.
import { boot } from './harness.mjs';
const t = await boot({ w: 1280, h: 760 });
await t.ev(() => start());
for (const [n, x, z] of [['street', 0, -20], ['shrine', 0, -40], ['paddies', -24, 12], ['grandma', 40, -10], ['nest', -50, 33], ['road', 0, 4]]) {
  await t.ev(([x, z]) => { at(x, z); run(0.6); }, [x, z]);
  const r = await t.ev(() => {
    const i = G.renderer.info; i.autoReset = false; i.reset(); G.render(); const calls = i.render.calls, tris = i.render.triangles; i.autoReset = true;
    const t0 = performance.now(); for (let k = 0; k < 240; k++) { G.update(1 / 60); G.input.endFrame(); } return { calls, tris, ms: +((performance.now() - t0) / 240).toFixed(2), prog: i.programs.length, geo: i.memory.geometries };
  });
  console.log(n.padEnd(9), JSON.stringify(r));
}
await t.close();
