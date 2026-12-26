// Pictures for the README. node tests/docshots.mjs a|b
import { boot } from './harness.mjs';
const t = await boot({ w: 1200, h: 720, scale: 2 });
const p = t.page;
const go = async (name, js) => {
  await t.ev((js) => { (0, eval)(js); document.getElementById('titlecard').className = ''; document.querySelectorAll('.toast').forEach((e) => e.remove()); G.render(); }, js);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `docs/${name}.jpg`, type: 'jpeg', quality: 84 });
};
if (process.argv[2] === 'a') {
  await t.ev(() => { G.debugHold = false; }); await p.waitForTimeout(6000); await t.ev(() => { G.debugHold = true; });
  await p.screenshot({ path: 'docs/title.jpg', type: 'jpeg', quality: 84 });
  await go('slip', "start('story','monkey');G.graceT=1e9;{const n=npc('shopper');at(-1.6,-21.4,1.9);run(0.5);n.pos.set(1,0,-21.4);n.vel.set(2,0,0);n.slip('poop',1);run(0.57);}");
  await go('ride', "start('story','monkey','spring');G.graceT=1e9;{const n=npc('priest');n.pos.set(1,0,-46);at(1,-46,0);G.player.pounce(n);run(0.75);G.rig.snap(G.player.pos);run(0.05);}");
} else {
  await go('bus', "start('story','raccoon');G.graceT=1e9;run(40,()=>G.bus.state!=='stopped');{const b=G.bus;at(b.pos.x-1,b.pos.z+1.9,Math.PI);run(.3);press('KeyE');run(.06);release('KeyE');run(.6);const n=npc('tourist');n.pos.set(b.pos.x-15,0,b.pos.z+1);press('KeyW');run(1.55);}");
  await go('chase', "start('story','monkey');{G.graceT=0;at(-1,-27,0);const f=G.items.items.find(i=>i.type==='fish'&&i.state!=='gone');G.player.take(f);for(const [id,x,z] of [['fishmonger',-1.5,-30.3],['officer',1,-31.6]]){const n=npc(id);n.pos.set(x,0,z);n.yaw=0;n.startChase('thief');}press('KeyS','ShiftLeft');run(.75);}");
  await go('onsen-winter', "start('story','monkey','winter');G.graceT=1e9;{const w=G.world.waters.find(w=>w.type==='onsen');at(w.x-1.5,w.z+.6,0);run(4);}");
}
console.log(t.errors);
await t.close();
