// The prank notebook (いたずら帳). Like the Goose game's to-do list, but it is personal:
// every resident gets a page with four ways to spoil their day, the town gets its own page,
// and there is a page of showing-off that depends on which animal you are.

const is = (id) => (e) => e.npc && e.npc.id === id;
const T = (title, hint, points, on, test, extra) => ({ title, hint, points, on: Array.isArray(on) ? on : [on], test: test || (() => true), ...extra });

export const TASKS = {
  // ------------------------------------------------------------------ Farmer Tanaka
  daikon: T("Pull up one of his prize daikon", "His field is north-west of the shops. Stand by a leafy top and press E. Heave!", 150, 'pulled', (e) => e.item.type === 'daikon', { who: 'farmer' }),
  scarecrow: T('Tear his scarecrow to bits', 'East edge of the field. Stand next to it and press R.', 200, 'scarecrowTorn', null, { who: 'farmer' }),
  farmerPants: T('Pull his trousers down', "Sneak up behind him with empty hands (hold C), then press E. Works best when he's busy watering.", 300, 'pantsed', is('farmer'), { who: 'farmer' }),
  farmerBees: T('Introduce him to some bees', "A beehive hangs in a tree near the field, and another by the shrine. Climb up and grab it, or knock it down, then throw it at him. Then keep moving.", 350, 'bees', is('farmer'), { who: 'farmer' }),

  // ------------------------------------------------------------------ Priest Sato
  leaves: T('Ruin his leaf pile', 'He sweeps leaves into piles in front of the shrine, north end of the shopping street. Run straight through one.', 150, 'leafScatter', null, { who: 'priest' }),
  priestRain: T('Make it "rain" on him', "Get above him: the torii gate, a roof or a tree over his sweeping spot. Then hold Z and aim with the mouse.", 350, 'peedOn', (e) => is('priest')(e) && e.high, { who: 'priest' }),
  priestHat: T('Steal the hat off his head', 'Jump at him from behind and press E, or drop onto his head from above and help yourself.', 250, 'hatStolen', is('priest'), { who: 'priest' }),
  priestRide: T('Ride around on his head', 'Jump and land on his head: from a wall, a tree, or with a good run-up. Steer with WASD.', 300, 'ride', is('priest'), { who: 'priest' }),

  // ------------------------------------------------------------------ Fishmonger
  fishStash: T('Steal a fish and get it home', 'Grab one off his stall when he looks away, then carry it to your nest in the bamboo, far south-west.', 300, 'stash', (e) => e.item.type === 'fish' || e.item.type === 'octopus', { who: 'fishmonger' }),
  fishSlap: T('Slap him with his own fish', 'Hold a fish, point the mouse at him, click and let go.', 300, 'fishSlap', is('fishmonger'), { who: 'fishmonger' }),
  octoHat: T('Give him an octopus for a hat', 'The octopus is on his stall. Throw it at his head, or drop it from a roof.', 350, 'octopus', is('fishmonger'), { who: 'fishmonger' }),
  stall: T('Wreck his stall', 'Something big has to go through it. A person running blind would do. So would a bus.', 400, 'smash', (e) => e.b.tag === 'fishstall', { who: 'fishmonger' }),

  // ------------------------------------------------------------------ Dango lady
  grillPee: T('Put out her grill. The natural way.', 'The grill is outside the dango shop. Stand close, point the mouse at it and hold Z.', 300, 'grillOut', (e) => e.kind === 'pee', { who: 'dango' }),
  dangoSlip: T('Make her slip over', "Leave a puddle, a fish or a little present where she walks, then wait somewhere you can watch.", 250, 'slip', is('dango'), { who: 'dango' }),
  dangoTug: T('Win a tug-of-war', "Let someone grab what you're holding, then tap E in time with the pulse to win it back.", 300, 'tugWon', null, { who: 'dango' }),
  fireworks: T('Grill some fireworks', 'There is a box of fireworks behind the shrine. Put it on her lit grill with E. Run.', 500, 'fireworks', null, { who: 'dango' }),

  // ------------------------------------------------------------------ Grandpa
  grandpaOut: T('Get him out of the hot spring', 'North-east, behind the bamboo fence. A bark in the ear, something heavy, or anything at all in the water.', 200, 'grandpaOut', null, { who: 'grandpa' }),
  warmSpring: T('Warm up his bath for him', 'Stand at the edge of the hot spring and hold Z, aiming into the water. He will work it out.', 300, 'onsenPee', null, { who: 'grandpa' }),
  towel: T('Steal his towel', "It's folded on the bench by the spring. Without it, he has some decisions to make.", 200, 'pickup', (e) => e.item.type === 'towel', { who: 'grandpa' }),
  grandpaBucket: T('Put a bucket on his head', 'The yellow bucket is by the spring. Throw it at his head and he will not see where he is going.', 300, 'bucketHead', is('grandpa'), { who: 'grandpa' }),

  // ------------------------------------------------------------------ Grandma
  shoji: T('Punch a hole in her paper screens', 'Her house is east of the shops. Hop onto the veranda, face a white screen and press R.', 150, 'shojiTear', null, { who: 'grandma' }),
  laundry: T('Give her clean laundry a swim', 'Take something off the washing line and drop it in her koi pond.', 200, 'itemWater', (e) => !!e.item.def.laundry, { who: 'grandma' }),
  glasses: T('Take her glasses', 'Jump up behind her and press E. Without them she can barely see you at all.', 300, 'hatStolen', (e) => is('grandma')(e) && e.item.type === 'glasses', { who: 'grandma' }),
  grandmaStep: T('Leave a little present in her path', 'Press X somewhere she walks every day, then hide and wait. She will find it with her foot.', 350, 'slip', (e) => is('grandma')(e) && e.cause === 'poop', { who: 'grandma' }),

  // ------------------------------------------------------------------ Mr. Suzuki
  wig: T("Find out if that's his real hair", 'He waits at the bus stop, south of the main road. Jump at his head and grab (E).', 350, 'hatStolen', (e) => e.item.type === 'wig', { who: 'salary' }),
  missBus: T('Make him miss his bus', 'When the bus pulls in, keep him busy: steal his briefcase, trip him up, or steal the bus.', 300, 'missedBus', null, { who: 'salary' }),
  salaryPee: T('Mistake him for a lamp post', 'He is always on the phone. Walk right up, point at his leg and hold Z.', 300, 'peedOn', is('salary'), { who: 'salary' }),
  briefcase: T('Drop his briefcase in some water', 'The rice paddies are just west of the bus stop. The reports were due today.', 250, 'itemWater', (e) => e.item.type === 'briefcase', { who: 'salary' }),

  // ------------------------------------------------------------------ Officer
  bonkCop: T('Bonk the police officer', 'He guards the police box on the shopping street. Throw something solid. Then leave.', 250, 'hitNpc', is('officer'), { who: 'officer' }),
  copCap: T('Steal his cap', 'Same trick as any other hat. Bigger consequences.', 300, 'hatStolen', is('officer'), { who: 'officer' }),
  copMiss: T('Make him dive for you and miss', 'When he is right behind you he crouches, then leaps. Swerve or jump at the last moment.', 300, 'lungeMiss', is('officer'), { who: 'officer' }),
  wriggle: T('Get arrested. Then un-arrested.', 'When he carries you off, mash Space to wriggle free before he reaches the woods.', 300, 'wriggleFree', null, { who: 'officer' }),

  // ------------------------------------------------------------------ the whole town
  hijack: T('Steal the bus', 'Wait for it at the stop, walk up to it and press E.', 400, 'hijack', null, { who: 'town' }),
  busBonk: T('Send someone flying with the bus', "They're fine. Everyone in this town is made of rubber.", 300, 'busHit', null, { who: 'town' }),
  wreck10: T('Smash 10 things', 'Fences, stalls, bins, vending machines. The bus helps.', 500, 'smash', null, { who: 'town', count: 10 }),
  threeChase: T('Get three people chasing you at once', 'Steal something in the shopping street and do a lap.', 400, 'chasers', (e) => e.n >= 3, { who: 'town' }),
  ruinOne: T("Completely ruin somebody's day", 'Everyone has a mood. Keep finding new ways to make it worse until they lose it entirely.', 600, 'ruined', null, { who: 'town' }),
  goldCat: T('Steal the Golden Lucky Cat and bring it home', 'It sits on the dango shop counter, and it is heavy. Drag it all the way to your nest... or give it a lift.', 1500, 'stash', (e) => e.item.type === 'goldCat', { who: 'town', finale: true }),

  // ------------------------------------------------------------------ showing off
  jizoHat: T('Give a Jizo statue a hat', 'Three small stone statues stand by the road, south-west of the crossing. Bring one something to wear and press E. The only nice thing on this list.', 200, 'jizoHat'),
  civilized: T('Use the public restroom like a gentleman', 'There is a little restroom in the park, south of the road. Press E at the door.', 250, 'civilized'),
  poopHat: T("Leave a present on someone's head", 'Ride around on somebody, then press X.', 500, 'poopHat'),
  poopThrow: T('Throw a present at somebody', 'You can pick it up. You may wish you had not.', 400, 'poopHit'),
  domino: T('Knock one person over with another', 'Trip somebody up while they are standing next to a friend.', 300, 'domino'),
  shortCircuit: T('Short-circuit a vending machine', 'Electricity and Z do not mix.', 300, 'vendPee'),
  allDaikon: T('Pull up all six daikon', 'He replants them when he gets them back, so be quick.', 400, 'pulled', (e) => e.item.type === 'daikon', { count: 6, uniqueKey: (e) => e.item.id }),
  allShoji: T('Punch out all four paper screens', 'She patches them when she notices.', 400, 'shojiTear', null, { count: 4, uniqueKey: (e) => 'p' + e.i }),
  closeCalls: T('Have 5 close calls', 'When someone stops and listens, freeze or hide. If they turn round, look right at you and see nothing, it counts.', 400, 'closeCall', null, { count: 5 }),
  stash10: T('Stash 10 different things at home', 'Anything left in your nest stays yours.', 500, 'stash', null, { count: 10, uniqueKey: (e) => e.item.id }),
  sniper: T('Hit someone from a tree or a rooftop', 'Climb, point, click.', 300, 'hitNpc', (e) => e.fromHigh),
  ruinAll: T('Ruin everybody\'s day', 'All eight of them. In one day. The newspaper will need a bigger page.', 3000, 'ruined', null, { count: 8, uniqueKey: (e) => ['farmer', 'priest', 'fishmonger', 'dango', 'grandpa', 'grandma', 'salary', 'officer'].includes(e.npc.id) && e.npc.id }),
  catBus: T('Bring the Golden Cat home by bus', 'Hold the cat while you steal the bus and it comes along for the ride.', 800, 'catBus'),
  // monkey only
  snowMonkey: T('Soak in the hot spring like a snow monkey', 'Climb in and hold still. Everyone calms down eventually.', 200, 'bathe', null, { char: 'monkey' }),
  torii: T('Sit on top of the torii gate', 'Climb a red pillar at the shrine entrance with Space.', 150, 'perch', (e) => e.c.tag === 'torii', { char: 'monkey' }),
  busRide: T('Ride out of town on the roof of the bus', 'Climb on while it waits at the stop, and hold on.', 400, 'busRide', null, { char: 'monkey' }),
  pelt3: T('Pelt 3 people from up high', 'Treetop or rooftop, your choice.', 400, 'hitNpc', (e) => e.fromHigh, { char: 'monkey', count: 3 }),
  // raccoon only
  wash: T('Wash something, as raccoons do', 'Hold something, stand in water, press R. Washed things are worth double at home.', 150, 'wash', null, { char: 'raccoon' }),
  drains: T('Travel by drain', 'Stand on a grate and press E.', 150, 'drainTravel', null, { char: 'raccoon' }),
  rummage3: T('Rummage through 3 bins', 'Press E beside a bin. Sometimes there is treasure. Usually there is not.', 300, 'rummage', null, { char: 'raccoon', count: 3 }),

  // ------------------------------------------------------------------ extra pranks for Mayhem Rush
  bell: T('Ring the shrine bell', 'The thick rope in front of the shrine hall. Press E.', 150, 'bellRing', (e) => e.byPlayer),
  taiko: T('Bang the big drum', 'East side of the shrine. DON!', 120, 'taiko'),
  vending: T('Buy yourself a drink', 'Vending machines take ¥100 coins. The shrine offering box has some.', 200, 'vending'),
  anySlip: T('Make somebody slip over', 'Puddles, fish, cans, marbles, presents. The floor is your canvas.', 250, 'slip'),
  slip3: T('Make people slip 3 times', 'Location, location, location.', 450, 'slip', null, { count: 3 }),
  anyHat: T("Steal the hat off someone's head", 'Jump at them and press E.', 250, 'hatStolen'),
  hats3: T('Steal 3 hats', 'Off three heads.', 500, 'hatStolen', null, { count: 3 }),
  anyPee: T('Pee on somebody', 'Point at them and hold Z.', 250, 'peedOn'),
  anyRide: T('Ride on somebody', 'Land on their head.', 250, 'ride'),
  rideCrash: T('Ride somebody into a wall', 'Hop on, steer, close your eyes.', 400, 'bonkWall', (e) => e.how === 'ridden'),
  anyBucket: T("Put a bucket on someone's head", 'Farm and hot spring both have buckets.', 300, 'bucketHead'),
  anyBees: T('Set the bees on somebody', 'Hives hang in the trees near the field and the shrine.', 350, 'bees'),
  scare3: T('Startle 3 people', 'Get close and press Q.', 250, 'mischief', (e) => e.kind === 'scare', { count: 3 }),
  break3: T('Break 3 fragile things', 'Cups, bottles, teapots. Throw hard.', 300, 'shatter', null, { count: 3 }),
  smash5: T('Smash 5 bits of town', 'Send people or buses through things.', 400, 'smash', null, { count: 5 }),
  steal5: T('Snatch 5 things from their owners', 'If it belongs to somebody, it counts.', 300, 'mischief', (e) => e.kind === 'steal', { count: 5 }),
  bins2: T('Knock over 2 bins', 'Run at them.', 150, 'binTipped', null, { count: 2 }),
  well: T('Drop something down the well', 'By the field. Plop.', 150, 'wellDrop'),
  wet3: T('Throw 3 things into water', 'Ponds, paddies, bath water.', 200, 'itemWater', (e) => e.thrown, { count: 3 }),
  escape2: T('Get away from 2 chases', 'Outrun them, climb, hide in a bush, or go down a drain.', 300, 'escape', null, { count: 2 }),
  tanukiPond: T('Put the tanuki statue in the pond', "In grandma's garden. It is heavy; drag it with E.", 350, 'itemWater', (e) => e.item.type === 'tanuki'),
  duck: T("Steal Grandpa's rubber duck", 'It floats in the hot spring.', 150, 'pickup', (e) => e.item.type === 'duck'),
  lantern: T('Bring down a paper lantern', 'They hang over the shopping street. Throw something.', 150, 'lanternDown'),
  eat3: T('Eat 3 snacks', 'Hold food and press R. What goes in must come out.', 150, 'eat', null, { count: 3 }),
  pigeons: T('Scatter the pigeons', 'Run at them, or bark.', 80, 'birdsScatter'),
  hitAny: T('Bonk somebody with something', 'Hold it, point, click.', 150, 'hitNpc'),
  persimmon: T('Shake down some persimmons', 'The tree with orange fruit by the farmhouse. Climb it.', 120, 'treeShake'),
  stash3: T('Bring 3 stolen things home', 'To the nest, far south-west.', 350, 'stash', (e) => !!e.item.owner, { count: 3, uniqueKey: (e) => e.item.id }),
  closeCall1: T('Have a close call', 'Sneak up on somebody. When they stop to listen, freeze.', 200, 'closeCall'),
  combo8: T('Reach an 8-prank combo', 'Keep going. Do not stop to think.', 400, 'combo', (e) => e.n >= 8),
};
for (const [id, t] of Object.entries(TASKS)) t.id = id;

export const PAGES = [
  { id: 'farmer', name: 'Farmer Tanaka', jp: '農家', place: 'The farm' },
  { id: 'priest', name: 'Priest Sato', jp: '神主', place: 'The shrine' },
  { id: 'fishmonger', name: 'Goro the Fishmonger', jp: '魚屋', place: 'Shopping street' },
  { id: 'dango', name: 'Hanae, Dango Shop', jp: '団子屋', place: 'Shopping street' },
  { id: 'grandpa', name: 'Grandpa Jiro', jp: 'おじいさん', place: 'The hot spring' },
  { id: 'grandma', name: 'Grandma Hanako', jp: 'おばあさん', place: 'The big house' },
  { id: 'salary', name: 'Mr. Suzuki', jp: '会社員', place: 'The bus stop' },
  { id: 'officer', name: 'Officer Kobayashi', jp: 'お巡りさん', place: 'The police box' },
  { id: 'town', name: 'The Whole Town', jp: 'もみじ町', place: 'Everywhere' },
];
for (const p of PAGES) p.tasks = Object.keys(TASKS).filter((k) => TASKS[k].who === p.id);
export const MAIN_CARD = PAGES.flatMap((p) => p.tasks).filter((id) => id !== 'goldCat');
export const FINALE = 'goldCat';
export const FINALE_UNLOCK = 16;
export const BONUS_CARD = {
  monkey: ['snowMonkey', 'torii', 'busRide', 'pelt3', 'catBus', 'closeCalls', 'poopHat', 'poopThrow', 'domino', 'shortCircuit', 'jizoHat', 'civilized', 'allDaikon', 'allShoji', 'stash10', 'ruinAll'],
  raccoon: ['wash', 'drains', 'rummage3', 'catBus', 'closeCalls', 'poopHat', 'poopThrow', 'domino', 'shortCircuit', 'jizoHat', 'civilized', 'allDaikon', 'allShoji', 'stash10', 'sniper', 'ruinAll'],
};
export const RUSH_POOL = [
  'daikon', 'scarecrow', 'leaves', 'fishSlap', 'octoHat', 'grillPee', 'fireworks', 'grandpaOut', 'warmSpring', 'towel', 'shoji', 'laundry', 'wig', 'briefcase',
  'bonkCop', 'copMiss', 'threeChase', 'jizoHat', 'poopHat', 'poopThrow', 'domino', 'shortCircuit', 'sniper', 'snowMonkey', 'torii', 'wash', 'drains', 'rummage3',
  'bell', 'taiko', 'vending', 'anySlip', 'slip3', 'anyHat', 'hats3', 'anyPee', 'anyRide', 'rideCrash', 'anyBucket', 'anyBees', 'scare3', 'break3', 'smash5', 'steal5',
  'bins2', 'well', 'wet3', 'escape2', 'tanukiPond', 'duck', 'lantern', 'eat3', 'pigeons', 'hitAny', 'persimmon', 'stash3', 'closeCall1', 'combo8',
];
const EASY = new Set(['leaves', 'bell', 'taiko', 'pigeons', 'hitAny', 'scare3', 'bins2', 'daikon', 'shoji', 'anySlip', 'anyPee', 'eat3', 'lantern', 'towel']);

export class TaskManager {
  constructor(g, mode, charId, save) {
    this.g = g;
    this.mode = mode;
    this.char = charId;
    this.save = save;
    this.state = {};
    this.done = new Set();
    this.pages = [];
    this.completedCount = 0;
    this.lastCompleteT = 0;
    if (mode === 'story') {
      const prog = save.story[charId];
      for (const id of prog.done.concat(prog.bonus)) if (TASKS[id]) this.done.add(id);
      for (const p of PAGES) this.pages.push(p);
      this.pages.push({ id: 'bonus', name: 'Showing Off', jp: 'おまけ', place: 'Extras', tasks: BONUS_CARD[charId] });
    } else this.drawRushCard();
    this.unsub = (ev) => this.handle(ev);
    g.events.onAny(this.unsub);
  }

  isVisible(id) {
    if (this.mode === 'story' && id === FINALE) return this.mainDoneCount() >= FINALE_UNLOCK || this.done.has(FINALE);
    return true;
  }
  mainDoneCount() {
    return MAIN_CARD.filter((t) => this.done.has(t)).length;
  }
  page(id) {
    return this.pages.find((p) => p.id === id) || null;
  }
  pageDone(p) {
    return p.tasks.every((t) => this.done.has(t));
  }

  drawRushCard() {
    const g = this.g;
    const n = (this.cardNumber || 0) + 1;
    const pool = RUSH_POOL.filter((id) => {
      const t = TASKS[id];
      return !(t.char && t.char !== this.char) && !this.done.has(id);
    });
    const all = g.rng.shuffle(pool.slice());
    // always at least two quick wins, so a card never starts cold
    const easy = all.filter((id) => EASY.has(id)).slice(0, 2);
    const pick = easy.concat(all.filter((id) => !easy.includes(id))).slice(0, 5);
    this.pages = [{ id: 'rush' + n, name: `Mayhem List No. ${n}`, jp: 'いたずら', place: 'Clear it for +45 seconds', tasks: pick }];
    for (const id of pick) this.state[id] = { n: 0, keys: new Set() };
    this.cardNumber = n;
  }

  handle(ev) {
    for (const c of this.pages.slice()) {
      for (const id of c.tasks) {
        if (this.done.has(id) || !this.isVisible(id)) continue;
        const t = TASKS[id];
        if (!t.on.includes(ev.type)) continue;
        if (t.char && t.char !== this.char) continue;
        if (!t.test(ev, this.g)) continue;
        if (t.count) {
          const st = this.state[id] || (this.state[id] = { n: 0, keys: new Set() });
          if (t.uniqueKey) {
            const k = t.uniqueKey(ev);
            if (!k || st.keys.has(k)) continue;
            st.keys.add(k);
          }
          st.n++;
          this.g.ui.taskProgress(id, st.n, t.count);
          if (st.n < t.count) continue;
        }
        this.complete(id);
      }
    }
  }

  progress(id) {
    const t = TASKS[id];
    if (!t.count) return null;
    const st = this.state[id];
    return { n: st ? st.n : 0, of: t.count };
  }

  complete(id) {
    const g = this.g;
    if (this.done.has(id)) return;
    this.done.add(id);
    this.completedCount++;
    this.lastCompleteT = g.time;
    const t = TASKS[id];
    g.score.addFlat(t.points);
    g.audio.sfx('stamp', null, 1);
    g.audio.sfx('chime', null, 1);
    g.music.stinger('task');
    g.ui.stamp(id);
    g.events.emit('taskDone', { id });
    if (this.mode === 'story') {
      const prog = this.save.story[this.char];
      const main = MAIN_CARD.includes(id);
      const list = main || id === FINALE ? prog.done : prog.bonus;
      if (!list.includes(id)) list.push(id);
      if (main && this.mainDoneCount() === FINALE_UNLOCK && !this.done.has(FINALE)) g.onFinaleUnlocked();
      if (id === FINALE) g.onMainCardComplete();
      g.persist();
    } else if (this.pages[0].tasks.every((x) => this.done.has(x))) {
      g.onRushCardCleared();
      this.drawRushCard();
      g.ui.buildCard();
    }
    g.checkUnlocks();
  }

  dispose() {
    const i = this.g.events.any.indexOf(this.unsub);
    if (i >= 0) this.g.events.any.splice(i, 1);
  }
}
