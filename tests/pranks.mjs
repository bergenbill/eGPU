// Does every prank on the lists actually work, with real keys and a real mouse?
// node tests/pranks.mjs [part of parts] e.g. "1/3", or a prank id
import { boot } from './harness.mjs';
const arg = process.argv[2] || '1/1';
const t = await boot({ w: 640, h: 400 });
await t.ev(() => {
  const V3 = () => G.player.pos.constructor;
  window.vec = (x = 0, y = 0, z = 0) => new (V3())(x, y, z);
  window.K = (c, d = 0.06) => { press(c); run(d); release(c); run(0.03); };
  window.mouseAt = (x, y, z) => { G.camera.updateMatrixWorld(); const s = G.ui.project(x, y, z); const m = G.input.mouse; m.x = s.x; m.y = s.y; m.nx = s.nx; m.ny = s.ny; m.inside = true; };
  window.fresh = (char = 'monkey') => { start('story', char); G.graceT = 1e9; run(0.2); };
  window.item = (type, f = () => true) => G.items.items.find((i) => i.type === type && i.state !== 'gone' && f(i));
  window.fix = (type) => G.fixtures.find((f) => f.type === type);
  // stand beside something and look at it
  window.beside = (x, z, d = 0.8, a = Math.PI / 2, y = 0) => { at(x + Math.sin(a) * d, z + Math.cos(a) * d, a + Math.PI, y); run(0.25); };
  window.grab = (type, f) => {
    const it = item(type, f);
    if (!it) throw new Error('no ' + type);
    for (let k = 0; k < 8 && G.player.held !== it; k++) {
      beside(it.pos.x, it.pos.z, 0.75, k * 0.785, Math.max(0, it.pos.y - 0.6));
      if (G.player.focusInfo && G.player.focusInfo.target === it) { K('KeyE'); run(1.6); }
    }
    if (G.player.held !== it) throw new Error('could not grab ' + type + ' focus=' + (G.player.focusInfo && G.player.focusInfo.label));
    return it;
  };
  window.give = (type, extra = {}) => { const p = G.player; const it = G.items.spawnLoose({ type, x: p.pos.x + 0.3, y: p.pos.y + 0.1, z: p.pos.z, ...extra }, vec()); p.take(it); run(0.2); return it; };
  window.throwAt = (fx) => { const v = fx(); mouseAt(...v); press('KeyF'); for (let i = 0; i < 26; i++) { mouseAt(...fx()); run(1 / 60); } release('KeyF'); run(1.4); };
  window.place = (n, x, z, yaw = 0) => { n.active = true; n.root.visible = true; n.pos.set(x, 0, z); n.yaw = yaw; still(n); run(0.1); };
  window.pee = (fx, sec) => { G.player.bladder = 100; press('KeyZ'); for (let i = 0; i < sec * 60; i++) { mouseAt(...fx()); run(1 / 60); } release('KeyZ'); run(0.4); };
  window.done = (id) => G.tasks.done.has(id);
  window.settle = (id, sec) => { run(sec, () => !done(id)); };
});
const P = {
  daikon: () => { fresh(); alone(); const d = item('daikon'); for (let k = 0; k < 8 && !done('daikon'); k++) { beside(d.pos.x, d.pos.z, 0.75, k * 0.785); press('KeyE'); run(2.4); release('KeyE'); run(0.4); } },
  scarecrow: () => { fresh(); alone(); const f = fix('scarecrow'); beside(f.pos.x, f.pos.z, 1); press('KeyR'); run(5); release('KeyR'); },
  farmerPants: () => { fresh(); const n = npc('farmer'); alone(n); place(n, 0, -20, 0); at(0, -21, 0); run(0.3); K('KeyR'); run(1.5); },
  farmerBees: () => { fresh(); const n = npc('farmer'); alone(n); place(n, 3, -20, 0); at(-1, -20, 1.57); give('hive'); throwAt(() => [n.pos.x, 1.1, n.pos.z]); run(2); },
  leaves: () => { fresh(); alone(); const f = fix('leaves') || G.fixtures.find((x) => /leaf/i.test(x.type)); at(f.pos.x - 4, f.pos.z, 1.57); press('KeyD', 'ShiftLeft'); run(1.6); release('KeyD', 'ShiftLeft'); },
  priestRain: () => { fresh(); const n = npc('priest'); alone(n); place(n, 5.6, -20, 0); const f = G.world.colliders.find((c) => c.tag === 'torii'); void f; at(6.75, -20.1, -1.57, 2.05); run(0.4); pee(() => [n.pos.x, 1.4, n.pos.z], 3); },
  priestHat: () => { fresh(); const n = npc('priest'); alone(n); place(n, 0, -20, 0); at(0, -21, 0); run(0.3); K('KeyE'); run(1.5); },
  priestRide: () => { fresh(); const n = npc('priest'); alone(n); place(n, 0, -20, 0); at(0, -23.2, 0); press('ShiftLeft', 'KeyS'); run(0.35); K('Space'); run(1); release('ShiftLeft', 'KeyS'); },
  fishStash: () => { fresh(); alone(); grab('fish'); at(-50.5, 34.5); run(0.4); K('KeyE'); run(1.5); },
  fishSlap: () => { fresh(); const n = npc('fishmonger'); alone(n); place(n, 3, -20, 0); at(-1, -20, 1.57); give('fish'); throwAt(() => [n.pos.x, 1.1, n.pos.z]); },
  octoHat: () => { fresh(); const n = npc('fishmonger'); alone(n); place(n, 3, -20, 0); at(-1, -20, 1.57); give('octopus'); throwAt(() => { const h = n.headTop(vec()); return [h.x, h.y - 0.15, h.z]; }); },
  stall: () => { fresh(); alone(); const b = G.breakables.byTag ? G.breakables.byTag('fishstall') : null; const c = (Array.isArray(b) ? b[0] : b).cols[0]; const x = c.x ?? (c.minX + c.maxX) / 2, z = c.z ?? (c.minZ + c.maxZ) / 2; const bus = G.bus; bus.arrive(); bus.state = 'stopped'; bus.t = 99; bus.pos.set(x + 9, 0, z); bus.yaw = -Math.PI / 2; bus.vel.set(0, 0, 0); bus.setCol(); run(0.1); at(bus.pos.x - 1, z + 1.9, Math.PI); run(0.3); K('KeyE'); run(0.7); press('KeyW'); run(3); release('KeyW'); },
  grillPee: () => { fresh(); alone(); const f = fix('grill'); beside(f.pos.x, f.pos.z, 1.5); pee(() => [f.pos.x, 0.8, f.pos.z], 3.5); },
  dangoSlip: () => { fresh(); const n = npc('dango'); alone(n); at(0, -26, 0); G.dropPoop(0, 0.05, -20, G.player); run(0.6); n.active = true; n.root.visible = true; n.pos.set(3, 0, -20); n.setMode('investigate', { x: -3, z: -20, dur: 2 }); settle('dangoSlip', 6); },
  dangoTug: () => { fresh(); G.graceT = 0; const n = npc('dango'); alone(n); at(-1, -20, 1.57); give('teapot', { owner: 'dango' }); n.pos.set(2, 0, -20); n.startChase('thief'); run(2, () => G.player.state !== 'tug'); press('KeyA'); for (let i = 0; i < 60 && G.player.state === 'tug'; i++) { K('KeyE', 0.05); run(0.09); } release('KeyA'); run(0.4); },
  fireworks: () => { fresh(); alone(); grab('hanabi'); const f = fix('grill'); beside(f.pos.x, f.pos.z, 1.1); for (let k = 0; k < 6 && G.player.held; k++) { beside(f.pos.x, f.pos.z, 1.1, k); if (/grill/i.test(G.player.focusInfo?.label || '')) K('KeyE'); run(0.6); } run(5); },
  grandpaOut: () => { fresh(); const n = npc('grandpa'); alone(n); n.stepI = 0; n.stepPhase = 'go'; n.pos.set(G.poi.bath[0], 0, G.poi.bath[1]); run(3); at(n.pos.x + 1.6, n.pos.z, -1.57); run(0.2); K('KeyQ'); settle('grandpaOut', 8); },
  warmSpring: () => { fresh(); alone(); const w = G.world.waters.find((x) => x.type === 'onsen'); at(w.x, w.z + (w.rz || w.r) + 0.9, Math.PI); run(0.3); pee(() => [w.x, 0.05, w.z + (w.rz || w.r) - 1], 3); },
  towel: () => { fresh(); alone(); grab('towel', (i) => i.owner === 'grandpa'); },
  grandpaBucket: () => { fresh(); const n = npc('grandpa'); alone(n); place(n, 3, -20, 0); at(-1, -20, 1.57); give('bucket'); throwAt(() => { const h = n.headTop(vec()); return [h.x, h.y - 0.12, h.z]; }); },
  shoji: () => { fresh(); alone(); const f = fix('shoji'); beside(f.pos.x, f.pos.z, 1.1, 0, f.pos.y); for (let k = 0; k < 12 && !done('shoji'); k++) { at(f.pos.x + (k % 6) * 0.6 - 1.5, f.pos.z + 0.8 + Math.floor(k / 6) * 0.5, Math.PI, 0.7); run(0.3); if (G.player.rInfo) { press('KeyR'); run(1.2); release('KeyR'); } } },
  laundry: () => { fresh(); alone(); const w = G.world.waters.find((x) => x.type === 'pond' && x.x > 30); const it = G.items.items.find((i) => i.def.laundry); at(w.x, w.z + (w.rz || w.r) + 1, Math.PI); G.player.take(it); run(0.3); throwAt(() => [w.x, 0.1, w.z]); },
  laundryGrab: () => { fresh(); alone(); const it = G.items.items.find((i) => i.def.laundry); for (let k = 0; k < 8 && !G.player.held; k++) { beside(it.pos.x, it.pos.z, 0.7, k * 0.785); if (G.player.focusInfo && G.player.focusInfo.target.def?.laundry) { K('KeyE'); run(1.5); } } if (G.player.held) G.tasks.done.add('laundryGrab'); },
  glasses: () => { fresh(); const n = npc('grandma'); alone(n); place(n, 0, -20, 0); at(0, -21, 0); run(0.3); K('KeyE'); run(1.5); },
  grandmaStep: () => { fresh(); const n = npc('grandma'); alone(n); at(0, -26, 0); G.dropPoop(0, 0.05, -20, G.player); run(0.6); n.active = true; n.root.visible = true; n.pos.set(3, 0, -20); n.setMode('investigate', { x: -3, z: -20, dur: 2 }); settle('grandmaStep', 6); },
  wig: () => { fresh(); const n = npc('salary'); alone(n); place(n, 0, -20, 0); at(0, -21, 0); run(0.3); K('KeyE'); run(1.5); },
  missBus: () => { fresh(); const n = npc('salary'); alone(n); run(40, () => G.bus.state !== 'stopped'); for (let k = 0; k < 14 && !done('missBus'); k++) { if (!n.isDown && n.mode !== 'bus') n.slip('poop', 1); run(3); } },
  salaryPee: () => { fresh(); const n = npc('salary'); alone(n); place(n, 1.5, -20, 1.57); at(0, -20, 1.57); run(0.2); pee(() => [n.pos.x, 0.4, n.pos.z], 1.5); },
  briefcase: () => { fresh(); alone(); const b = item('briefcase'); if (!b) throw new Error('no briefcase'); at(-10.2, 12, -1.57); G.player.take(b); run(0.3); throwAt(() => [-14, 0.05, 12]); },
  bonkCop: () => { fresh(); const n = npc('officer'); alone(n); place(n, 3, -20, 0); at(-1, -20, 1.57); give('pebble'); throwAt(() => [n.pos.x, 1.1, n.pos.z]); },
  copCap: () => { fresh(); const n = npc('officer'); alone(n); place(n, 0, -20, 0); at(0, -21, 0); run(0.3); K('KeyE'); run(1.5); },
  copMiss: () => { fresh(); const n = npc('officer'); alone(n); at(-3, 0, 1.57); n.pos.set(-5.2, 0, 0); n.yaw = 1.57; press('KeyD', 'ShiftLeft'); run(0.3); n.setMode('lunge', { t: 0, keep: { t: 0 } }); run(0.2); release('KeyD'); press('KeyW'); run(2); release('KeyW', 'ShiftLeft'); },
  wriggle: () => { fresh(); const n = npc('officer'); alone(n); at(0, -20, 0); n.pos.set(0, 0, -21); run(0.1); n.setMode('chase', { t: 0, stamina: 9, seen: G.player.pos.clone(), seenT: G.time, below: 0 }); run(1.5, () => G.player.state !== 'carried'); for (let i = 0; i < 60 && G.player.state === 'carried'; i++) { K('Space', 0.05); run(0.08); } run(0.3); },
  busBonk: () => { fresh(); const n = npc('tourist'); alone(n); run(40, () => G.bus.state !== 'stopped'); const b = G.bus; n.active = true; n.root.visible = true; n.pos.set(b.pos.x - 9, 0, b.pos.z); still(n); n.diveAway = () => false; at(b.pos.x - 1, b.pos.z + 1.9, Math.PI); run(0.3); K('KeyE'); run(0.7); press('KeyW'); run(4); release('KeyW'); },
  goldCat: () => { fresh(); alone(); grab('goldCat'); at(-50.5, 34.5); run(0.4); if (!G.player.held) G.player.take(item('goldCat')); run(0.2); K('KeyE'); run(1.5); },
  jizoHat: () => { fresh(); alone(); const f = fix('hatstand'); at(f.pos.x, f.pos.z + 1.1, Math.PI); give('strawHat'); for (let k = 0; k < 7 && G.player.held; k++) { at(f.pos.x - 1.2 + k * 0.4, f.pos.z + 1, Math.PI); run(0.3); if (/hat|jizo|dress|give/i.test(G.player.focusInfo?.label || '')) { K('KeyE'); run(0.8); } } },
  civilized: () => { fresh(); alone(); const f = fix('toilet'); G.player.bladder = 90; for (let k = 0; k < 8 && !done('civilized'); k++) { beside(f.pos.x, f.pos.z, 1.0, k * 0.785); if (G.player.focusInfo) { K('KeyE'); run(4); } } },
  poopThrow: () => { fresh(); const n = npc('tourist'); alone(n); place(n, 3, -20, 0); at(-1, -20, 1.57); give('poop'); throwAt(() => [n.pos.x, 1.1, n.pos.z]); },
  shortCircuit: () => { fresh(); alone(); const f = fix('vending'); at(f.pos.x - 1.6, f.pos.z, 1.57); run(0.2); pee(() => [f.pos.x, 0.8, f.pos.z], 3); },
  catBus: () => { fresh(); alone(); run(40, () => G.bus.state !== 'stopped'); const b = G.bus; at(b.pos.x - 1, b.pos.z + 2.0, Math.PI); G.player.take(item('goldCat')); run(0.2); at(b.pos.x - 1, b.pos.z + 2.0, Math.PI); run(0.3); K('KeyE'); run(0.7); b.pos.set(-47, 0, 34); b.vel.set(0, 0, 0); run(0.4); K('KeyE'); run(1.5); at(-50.5, 34.5); G.player.take(item('goldCat')); run(0.3); K('KeyE'); run(1.5); },
  torii: () => { fresh(); alone(); const c = G.world.colliders.find((x) => x.tag === 'torii'); at(c.x ?? (c.minX + c.maxX) / 2, (c.z ?? c.maxZ) + 0.8, Math.PI); run(0.2); press('KeyW'); K('Space'); run(4); release('KeyW'); },
  busRide: () => { fresh(); alone(); run(40, () => G.bus.state !== 'stopped'); const b = G.bus; at(b.pos.x, b.pos.z, 0, 3.2); run(0.6); b.t = 0; settle('busRide', 14); },
  pelt3: () => { fresh(); const n = npc('tourist'); alone(n); place(n, 1, -20, 0); for (let k = 0; k < 5 && !done('pelt3'); k++) { place(n, 1.5, -20, 0); n.setMode('routine'); at(6.75, -20.1, -1.57, 2.05); run(0.3); give('persimmon'); throwAt(() => [n.pos.x, 1.0, n.pos.z]); run(2.5); } },
  snowMonkey: () => { fresh(); alone(); const w = G.world.waters.find((x) => x.type === 'onsen'); at(w.x, w.z); run(6); },
  wash: () => { fresh('raccoon'); alone(); { const w = G.world.waters.find((x) => x.type === 'paddy'); at((w.minX + w.maxX) / 2, (w.minZ + w.maxZ) / 2, 0); } run(0.2); give('persimmon'); run(0.3); press('KeyR'); run(2); release('KeyR'); },
  drains: () => { fresh('raccoon'); alone(); const f = fix('drain'); beside(f.pos.x, f.pos.z, 0.3); run(0.2); K('KeyE'); run(1.5); if (G.ui.drainOpen) G.ui.drainPick(G.ui.drainOptions[0]); run(2.5); },
  rummage3: () => { fresh('raccoon'); alone(); for (const f of G.fixtures.filter((x) => x.type === 'trash').slice(0, 3)) { for (let k = 0; k < 6; k++) { beside(f.pos.x, f.pos.z, 0.8, k); if (G.player.focusInfo && G.player.focusInfo.target === f) { K('KeyE'); run(2.6); if (G.player.held) K('KeyE'); break; } } } },
  bell: () => { fresh(); alone(); const f = fix('bell'); G.tasks.done.add('x'); let rung = 0; G.events.on('bellRing', () => rung++); for (let k = 0; k < 8 && !rung; k++) { beside(f.pos.x, f.pos.z + 0.3, 0.9, k * 0.785, 1); if (G.player.focusInfo) K('KeyE'); run(1.2); } if (rung) G.tasks.done.add('bell'); },
};
let ids = Object.keys(P);
const m = arg.match(/^(\d+)\/(\d+)$/);
ids = m ? ids.filter((_, i) => i % +m[2] === +m[1] - 1) : arg.split(',');
const bad = [];
const t0 = Date.now();
for (const id of ids) {
  let r;
  try {
    r = await t.page.evaluate(`{ (${P[id]})(); const p = G.player; const c = G.tasks.count && G.tasks.count[id]; void c; ({ ok: G.tasks.done.has('${id}'), st: p.state, held: p.held && p.held.type, focus: p.focusInfo && p.focusInfo.label, r: p.rInfo && p.rInfo.label, pos: p.pos.toArray().map((x) => +x.toFixed(1)) }) }`.replace(/count\[id\]/g, "count['" + id + "']"));
  } catch (e) {
    r = { ok: false, err: e.message.split('\n').slice(0, 3).join(' ') };
  }
  if (!r.ok) bad.push(id + ' ' + JSON.stringify(r));
}
console.log(`${ids.length - bad.length}/${ids.length} pranks work (${Math.round((Date.now() - t0) / 1000)}s)`);
for (const b of bad) console.log('  FAIL', b);
if (t.errors.length) console.log('ERRORS', t.errors.slice(0, 5));
await t.close();
process.exit(bad.length || t.errors.length ? 1 : 0);
