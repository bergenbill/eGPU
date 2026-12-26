// The Momiji Shimbun, evening edition: the day's news, written up from what actually happened to everyone.
import { pick } from '../core/math.js';

// Most newsworthy first. Each entry: kind prefix -> headline + story.
const NEWS = [
  ['wreck', (n, a) => ['BUS EXPLODES; TIMETABLE "UNAFFECTED"', `The 4:15 to the station will not be running, or existing. "I only got out to check a noise," said ${n.name}. Police wish to speak to ${a.an}.`]],
  ['hijack', (n, a) => [`${a.A} STEALS BUS`, `${n.name} was thrown from his own window on Main Street this morning. Witnesses describe the new driver as "about knee height" and "surprisingly confident on corners".`]],
  ['fireworks', (n) => ['FIREWORKS FESTIVAL HELD EARLY, INDOORS, SIDEWAYS', `"Tamaya," said ${n.name}, quietly, from under a table. The council reminds residents that fireworks are not a grilling accessory.`]],
  ['poopHat', (n, a) => ['RESIDENT MISTAKEN FOR LAVATORY', `${n.name} had just put on a clean hat. "It was warm," they told this newspaper, before asking us to leave. ${a.A} suspected.`]],
  ['flung', (n) => ['IT WAS NOT MUD', `${n.name} was struck in the face this afternoon by an object we have agreed not to describe.`]],
  ['octopus', (n) => ['OCTOPUS ATTACKS ON DRY LAND', `Marine experts are baffled. ${n.name} is not baffled. ${n.name} is furious, and smells of the sea.`]],
  ['bees', (n) => ['BEES', `So many bees. ${n.name} was last seen heading for open water at some speed.`]],
  ['hat:wig', (n) => ['IT WAS A WIG', `${n.name} has issued a statement confirming what everybody has politely not mentioned since 2011. He asks for privacy, and for the wig back.`]],
  ['pants', (n) => ['HEART-PATTERNED BOXERS SHOCK TOWN', `${n.name} became the talk of Momiji-chō when his trousers came down in broad daylight. "They were a gift," he said.`]],
  ['peed', (n) => ['LOCAL FORECAST WRONG AGAIN', `"I thought it was rain," said ${n.name}, whose trousers are now being held as evidence. The weather bureau says skies were clear.`]],
  ['ridden', (n, a) => [`${n.short.toUpperCase()} RIDDEN THROUGH TOWN`, `A small ${a.a} was seen steering ${n.name} by the ears. No licence was displayed.`]],
  ['bucket', (n) => ['BUCKET WORN; SHOPFRONT LOSES', `${n.name} walked into four separate things while wearing a bucket. "I'd like it off the record that it echoes in there."`]],
  ['bus-missed', (n) => ['BUS MISSED, MEETING MISSED, PROMOTION MISSED', `${n.name} ran for the bus. The bus did not run for ${n.name}. His boss declined to comment eleven times.`]],
  ['bus', (n) => ['PEDESTRIAN BRIEFLY AIRBORNE', `${n.name} describes the view as "nice, actually". Landing conditions were poor.`]],
  ['fish', (n) => ['MAN SLAPPED WITH FISH; FISH FINE', `The mackerel, described as "very fresh", made full contact. ${n.name} is still turning.`]],
  ['smashed', (n) => ['PROPERTY SMASHED TO MATCHWOOD', `${n.name} opened for business at eight and was closed by gravity at noon. Insurance does not cover ${pick(['monkeys', 'wildlife', 'this'])}.`]],
  ['poop', (n) => ['ANOTHER VICTIM OF THE PAVEMENT', `${n.name} stepped in it. We all heard.`]],
  ['shoji', (n) => ['WHO PUNCHED THE SCREENS?', `${n.name} has repaired them twice. She has run out of paper, and of patience.`]],
  ['leaves', (n) => ['LEAF PILE LOST', `"Two hours," said ${n.name}, staring at where it had been. "Two hours."`]],
  ['grill', (n) => ['DANGO OFF THE MENU "FOR HYGIENE REASONS"', `${n.name} would not say what put the grill out. Regular customers have been asked to stop guessing.`]],
  ['blasted', (n) => ['ROCKET HITS RESIDENT', `${n.name} is not hurt, but is now afraid of July.`]],
];
const QUIET = [
  ['NOTHING HAPPENS IN MOMIJI-CHŌ', 'Residents report a peaceful day. Birds sang. Soup was had. This newspaper struggled to fill the page.'],
  ['LOCAL CAT ASLEEP ON BENCH', 'It is the ninth consecutive day. Experts say there is no reason to expect change.'],
];
const ADS = [
  'WANTED: one (1) bus driver. Must be human.',
  'LOST: one toupee. Sentimental value. Answers to nothing.',
  'FOR SALE: scarecrow, slightly used, in several bags.',
  'GOMI & SONS LAUNDRY. We have seen worse. (We have not.)',
  'Umbrellas! Because you never know what that is.',
  'HIRING: someone to watch the leaves. Just the leaves. All day.',
  'Momiji Onsen: water changed TWICE since Tuesday.',
  'Shoe-cleaning evening class. Fully booked.',
];
const WEATHER = ['Sunny, with a chance of "rain"', 'Mild. Watch your step.', 'Clear skies, falling fruit', 'Light winds, heavy sighs'];

const short = (name) => name.split(' ').pop();

export function buildPaper(g) {
  const mk = g.player && g.player.id === 'raccoon';
  const a = mk ? { a: 'raccoon', an: 'a raccoon', A: 'RACCOON' } : { a: 'monkey', an: 'a monkey', A: 'MONKEY' };
  const folk = g.npcs.filter((n) => n.log.length).sort((x, y) => x.peace - y.peace);
  const stories = [];
  const used = new Set();
  for (const [kind, write] of NEWS) {
    for (const n of folk) {
      if (used.has(n)) continue;
      const hit = [...n.kinds].some((k) => (kind.includes(':') || kind === 'bus' ? k === kind : k.startsWith(kind)));
      if (!hit) continue;
      const [head, text] = write({ name: n.name, short: short(n.name) }, a);
      stories.push({ head, text, npc: n.id });
      used.add(n);
      break;
    }
    if (stories.length >= 3) break;
  }
  if (!stories.length) {
    const q = pick(QUIET);
    stories.push({ head: q[0], text: q[1] });
  }
  const ruined = folk.filter((n) => n.ruined);
  if (ruined.length >= 3) stories.unshift({ head: `${ruined.length} LIVES IN RUINS`, text: `${ruined.map((n) => n.name).slice(0, 4).join(', ')}${ruined.length > 4 ? ' and others' : ''} have all gone home to lie down. The mayor has called an emergency meeting, then hidden.` });
  const st = g.sessionStats;
  return {
    lead: stories[0],
    side: stories.slice(1, 3),
    victims: folk.slice(0, 6).map((n) => ({ id: n.id, name: n.name, peace: Math.round(n.peace), ruined: n.ruined, notes: n.log.slice(-3).map((l) => l.label) })),
    numbers: [
      ['Slipped over', st.slips],
      ['Things smashed', st.smashed],
      ['Things stolen', st.stolen],
      ['Chases escaped', st.escapes],
    ],
    ad: pick(ADS),
    weather: pick(WEATHER),
    edition: g.dayCount + 1,
    suspect: a,
  };
}
