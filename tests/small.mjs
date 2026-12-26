// Every button on every screen must be reachable in a small browser window.
import { boot } from './harness.mjs';
let bad = 0;
await Promise.all([[900, 560], [1100, 640], [1280, 720]].map(async ([w, h]) => {
  const t = await boot({ w, h });
  for (const act of ['title', 'story', 'rush', 'help', 'settings', 'collection']) {
    await t.ev(() => { G.ui.show('title'); });
    if (act !== 'title') await t.page.evaluate((a) => document.querySelector(`button[data-act="${a}"]`).click(), act);
    await t.page.waitForTimeout(120);
    const off = await t.page.evaluate(() => [...document.querySelectorAll('.screen.show button')].filter((b) => { b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return r.width && (r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1); }).map((b) => b.textContent.trim().slice(0, 24)));
    if (off.length) { bad++; console.log(w + 'x' + h, act, 'UNREACHABLE', off); }
    if (h === 560 && (act === 'story' || act === 'title')) await t.shot('small_' + act);
  }
  bad += t.errors.length;
  await t.close();
}));
console.log(bad ? 'SMALL WINDOW FAILED' : 'SMALL WINDOWS OK');
process.exit(bad ? 1 : 0);
