// The slapstick half of the sound library: slips, bonks, boings and worse.
// Each entry gets (audio, destination, start time) and builds itself from oscillators and noise.
const R = (a, b) => a + Math.random() * (b - a);

export const SLAPSTICK = {
  // ------------------------------------------------------------ suspense
  heart: (a, d, t) => {
    a.osc(d, 'sine', 62, 42, t, 0.16, 0.012, 0.8);
    a.osc(d, 'sine', 54, 38, t + 0.17, 0.2, 0.012, 0.6);
  },
  pon: (a, d, t) => {
    a.osc(d, 'sine', 760, 520, t, 0.16, 0.002, 0.32);
    a.osc(d, 'sine', 1530, 1200, t, 0.06, 0.001, 0.12);
    a.osc(d, 'sine', 760, 500, t + 0.24, 0.18, 0.002, 0.26);
  },
  whip: (a, d, t) => a.noise(d, t, 0.16, 'bandpass', 700, 3400, 2.4, 0.4, 0.05),
  alarm: (a, d, t) => {
    // the classic two-note "!" sting, on a shamisen that's had a fright
    a.osc(d, 'sawtooth', 880, 890, t, 0.09, 0.002, 0.16);
    a.osc(d, 'sawtooth', 1318, 1330, t + 0.085, 0.42, 0.002, 0.2);
    a.osc(d, 'square', 1976, 1980, t + 0.085, 0.24, 0.002, 0.05);
  },
  lungeTell: (a, d, t) => a.osc(d, 'triangle', 180, 520, t, 0.3, 0.03, 0.34, 'lin'),
  phew: (a, d, t) => a.noise(d, t, 0.55, 'bandpass', 1500, 500, 1.6, 0.16, 0.12),
  lock: (a, d, t) => a.osc(d, 'sine', 1180, 1560, t, 0.05, 0.002, 0.16),
  windup: (a, d, t) => a.noise(d, t, 0.2, 'bandpass', 400, 900, 2, 0.13, 0.08),

  // ------------------------------------------------------------ falling over
  slipWhistle: (a, d, t) => {
    a.osc(d, 'sine', 620, 1900, t, 0.2, 0.01, 0.2, 'lin');
    a.osc(d, 'sine', 1900, 420, t + 0.2, 0.42, 0.005, 0.2, 'lin');
    a.noise(d, t, 0.12, 'bandpass', 1800, 4200, 5, 0.3);
  },
  thud: (a, d, t) => {
    a.osc(d, 'sine', 125, 38, t, 0.3, 0.002, 0.95);
    a.noise(d, t, 0.13, 'lowpass', 1100, 200, 1, 0.5);
    a.noise(d, t + 0.09, 0.1, 'lowpass', 600, 160, 1, 0.2);
  },
  boing: (a, d, t) => {
    const ctx = a.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const l = ctx.createOscillator();
    const lg = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(390, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(210, t + 0.65);
    l.frequency.setValueAtTime(26, t);
    l.frequency.linearRampToValueAtTime(12, t + 0.65);
    lg.gain.setValueAtTime(110, t);
    lg.gain.exponentialRampToValueAtTime(4, t + 0.65);
    l.connect(lg);
    lg.connect(o.frequency);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
    o.connect(g);
    g.connect(d);
    o.start(t);
    l.start(t);
    o.stop(t + 0.7);
    l.stop(t + 0.7);
  },
  bonkWall: (a, d, t) => {
    a.osc(d, 'sine', 330, 190, t, 0.2, 0.001, 0.75);
    a.osc(d, 'triangle', 700, 520, t, 0.07, 0.001, 0.4);
    a.osc(d, 'sine', 95, 45, t, 0.25, 0.002, 0.8);
    SLAPSTICK.birdies(a, d, t + 0.25);
  },
  birdies: (a, d, t) => {
    for (let i = 0; i < 5; i++) a.osc(d, 'sine', R(2300, 2700), R(3000, 3500), t + i * 0.13, 0.08, 0.004, 0.055);
  },
  fishSlap: (a, d, t) => {
    a.noise(d, t, 0.09, 'bandpass', 1500, 900, 0.7, 1.1, 0.001);
    a.noise(d, t, 0.2, 'lowpass', 900, 200, 1, 0.55);
    a.osc(d, 'sine', 250, 100, t, 0.12, 0.001, 0.5);
    a.noise(d, t + 0.09, 0.14, 'lowpass', 2000, 500, 3, 0.18);
  },
  slap: (a, d, t) => a.noise(d, t, 0.06, 'bandpass', 1700, 1000, 0.8, 0.7, 0.001),
  splat: (a, d, t) => {
    a.noise(d, t, 0.2, 'lowpass', 2300, 220, 2, 0.75, 0.002);
    a.osc(d, 'sine', 200, 65, t, 0.17, 0.002, 0.45);
    for (let i = 0; i < 3; i++) a.osc(d, 'sine', R(300, 600), R(120, 200), t + 0.07 + i * 0.05, 0.05, 0.002, 0.14);
  },

  // ------------------------------------------------------------ bodily functions, tastefully
  trickle: (a, d, t) => {
    a.noise(d, t, 0.16, 'bandpass', 2600, 2300, 2.4, 0.16, 0.03);
    a.osc(d, 'sine', R(900, 1500), R(1300, 2100), t + R(0, 0.09), 0.035, 0.003, 0.07);
  },
  gag: (a, d, t) => {
    a.osc(d, 'sawtooth', 190, 95, t, 0.18, 0.01, 0.18);
    a.osc(d, 'sawtooth', 170, 80, t + 0.27, 0.3, 0.01, 0.2);
    a.noise(d, t + 0.27, 0.22, 'bandpass', 700, 350, 3, 0.25, 0.02);
  },
  burp: (a, d, t) => {
    a.osc(d, 'sawtooth', 105, 72, t, 0.32, 0.02, 0.34);
    a.osc(d, 'square', 52, 40, t, 0.3, 0.02, 0.2);
  },
  gulp: (a, d, t) => a.osc(d, 'sine', 260, 520, t, 0.09, 0.01, 0.3),

  // ------------------------------------------------------------ hands
  snatch: (a, d, t) => {
    a.noise(d, t, 0.09, 'bandpass', 1800, 4200, 2, 0.32, 0.01);
    a.osc(d, 'triangle', 520, 1250, t + 0.02, 0.09, 0.003, 0.2);
  },
  snap: (a, d, t) => {
    a.noise(d, t, 0.04, 'highpass', 2200, 2200, 1, 0.75, 0.001);
    a.osc(d, 'triangle', 900, 180, t, 0.12, 0.001, 0.32);
  },
  creak: (a, d, t) => {
    for (let i = 0; i < 6; i++) a.osc(d, 'sawtooth', 190 + i * 11 + R(-6, 6), 180 + i * 12, t + i * 0.035, 0.03, 0.003, 0.09);
  },
  zip: (a, d, t) => a.osc(d, 'sawtooth', 300, 2600, t, 0.13, 0.01, 0.12, 'lin'),
  wriggle: (a, d, t) => {
    a.osc(d, 'triangle', R(380, 520), R(620, 800), t, 0.07, 0.004, 0.22);
    a.noise(d, t, 0.07, 'bandpass', 1600, 1100, 2, 0.16);
  },
  nab: (a, d, t) => {
    a.osc(d, 'triangle', 240, 120, t, 0.2, 0.002, 0.5);
    a.noise(d, t, 0.14, 'lowpass', 1000, 300, 1, 0.4);
    a.osc(d, 'square', 392, 390, t + 0.16, 0.1, 0.004, 0.08);
    a.osc(d, 'square', 294, 290, t + 0.28, 0.22, 0.004, 0.08);
  },
  page: (a, d, t) => a.noise(d, t, 0.2, 'bandpass', 2400, 4400, 1.1, 0.25, 0.06),

  // ------------------------------------------------------------ breaking the town
  smashWood: (a, d, t) => {
    a.osc(d, 'sine', 170, 55, t, 0.22, 0.001, 0.75);
    a.noise(d, t, 0.18, 'bandpass', 1300, 500, 0.8, 0.8, 0.001);
    for (let i = 0; i < 6; i++) a.osc(d, 'triangle', R(280, 760), R(180, 420), t + 0.05 + R(0, 0.32), 0.05, 0.001, 0.2);
  },
  smashLeaf: (a, d, t) => {
    a.noise(d, t, 0.42, 'bandpass', 3400, 1500, 0.9, 0.55, 0.01);
    a.noise(d, t + 0.08, 0.3, 'bandpass', 5200, 2600, 1.4, 0.25, 0.02);
  },
  smashPot: (a, d, t) => {
    a.osc(d, 'sine', 420, 180, t, 0.12, 0.001, 0.5);
    a.noise(d, t, 0.2, 'highpass', 1900, 2600, 1, 0.45, 0.001);
    for (let i = 0; i < 6; i++) a.osc(d, 'sine', R(1000, 2300), R(800, 1600), t + R(0.02, 0.3), 0.07, 0.001, 0.12);
  },
  smashGlass: (a, d, t) => {
    a.noise(d, t, 0.45, 'highpass', 3000, 5200, 1, 0.55, 0.001);
    for (let i = 0; i < 11; i++) a.osc(d, 'sine', R(2300, 6200), R(2300, 5200), t + R(0, 0.4), 0.13, 0.001, 0.07);
  },
  smashStone: (a, d, t) => {
    a.osc(d, 'sine', 100, 40, t, 0.35, 0.001, 0.9);
    a.noise(d, t, 0.3, 'lowpass', 1700, 300, 1, 0.8, 0.001);
    for (let i = 0; i < 4; i++) a.noise(d, t + 0.1 + i * 0.07, 0.06, 'bandpass', R(800, 1700), 700, 2, 0.24);
  },
  smashMetal: (a, d, t) => {
    a.partials(d, t, [210, 517, 790, 1320, 2110], 0.85, 0.5);
    a.noise(d, t, 0.22, 'bandpass', 1900, 900, 0.7, 0.75, 0.001);
    a.partials(d, t + 0.16, [640, 1170, 1740], 0.35, 0.22);
  },
  crash: (a, d, t) => {
    a.osc(d, 'sine', 115, 32, t, 0.45, 0.001, 1);
    a.noise(d, t, 0.5, 'lowpass', 3200, 250, 0.8, 0.95, 0.001);
    a.partials(d, t, [310, 640, 1010, 1630], 0.6, 0.35);
    for (let i = 0; i < 5; i++) a.osc(d, 'sine', R(1800, 4200), R(1500, 3200), t + R(0.08, 0.5), 0.1, 0.001, 0.06);
  },
  blast: (a, d, t) => {
    a.osc(d, 'sine', 95, 24, t, 1.1, 0.002, 1.2);
    a.noise(d, t, 1.3, 'lowpass', 3000, 90, 0.7, 1.1, 0.002);
    a.noise(d, t + 0.1, 0.9, 'bandpass', 800, 160, 0.8, 0.5, 0.05);
  },

  // ------------------------------------------------------------ gunpowder and insects
  fuse: (a, d, t) => a.noise(d, t, 1.45, 'highpass', 4200, 6500, 1, 0.24, 0.1),
  rocket: (a, d, t) => {
    a.osc(d, 'sine', 700, 2900, t, 0.46, 0.02, 0.12);
    a.noise(d, t, 0.42, 'bandpass', 1500, 5000, 2, 0.24, 0.03);
  },
  burst: (a, d, t) => {
    a.osc(d, 'sine', 150, 42, t, 0.3, 0.001, 0.75);
    a.noise(d, t, 0.24, 'lowpass', 4200, 500, 1, 0.75, 0.001);
    for (let i = 0; i < 10; i++) a.noise(d, t + 0.14 + R(0, 0.5), 0.025, 'highpass', 4000, 4000, 1, 0.26, 0.001);
  },
  buzz: (a, d, t) => {
    a.osc(d, 'sawtooth', R(190, 225), R(200, 250), t, 0.26, 0.04, 0.09, 'lin');
    a.osc(d, 'sawtooth', R(235, 280), R(220, 260), t, 0.26, 0.04, 0.07, 'lin');
  },
  hiss: (a, d, t) => a.noise(d, t, 0.6, 'bandpass', 5200, 3900, 1.2, 0.4, 0.03),
  sizzle: (a, d, t) => {
    a.noise(d, t, 1.4, 'highpass', 3600, 5200, 0.8, 0.42, 0.02);
    a.noise(d, t, 0.5, 'bandpass', 900, 2200, 1.4, 0.24, 0.02);
  },

  // ------------------------------------------------------------ the bus
  busStart: (a, d, t) => {
    for (let i = 0; i < 4; i++) a.osc(d, 'sawtooth', 62, 74, t + i * 0.13, 0.11, 0.01, 0.22);
    a.osc(d, 'sawtooth', 52, 112, t + 0.52, 0.6, 0.03, 0.4);
    a.noise(d, t + 0.52, 0.5, 'lowpass', 400, 900, 1, 0.35, 0.05);
  },
  skid: (a, d, t) => {
    a.osc(d, 'sawtooth', R(900, 1050), R(760, 850), t, 0.24, 0.02, 0.07);
    a.noise(d, t, 0.26, 'bandpass', 2100, 1500, 5, 0.42, 0.02);
  },
  tyre: (a, d, t) => a.noise(d, t, 0.18, 'bandpass', 1900, 1300, 5, 0.3, 0.02),

  // ------------------------------------------------------------ bits of town
  shutter: (a, d, t) => {
    a.noise(d, t, 0.03, 'highpass', 3000, 3000, 1, 0.45, 0.001);
    a.noise(d, t + 0.07, 0.04, 'highpass', 2200, 2200, 1, 0.35, 0.001);
  },
  tock: (a, d, t) => {
    a.osc(d, 'sine', 480, 400, t, 0.13, 0.001, 0.75);
    a.osc(d, 'sine', 1120, 900, t, 0.05, 0.001, 0.25);
  },
  gong: (a, d, t) => {
    a.partials(d, t, [98, 147, 232, 311, 418, 547], 3.2, 0.8);
    a.noise(d, t, 0.4, 'lowpass', 900, 200, 1, 0.24, 0.01);
  },
  kettle: (a, d, t) => a.osc(d, 'sine', 1700, 2400, t, 0.6, 0.2, 0.1),
};
