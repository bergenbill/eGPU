// The real thing: opens index.html from disk, clicks through the menus and plays
// with a real keyboard and mouse on the live animation loop. No test hooks.
import { boot } from './harness.mjs';
const t = await boot({ w: 900, h: 560 });
const p = t.page;
await p.evaluate(() => { window.__game.debugHold = false; });
await p.waitForTimeout(300);
const click = (act) => p.click(`button[data-act="${act}"]`);
await click('story');
await p.waitForTimeout(300);
await p.click('text=Go and be horrible');
await p.waitForTimeout(2500);
const where = () => p.evaluate(() => { const g = window.__game; return { x: +g.player.pos.x.toFixed(2), z: +g.player.pos.z.toFixed(2), state: g.player.state, t: +g.time.toFixed(2), mode: g.mode, audio: g.audio.ctx ? g.audio.ctx.state : 'none' }; });
const a = await where();
await p.keyboard.down('w'); await p.keyboard.down('Shift'); await p.waitForTimeout(1500); await p.keyboard.up('w'); await p.keyboard.up('Shift');
const b = await where();
await p.keyboard.press('q'); await p.mouse.move(450, 200); await p.keyboard.down('z'); await p.waitForTimeout(700); await p.keyboard.up('z');
await p.keyboard.press('Tab'); await p.waitForTimeout(400);
const book = await p.evaluate(() => window.__game.ui.bookOpen);
await p.keyboard.press('Tab'); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
const paused = await p.evaluate(() => window.__game.paused);
console.log(JSON.stringify({ a, b, moved: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), book, paused }));
const ok = Math.hypot(b.x - a.x, b.z - a.z) > 1 && book && paused && !t.errors.length;
console.log(ok ? 'PLAY OK' : 'PLAY FAILED', t.errors);
await t.close();
process.exit(ok ? 0 : 1);
