import * as THREE from 'three';
import { box, cyl, sphere, cone, torus, group, fuse } from '../render/geom.js';
import { rand, pick, yawTo } from '../core/math.js';

// Things people hold while doing their jobs.
export function buildProps() {
  const broom = group({ rx: -0.75 });
  broom.add(cyl(0.013, 0.013, 1.25, '#c9ab75', { y: -0.18 }));
  broom.add(cone(0.12, 0.36, '#b08a52', { y: -0.9, rx: Math.PI, sz: 0.5 }));
  broom.add(torus(0.035, 0.008, '#b9564a', { y: -0.74, rx: Math.PI / 2 }));
  const net = group({ rx: 0.9 });
  net.add(cyl(0.012, 0.012, 1.1, '#c9ab75', { y: 0.35 }));
  net.add(torus(0.17, 0.011, '#8e969b', { y: 1.05 }));
  net.add(cone(0.16, 0.3, '#f4f1e8', { y: 1.0, z: -0.12, rx: -Math.PI / 2, mat: { transparent: true, opacity: 0.6 } }));
  const phone = group();
  phone.add(box(0.045, 0.09, 0.015, '#3a3735', { y: 0.02 }));
  const tea = group();
  tea.add(cyl(0.036, 0.03, 0.065, '#8aa088', { y: -0.02 }));
  const beater = group({ rx: 0.5 });
  beater.add(cyl(0.011, 0.011, 0.44, '#c9ab75', { y: 0.2 }));
  beater.add(torus(0.1, 0.012, '#c9ab75', { y: 0.5 }));
  beater.add(torus(0.06, 0.01, '#b08a52', { y: 0.5 }));
  const can = group();
  const out = { broom, net, phone, tea, beater, can };
  for (const k of Object.keys(out)) out[k] = fuse(out[k]);
  return out;
}

// ------------------------------------------------------------------------------- routine hooks
export function hook(n, st, phase, dt) {
  const g = n.g;
  const h = st.hook;
  if (!h) return;
  const fx = (k) => g.fixtureByKey(k);
  switch (h) {
    case 'sweepA':
    case 'sweepB':
      if (phase === 'tick') {
        const pile = fx('leafpile' + h.slice(-1));
        if (pile) pile.regrow(dt / 8);
        if (Math.random() < dt * 1.6) g.audio.sfx('sweep', n.pos, 0.3);
      }
      break;
    case 'offering':
      if (phase === 'end') fx('offering')?.refill();
      break;
    case 'ringBell':
      if (phase === 'end') fx('bell')?.ring(n, true);
      break;
    case 'omikuji':
      if (phase === 'end') fx('omikuji')?.repair();
      break;
    case 'irasshai':
      if (phase === 'start') n.say(pick(['Irasshaimase~!', 'Fresh fish! Fresh fish!', 'So fresh it slaps!']), 2.4, 'happy');
      break;
    case 'dangocall':
      if (phase === 'start') n.say(pick(['Dango~! Hot dango~!', 'Three for two hundred!']), 2.2, 'happy');
      break;
    case 'phone':
      if (phase === 'start') n.say(pick(['Hai! Hai! Of course, boss!', 'Moushiwake gozaimasen!', 'The reports are PERFECT, sir!']), 2.6);
      else if (phase === 'tick' && Math.random() < dt * 0.35) n.say(pick(['Hai!', 'Hai, hai!', 'So sorry!']), 1.2);
      break;
    case 'futonBeat':
      if (phase === 'tick') {
        n.beatT = (n.beatT || 0) + dt;
        if (n.beatT > 0.667) {
          n.beatT = 0;
          g.audio.sfx('thwack', n.pos, 0.5);
          g.particles.dust(28 + rand(-0.4, 0.4), 0.9, -13, 2);
        }
      }
      break;
    case 'feedKoi':
      if (phase === 'start') fx('koi')?.feed(n.pos.x, n.pos.z);
      break;
    case 'buyCoffee':
      if (phase === 'end') g.audio.sfx('vend', n.pos, 0.5);
      break;
    case 'grill':
      if (phase === 'tick') {
        const f = fx('grill');
        if (f && f.lit && Math.random() < dt * 4) g.particles.steam(f.pos.x, 1.05, f.pos.z, 0.13);
      }
      break;
    case 'photo':
      if (phase === 'start') n.say(pick(['Sugoi! So authentic!', 'Say cheese, shrine!', 'This is going on my blog.']), 2);
      else if (phase === 'tick' && Math.random() < dt * 0.7) {
        g.audio.sfx('shutter', n.pos, 0.6);
        g.particles.flash(n.pos.x + Math.sin(n.yaw) * 0.4, 1.4, n.pos.z + Math.cos(n.yaw) * 0.4);
      }
      break;
    default:
      break;
  }
}

// ------------------------------------------------------------------------------- aftermath
const near = (n, r) => {
  const a = rand(0, 6.28);
  return [n.pos.x + Math.cos(a) * r, n.pos.z + Math.sin(a) * r];
};
const water = (n) => {
  const w = n.g.nearestWash(n.pos.x, n.pos.z);
  return [w[0], w[1]];
};
const circle = (r = 2.4) => ({
  go: (n) => near(n, r),
  wander: (n) => near(n, r),
});

export function whoDidThat(n) {
  const g = n.g;
  if (n.ruined) return n.setMode('broken');
  const p = g.player;
  if (!p) return n.setMode('routine');
  if (n.canSee(true)) {
    n.grudge = Math.max(n.grudge, 1.2);
    return n.alarm('shoo');
  }
  n.say(pick(['WHO did that?!', 'Dare da?! (Who\'s there?!)', 'Show yourself!']), 1.8, 'shout');
  n.setMode('investigate', { x: p.pos.x + rand(-4, 4), z: p.pos.z + rand(-4, 4), run: true, dur: 2.6 });
}

export function fellOver(n) {
  void n;
  return [{ act: pick(['stomp', 'fist', 'coverHead']), dur: 0.9, say: pick(['Ita tata...', 'My BACK!', 'My tailbone!', 'Mou!!']), mood: 'grumble' }];
}

export function seeingStars(n) {
  void n;
  return [{ act: 'coverHead', dur: 1.1, say: pick(['Which way is up...', 'I saw my ancestors.', 'Am I... a teapot?', 'Mama...?']), mood: 'grumble', icon: '💫' }];
}

export function soaked(n) {
  return [
    { act: 'tremble', dur: 1.4, say: pick(['S-s-samui...! (C-cold!)', 'My socks. My SOCKS.', 'Hakushon!! (Achoo!)']) },
    { act: 'shakeLeg', dur: 0.9, tick: () => n.g.particles.drip(n.pos.x + rand(-0.4, 0.4), 0.6, n.pos.z + rand(-0.4, 0.4)) },
  ];
}

// Standing back up, slowly working out what that was.
export function poopFreak(n) {
  n.stain('back', '#7b5638', 1.15);
  n.poopy = 45;
  const w = water(n);
  const endings = [
    [{ act: 'hop', dur: 2.4, say: 'KUTSU GA!! (MY SHOE!!)' }, { act: 'wipeFoot', dur: 2.2, say: 'Off, off, OFF!' }],
    [{ act: 'panicRun', dur: 8, go: [w[0], w[1]], speed: n.def.run * 0.9, say: 'WATER! I need WATER!' }, { act: 'wash', dur: 2.2, start: (m) => m.g.audio.sfx('wash', m.pos, 1), end: (m) => m.clean() }],
    [{ act: 'panicRun', dur: 3.4, ...circle(2.6), speed: 4.6, say: 'IT\'S ON ME! IT\'S ON ME!' }, { act: 'gag', dur: 1.2 }],
    [{ act: 'gag', dur: 1.2, sfx: 'gag' }, { act: 'horror', dur: 0.4, end: (m) => m.topple(m.forward(new THREE.Vector3()).clone().multiplyScalar(-1), 0.75, (k) => whoDidThat(k), { cause: 'faint', back: true, min: 2.6 }) }],
    [{ act: 'tantrum', dur: 2.8, say: 'I JUST WASHED THESE!!', mood: 'cry' }],
  ];
  let i = Math.floor(rand(0, endings.length));
  if (i === n.lastEnding) i = (i + 1) % endings.length;
  n.lastEnding = i;
  return [
    { act: 'lookShoe', dur: 1.25, say: pick(['...hm?', '...what is...', 'Is that mud?']), mood: 'talk' },
    { act: 'gag', dur: 0.75, sfx: 'gag' },
    { act: 'scream', dur: 1.0, say: pick(['UNKO DA!!!', 'IT\'S POOP!!!', 'IYAAAAA!!!']), voice: 'scream', loud: true },
    ...endings[i],
  ];
}

export function poopHit(n, zone) {
  const w = water(n);
  return [
    { act: zone === 'head' ? 'blind' : 'slowRealise', dur: 0.75 },
    { act: 'gag', dur: 0.9, sfx: 'gag', say: pick(['...please be chocolate.', 'It\'s WARM.', '...']), mood: 'talk' },
    { act: 'scream', dur: 1.05, say: pick(['IT THREW ITS— AAAAGH!!!', 'UNKO!! ON MY FACE!!', 'WHY DOES IT HAVE AIM?!']), voice: 'scream', loud: true },
    { act: 'panicRun', dur: 9, go: [w[0], w[1]], speed: n.def.run * 0.95, tick: (m) => Math.random() < 0.02 && m.say(pick(['GET IT OFF!', 'IT\'S IN MY MOUTH!', 'CLEAR THE WAY!']), 1) },
    { act: 'wash', dur: 2.4, start: (m) => m.g.audio.sfx('wash', m.pos, 1), tick: (m, dt) => Math.random() < dt * 8 && m.g.particles.splash(m.pos.x, 0.5, m.pos.z, 2), end: (m) => m.clean() },
  ];
}

export function peeFreak(n, high) {
  const w = water(n);
  const endings = [
    [{ act: 'shakeLeg', dur: 1.8, say: 'Kutsushita!! (My SOCKS!!)' }, { act: 'panicRun', dur: 8, go: [w[0], w[1]], speed: n.def.run * 0.85 }, { act: 'wash', dur: 1.8, end: (m) => m.clean() }],
    [{ act: 'shakeLeg', dur: 1.4 }, { act: 'coverPants', dur: 3, ...circle(2), speed: 2.2, say: 'It\'s not mine! IT\'S NOT MINE!' }],
    [{ act: 'horror', dur: 1.1 }, { act: 'panicRun', dur: 3, ...circle(2.6), speed: 4.4, say: 'I\'m DEFILED!' }],
  ];
  return [
    { act: 'scream', dur: 0.95, say: high ? pick(['THAT ISN\'T RAIN!!', 'IT\'S YELLOW!!']) : pick(['IT\'S PEEING ON ME!!', 'SHONBEN?!', 'I\'M NOT A TREE!!']), voice: 'scream', loud: true },
    ...pick(endings),
  ];
}

export function hatGone(n, it) {
  switch (it.type) {
    case 'wig':
      return [
        { act: 'startle', dur: 0.4 },
        { act: 'coverHead', dur: 0.9, say: '...breezy.', mood: 'talk' },
        { act: 'scream', dur: 0.9, say: 'ZURA GA!!! (MY WIG!!!)', voice: 'scream', loud: true },
        { act: 'coverHead', dur: 2.6, ...circle(2.4), speed: 4.6, say: 'DON\'T LOOK! NOBODY LOOK!' },
      ];
    case 'glasses':
      return [
        { act: 'startle', dur: 0.4 },
        { act: 'grope', dur: 6.5, ...circle(1.8), speed: 0.9, say: 'Megane, megane... (Glasses, glasses...)', mood: 'talk', tick: (m, dt) => Math.random() < dt * 0.35 && m.say(pick(['Is that you, dear?', 'Excuse me, sir. Oh. A bush.', 'Who turned the world off?']), 1.8) },
      ];
    case 'policeCap':
      return [{ act: 'startle', dur: 0.3 }, { act: 'stomp', dur: 0.8, say: 'That is GOVERNMENT PROPERTY!' }];
    case 'eboshi':
      return [{ act: 'coverHead', dur: 0.8, say: 'My... my HAT of OFFICE!' }, { act: 'fist', dur: 0.6 }];
    default:
      return [{ act: 'coverHead', dur: 0.6 }, { act: 'fist', dur: 0.7, say: pick(['HEY! My hat!', 'Kaese!! (Give it back!!)']) }];
  }
}

export function pantsDown(n) {
  return [
    { act: 'startle', dur: 0.45 },
    { act: 'slowRealise', dur: 1.0, say: '...', mood: 'talk' },
    { act: 'scream', dur: 0.8, say: pick(['ZUBON GA!!!', 'MY TROUSERS!!!']), voice: 'scream', loud: true },
    { act: 'coverPants', dur: 2.6, ...circle(2.2), speed: 1.2, say: pick(['They were a GIFT!', 'It\'s laundry day!', 'Don\'t look at the hearts!']), end: (m) => {
      if (Math.random() < 0.6) {
        // you try running with your trousers round your ankles
        m.topple(m.forward(new THREE.Vector3()).clone(), 0.8, (k) => k.perform([{ act: 'pullUp', dur: 1.0, end: (q) => q.pantsUp() }], whoDidThat), { cause: 'trousers' });
      }
    } },
    { act: 'pullUp', dur: 1.1, end: (m) => m.pantsUp() },
    { act: 'stomp', dur: 0.8 },
  ].concat(n.def.officer ? [] : []);
}

// ------------------------------------------------------------------------------- the end of their rope
export function meltdown(n) {
  const g = n.g;
  const open = { act: 'tremble', dur: 1.3, say: pick(['...', '...that\'s it.', '...hah. Ha ha.']), mood: 'talk', start: () => g.audio.sfx('kettle', n.pos, 1) };
  const cryT = (m, dt) => Math.random() < dt * 14 && g.particles.tears(m);
  const S = {
    farmer: () => [
      open,
      { act: 'scream', dur: 1.4, say: 'YOU WANT DAIKON?! HAVE THEM ALL!!', voice: 'scream', loud: true },
      { act: 'panicRun', dur: 7, go: [-37, -26], speed: 5 },
      { act: 'beat', dur: 2.6, spin: 5, tick: (m, dt) => Math.random() < dt * 6 && g.flingPlanted(m) },
      { act: 'despair', dur: 3.6, say: 'Forty years of farming... FORTY YEARS!!', mood: 'cry', tick: cryT },
    ],
    priest: () => [
      open,
      { act: 'panicRun', dur: 9, go: g.poi.bell, speed: 4.8, say: 'KAMI-SAMA!! WHY?!' },
      { act: 'headbang', dur: 4.6, face: () => [0, -54], say: 'NAMU! NAMU! NAMU!', tick: (m, dt) => {
        m.hb = (m.hb || 0) + dt;
        if (m.hb > 0.74) {
          m.hb = 0;
          g.fixtureByKey('bell')?.ring(m, false);
          g.audio.sfx('bonk', m.pos, 0.8);
          g.particles.stars(m.pos.x, 1.6, m.pos.z - 0.3, 3);
        }
      } },
      { act: 'despair', dur: 3, say: 'I shall become a dentist.', mood: 'cry' },
    ],
    fishmonger: () => [
      open,
      { act: 'scream', dur: 1.2, say: 'FISH! IS! CANCELLED!!', voice: 'scream', loud: true },
      { act: 'panicRun', dur: 6, go: [-3.5, -26.5], speed: 5.5 },
      { act: 'swing', dur: 0.9, face: () => [-5.4, -26.5], end: () => g.smashByTag('fishstall', 8) },
      { act: 'laughMad', dur: 2.6, say: 'WAHAHAHA!! FLY, MY BEAUTIES!' },
      { act: 'tantrum', dur: 3.4, mood: 'cry', say: 'I wanted to be a DANCER!', tick: cryT },
    ],
    dango: () => [
      open,
      { act: 'laughMad', dur: 2.0, say: 'Dango? DANGO?! There is no dango!' },
      { act: 'panicRun', dur: 5, go: g.poi.dango, speed: 4.6 },
      { act: 'swing', dur: 2.0, tick: (m, dt) => Math.random() < dt * 7 && g.flingFrom(m, 'dango') },
      { act: 'cry', dur: 4, say: 'I should have married the baker!', mood: 'cry', tick: cryT },
    ],
    grandpa: () => [
      open,
      { act: 'tantrum', dur: 3.2, say: 'I survived SEVENTY WINTERS for THIS?!', mood: 'shout' },
      { act: 'despair', dur: 3.2, say: 'Take me now! TAKE ME NOW!', mood: 'cry', tick: cryT },
    ],
    grandma: () => [
      open,
      { act: 'scream', dur: 1.3, say: 'KONO SARU GAAAA!!!', voice: 'scream', loud: true },
      { act: 'panicRun', dur: 8, go: g.poi.laundry, speed: 5 },
      { act: 'beat', dur: 2.6, spin: 4, say: 'NOBODY! GETS! CLEAN! CLOTHES!', start: () => g.items.items.filter((i) => i.state === 'hanging' && i.def.laundry).forEach((i) => g.items.knockLoose(i, { x: rand(-14, 14), z: rand(-14, 14) })) },
      { act: 'cry', dur: 4, mood: 'cry', say: 'My lovely... clean... sheets...', tick: cryT },
    ],
    salary: () => [
      open,
      { act: 'laughMad', dur: 2.4, say: 'Ha. Haha. Overtime? OVERTIME?!' },
      { act: 'scream', dur: 1.5, say: 'I QUIT!!!', voice: 'scream', loud: true, start: () => g.particles.confetti(n.pos.x, 1.5, n.pos.z, 50, ['#f7f3e8', '#ffffff', '#e8e0ce']) },
      { act: 'panicRun', dur: 5, ...circle(4), speed: 6, tick: (m, dt) => Math.random() < dt * 9 && g.particles.confetti(m.pos.x, 1.4, m.pos.z, 3, ['#f7f3e8', '#ffffff']) },
      { act: 'tantrum', dur: 4, say: 'I\'m going to live in the WOODS!', mood: 'cry', tick: cryT },
    ],
    officer: () => [
      open,
      { act: 'stomp', dur: 1.8, say: 'That! Is! IT!!', start: (m) => m.hat && m.popHat(new THREE.Vector3(3, 5, 0)) },
      { act: 'fist', dur: 1.4, say: 'I trained SIX MONTHS for this!', start: () => g.audio.sfx('whistle', n.pos, 1) },
      { act: 'cry', dur: 4.5, say: 'I just wanted to help old ladies cross the road!', mood: 'cry', tick: cryT },
    ],
  };
  const f = S[n.id];
  return f ? f() : [open, { act: 'scream', dur: 1.3, voice: 'scream', loud: true, say: 'WORST! TOWN! EVER!' }, { act: 'panicRun', dur: 3, ...circle(3), speed: 5 }, { act: 'despair', dur: 3, mood: 'cry', tick: cryT }];
}

export { yawTo, sphere };
