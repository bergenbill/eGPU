// A bot that plays badly on purpose. node tests/bots.mjs seed char minutes mode season
import { boot } from './harness.mjs';
const [seed = '1', char = 'monkey', mins = '4', mode = 'story', season = 'autumn', clock = ''] = process.argv.slice(2);
const t = await boot({ w: 320, h: 200 });
const r = await t.ev(async ([seed, char, mins, mode, season, clock]) => {
  let s = +seed * 7919;
  const R = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  let E = Math.random;
  Math.random = R;
  start(mode, char, season);
  if (clock) G.clock = +clock;
  const g = G;
  const ev = {};
  const emit = g.events.emit.bind(g.events);
  g.events.emit = (n, e) => { ev[n] = (ev[n] || 0) + 1; return emit(n, e); };
  const errs = [];
  const act = {};
  const t0 = performance.now();
  let goal = null, gt = 0, hold = 0, keys = [];
  const caught = {};
  const drop = () => { release(...keys); keys = []; };
  const steps = mins * 60 * 60;
  let i = 0;
  for (; i < steps && performance.now() - t0 < 42000; i++) {
    const p = g.player;
    if (i % 12 === 0 && g.controlsEnabled) {
      drop();
      gt--;
      if (gt <= 0 || !goal) {
        const c = R();
        const live = g.npcs.filter((n) => n.active);
        if (c < 0.5 && live.length) { const n = live[(R() * live.length) | 0]; goal = n.pos; }
        else if (c < 0.7) { const it = g.items.items[(R() * g.items.items.length) | 0]; goal = it ? it.pos : p.pos; }
        else if (c < 0.8 && g.bus.state === 'stopped') goal = g.bus.pos;
        else goal = { x: -50 + R() * 100, z: -55 + R() * 90 };
        gt = 25 + R() * 30;
        if (R() < 0.15) { p.teleport(Math.max(-55, Math.min(55, goal.x + 2)), Math.max(-55, Math.min(40, goal.z + 2)), 0); }
      }
      const dx = goal.x - p.pos.x, dz = goal.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 1) { if (dx > 0.5) keys.push('KeyD'); if (dx < -0.5) keys.push('KeyA'); if (dz > 0.5) keys.push('KeyS'); if (dz < -0.5) keys.push('KeyW'); }
      if (R() < 0.6) keys.push('ShiftLeft'); else if (R() < 0.3) keys.push('KeyC');
      const q = R();
      if (q < 0.3) keys.push('KeyE'); else if (q < 0.42) keys.push('KeyR'); else if (q < 0.5) keys.push('Space'); else if (q < 0.55) keys.push('KeyQ'); else if (q < 0.6) keys.push('KeyZ'); else if (q < 0.63) keys.push('KeyX'); else if (q < 0.65) keys.push('KeyT'); else if (q < 0.75) keys.push('KeyF');
      press(...keys);
      const m = g.input.mouse; m.x = R() * 320; m.y = R() * 200; m.nx = m.x / 160 - 1; m.ny = 1 - m.y / 100; m.inside = true;
      if (g.ui.drainOpen && R() < 0.5) g.ui.drainPick(g.ui.drainOptions[0]);
    }
    if (g.ui.paperOpen) g.ui.closePaper();
    if (g.ui.fortuneOpen) g.ui.closeFortune();
    try { g.update(1 / 60); } catch (e) { const k = e.message + ' @ ' + e.stack.split('\n').slice(1, 4).map((x) => x.trim().replace(/\(file.*game.js:/, '(')).join(' < '); if (!errs.includes(k)) errs.push(k); if (errs.length > 6) break; }
    g.input.endFrame();
    if (i % 60 === 0) {
      for (const n of g.npcs) { if (![n.pos.x, n.pos.y, n.pos.z, n.yaw].every(isFinite)) { errs.push('NaN npc ' + n.id + ' ' + n.mode); i = 1e9; } caught[n.id + ':' + n.mode] = (caught[n.id + ':' + n.mode] || 0) + 1; if (n.active && (Math.abs(n.pos.x) > 64 || n.pos.z < -66 || n.pos.z > 48 || n.pos.y > 3 || n.pos.y < -1.5)) { const k = 'out of bounds ' + n.id + ' ' + n.mode + ' ' + n.pos.toArray().map((v) => v.toFixed(0)); if (errs.length < 9) errs.push(k); } }
      if (![p.pos.x, p.pos.y, p.pos.z].every(isFinite)) { errs.push('NaN player ' + p.state); break; }
      if (Math.abs(p.pos.x) > 62 || p.pos.z < -64 || p.pos.z > 46 || p.pos.y < -2 || p.pos.y > 14) errs.length < 9 && errs.push('player oob ' + p.state + p.pos.toArray().map((v) => v.toFixed(1)));
      act[p.state] = (act[p.state] || 0) + 1;
      for (const it of g.items.items) if (![it.pos.x, it.pos.y, it.pos.z].every(isFinite)) { errs.push('NaN item ' + it.type + it.state); it.remove(); }
    }
    if (g.ended) break;
    if (g.ui.paperOpen) { g.ui.closePaper(); await new Promise((r) => setTimeout(r, 900)); ev.newDays = (ev.newDays || 0) + 1; }
    if (i % 1200 === 0) await new Promise((r) => setTimeout(r));
  }
  Math.random = E;
  return { secs: Math.round(Math.min(i, steps) / 60), wall: Math.round((performance.now() - t0) / 1000), errs, ev, act, done: [...g.tasks.done].join(' '), peace: g.npcs.map((n) => n.id + ':' + Math.round(n.peace) + (n.ruined ? 'R' : '')).join(' '), items: g.items.items.length, score: g.score.points, modes: Object.entries(caught).filter(([k, v]) => v > 40 && !/routine|bus/.test(k)) };
}, [seed, char, mins, mode, season, clock]);
console.log(`--- seed ${seed} ${char} ${mode}: ${r.secs}s of play in ${r.wall}s, score ${r.score}, items ${r.items}`);
console.log('ERR', JSON.stringify(r.errs), t.errors.slice(0, 4));
console.log('ev', JSON.stringify(r.ev)); console.log('states', JSON.stringify(r.act), 'long', JSON.stringify(r.modes)); console.log('done', r.done); console.log(r.peace);
await t.close();
process.exit(r.errs.length || t.errors.length ? 1 : 0);
