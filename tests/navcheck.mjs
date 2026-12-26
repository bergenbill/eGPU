// Every spot in every routine must be standable and reachable from its owner's home.
import { boot } from './harness.mjs';
const t = await boot({ w: 320, h: 200 });
const r = await t.ev(() => {
  start();
  const g = G;
  const bad = [];
  const free = (x, z) => { const [i, j] = g.nav.cell ? g.nav.cell(x, z) : g.nav.toCell(x, z); return !g.nav.isBlocked ? null : !g.nav.isBlocked(i, j); };
  let n = 0;
  for (const p of g.npcs) {
    const home = p.def.homeAt || g.poi[p.def.home];
    for (const s of p.steps || p.def.routine || p.def.steps || []) {
      if (!s.at) continue;
      const q = Array.isArray(s.at) ? s.at : g.poi[s.at];
      n++;
      if (!q) { bad.push([p.id, s.at, 'no poi']); continue; }
      const path = g.nav.findPath(home[0], home[1], q[0], q[1]);
      if (!path || !path.length) { bad.push([p.id, s.at, 'no path', q]); continue; }
      const e = path[path.length - 1];
      const ex = e.x ?? e[0], ez = e.z ?? e[1];
      const d = Math.hypot(ex - q[0], ez - q[1]);
      if (d > 0.6) bad.push([p.id, s.at, 'ends ' + d.toFixed(2) + ' away', q]);
    }
  }
  // triangles by mesh
  const tri = [];
  g.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const c = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    let nm = o.name || (o.parent && o.parent.name) || o.type;
    tri.push([Math.round(c), nm, o.castShadow ? 'S' : '', o.material.name || o.material.type]);
  });
  tri.sort((a, b) => b[0] - a[0]);
  return { n, bad, tri: tri.slice(0, 26), total: tri.reduce((a, b) => a + b[0], 0), meshes: tri.length };
});
console.log(JSON.stringify(r.bad), r.n, 'spots;', r.total, 'tris', r.meshes);
for (const x of r.tri) console.log(x.join(' '));
console.log(t.errors);
await t.close();
process.exit(r.bad.length || t.errors.length ? 1 : 0);
