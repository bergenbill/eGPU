import { boot } from './harness.mjs';
const t = await boot({ w: 900, h: 560 });
const r = await t.ev(() => {
  start(); at(0, -34, Math.PI); run(1.2);
  const out = [];
  G.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position.count > 100000) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; out.push([o.geometry.attributes.position.count / 3, JSON.stringify(b.min), JSON.stringify(b.max)]); } });
  const l = G.items.items.find((i) => i.type === 'lantern');
  const ms = [];
  l.mesh.traverse((o) => ms.push([o.type, o.visible, o.material && o.material.transparent, o.material && o.material.opacity, o.scale.toArray(), o.geometry && o.geometry.attributes.position.count, o.position.toArray(), o.material && o.material.color && o.material.color.getHexString()]));
  return { out, ms };
});
console.log(JSON.stringify(r, null, 0));
await t.close();
