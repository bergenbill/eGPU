// Every pose and performance in town. Each act writes *targets*; the rig's springs do the acting between them.
// Hands are relative to the shoulder (x+ = character's left, y up, z forward). Arm reach is about 0.49.
const sin = Math.sin;
const cos = Math.cos;
const abs = Math.abs;
const max = Math.max;
const min = Math.min;
const cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const pulse = (t, f) => 0.5 + 0.5 * sin(t * f);

const L = (o, x, y, z) => {
  o.hl[0] = x; o.hl[1] = y; o.hl[2] = z;
};
const R = (o, x, y, z) => {
  o.hr[0] = x; o.hr[1] = y; o.hr[2] = z;
};
const both = (o, x, y, z) => {
  L(o, x, y, z);
  R(o, -x, y, z);
};
const feet = (o, x, y, z, pitch = 0) => {
  o.feet = 1;
  o.fl[0] = x; o.fl[1] = y; o.fl[2] = z; o.fl[3] = pitch;
  o.fr[0] = -x; o.fr[1] = y; o.fr[2] = z; o.fr[3] = pitch;
};
const seat = (o, rig, h = 0.46) => {
  o.pel[1] = h + 0.07 - rig.hipH;
  o.pel[2] = -0.02;
  o.pel[3] = -0.12;
  feet(o, 0.12, 0, 0.36);
  o.noBob = true;
};
const wrap = (fn) => {
  fn.hands = true;
  return fn;
};

export const ACTS = {
  // ------------------------------------------------------------------ daily life
  lookaround: (t, o) => {
    o.hd[1] += sin(t * 1.1) * 0.5 * (o.noScan ? 0 : 1);
    R(o, 0.02, -0.33, 0.12);
  },
  chat: wrap((t, o) => {
    const g = pulse(t, 2.3) * pulse(t, 0.9);
    R(o, -0.06, -0.26 + g * 0.16, 0.26);
    L(o, 0.0, -0.36, 0.14);
    o.hd[0] = sin(t * 2.6) * 0.09;
    o.hd[2] = sin(t * 1.1) * 0.12;
    o.mouth = max(0, sin(t * 11)) * 0.35 * (sin(t * 0.8) > -0.2 ? 1 : 0);
    o.pel[0] = sin(t * 0.9) * 0.04;
  }),
  sweep: wrap((t, o) => {
    const s = sin(t * 3.4);
    o.ch[0] += 0.34;
    o.ch[1] = s * 0.42;
    o.pel[4] = s * 0.18;
    o.pel[0] = s * 0.05;
    R(o, 0.06 + s * 0.1, -0.26, 0.24);
    L(o, 0.0 + s * 0.16, -0.42, 0.18);
    o.hd[0] = 0.4;
    o.hd[1] += s * 0.2;
  }),
  water: wrap((t, o) => {
    R(o, -0.02, -0.24 + sin(t * 1.4) * 0.03, 0.34);
    L(o, -0.02, -0.4, -0.08);
    o.ch[0] += 0.2;
    o.ch[1] = 0.2 + sin(t * 0.9) * 0.25;
    o.hd[0] = 0.35;
  }),
  sit: wrap((t, o, p, r) => {
    seat(o, r);
    both(o, -0.06, -0.37, 0.24);
    o.hd[0] = 0.05 + sin(t * 0.5) * 0.08;
  }),
  read: wrap((t, o, p, r) => {
    seat(o, r);
    both(o, -0.02, -0.2, 0.33);
    o.hd[0] = 0.38;
    o.hd[1] += sin(t * 0.7) * 0.12;
    o.ch[0] += 0.1;
  }),
  drink: wrap((t, o, p, r) => {
    if (p.seated) seat(o, r);
    const k = cl(sin(t * 0.8) * 3 - 1.4);
    R(o, mix(-0.02, 0.17, k), mix(-0.3, 0.13, k), mix(0.26, 0.2, k));
    L(o, -0.05, -0.36, 0.2);
    o.hd[0] = -0.3 * k + 0.05;
    o.ch[0] += -0.1 * k;
  }),
  bathe: wrap((t, o) => {
    o.pel[1] = -0.92 + sin(t * 0.9) * 0.015;
    o.pel[3] = -0.35;
    o.ch[0] = -0.12;
    feet(o, 0.14, -0.35, 0.55);
    both(o, 0.3, -0.12 + sin(t * 0.8) * 0.03, 0.05);
    o.hd[0] = -0.16;
    o.hd[2] = sin(t * 0.6) * 0.08;
    o.noBob = true;
  }),
  phone: wrap((t, o) => {
    const b = max(0, sin(t * 1.9)) ** 3;
    R(o, 0.09, 0.21, 0.06);
    L(o, 0.02, -0.4, 0.1 + b * 0.05);
    o.ch[0] = 0.1 + b * 0.62;
    o.hd[2] = -0.2;
    o.hd[0] = 0.1 + b * 0.25;
    o.mouth = max(0, sin(t * 12)) * 0.3;
  }),
  pray: wrap((t, o) => {
    both(o, -0.185, -0.12, 0.27);
    const b = max(0, sin(t * 1.0)) ** 2;
    o.ch[0] = 0.1 + b * 0.55;
    o.hd[0] = 0.3 + b * 0.2;
  }),
  tidy: wrap((t, o) => {
    o.ch[0] += 0.42;
    o.pel[2] = -0.06;
    L(o, -0.02 + sin(t * 4.1) * 0.09, -0.32 + cos(t * 3.3) * 0.05, 0.34);
    R(o, 0.02 + cos(t * 3.7) * 0.1, -0.32 + sin(t * 4.3) * 0.05, 0.36);
    o.hd[0] = 0.42;
    o.hd[1] += sin(t * 1.3) * 0.18;
  }),
  repair: wrap((t, o) => {
    const k = sin(t * 7);
    L(o, -0.06, 0.06, 0.38);
    R(o, 0.02, 0.05 + max(0, k) * 0.14, 0.36 - max(0, k) * 0.05);
    o.hd[0] = -0.05;
    o.ch[0] += 0.08;
  }),
  hang: wrap((t, o) => {
    L(o, 0.05 + sin(t * 1.7) * 0.08, 0.2, 0.3);
    R(o, -0.05 + sin(t * 1.7) * 0.08, 0.17 + sin(t * 5) * 0.04, 0.32);
    o.hd[0] = -0.3;
    o.pel[1] = abs(sin(t * 1.7)) * 0.02;
  }),
  fan: wrap((t, o) => {
    R(o, 0.02 + sin(t * 13) * 0.07, -0.2, 0.33);
    L(o, 0.02, -0.4, -0.1);
    o.ch[0] += 0.24;
    o.hd[0] = 0.36;
  }),
  stretch: wrap((t, o) => {
    // radio taiso
    const p = (t * 0.35) % 1;
    if (p < 0.5) {
      const k = sin(p * 2 * Math.PI);
      both(o, 0.3 - k * 0.2, -0.3 + k * 0.74, 0.02);
      o.pel[1] = -0.04 * (1 - k);
    } else {
      const k = sin((p - 0.5) * 4 * Math.PI);
      o.ch[2] = k * 0.55;
      o.pel[5] = -k * 0.12;
      L(o, 0.1, 0.4, 0);
      R(o, -0.16, 0.36, 0);
      o.hd[2] = k * 0.2;
    }
  }),
  beat: wrap((t, o) => {
    const c = (t * 1.5) % 1;
    const w = c < 0.55 ? c / 0.55 : 1 - (c - 0.55) / 0.12;
    const k = cl(w);
    R(o, -0.06 + k * 0.02, mix(-0.12, 0.42, k), mix(0.42, -0.1, k));
    L(o, 0.05, -0.32, 0.14);
    o.ch[0] = mix(0.34, -0.14, k);
    o.ch[1] = mix(0.3, -0.35, k);
    o.fast = 1.7;
  }),
  shout: wrap((t, o) => {
    both(o, -0.12, 0.2, 0.2);
    o.ch[0] = -0.12;
    o.hd[0] = -0.16;
    o.mouth = 0.7 + sin(t * 18) * 0.2;
  }),
  grill: wrap((t, o) => {
    R(o, 0.02 + sin(t * 12) * 0.05, -0.2, 0.33);
    L(o, -0.03, -0.28 + max(0, sin(t * 1.4)) * 0.08, 0.32);
    o.ch[0] += 0.22;
    o.hd[0] = 0.4;
  }),
  sleep: wrap((t, o, p, r) => {
    seat(o, r);
    both(o, -0.08, -0.36, 0.2);
    const b = sin(t * 1.1);
    o.hd[0] = 0.62 + b * 0.08;
    o.hd[2] = 0.2;
    o.ch[0] = 0.16 + b * 0.03;
    o.mouth = 0.16 + max(0, b) * 0.2;
  }),
  bow: wrap((t, o) => {
    o.ch[0] = 0.75;
    o.pel[2] = -0.08;
    o.hd[0] = 0.45;
  }),
  pickup: wrap((t, o) => {
    o.pel[1] = -0.3;
    o.pel[2] = -0.12;
    o.ch[0] = 1.0;
    L(o, -0.04, -0.4, 0.2);
    R(o, 0.02, -0.44, 0.24);
    o.hd[0] = 0.25;
  }),
  wash: wrap((t, o) => {
    o.pel[1] = -0.26;
    o.pel[2] = -0.12;
    o.ch[0] = 0.9;
    L(o, -0.08 + sin(t * 9) * 0.05, -0.38, 0.22);
    R(o, 0.08 - sin(t * 9) * 0.05, -0.38, 0.22);
    o.hd[0] = 0.3;
  }),
  drive: wrap((t, o, p, r) => {
    seat(o, r, 0.5);
    L(o, -0.04, -0.2 + sin(t * 1.3) * 0.02, 0.36);
    R(o, 0.04, -0.2 - sin(t * 1.3) * 0.02, 0.36);
  }),

  panicSeat: wrap((t, o, p, r) => {
    seat(o, r);
    const s = sin(t * 17);
    L(o, 0.1, 0.3 + s * 0.08, 0.1);
    R(o, -0.1, 0.3 - s * 0.08, 0.1);
    o.ch[2] = sin(t * 5) * 0.28;
    o.ch[0] = sin(t * 7) * 0.12;
    o.mouth = 1.1;
    o.brow = -1;
  }),
  holdHead: wrap((t, o) => {
    both(o, -0.12, 0.3, 0.12);
    o.armSwing = 0;
    o.ch[0] += 0.28;
    o.hd[0] = 0.4;
    o.brow = -1;
  }),

  // ------------------------------------------------------------------ noticing
  listen: wrap((t, o, p) => {
    // caught a sound: everything stops
    const k = cl(p.actT * 5);
    o.ch[0] *= 0.4;
    R(o, mix(-0.08, 0.05, k), mix(-0.4, 0.2, k), 0.06);
    o.hd[2] = -0.22 * k;
    o.pel[1] = 0.01;
  }),
  peer: wrap((t, o) => {
    o.ch[0] = 0.32;
    o.pel[2] = -0.05;
    R(o, 0.13, 0.27, 0.2);
    L(o, 0.03, -0.4, -0.06);
    o.hd[0] = -0.06;
    o.brow = 0.3;
  }),
  point: wrap((t, o) => {
    R(o, 0.02, 0.02 + sin(t * 17) * 0.02, 0.47);
    L(o, 0.12, -0.24, -0.05);
    o.ch[0] = 0.1;
    o.ch[1] = 0.22;
    o.mouth = 0.65 + sin(t * 15) * 0.25;
    o.brow = 0.9;
  }),
  startle: wrap((t, o, p) => {
    const k = 1 - cl(p.actT * 1.8);
    both(o, 0.24, 0.1 + k * 0.22, 0.2);
    o.ch[0] = -0.34;
    o.hd[0] = -0.12;
    o.pel[1] = 0.02 - 0.07 * k;
    o.pel[2] = -0.06;
    o.mouth = 0.85;
    o.brow = -1;
  }),
  aha: wrap((t, o) => {
    both(o, 0.2, -0.18, 0.12);
    o.ch[0] = 0.18;
    o.mouth = 0.5;
    o.brow = 1;
  }),

  // ------------------------------------------------------------------ angry
  wave: wrap((t, o) => {
    R(o, -0.08 + sin(t * 14) * 0.16, 0.36, 0.14);
    L(o, 0.06 - sin(t * 14) * 0.12, 0.12, 0.24);
    o.ch[0] = 0.12;
    o.mouth = 0.5 + sin(t * 14) * 0.2;
    o.brow = 0.8;
  }),
  fist: wrap((t, o) => {
    R(o, -0.05, 0.34 + sin(t * 20) * 0.07, 0.12);
    L(o, 0.1, -0.24, 0.04);
    o.ch[0] = 0.06 + sin(t * 20) * 0.02;
    o.hd[0] = -0.12;
    o.mouth = 0.55 + sin(t * 13) * 0.25;
    o.brow = 1;
    o.pel[1] = abs(sin(t * 10)) * 0.025;
  }),
  stomp: wrap((t, o) => {
    const s = sin(t * 11);
    feet(o, 0.1, 0, 0.02);
    o.fl[1] = max(0, s) * 0.26;
    o.fr[1] = max(0, -s) * 0.26;
    both(o, 0.12, -0.36 + abs(s) * 0.1, 0.06);
    o.ch[0] = 0.2;
    o.ch[2] = s * 0.12;
    o.hd[0] = -0.05;
    o.mouth = 0.8;
    o.brow = 1;
  }),
  chaseRun: wrap((t, o) => {
    // arms outstretched, grabbing
    L(o, -0.02, -0.06 + sin(t * 16) * 0.05, 0.42);
    R(o, 0.02, -0.06 - sin(t * 16) * 0.05, 0.42);
    o.armSwing = 0.1;
    o.ch[0] += 0.2;
    o.hd[0] = -0.12;
    o.mouth = 0.45 + sin(t * 9) * 0.25;
    o.brow = 1;
  }),
  windupLunge: wrap((t, o) => {
    both(o, 0.22, -0.08, -0.22);
    o.ch[0] = 0.4;
    o.pel[1] = -0.16;
    o.hd[0] = -0.24;
    o.mouth = 0.6;
    o.brow = 1;
  }),
  tug: wrap((t, o) => {
    const h = sin(t * 9);
    L(o, -0.12, -0.2, 0.42);
    R(o, 0.12, -0.2, 0.42);
    o.ch[0] = -0.42 + h * 0.1;
    o.pel[1] = -0.17;
    o.pel[2] = -0.24 + h * 0.03;
    o.pel[3] = -0.1;
    feet(o, 0.17, 0, 0.18);
    o.fr[2] = 0.02;
    o.hd[0] = 0.28;
    o.mouth = 0.55 + h * 0.2;
    o.brow = 1;
  }),
  swing: wrap((t, o) => {
    const c = (t * 1.9) % 1;
    const k = c < 0.5 ? c * 2 : 1 - (c - 0.5) * 5;
    const w = cl(k);
    R(o, -0.04, mix(-0.1, 0.42, w), mix(0.44, -0.12, w));
    L(o, 0.12, -0.2, 0.2);
    o.ch[0] = mix(0.42, -0.2, w);
    o.mouth = 0.6;
    o.brow = 1;
  }),
  pant: wrap((t, o) => {
    const b = sin(t * 8);
    both(o, -0.05, -0.4, 0.2);
    o.ch[0] = 0.78 + b * 0.07;
    o.pel[1] = -0.12;
    o.pel[2] = -0.14;
    o.hd[0] = 0.15 - b * 0.08;
    o.mouth = 0.45 + b * 0.25;
    o.brow = -0.5;
  }),
  armsCrossed: wrap((t, o) => {
    L(o, -0.27, -0.16, 0.18);
    R(o, 0.27, -0.2, 0.2);
    o.hd[2] = 0.1;
    o.brow = 0.8;
    feet(o, 0.11, 0, 0.02);
    o.fr[1] = max(0, sin(t * 9)) * 0.05;
    o.fr[3] = -max(0, sin(t * 9)) * 0.5;
  }),

  // ------------------------------------------------------------------ slapstick & suffering
  slipping: wrap((t, o) => {
    both(o, 0.42 + sin(t * 26) * 0.05, 0.12 + cos(t * 24) * 0.16, 0.02);
    o.ch[0] = -0.35;
    o.mouth = 1;
    o.brow = -1;
  }),
  getupBack: wrap((t, o, p, r) => {
    const a = p.actT;
    const sitK = cl((a - 0.05) / 0.35);
    const st = cl((a - 0.75) / 0.6);
    const s = st * st * (3 - 2 * st);
    o.pel[1] = mix(0.15 - r.hipH, 0, s) + sin(s * Math.PI) * -0.05;
    o.pel[2] = mix(0, 0, s);
    o.pel[3] = mix(-0.3, 0, s) + sin(s * Math.PI) * 0.5;
    o.ch[0] = mix(mix(-1.0, 0.25, sitK), 0, s) + sin(s * Math.PI) * 0.6;
    if (s < 0.97) {
      feet(o, 0.13, 0, mix(0.55, 0.08, cl(s * 2.2)));
      o.feet = 1 - cl((s - 0.7) / 0.25);
    }
    both(o, 0.2, mix(-0.38, -0.46, s), mix(-0.22, 0.05, s));
    if (a < 0.75) R(o, 0.14, 0.24, 0.02); // rubbing the head
    o.hd[0] = 0.2;
    o.hd[2] = sin(t * 5) * 0.2 * (1 - s);
    o.brow = -0.6;
    o.noBob = true;
  }),
  getupFront: wrap((t, o, p, r) => {
    const a = p.actT;
    const st = cl((a - 0.6) / 0.6);
    const s = st * st * (3 - 2 * st);
    o.pel[1] = mix(0.34 - r.hipH, 0, s);
    o.pel[3] = mix(1.15, 0, s);
    o.pel[2] = mix(-0.16, 0, s);
    o.ch[0] = mix(0.55, 0, s) + sin(s * Math.PI) * 0.3;
    if (s < 0.97) {
      feet(o, 0.12, 0, mix(-0.34, 0, s), mix(0.9, 0, s));
      o.feet = 1 - cl((s - 0.7) / 0.25);
    }
    both(o, 0.03, mix(-0.36, -0.46, s), mix(0.12, 0.05, s));
    o.hd[0] = mix(-0.5, 0.1, s);
    o.brow = -0.4;
    o.noBob = true;
  }),
  // sits up, slowly realises what they sat in
  dazed: wrap((t, o, p, r) => {
    o.pel[1] = 0.15 - r.hipH;
    o.pel[3] = -0.2;
    o.ch[0] = 0.15;
    o.ch[2] = sin(t * 3.1) * 0.13;
    feet(o, 0.16, 0, 0.56);
    both(o, 0.2, -0.42, -0.16);
    o.hd[2] = sin(t * 4.2) * 0.32;
    o.hd[1] = cos(t * 4.2) * 0.3;
    o.mouth = 0.3;
    o.brow = -0.7;
    o.noBob = true;
  }),
  lookShoe: wrap((t, o, p) => {
    // balance on one leg, hold up the foot, stare
    const k = cl(p.actT * 3);
    feet(o, 0.05, 0, 0);
    o.fr[0] = 0.06; o.fr[1] = 0.42 * k; o.fr[2] = 0.3 * k; o.fr[3] = -0.9;
    R(o, 0.12, -0.36, 0.3);
    L(o, 0.36, -0.08 + sin(t * 9) * 0.08, 0.02);
    o.ch[0] = 0.4;
    o.hd[0] = 0.5;
    o.ch[2] = sin(t * 7) * 0.08;
    o.brow = -0.8;
    o.mouth = cl(p.actT * 1.4 - 0.6) * 0.8;
  }),
  gag: wrap((t, o) => {
    const b = max(0, sin(t * 6));
    R(o, 0.18, 0.18, 0.18);
    L(o, 0.1, -0.24, 0.18);
    o.ch[0] = 0.35 + b * 0.35;
    o.hd[0] = 0.25 + b * 0.3;
    o.pel[2] = -0.06;
    o.mouth = 0.4 + b * 0.5;
    o.brow = -0.9;
  }),
  holdNose: wrap((t, o) => {
    R(o, 0.185, 0.22, 0.2);
    L(o, 0.05 + sin(t * 13) * 0.14, 0.1, 0.3);
    o.ch[0] = -0.14;
    o.hd[0] = -0.1;
    o.brow = -0.6;
  }),
  hop: wrap((t, o) => {
    const h = abs(sin(t * 8.5));
    feet(o, 0.04, h * 0.15, 0);
    o.pel[1] = h * 0.15 - 0.03;
    o.fr[0] = 0.02; o.fr[1] = 0.46 + h * 0.1; o.fr[2] = 0.22; o.fr[3] = -0.7;
    R(o, 0.1, -0.34, 0.26);
    L(o, 0.32, 0.12 + sin(t * 17) * 0.16, 0.02);
    o.ch[0] = 0.28;
    o.mouth = 0.85;
    o.brow = -0.8;
  }),
  wipeFoot: wrap((t, o) => {
    const s = sin(t * 10);
    feet(o, 0.08, 0, 0);
    o.fr[0] = -0.12; o.fr[1] = 0.03; o.fr[2] = s * 0.24; o.fr[3] = -0.1;
    both(o, 0.3, -0.16, 0.06);
    o.ch[0] = 0.24;
    o.pel[0] = 0.07;
    o.hd[0] = 0.5;
    o.mouth = 0.4;
    o.brow = 0.6;
  }),
  shakeLeg: wrap((t, o) => {
    const s = sin(t * 30);
    feet(o, 0.05, 0, 0);
    o.fr[0] = -0.12 + s * 0.05; o.fr[1] = 0.2 + s * 0.04; o.fr[2] = 0.3 + cos(t * 27) * 0.08; o.fr[3] = -0.3;
    both(o, 0.34, 0.04 + sin(t * 15) * 0.12, 0.05);
    o.ch[0] = -0.1;
    o.pel[0] = 0.06;
    o.hd[0] = 0.4;
    o.mouth = 0.9;
    o.brow = -0.9;
  }),
  // something warm is happening to their leg
  slowRealise: wrap((t, o, p) => {
    const k = cl(p.actT / 0.9);
    o.hd[0] = 0.62 * k;
    o.ch[0] = 0.12 * k;
    both(o, 0.16, -0.4, 0.05);
    o.brow = -k;
    o.mouth = cl(p.actT * 1.6 - 1.1);
    o.noBob = true;
  }),
  scream: wrap((t, o) => {
    const s = sin(t * 33);
    both(o, -0.02, 0.24 + s * 0.02, 0.05);
    o.ch[0] = -0.16;
    o.hd[0] = -0.34;
    o.hd[1] = s * 0.1;
    o.pel[1] = -0.05;
    o.mouth = 1.2;
    o.brow = -1;
  }),
  panicRun: wrap((t, o) => {
    L(o, 0.12, 0.34 + sin(t * 19) * 0.13, 0.06 + cos(t * 17) * 0.1);
    R(o, -0.12, 0.34 + cos(t * 21) * 0.13, 0.06 + sin(t * 18) * 0.1);
    o.armSwing = 0;
    o.ch[0] = -0.12;
    o.hd[0] = -0.24;
    o.hd[2] = sin(t * 12) * 0.16;
    o.mouth = 1;
    o.brow = -1;
  }),
  blind: wrap((t, o) => {
    // something is on their head
    L(o, 0.1 + sin(t * 5.2) * 0.12, 0.02 + sin(t * 4.1) * 0.14, 0.38);
    R(o, -0.1 + cos(t * 4.7) * 0.12, 0.02 + cos(t * 5.3) * 0.14, 0.38);
    o.ch[0] = -0.05 + sin(t * 2.3) * 0.12;
    o.ch[2] = sin(t * 3) * 0.18;
    o.hd[1] = sin(t * 3.7) * 0.3;
    o.armSwing = 0;
  }),
  ridden: wrap((t, o) => {
    // trying to pull the animal off
    const a = sin(t * 13);
    L(o, 0.0 + a * 0.08, 0.36, 0.1 + cos(t * 11) * 0.12);
    R(o, -0.0 + a * 0.08, 0.36, 0.1 - cos(t * 11) * 0.12);
    o.ch[2] = sin(t * 6) * 0.24;
    o.ch[0] = 0.05 + sin(t * 8) * 0.12;
    o.pel[5] = -sin(t * 6) * 0.1;
    o.armSwing = 0;
    o.mouth = 1.1;
    o.brow = -1;
  }),
  swat: wrap((t, o) => {
    L(o, 0.1 + sin(t * 23) * 0.24, 0.26 + cos(t * 19) * 0.18, 0.12);
    R(o, -0.1 + sin(t * 21) * 0.24, 0.26 + sin(t * 25) * 0.18, 0.12);
    o.hd[1] = sin(t * 11) * 0.5;
    o.ch[2] = sin(t * 9) * 0.16;
    o.armSwing = 0;
    o.mouth = 1;
    o.brow = -1;
  }),
  coverHead: wrap((t, o) => {
    both(o, -0.13, 0.42, -0.02);
    o.ch[0] = 0.3;
    o.hd[0] = 0.3;
    o.pel[1] = -0.08;
    o.armSwing = 0;
    o.mouth = 0.5;
    o.brow = -1;
  }),
  coverPants: wrap((t, o) => {
    both(o, -0.13, -0.42, 0.2);
    o.ch[0] = 0.32;
    o.hd[0] = -0.1;
    o.pel[1] = -0.04;
    o.armSwing = 0;
    o.mouth = 0.6;
    o.brow = -1;
  }),
  pullUp: wrap((t, o) => {
    const k = pulse(t, 9);
    both(o, 0.0, mix(-0.5, -0.4, k), 0.08);
    o.ch[0] = mix(0.9, 0.3, k);
    o.pel[1] = mix(-0.2, -0.03, k);
    o.hd[0] = 0.2;
    o.brow = 0.8;
  }),
  rainPalm: wrap((t, o, p) => {
    // is it... raining?
    R(o, -0.1, -0.02, 0.36);
    L(o, 0.05, -0.4, 0.04);
    o.hd[0] = p.actT < 1.1 ? 0.15 : -0.6;
    o.ch[0] = p.actT < 1.1 ? 0.05 : -0.14;
    o.brow = -0.3;
    o.mouth = p.actT > 1.5 ? 0.7 : 0;
  }),
  horror: wrap((t, o) => {
    both(o, -0.1, 0.18, 0.12);
    o.ch[0] = -0.18;
    o.hd[0] = -0.05;
    o.hd[2] = sin(t * 26) * 0.04;
    o.pel[1] = -0.05;
    o.mouth = 1;
    o.brow = -1;
  }),
  scared: wrap((t, o) => {
    both(o, -0.02, -0.02 + sin(t * 25) * 0.02, 0.32);
    o.ch[0] = -0.3;
    o.pel[1] = -0.08;
    o.hd[0] = 0.06;
    o.mouth = 0.7;
    o.brow = -1;
  }),
  tremble: wrap((t, o) => {
    both(o, -0.14, -0.06, 0.2);
    o.ch[0] = 0.25;
    o.ch[2] = sin(t * 34) * 0.03;
    o.pel[0] = sin(t * 31) * 0.012;
    o.pel[1] = -0.12;
    o.hd[0] = 0.12;
    o.brow = -1;
  }),
  cry: wrap((t, o, p, r) => {
    // sat on the ground, bawling
    const b = abs(sin(t * 5));
    o.pel[1] = 0.13 - r.hipH;
    feet(o, 0.18, 0, 0.52);
    o.ch[0] = 0.22 + b * 0.14;
    both(o, -0.08, 0.2, 0.18);
    o.hd[0] = 0.12 - b * 0.4;
    o.mouth = 0.7 + b * 0.4;
    o.brow = -1;
    o.noBob = true;
  }),
  despair: wrap((t, o, p, r) => {
    // on both knees, fists to the heavens
    o.pel[1] = 0.42 - r.hipH;
    o.pel[3] = -0.1;
    feet(o, 0.12, 0.0, -0.36, 1.2);
    const b = pulse(t, 2.2);
    both(o, 0.22, 0.34 + b * 0.08, 0.12);
    o.ch[0] = -0.34;
    o.hd[0] = -0.6;
    o.mouth = 1 + b * 0.3;
    o.brow = -1;
    o.noBob = true;
  }),
  tantrum: wrap((t, o, p, r) => {
    // flat on their back, kicking
    o.pel[1] = 0.15 - r.hipH;
    o.pel[3] = -1.25;
    o.ch[0] = -0.95;
    const s = sin(t * 15);
    feet(o, 0.14, 0.2, 0.5);
    o.fl[1] = 0.18 + max(0, s) * 0.36;
    o.fr[1] = 0.18 + max(0, -s) * 0.36;
    L(o, 0.36, 0.1 + s * 0.05, -0.05 + max(0, -s) * 0.34);
    R(o, -0.36, 0.1 - s * 0.05, -0.05 + max(0, s) * 0.34);
    o.hd[0] = -0.9;
    o.hd[1] = sin(t * 8) * 0.4;
    o.mouth = 1.1;
    o.brow = 0.4;
    o.noBob = true;
  }),
  headbang: wrap((t, o) => {
    const c = (t * 1.35) % 1;
    const k = c < 0.6 ? c / 0.6 : 1 - (c - 0.6) / 0.14;
    const w = cl(k);
    o.ch[0] = mix(0.62, 0.0, w);
    o.hd[0] = mix(0.5, -0.15, w);
    both(o, 0.05, -0.02, 0.38);
    o.brow = -0.7;
  }),
  sulk: wrap((t, o, p, r) => {
    // hugging knees
    o.pel[1] = 0.14 - r.hipH;
    feet(o, 0.08, 0, 0.32);
    both(o, -0.08, -0.3, 0.38);
    o.ch[0] = 0.55;
    o.hd[0] = 0.65 + sin(t * 1.3) * 0.05;
    o.brow = -1;
    o.noBob = true;
  }),
  laughMad: wrap((t, o) => {
    const b = abs(sin(t * 9));
    both(o, 0.12, 0.02 + b * 0.1, 0.2);
    o.ch[0] = -0.3 - b * 0.12;
    o.hd[0] = -0.4;
    o.hd[2] = sin(t * 3) * 0.24;
    o.pel[1] = -b * 0.05;
    o.mouth = 0.9 + b * 0.3;
    o.brow = 0.2;
  }),
  salute: wrap((t, o) => {
    R(o, 0.09, 0.3, 0.12);
    L(o, 0.03, -0.47, 0.02);
    o.ch[0] = -0.06;
    feet(o, 0.06, 0, 0);
  }),
  brace: wrap((t, o) => {
    both(o, -0.04, 0.2, 0.3);
    o.ch[0] = 0.2;
    o.pel[1] = -0.2;
    o.hd[0] = 0.35;
    o.mouth = 0.9;
    o.brow = -1;
  }),
  shrug: wrap((t, o) => {
    both(o, 0.22, -0.16, 0.2);
    o.hd[2] = 0.24;
    o.brow = -0.5;
  }),
  carry: wrap((t, o) => {
    both(o, -0.06, -0.24, 0.32);
    o.armSwing = 0.1;
    o.ch[0] -= 0.08;
  }),
  net: wrap((t, o) => {
    R(o, -0.02, -0.12, 0.26);
    o.armSwing = 0.6;
  }),
  grope: wrap((t, o) => {
    // lost their glasses
    o.pel[1] = -0.24;
    o.ch[0] = 0.72;
    L(o, 0.12 + sin(t * 3.1) * 0.14, -0.26, 0.38);
    R(o, -0.12 + cos(t * 2.7) * 0.14, -0.26, 0.38);
    o.hd[0] = -0.1;
    o.hd[1] = sin(t * 1.9) * 0.3;
    o.brow = -0.6;
    o.armSwing = 0;
  }),
};
