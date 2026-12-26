import { boot } from './harness.mjs';
const t = await boot({ w: 1280, h: 760 });
const act = (a) => t.page.evaluate((a) => document.querySelector(`button[data-act="${a}"]`).click(), a);
const part = process.argv[2];
if (part === 'a') {
  await act('story'); await t.page.waitForTimeout(300); await t.shot('u_select');
  await t.ev(() => G.ui.show('title')); await act('help'); await t.page.waitForTimeout(200); await t.shot('u_help');
  await t.ev(() => G.ui.back()); await act('settings'); await t.page.waitForTimeout(200); await t.shot('u_settings');
  await t.ev(() => G.ui.back()); await act('collection'); await t.page.waitForTimeout(200); await t.shot('u_collection');
} else {
  await t.ev(() => { start(); document.getElementById('titlecard').className = ''; at(-1, -24, 0); run(1); });
  await t.ev(() => { const n = npc('shopper'); n.pos.set(1, 0, -22); n.slip('poop', 1); run(0.7); G.render(); run(0.2); });
  await t.page.waitForTimeout(100);
  await t.ev(() => { const n = npc('fishmonger'); n.suffer('a', 40, 'Slapped with his own fish'); n.suffer('b', 30, 'Wearing an octopus'); run(0.2); G.ui.toggleBook(true); });
  await t.page.waitForTimeout(300); await t.shot('u_book');
  await t.ev(() => { G.ui.toggleBook(false); G.photoReq = { n: npc('shopper'), t: 0.01 }; G.render(); });
  await t.page.waitForTimeout(100);
  await t.ev(() => { G.clock = 18.19; run(3); });
  await t.page.waitForTimeout(1200); await t.shot('u_paper');
  await t.ev(() => { G.ui.closePaper && G.ui.paperOpen && G.ui.closePaper(); run(1); start('rush', 'raccoon'); run(1.5); });
  await t.shot('u_rush');
  await t.ev(() => { G.timeLeft = 0.1; run(4); });
  await t.page.waitForTimeout(500); await t.shot('u_results');
}
console.log(part, t.errors);
await t.close();
