// Drives the real game in headless Chromium. Time is stepped by hand so runs are quick and repeatable.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { execFile } from 'child_process';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
let pw;
try {
  pw = require('playwright');
} catch (e) {
  pw = require('/opt/node22/lib/node_modules/playwright');
}
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = path.join(ROOT, 'tests/out');
fs.mkdirSync(OUT, { recursive: true });

export async function boot({ w = 1280, h = 760, scale = 1 } = {}) {
  const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e.stack || e.message).split('\n').slice(0, 5).join(' | ')));
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/fonts\.g|ERR_|GPU stall|swiftshader|WebGL|AudioContext/i.test(m.text())) errors.push(m.type() + ': ' + m.text().slice(0, 600));
  });
  // Tests don't need the web fonts. FONTS=1 fetches them (through curl, which knows about proxies) to check the real lettering.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => {
    if (!process.env.FONTS) return r.abort();
    execFile('curl', ['-sf', '-m', '15', '-A', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', r.request().url()], { encoding: 'buffer', maxBuffer: 1e8 }, (e, body) => (e ? r.abort() : r.fulfill({ body, headers: { 'access-control-allow-origin': '*', 'content-type': /googleapis/.test(r.request().url()) ? 'text/css' : 'font/woff2' } })));
  });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForFunction(() => /wrong/.test(document.getElementById('loading').textContent) || (window.__game && window.__game.scene && !document.getElementById('loading').classList.contains('show')), null, { timeout: 25000 });
  if (await page.evaluate(() => /wrong/.test(document.getElementById('loading').textContent))) {
    console.log('BOOT FAILED', errors);
    await browser.close();
    process.exit(1);
  }
  await page.evaluate(() => {
    const g = window.__game;
    g.debugHold = true;
    window.G = g;
    // run n seconds of game time without drawing
    window.run = (sec, each) => {
      const n = Math.round(sec * 60);
      for (let i = 0; i < n; i++) {
        g.update(1 / 60);
        g.input.endFrame();
        if (each && each(i) === false) break;
      }
    };
    window.press = (...c) => c.forEach((k) => (g.input.pressed.add(k), g.input.down.add(k)));
    window.release = (...c) => c.forEach((k) => (g.input.down.delete(k), g.input.released.add(k)));
    window.start = (mode = 'story', char = 'monkey', season = 'autumn') => {
      g._start({ mode, char, season });
      g.ui.fade(false);
    };
    window.at = (x, z, yaw = 0, y = 0) => {
      g.player.teleport(x, z, y);
      g.player.yaw = yaw;
      g.rig.snap(g.player.pos);
    };
    window.npc = (id) => g.npcById(id);
    window.still = (n) => ((n.setMode('routine')), (n.do_routine = () => ['chat']));
    window.alone = (...keep) => G.npcs.forEach((n) => { if (!keep.includes(n) && n.id !== 'driver') { n.pos.set(200, 0, 200); n.active = false; n.root.visible = false; } });
  });
  return {
    browser, page, errors,
    ev: (f, a) => page.evaluate(f, a),
    shot: async (name) => {
      await page.evaluate(() => window.__game.render());
      await page.screenshot({ path: path.join(OUT, name + '.png') });
    },
    close: () => browser.close(),
  };
}
