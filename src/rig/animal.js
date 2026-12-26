import * as THREE from 'three';
import { Loft, makeLimb, poseLimb, solveIK } from './loft.js';
import { Spring, Spring1 } from './spring.js';
import { box, cyl, sphere, blob, cone, torus, group, fuse } from '../render/geom.js';
import { shade } from './wardrobe.js';

const TAU = Math.PI * 2;
const V = () => new THREE.Vector3();
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const sin = Math.sin;
const cos = Math.cos;

const SPEC = {
  monkey: {
    hipQ: 0.37, hipU: 0.39, spine: 0.37, shoulderDrop: 0.05, hw: 0.085, sw: 0.115,
    armU: 0.215, armF: 0.205, legU: 0.2, legF: 0.2,
    armR: [0.055, 0.042, 0.034, 0.042], legR: [0.075, 0.05, 0.036, 0.046],
    alphaQ: 0.16, alphaU: 1.36,
    // t, halfwidth, halfdepth
    body: [[-0.34, 0.01, 0.01], [-0.31, 0.07, 0.065], [-0.2, 0.118, 0.115], [-0.02, 0.142, 0.142], [0.22, 0.143, 0.15], [0.48, 0.138, 0.145], [0.74, 0.135, 0.132], [0.95, 0.118, 0.115], [1.12, 0.088, 0.09], [1.28, 0.06, 0.065]],
    fur: '#b89a74', furDark: '#997a58', belly: '#e6d6ba', hands: '#7c6455', scarf: '#d2453a', neckR: 0.094,
    headR: 0.13, neck: 0.1, headFwd: 0.07, tailLen: 0.17, tailR: [0.032, 0.03, 0.026, 0.022, 0.018],
    stride: [0.5, 0.17], bounce: 1,
  },
  raccoon: {
    hipQ: 0.285, hipU: 0.3, spine: 0.36, shoulderDrop: 0.04, hw: 0.095, sw: 0.105,
    armU: 0.16, armF: 0.165, legU: 0.155, legF: 0.16,
    armR: [0.056, 0.043, 0.034, 0.042], legR: [0.082, 0.055, 0.036, 0.047],
    alphaQ: 0.04, alphaU: 1.22,
    body: [[-0.36, 0.01, 0.01], [-0.32, 0.085, 0.08], [-0.2, 0.145, 0.138], [-0.0, 0.176, 0.168], [0.25, 0.178, 0.172], [0.5, 0.164, 0.158], [0.74, 0.142, 0.138], [0.95, 0.118, 0.116], [1.12, 0.094, 0.095], [1.28, 0.066, 0.07]],
    fur: '#928f8b', furDark: '#75716e', belly: '#c9c4ba', hands: '#4a4546', scarf: '#2f8f8a', neckR: 0.1,
    headR: 0.125, neck: 0.075, headFwd: 0.09, tailLen: 0.52, tailR: [0.045, 0.062, 0.074, 0.078, 0.078, 0.074, 0.067, 0.052, 0.02],
    stride: [0.4, 0.15], bounce: 1.1,
  },
};

const t1 = V();
const t2 = V();
const e1 = new THREE.Euler();
const m4 = new THREE.Matrix4();

function buildMonkeyHead(m) {
  const g = group();
  const s = group();
  const S = SPEC.monkey;
  const face = '#d98f7c';
  s.add(sphere(0.128, S.fur, { sx: 1.0, sy: 0.96, sz: 0.98 }));
  s.add(sphere(0.1, S.fur, { y: 0.045, z: -0.02, sx: 1.05 }));
  // cheek ruff
  for (const k of [-1, 1]) {
    s.add(blob(0.062, shade(S.fur, 1.1), { x: k * 0.098, y: -0.045, z: 0.018, sy: 1.15, sz: 0.9, seed: 3 }));
    s.add(sphere(0.032, face, { x: k * 0.128, y: 0.02, z: -0.004, sx: 0.55, sy: 1.1 }));
  }
  // the famous red face
  s.add(sphere(0.092, face, { y: -0.012, z: 0.062, sx: 0.92, sy: 0.98, sz: 0.74 }));
  s.add(sphere(0.058, shade(face, 1.07), { y: -0.052, z: 0.098, sx: 1.08, sy: 0.72, sz: 0.72 }));
  s.add(sphere(0.07, S.fur, { y: 0.075, z: 0.05, sx: 1.12, sy: 0.55, sz: 0.8 }));
  for (const k of [-1, 1]) {
    s.add(sphere(0.0165, '#2b2422', { x: k * 0.037, y: 0.012, z: 0.122, sy: 1.15, sz: 0.6 }));
    s.add(sphere(0.007, '#8d4d41', { x: k * 0.011, y: -0.034, z: 0.138, sz: 0.5 }));
  }
  g.add(fuse(s, { material: m }));
  return { g, mouthAt: [0, -0.066, 0.126], hatY: 0.055, browCol: '#8a5a4b' };
}

function buildRaccoonHead(m) {
  const g = group();
  const s = group();
  const S = SPEC.raccoon;
  const light = '#efe9dc';
  const mask = '#413c3d';
  s.add(sphere(0.125, S.fur, { sx: 1.12, sy: 0.88, sz: 0.96 }));
  for (const k of [-1, 1]) {
    s.add(blob(0.06, light, { x: k * 0.105, y: -0.022, z: 0.018, sy: 0.9, sz: 0.8, seed: 5 }));
    // ears: dark inside a pale rim
    s.add(sphere(0.045, light, { x: k * 0.088, y: 0.108, z: -0.02, sz: 0.5, sy: 1.15, rz: k * -0.35 }));
    s.add(sphere(0.034, mask, { x: k * 0.089, y: 0.106, z: -0.008, sz: 0.5, sy: 1.15, rz: k * -0.35 }));
    // bandit mask
    s.add(sphere(0.05, mask, { x: k * 0.055, y: 0.005, z: 0.082, sx: 1.25, sy: 0.72, sz: 0.62, rz: k * 0.35 }));
    s.add(sphere(0.038, light, { x: k * 0.05, y: 0.048, z: 0.078, sx: 1.3, sy: 0.45, sz: 0.6, rz: k * 0.2 }));
    s.add(sphere(0.0165, '#171415', { x: k * 0.047, y: 0.01, z: 0.114 }));
    s.add(sphere(0.0055, '#ffffff', { x: k * 0.047 + 0.006, y: 0.018, z: 0.1275 }));
  }
  s.add(sphere(0.052, light, { y: -0.03, z: 0.1, sx: 0.92, sy: 0.72, sz: 1.15 }));
  s.add(sphere(0.024, S.fur, { y: 0.015, z: 0.12, sx: 0.7, sy: 1.3, sz: 0.9 }));
  s.add(sphere(0.02, '#241f20', { y: -0.017, z: 0.16, sx: 1.1, sy: 0.85 }));
  g.add(fuse(s, { material: m }));
  return { g, mouthAt: [0, -0.058, 0.125], hatY: 0.045, browCol: null };
}

export class AnimalRig {
  constructor(kind) {
    this.kind = kind;
    const S = (this.S = SPEC[kind]);
    this.root = new THREE.Group();
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.body = new Loft(S.body.length, 18, this.mat);
    this.body.paint((r, x, z) => (z > 0.45 && r > 0 ? S.belly : z < -0.55 ? S.furDark : S.fur));
    this.aL = makeLimb(this.mat, 9);
    this.aR = makeLimb(this.mat, 9);
    this.lL = makeLimb(this.mat, 9);
    this.lR = makeLimb(this.mat, 9);
    const paintL = (r) => ((r - 3) / 11 > (kind === 'monkey' ? 0.86 : 0.55) ? S.hands : S.fur);
    for (const l of [this.aL, this.aR, this.lL, this.lR]) l.paint(paintL);
    const n = S.tailR.length;
    this.tail = new Loft(n + 2, 12, this.mat);
    this.tail.paint((r) => (kind === 'raccoon' ? (Math.floor((r + 1) / 1.7) % 2 ? '#4a4546' : '#bcb6ab') : S.furDark));
    this.tailP = Array.from({ length: n + 2 }, V);
    this.tailV = Array.from({ length: n + 2 }, V);
    this.root.add(this.body.mesh, this.aL.mesh, this.aR.mesh, this.lL.mesh, this.lR.mesh, this.tail.mesh);
    if (kind === 'monkey') {
      // the other famous red bit
      this.bum = sphere(0.062, '#d98f7c', { sx: 1.25, sz: 0.8 });
      this.root.add(this.bum);
    }
    const h = kind === 'monkey' ? buildMonkeyHead(this.mat) : buildRaccoonHead(this.mat);
    this.headG = group();
    this.headG.add(h.g);
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshLambertMaterial({ color: '#6b2f2b' }));
    this.mouth.position.set(...h.mouthAt);
    this.mouth.visible = false;
    this.headG.add(this.mouth);
    this.hat = group({ y: h.hatY });
    this.headG.add(this.hat);
    this.root.add(this.headG);
    // A neckerchief, knotted behind: reads from across town, and flaps when there is running to do.
    const sc = S.scarf;
    this.scarf = group();
    this.scarf.add(torus(S.neckR, 0.03, sc, { rx: Math.PI / 2 }));
    const bib = cone(S.neckR * 0.95, 0.15, sc, { rx: Math.PI, y: -0.055, z: S.neckR * 0.72 });
    bib.scale.z = 0.35;
    this.scarf.add(bib, sphere(0.03, shade(sc, 0.92), { y: 0.012, z: -S.neckR - 0.022 }));
    this.scarfT = [-1, 1].map((k) => {
      const tail = group({ y: 0.012, z: -S.neckR - 0.03 });
      const f = cone(0.034, 0.17, k < 0 ? sc : shade(sc, 1.08), { rx: Math.PI / 2, z: -0.07 });
      f.scale.y *= 1;
      f.scale.x = 1.1;
      f.scale.z = 0.3;
      tail.add(f);
      this.scarf.add(tail);
      return tail;
    });
    this.root.add(this.scarf);
    // where carried things live
    this.hold = group(); // between the hands
    this.jaw = group(); // in the mouth
    this.root.add(this.hold);
    this.headG.add(this.jaw);
    this.jaw.position.set(h.mouthAt[0], h.mouthAt[1] - 0.01, h.mouthAt[2] + 0.05);

    this.J = {};
    for (const k of ['pel', 'chest', 'head', 'hipL', 'hipR', 'shL', 'shR', 'kL', 'kR', 'eL', 'eR', 'fL', 'fR', 'hL', 'hR']) this.J[k] = V();
    this.sBody = new Spring(5, 4.2, 0.62, 0.35); // alpha, hipY, hipZ, roll, yawTwist
    this.sHead = new Spring(4, 5, 0.6, 0.3); // pitch, yaw, roll, forward
    this.sHL = new Spring(3, 7, 0.62, 0.4);
    this.sHR = new Spring(3, 7, 0.62, 0.4);
    this.sLean = new Spring(2, 3, 0.55, 0.2);
    this.sSq = new Spring1(5.2, 0.3, 0);
    this.sMouth = new Spring1(9, 0.6, 0);
    this.sLegs = new Spring(6, 6, 0.75, 0);
    this.phase = 0;
    this.gaitW = 0;
    this.runW = 0;
    this.upW = 0;
    this.t = 0;
    this.freeW = 0;
    this.lastYaw = null;
  }

  // p: { vx, vz, vy, yaw, up (0/1), mode, k (0..1 mode progress), look, lookUp, sneak, hold, wind, throwK,
  //      reach: Vector3|null (root space), reachW, mouth, wet, air, bark, strain }
  update(dt, p) {
    this.t += dt;
    const t = this.t;
    const S = this.S;
    const J = this.J;
    const cy = cos(p.yaw);
    const sy = sin(p.yaw);
    const lvx = cy * p.vx - sy * p.vz;
    const lvz = sy * p.vx + cy * p.vz;
    const speed = Math.hypot(lvx, lvz);
    let turn = 0;
    if (this.lastYaw !== null && dt > 0) {
      let d = p.yaw - this.lastYaw;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      turn = clamp(d / dt, -12, 12);
    }
    this.lastYaw = p.yaw;

    const mode = p.mode || 'move';
    const upT = p.up || ['pee', 'throw', 'taunt', 'tug', 'drive', 'reachUp', 'beg'].includes(mode) ? 1 : 0;
    this.upW += (upT - this.upW) * Math.min(1, dt * 10);
    const up = this.upW;

    // ---- gait clock
    const eff = Math.max(speed, Math.abs(turn) * 0.09);
    this.gaitW += (clamp(eff / 0.7) * (p.air ? 0.25 : 1) - this.gaitW) * Math.min(1, dt * 14);
    this.runW += (clamp((speed - 4.6) / 1.6) - this.runW) * Math.min(1, dt * 9);
    const g = this.gaitW;
    const rw = this.runW * (1 - up);
    const stride = (S.stride[0] + S.stride[1] * eff) * lerp(1, 0.72, up);
    this.phase = (this.phase + (dt * eff) / stride) % 1;
    const ph = this.phase;
    const beta = lerp(lerp(0.58, 0.34, rw), 0.5, up * clamp(speed / 6));
    const travel = stride * beta;
    const dx = speed > 0.05 ? lvx / speed : 0;
    const dz = speed > 0.05 ? lvz / speed : 1;
    const foot = (off, lift, out) => {
      let u = (ph + off) % 1;
      if (u < 0) u += 1;
      let k;
      let y;
      if (u < beta) {
        k = travel * (0.5 - u / beta);
        y = 0;
      } else {
        const w = (u - beta) / (1 - beta);
        k = travel * (-0.5 + ease(w));
        y = sin(Math.PI * w) * lift;
      }
      const m = speed > 0.1 ? 1 : 0.15;
      out[0] = dx * k * g * m;
      out[1] = y * g;
      out[2] = dz * k * g * m;
      return out;
    };

    // ---- body targets
    let alpha = lerp(S.alphaQ, S.alphaU, up);
    let hipY = lerp(S.hipQ, S.hipU, up);
    let hipZ = lerp(-S.spine * 0.5, -0.03, up);
    let roll = 0;
    let twist = 0;
    let hp = 0; // head pitch (down +)
    let hy = p.look || 0;
    let hr = 0;
    let hf = 0;
    let mouth = p.mouth || 0;
    let flail = 0;
    // idle life
    const still = 1 - clamp(g * 1.5);
    hipY += sin(t * 2.1) * 0.004;
    roll += sin(t * 0.7) * 0.03 * still;
    hy += sin(t * 0.53) * 0.12 * still;
    hr += sin(t * 0.9) * 0.05 * still;
    // default hands in upright: tucked in front of the chest
    const HL = [0.03, -0.12 * (S.armU / 0.215), 0.17];
    const HR = [-0.03, -0.12 * (S.armU / 0.215), 0.17];
    let handsW = up; // how much hands follow HL/HR rather than the ground
    let legs = null; // override for hind feet [xL,yL,zL, xR,yR,zR] in root space

    const sneak = p.sneak || 0;
    hipY -= sneak * 0.12;
    alpha -= sneak * 0.12 * (1 - up);
    hp += sneak * 0.1;
    hf += sneak * 0.05;

    if (p.air && mode === 'move') {
      const vy = p.vy || 0;
      alpha += clamp(vy * 0.07, -0.5, 0.6) * (1 - up);
      flail = 1;
    }

    switch (mode) {
      case 'climb': {
        alpha = 1.5;
        hipY = 0.18;
        hipZ = -0.12;
        const c = p.climb || 0;
        const a = sin(c);
        handsW = 1;
        HL[0] = 0.02; HL[1] = 0.16 + a * 0.13; HL[2] = 0.2;
        HR[0] = -0.02; HR[1] = 0.16 - a * 0.13; HR[2] = 0.2;
        legs = [0.13, 0.05 - a * 0.1, 0.1, -0.13, 0.05 + a * 0.1, 0.1];
        roll = a * 0.12;
        hp = -0.3;
        break;
      }
      case 'perch': {
        alpha = 1.0;
        hipY = 0.13;
        hipZ = -0.08;
        legs = [0.12, 0.0, 0.14, -0.12, 0.0, 0.14];
        if (!p.up) handsW = 0;
        break;
      }
      case 'ride': {
        // clamped round somebody's head like a furry helmet
        alpha = 0.95 + sin(t * 9) * 0.08;
        hipY = 0.06;
        hipZ = -0.13;
        roll = sin(t * 7) * 0.12;
        handsW = 1;
        HL[0] = 0.02 + sin(t * 15) * 0.03; HL[1] = -0.14; HL[2] = 0.18;
        HR[0] = -0.02 + sin(t * 15) * 0.03; HR[1] = -0.14; HR[2] = 0.18;
        legs = [0.17, -0.12, 0.06, -0.17, -0.12, 0.06];
        mouth = Math.max(mouth, 0.5 + sin(t * 12) * 0.3);
        break;
      }
      case 'drive': {
        alpha = 1.25;
        hipY = 0.12;
        handsW = 1;
        const st = p.steer || 0;
        HL[0] = 0.0; HL[1] = 0.0 + st * 0.09; HL[2] = 0.27;
        HR[0] = 0.0; HR[1] = 0.0 - st * 0.09; HR[2] = 0.27;
        legs = [0.1, 0.02, 0.24, -0.1, 0.02, 0.24];
        roll = -st * 0.2;
        mouth = Math.max(mouth, 0.35 + Math.max(0, sin(t * 5)) * 0.4);
        break;
      }
      case 'pee': {
        if (this.kind === 'monkey') {
          // proud stance: hips out, fists on them
          alpha = 1.66;
          hipZ = 0.07;
          HL[0] = 0.02; HL[1] = -0.27; HL[2] = 0.06;
          HR[0] = -0.02; HR[1] = -0.27; HR[2] = 0.06;
          hp = -0.12 + sin(t * 1.7) * 0.06;
          hr = sin(t * 2.2) * 0.16;
          roll = sin(t * 2.2) * 0.07;
        } else {
          alpha = 1.5;
          hipZ = 0.05;
          HL[0] = -0.05; HL[1] = -0.09; HL[2] = 0.15;
          HR[0] = 0.05; HR[1] = -0.09; HR[2] = 0.15;
          hp = -0.2;
          hr = sin(t * 2.2) * 0.2;
          roll = sin(t * 2.2) * 0.08;
        }
        break;
      }
      case 'poop': {
        alpha = 0.62;
        hipY = S.hipQ * 0.5;
        hipZ = -0.16;
        const sh = sin(t * 44) * 0.5;
        roll = sh * 0.035 * (p.k < 0.75 ? 1 : 0);
        hp = -0.16 - (p.k < 0.75 ? 0.1 : -0.15);
        mouth = p.k < 0.75 ? 0.15 : 0.5;
        break;
      }
      case 'taunt': {
        // turn round, stick the bum out, slap it
        const b = sin(t * 14);
        alpha = 0.95;
        hipY = S.hipU * 0.92 + Math.abs(sin(t * 7)) * 0.05;
        hipZ = -0.1;
        roll = sin(t * 7) * 0.22;
        HL[0] = 0.12; HL[1] = -0.18; HL[2] = -0.2 + b * 0.07;
        HR[0] = -0.12; HR[1] = -0.18; HR[2] = -0.2 - b * 0.07;
        hy = 0.9 * Math.sign(sin(t * 1.7) || 1);
        mouth = 0.8;
        break;
      }
      case 'tug': {
        alpha = 1.15 - 0.42 * (p.k ?? 0.5) + sin(t * 9) * 0.05;
        hipZ = -0.16;
        hipY = S.hipU * 0.72;
        HL[0] = -0.05; HL[1] = -0.02; HL[2] = 0.3;
        HR[0] = 0.05; HR[1] = -0.02; HR[2] = 0.3;
        legs = [0.12, 0, 0.12, -0.12, 0, 0.02];
        hp = 0.15;
        mouth = 0.4;
        break;
      }
      case 'eat': {
        alpha = lerp(0.95, 1.1, up);
        hipY = 0.13;
        hipZ = -0.06;
        handsW = 1;
        legs = [0.13, 0, 0.2, -0.13, 0, 0.2];
        const b = Math.abs(sin(t * 13));
        HL[0] = -0.04; HL[1] = 0.05; HL[2] = 0.17;
        HR[0] = 0.04; HR[1] = 0.05; HR[2] = 0.17;
        hp = 0.22 + b * 0.12;
        mouth = b * 0.8;
        break;
      }
      case 'drinkWater': {
        alpha = -0.42;
        hp = 0.55 + Math.abs(sin(t * 11)) * 0.12;
        hf = 0.05;
        mouth = Math.abs(sin(t * 11)) * 0.5;
        break;
      }
      case 'tear': {
        alpha = 1.1;
        hipZ = -0.06;
        handsW = 1;
        const b = sin(t * 34);
        HL[0] = 0.05 + b * 0.09; HL[1] = -0.02 + b * 0.05; HL[2] = 0.23;
        HR[0] = -0.05 + b * 0.09; HR[1] = -0.02 - b * 0.05; HR[2] = 0.23;
        roll = b * 0.12;
        hr = -b * 0.25;
        mouth = 0.5;
        break;
      }
      case 'dig': {
        // head first into something, tail in the air
        alpha = -0.5;
        hipY = S.hipQ * 1.12;
        handsW = 1;
        const b = sin(t * 22);
        HL[0] = 0.0; HL[1] = -0.18 + b * 0.09; HL[2] = 0.14 + b * 0.08;
        HR[0] = 0.0; HR[1] = -0.18 - b * 0.09; HR[2] = 0.14 - b * 0.08;
        roll = sin(t * 13) * 0.14;
        hp = 0.5;
        break;
      }
      case 'bathe': {
        alpha = 1.2;
        hipY = -0.14;
        hipZ = -0.05;
        legs = [0.12, -0.2, 0.25, -0.12, -0.2, 0.25];
        handsW = 1;
        HL[0] = 0.1; HL[1] = -0.14; HL[2] = 0.08;
        HR[0] = -0.1; HR[1] = -0.14; HR[2] = 0.08;
        hp = -0.18;
        hr = sin(t * 0.9) * 0.12;
        break;
      }
      case 'tumble': {
        flail = 1.4;
        mouth = 0.9;
        break;
      }
      case 'cheer': {
        hipY = S.hipU + Math.abs(sin(t * 9)) * 0.1;
        alpha = 1.45;
        handsW = 1;
        HL[0] = 0.06; HL[1] = 0.25 + sin(t * 18) * 0.05; HL[2] = 0.05;
        HR[0] = -0.06; HR[1] = 0.25 - sin(t * 18) * 0.05; HR[2] = 0.05;
        mouth = 0.8;
        break;
      }
      default:
        break;
    }

    // carrying
    let holdH = null;
    if (p.hold === 'hands' && mode !== 'eat' && mode !== 'tear' && mode !== 'tug') {
      handsW = 1;
      const w = p.holdW || 0.08;
      const b = Math.abs(sin(ph * TAU)) * 0.02 * g;
      HL[0] = -S.sw + w; HL[1] = -0.03 + b; HL[2] = 0.19;
      HR[0] = S.sw - w; HR[1] = -0.03 + b; HR[2] = 0.19;
    } else if (p.hold === 'over' && mode !== 'tug') {
      // both arms overhead with something big
      handsW = 1;
      const w = p.holdW || 0.16;
      HL[0] = -S.sw + w; HL[1] = 0.3; HL[2] = 0.03;
      HR[0] = S.sw - w; HR[1] = 0.3; HR[2] = 0.03;
      alpha = Math.max(alpha, 1.42);
      hp -= 0.12;
    }
    // throwing: coil up, then uncork
    const wind = p.wind || 0;
    const thr = p.throwK || 0; // 1 → 0 after release
    if (wind > 0) {
      handsW = 1;
      const w = ease(clamp(wind));
      const tr = wind >= 1 ? sin(t * 30) * 0.006 : 0;
      HR[0] = lerp(HR[0], -0.1, w) + tr; HR[1] = lerp(HR[1], 0.2, w); HR[2] = lerp(HR[2], -0.2, w);
      HL[0] = lerp(HL[0], 0.02, w); HL[1] = lerp(HL[1], 0.04, w); HL[2] = lerp(HL[2], 0.28, w);
      twist = -0.75 * w;
      alpha = lerp(alpha, 1.72, w);
      hipZ -= 0.04 * w;
      hy += 0.6 * w;
      legs = null;
    } else if (thr > 0) {
      handsW = 1;
      const w = thr;
      HR[0] = lerp(HR[0], 0.12, w); HR[1] = lerp(HR[1], -0.1, w); HR[2] = lerp(HR[2], 0.34, w);
      HL[0] = lerp(HL[0], 0.12, w); HL[1] = lerp(HL[1], -0.1, w); HL[2] = lerp(HL[2], -0.14, w);
      twist = 0.7 * w;
      alpha = lerp(alpha, 0.98, w);
      mouth = Math.max(mouth, w * 0.7);
    }
    // bark: whole body behind it
    const bark = p.bark || 0;
    if (bark > 0) {
      const b = sin(bark * Math.PI);
      alpha += b * 0.42 * (1 - up * 0.6);
      hp -= b * 0.6;
      mouth = Math.max(mouth, b * 1.3);
      hf += b * 0.05;
    }

    // ---- springs
    // acceleration makes the body pitch and roll
    if (this._px === undefined) (this._px = lvx), (this._pz = lvz);
    const az = dt > 0 ? (lvz - this._pz) / dt : 0;
    const ax = dt > 0 ? (lvx - this._px) / dt : 0;
    this._px = lvx;
    this._pz = lvz;
    const ln = this.sLean.update(dt, [clamp(az * 0.009, -0.4, 0.4), clamp(-turn * speed * 0.011 - ax * 0.008, -0.45, 0.45)]);
    const b = this.sBody.update(dt, [alpha, hipY, hipZ, roll, twist]);
    const h = this.sHead.update(dt, [hp, hy, hr, hf]);
    const sq = this.sSq.to(dt, 0);

    const gal = rw * g;
    const flex = sin(ph * TAU + 0.6) * gal;
    const bobTrot = Math.abs(sin(ph * TAU)) * 0.022 * g * (1 - rw) * S.bounce;
    const bobGal = (0.5 + 0.5 * cos(ph * TAU + 2.4)) * 0.085 * gal * S.bounce;
    const waddle = sin(ph * TAU) * up * g;
    const aNow = b[0] - ln[0] * (1 - up * 0.3) + flex * 0.2 * (1 - up) + (up * g * clamp(speed / 6) * -0.12);
    const spine = S.spine * (1 + sq * 0.22 + flex * 0.07);
    J.pel.set(waddle * 0.03, (b[1] + bobTrot + bobGal + Math.abs(waddle) * 0.02) * (1 + sq * 0.3), b[2] - flex * 0.03);
    J.chest.copy(J.pel).add(t1.set(-waddle * 0.02, sin(aNow) * spine, cos(aNow) * spine));
    J.chest.y += gal * -flex * 0.03;
    const rollNow = b[3] + ln[1] + waddle * 0.1;
    // frame: X = left
    const X = V().set(cos(rollNow), sin(rollNow), 0);
    const Xc = X.clone().applyAxisAngle(t2.subVectors(J.chest, J.pel).normalize(), b[4]);
    const Tn = V().subVectors(J.chest, J.pel).normalize();
    const Fc = V().crossVectors(Xc, Tn).normalize(); // belly side of the chest
    J.hipL.copy(J.pel).addScaledVector(X, S.hw);
    J.hipR.copy(J.pel).addScaledVector(X, -S.hw);
    J.shL.copy(J.chest).addScaledVector(Xc, S.sw).addScaledVector(Fc, S.shoulderDrop * (1 - up));
    J.shR.copy(J.chest).addScaledVector(Xc, -S.sw).addScaledVector(Fc, S.shoulderDrop * (1 - up));

    // feet on the ground
    const lift = lerp(0.07, 0.13, rw);
    const o = this._o || (this._o = [0, 0, 0]);
    const setF = (j, bx, bz, off, lf) => {
      foot(off, lf, o);
      j.set(bx + o[0], 0.035 + o[1], bz + o[2]);
    };
    const hz = J.pel.z + lerp(-0.015, 0.02, up);
    setF(J.fL, S.hw + 0.02, hz, lerp(0.5, 1.0, rw), lift);
    setF(J.fR, -S.hw - 0.02, hz, lerp(0, 0.08, rw), lift);
    if (up > 0.5) {
      foot(0.5, 0.08, o);
      J.fL.set(S.hw + 0.03 + o[0], 0.035 + o[1], hz + o[2]);
      foot(0, 0.08, o);
      J.fR.set(-S.hw - 0.03 + o[0], 0.035 + o[1], hz + o[2]);
    }
    const fz = J.chest.z + 0.0;
    setF(J.hL, S.sw + 0.005, fz, lerp(0, 0.5, rw), lift);
    setF(J.hR, -S.sw - 0.005, fz, lerp(0.5, 0.58, rw), lift);
    if (flail) {
      const f = flail;
      const k = p.air && mode === 'move' ? 0.5 : 1;
      const w = (q) => sin(t * 17 + q);
      const tuck = p.vy > 0 ? 0.1 : -0.05;
      J.fL.set(S.hw + 0.05, J.pel.y - 0.2 + w(0) * 0.05 * k, J.pel.z - 0.16 * f + w(1) * 0.08 * k - tuck);
      J.fR.set(-S.hw - 0.05, J.pel.y - 0.2 + w(2) * 0.05 * k, J.pel.z - 0.16 * f + w(3) * 0.08 * k - tuck);
      if (!p.hold || p.hold === 'jaw') {
        J.hL.set(S.sw + 0.06, J.chest.y - 0.1 + w(4) * 0.06 * k, J.chest.z + 0.2 * f + w(5) * 0.05 * k);
        J.hR.set(-S.sw - 0.06, J.chest.y - 0.1 + w(6) * 0.06 * k, J.chest.z + 0.2 * f + w(7) * 0.05 * k);
      }
    }
    if (legs) {
      const l = this.sLegs.update(dt, legs);
      J.fL.set(l[0], l[1] + 0.035, l[2]);
      J.fR.set(l[3], l[4] + 0.035, l[5]);
    } else this.sLegs.fresh = true;

    // free hands ride on the chest
    this.freeW += (handsW - this.freeW) * Math.min(1, dt * 16);
    const hl = this.sHL.update(dt, HL);
    const hrr = this.sHR.update(dt, HR);
    if (this.freeW > 0.01) {
      // chest frame for hands: x along Xc, y along spine-up, z forward out of the belly
      const upv = Tn;
      const fw = Fc;
      const swing = up * g * (p.hold ? 0 : 0.07);
      t1.copy(J.shL).addScaledVector(Xc, hl[0]).addScaledVector(upv, hl[1]).addScaledVector(fw, hl[2] - sin(ph * TAU) * swing);
      J.hL.lerp(t1, this.freeW);
      t1.copy(J.shR).addScaledVector(Xc, hrr[0]).addScaledVector(upv, hrr[1]).addScaledVector(fw, hrr[2] + sin(ph * TAU) * swing);
      J.hR.lerp(t1, this.freeW);
    }
    if (p.reach && p.reachW > 0) {
      J.hR.lerp(p.reach, p.reachW);
      if (p.reachBoth) J.hL.lerp(p.reach, p.reachW * 0.9);
    }

    // IK
    t1.copy(Fc).multiplyScalar(up > 0.5 || this.freeW > 0.5 ? -0.2 : -0.1).addScaledVector(Tn, -0.9).addScaledVector(Xc, 0.45);
    if (up < 0.5 && this.freeW < 0.5) t1.set(0.15, 0, -1);
    solveIK(J.shL, J.hL, S.armU, S.armF, t1, J.eL);
    t1.copy(Fc).multiplyScalar(-0.2).addScaledVector(Tn, -0.9).addScaledVector(Xc, -0.45);
    if (up < 0.5 && this.freeW < 0.5) t1.set(-0.15, 0, -1);
    solveIK(J.shR, J.hR, S.armU, S.armF, t1, J.eR);
    t1.set(0.35, 0.1, 1);
    solveIK(J.hipL, J.fL, S.legU, S.legF, t1, J.kL);
    t1.set(-0.35, 0.1, 1);
    solveIK(J.hipR, J.fR, S.legU, S.legF, t1, J.kR);

    // head: stays level and looks where it's going
    const neckUp = lerp(0.62, 1, up);
    J.head.copy(J.chest).addScaledVector(Tn, S.neck * lerp(0.9, 1.15, up) + h[3]).add(t1.set(0, S.neck * neckUp * lerp(1.15, 0.35, up), S.headFwd * lerp(0.7, 0.35, up)));
    this.headG.position.copy(J.head);
    this.headG.quaternion.setFromEuler(e1.set(h[0] + (p.lookUp || 0) - flex * 0.1, h[1] + b[4] * 0.3, h[2] - ln[1] * 0.4 - waddle * 0.06, 'YXZ'));

    const mo = this.sMouth.to(dt, mouth);
    this.mouth.visible = mo > 0.05;
    this.mouth.scale.set(0.026 * (1 + mo * 0.3), 0.005 + 0.036 * Math.max(0, mo), 0.018);

    this.hold.position.addVectors(J.hL, J.hR).multiplyScalar(0.5);
    if (wind > 0 || (thr > 0.6 && p.hold)) this.hold.position.copy(J.hR);
    m4.makeBasis(Xc, Tn, Fc);
    this.hold.quaternion.setFromRotationMatrix(m4);
    if (p.hold === 'hands') this.hold.quaternion.slerp(new THREE.Quaternion(), 0.8);

    this.skin(X, Xc, Tn, dt, sq, p);
  }

  skin(X, Xc, Tn, dt, sq, p) {
    const S = this.S;
    const J = this.J;
    const l = this.body;
    const sag = 1 - this.upW;
    for (let i = 0; i < S.body.length; i++) {
      const [t, w, d] = S.body[i];
      const c = l.c[i];
      if (t <= 1) {
        c.lerpVectors(J.pel, J.chest, t);
        const bow = sin(clamp(t) * Math.PI);
        c.y += bow * (sag * 0.012);
      } else c.lerpVectors(J.chest, J.head, (t - 1) * 1.9);
      l.ax[i].copy(X).lerp(Xc, clamp(t));
      const f = 1 - sq * 0.35;
      l.rx[i] = w * f;
      l.rz[i] = d * f;
    }
    l.commit();
    const [a0, a1, a2, a3] = S.armR;
    poseLimb(this.aL, J.shL, J.eL, J.hL, a0, a1, a2, Xc, a3);
    poseLimb(this.aR, J.shR, J.eR, J.hR, a0, a1, a2, Xc, a3);
    const [b0, b1, b2, b3] = S.legR;
    poseLimb(this.lL, J.hipL, J.kL, J.fL, b0, b1, b2, X, b3);
    poseLimb(this.lR, J.hipR, J.kR, J.fR, b0, b1, b2, X, b3);
    if (this.bum) {
      this.bum.position.copy(J.pel).addScaledVector(Tn, -0.085);
      t1.crossVectors(X, Tn);
      this.bum.position.addScaledVector(t1, -0.055);
    }
    if (this.scarf) {
      const up = t1.subVectors(J.head, J.chest).normalize();
      this.scarf.position.copy(J.chest).lerp(J.head, 0.36);
      const side = t2.copy(X).addScaledVector(up, -X.dot(up)).normalize();
      m4.makeBasis(side, up, V().crossVectors(side, up));
      this.scarf.quaternion.setFromRotationMatrix(m4);
      const sp = Math.min(1, Math.hypot(p.vx || 0, p.vz || 0) / 7);
      this.scarfT.forEach((q, i) => {
        const k = i ? 1 : -1;
        q.rotation.y = k * (0.55 - sp * 0.25) + sin(this.t * 17 + i * 2) * 0.22 * sp;
        q.rotation.x = -0.75 + sp * 0.85 + sin(this.t * 21 + i) * 0.28 * sp;
      });
    }
    this.updateTail(dt, Tn, X, p);
  }

  updateTail(dt, Tn, X, p) {
    // a chain that wants to follow the spine but has its own ideas
    const S = this.S;
    const P = this.tailP;
    const VV = this.tailV;
    const n = P.length;
    const seg = S.tailLen / (n - 1);
    const base = t1.copy(this.J.pel).addScaledVector(Tn, -S.spine * 0.3);
    const world = (v) => v;
    void world;
    const back = V().copy(Tn).negate();
    const mode = p.mode;
    const lift = mode === 'poop' ? 1.5 : mode === 'dig' ? 1.3 : this.kind === 'raccoon' ? 0.18 + this.upW * 0.25 : 0.7;
    back.y += lift;
    if (this.upW > 0.5) back.z -= 0.8;
    back.normalize();
    const wag = sin(this.t * (mode === 'taunt' ? 16 : 2.4)) * (mode === 'taunt' ? 0.6 : 0.14);
    back.addScaledVector(X, wag);
    // root motion drags the chain
    const drag = t2.set(-(p.vx * cos(p.yaw) - p.vz * sin(p.yaw)), -(p.vy || 0) * 0.6, -(p.vx * sin(p.yaw) + p.vz * cos(p.yaw))).multiplyScalar(0.0035);
    P[0].copy(base);
    const h = Math.min(dt, 0.033);
    const dir = back.clone();
    const want = V();
    for (let i = 1; i < n; i++) {
      // droop toward the tip
      dir.y -= (this.kind === 'raccoon' ? 0.05 : 0.02) * (mode === 'poop' ? 0 : 1);
      dir.normalize();
      want.copy(P[i - 1]).addScaledVector(dir, seg);
      const v = VV[i];
      v.addScaledVector(t1.subVectors(want, P[i]), 190 * h);
      v.addScaledVector(drag, i * 0.9);
      v.multiplyScalar(Math.exp(-11 * h));
      P[i].addScaledVector(v, h);
      t1.subVectors(P[i], P[i - 1]);
      const L = t1.length() || 1e-4;
      P[i].copy(P[i - 1]).addScaledVector(t1, seg / L);
      if (P[i].y < 0.04) P[i].y = 0.04;
    }
    const l = this.tail;
    for (let i = 0; i < n; i++) {
      l.c[i].copy(P[i]);
      l.ax[i].copy(X);
      const r = i === 0 ? S.tailR[0] * 0.8 : i === n - 1 ? 0.004 : S.tailR[i - 1];
      l.rx[i] = l.rz[i] = r;
    }
    l.commit();
  }

  jolt(amt) {
    this.sSq.kick(0, -4.5 * amt);
  }
}
