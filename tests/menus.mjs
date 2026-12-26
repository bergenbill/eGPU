// Nobody gets stuck: every pop-up must open, close by keyboard, close by mouse, and hand the game back.
import { boot } from './harness.mjs';
const t = await boot({ w: 720, h: 460 });
const p = t.page;
const wait = (ms = 220) => p.waitForTimeout(ms);
await t.ev(() => { G.render = () => {}; G.debugHold = false; }); // menus only: skip the 3D drawing
let bad = 0;
const state = () => p.evaluate(() => ({ screen: G.ui.current || null, book: G.ui.bookOpen, paper: G.ui.paperOpen, fortune: G.ui.fortuneOpen, paused: G.paused, stack: G.ui.screenStack.length, dim: [...document.querySelectorAll('.screen.show,.modal:not(.hidden)')].map((e) => e.id).join() }));
const expect = async (what, want) => {
  const s = await state();
  const off = Object.keys(want).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(want[k]));
  if (off.length) { bad++; console.log('STUCK:', what, JSON.stringify(s)); }
};
const PLAY = { screen: null, book: false, paper: false, fortune: false, paused: false, stack: 0, dim: '' };
const outside = () => p.mouse.click(5, 230);
const click = (id, act) => p.click(`#screen-${id} button[data-act="${act}"]`, { timeout: 20000 });

// sheets opened from the title screen
for (const act of ['help', 'collection', 'settings']) {
  for (const [how, close] of [['Esc', () => p.keyboard.press('Escape')], ['button', () => click(act, 'close')], ['click outside', outside]]) {
    await click('title', act); await wait(); await expect(`title > ${act} opens`, { screen: act });
    await close(); await wait(); await expect(`title > ${act} closes by ${how}`, { screen: 'title', stack: 0 });
  }
}
await click('title', 'story'); await wait(); await p.keyboard.press('Escape'); await wait(); await expect('select closes by Esc', { screen: 'title' });
await click('title', 'story'); await wait(); await click('select', 'go'); await wait(900); await expect('game starts', PLAY);

// the controls sheet, in the middle of the game
for (const [how, close] of [['/', () => p.keyboard.press('/')], ['Esc', () => p.keyboard.press('Escape')], ['Got it', () => click('help', 'close')], ['click outside', outside]]) {
  await p.keyboard.press('/'); await wait(); await expect('/ opens controls', { screen: 'help', paused: true });
  await close(); await wait(); await expect(`controls close by ${how}`, PLAY);
}
// from the pause menu, and back out again
for (const act of ['help', 'settings']) {
  await p.keyboard.press('Escape'); await wait(); await click('pause', act); await wait(); await expect(`pause > ${act}`, { screen: act });
  await p.keyboard.press('Escape'); await wait(); await expect(`pause > ${act} > Esc`, { screen: 'pause', paused: true, stack: 0 });
  await p.keyboard.press('Escape'); await wait(); await expect(`pause > ${act} > Esc > Esc`, PLAY);
}
await p.keyboard.press('Escape'); await wait(); await click('pause', 'resume'); await wait(); await expect('Carry on', PLAY);
// notebook
await p.keyboard.press('Tab'); await wait(); await expect('Tab opens notebook', { book: true });
await p.keyboard.press('Escape'); await wait(); await expect('notebook closes by Esc', PLAY);
await p.keyboard.press('Tab'); await wait(); await outside(); await wait(); await expect('notebook closes by click outside', PLAY);
// newspaper, twice: once with the mouse, once with the keyboard
for (const close of [() => p.mouse.click(360, 230), () => p.keyboard.press('Space')]) {
  await t.ev(() => G.endDay()); await wait(1600); await expect('paper is up', { paper: true });
  await close(); await wait(1000); await expect('paper closes', PLAY);
}
// and after all that, the animal still walks
const x0 = await t.ev(() => G.player.pos.z);
await p.keyboard.down('w'); await wait(900); await p.keyboard.up('w');
if (Math.abs((await t.ev(() => G.player.pos.z)) - x0) < 0.4) { bad++; console.log('STUCK: player does not move'); }
console.log(bad || t.errors.length ? 'MENUS FAILED' : 'MENUS OK', t.errors);
await t.close();
process.exit(bad || t.errors.length ? 1 : 0);
