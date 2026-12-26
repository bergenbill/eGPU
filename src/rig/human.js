import * as THREE from 'three';
import { Loft, makeLimb, poseLimb, solveIK } from './loft.js';
import { Spring, Spring1 } from './spring.js';
import { Ragdoll } from './ragdoll.js';
import { ACTS } from './humanActs.js';
import { buildHead, buildShoe, dressChest } from './wardrobe.js';
import { LOOKS } from './looks.js';

const TAU = Math.PI * 2;
const V = () => new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export const JOINTS = ['pel', 'hipL', 'hipR', 'chest', 'shL', 'shR', 'head', 'elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'foL', 'foR'];
const STICKS = [
  ['pel', 'hipL', 1], ['pel', 'hipR', 1], ['hipL', 'hipR', 1],
  ['pel', 'chest', 1], ['hipL', 'chest', 1], ['hipR', 'chest', 1],
  ['chest', 'shL', 1], ['chest', 'shR', 1], ['shL', 'shR', 1],
  ['shL', 'hipL', 0.8], ['shR', 'hipR', 0.8], ['shL', 'hipR', 0.7], ['shR', 'hipL', 0.7],
  ['chest', 'head', 1], ['head', 'shL', 0.35], ['head', 'shR', 0.35], ['head', 'pel', 0.6, 0.86],
  ['shL', 'elL', 1], ['elL', 'haL', 1], ['shR', 'elR', 1], ['elR', 'haR', 1],
  ['hipL', 'knL', 1], ['knL', 'foL', 1], ['hipR', 'knR', 1], ['knR', 'foR', 1],
  ['knL', 'knR', 0.3, 0.7], ['foL', 'hipL', 0.4, 0.55], ['foR', 'hipR', 0.4, 0.55],
];
const RADII = { pel: 0.15, chest: 0.13, head: 0.17, shL: 0.09, shR: 0.09, hipL: 0.1, hipR: 0.1, elL: 0.05, elR: 0.05, haL: 0.06, haR: 0.06, knL: 0.07, knR: 0.07, foL: 0.06, foR: 0.06 };

const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const e1 = new THREE.Euler();
const t1 = V();
const t2 = V();
const t3 = V();
const t4 = V();
const m4 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

function basisQuat(out, x, y) {
  // orthonormal frame from an approximate right axis x and up axis y
  t3.crossVectors(x, y).normalize();
  t4.crossVectors(y, t3).normalize();
  m4.makeBasis(t4, t1.copy(y).normalize(), t3);
  return out.setFromRotationMatrix(m4);
}

const TORSO = [
  // t along spine, width, depth (multiplied by the look's build)
  [-0.2, 0.02, 0.02],
  [-0.17, 0.12, 0.1],
  [-0.09, 0.172, 0.14],
  [0.05, 0.192, 0.155],
  [0.2, 0.188, 0.158],
  [0.38, 0.186, 0.156],
  [0.56, 0.192, 0.15],
  [0.72, 0.198, 0.14],
  [0.85, 0.188, 0.122],
  [0.94, 0.142, 0.1],
  [1.0, 0.085, 0.08],
  [1.06, 0.062, 0.064],
  [1.24, 0.056, 0.06],
];

export class HumanRig {
  constructor(lookId) {
    const L = (this.look = LOOKS[lookId]);
    this.root = new THREE.Group();
    this.s = L.scale || 1;
    this.root.scale.setScalar(this.s);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.hipH = L.hipH || 0.8;
    this.thigh = this.hipH * 0.51;
    this.shin = this.hipH * 0.49;
    this.spine = L.spine || 0.5;
    this.sw = L.shoulder || 0.196;
    this.hw = 0.095 * (L.wide || 1);
    this.uarm = L.uarm || 0.255;
    this.farm = L.farm || 0.235;
    this.height = (this.hipH + this.spine + 0.42) * this.s;

    // skins
    this.torso = new Loft(TORSO.length, 18, this.mat);
    this.torso.sq = 0.9;
    this.armL = makeLimb(this.mat, 10);
    this.armR = makeLimb(this.mat, 10);
    this.legL = makeLimb(this.mat, 10);
    this.legR = makeLimb(this.mat, 10);
    this.root.add(this.torso.mesh, this.armL.mesh, this.armR.mesh, this.legL.mesh, this.legR.mesh);
    if (L.robe) {
      this.skirt = new Loft(9, 20, this.mat);
      this.root.add(this.skirt.mesh);
    }
    if (L.apron) {
      this.apron = new Loft(10, 10, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), [-0.95, 0.95]);
      this.root.add(this.apron.mesh);
    }
    this.paint();

    // rigid attachments
    this.headG = new THREE.Group();
    this.chestG = new THREE.Group();
    this.pelG = new THREE.Group();
    this.handL = new THREE.Group();
    this.handR = new THREE.Group();
    this.carryG = new THREE.Group(); // between the hands
    this.footL = buildShoe(L, this.mat);
    this.footR = buildShoe(L, this.mat);
    this.root.add(this.headG, this.chestG, this.pelG, this.handL, this.handR, this.carryG, this.footL, this.footR);
    this.face = buildHead(L, this.mat); // {group, mouth, browL, browR, hat, hairGone}
    this.headG.add(this.face.group);
    dressChest(L, this.chestG, this.mat);

    // joints, in root space
    this.J = {};
    this.R = {}; // ragdoll joints brought back to root space
    for (const n of JOINTS) {
      this.J[n] = V();
      this.R[n] = V();
    }
    this.headQ = new THREE.Quaternion();
    this.chestQ = new THREE.Quaternion();
    this.pelQ = new THREE.Quaternion();
    this.rag = new Ragdoll(JOINTS, STICKS, RADII);
    this.ragW = 0; // 1 = limp, 0 = posed
    this.getup = null;

    // springs
    const z = L.z || 0.62;
    this.sPel = new Spring(6, 3.6, z, 0.2);
    this.sChest = new Spring(3, 3.4, z, 0.3);
    this.sHead = new Spring(3, 4.2, 0.6, 0.2);
    this.sHL = new Spring(3, 5, 0.58, 0.3);
    this.sHR = new Spring(3, 5, 0.58, 0.3);
    this.sFL = new Spring(4, 5, 0.75, 0);
    this.sFR = new Spring(4, 5, 0.75, 0);
    this.sFootW = new Spring1(5, 1, 0);
    this.sMouth = new Spring1(7, 0.6, 0);
    this.sBrow = new Spring1(5, 0.6, 0);
    this.sLean = new Spring(2, 2.6, 0.6, 0);
    this.sSquash = new Spring1(5.5, 0.32, 0);
    this.phase = Math.random();
    this.gaitW = 0;
    this.runW = 0;
    this.out = {
      pel: [0, 0, 0, 0, 0, 0], ch: [0, 0, 0], hd: [0, 0, 0],
      hl: [0, 0, 0], hr: [0, 0, 0], fl: [0, 0, 0, 0], fr: [0, 0, 0, 0],
      feet: 0, mouth: 0, brow: 0, armSwing: 1, handSpace: 0, fast: 1, noBob: false,
    };
    this.t = Math.random() * 10;
    this.lastYaw = null;
  }

  paint() {
    const L = this.look;
    const skin = L.skin;
    this.torso.paint((r, x, z) => {
      const t = TORSO[r][0];
      if (t > 1.02) return skin;
      if (L.vest && t > 0.05 && t < 0.98 && Math.abs(x) > (z > 0 ? 0.42 : -1)) return L.vest;
      if (t < 0.0) return L.pants;
      return L.shirt;
    });
    const sleeve = L.sleeve ?? 0.86; // how far down the arm the sleeve goes
    const arm = (r) => (r < 3 ? L.shirt2 || L.shirt : (r - 3) / 11 < sleeve ? L.shirt2 || L.shirt : skin);
    this.armL.paint(arm);
    this.armR.paint(arm);
    const cut = L.trouser ?? 1.1;
    const wet = this.legTint;
    const mix = (c, k) => (wet && k > 0 ? '#' + new THREE.Color(c).lerp(new THREE.Color(wet), k).multiplyScalar(0.92).getHexString() : c);
    const leg = (r, x, z) => {
      const u = (r - 3) / 11;
      const c = u < cut ? L.pants : L.sock || skin;
      return mix(c, u > 0.18 && z > -0.3 ? 0.62 : 0);
    };
    this.legL.paint(leg);
    this.legR.paint(leg);
    if (this.skirt) this.skirt.paint((r, x, z) => mix(r === 0 ? L.sash || L.robe : r >= 8 ? L.robeHem || L.robe : L.robe, r > 3 && z > 0.2 ? 0.62 : 0));
    if (this.apron) this.apron.paint(() => L.apron);
  }

  // Unfortunate dampness.
  tintLegs(color) {
    if (this.legTint === color) return;
    this.legTint = color;
    if (!this.trousersDown) this.paint();
  }

  setTrousersDown(on) {
    if (this.trousersDown === on) return;
    this.trousersDown = on;
    const L = this.look;
    if (!on) {
      this.paint();
      if (this.puddleL) this.puddleL.visible = this.puddleR.visible = false;
      return;
    }
    // hearts-and-boxers: bare legs, spotty shorts
    const dot = (r, x, z) => ((r + Math.round((Math.atan2(x, z) / TAU) * 10)) % 3 === 0 ? '#e2574c' : '#f7f1e4');
    this.torso.paint((r, x, z) => {
      const t = TORSO[r][0];
      if (t > 1.02) return L.skin;
      if (t < 0.1) return dot(r, x, z);
      return L.shirt;
    });
    const leg = (r, x, z) => ((r - 3) / 11 < 0.3 ? dot(r, x, z) : L.skin);
    this.legL.paint(leg);
    this.legR.paint(leg);
    if (!this.puddleL) {
      const mk = () => {
        const g = new THREE.TorusGeometry(0.085, 0.045, 7, 14);
        const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: L.pants }));
        m.rotation.x = Math.PI / 2;
        m.position.set(0, 0.075, -0.02);
        m.scale.set(1, 1, 1.3);
        m.castShadow = true;
        return m;
      };
      this.puddleL = mk();
      this.puddleR = mk();
      this.footL.add(this.puddleL);
      this.footR.add(this.puddleR);
    }
    this.puddleL.visible = this.puddleR.visible = true;
  }

  // ------------------------------------------------------------------------ ragdoll control
  // env: {ground(x,z,y), resolve(p,r), slippery, water}
  goLimp(vel, spin) {
    this.root.updateMatrixWorld(true);
    const w = {};
    for (const n of JOINTS) w[n] = this.root.localToWorld(this.J[n].clone());
    this.ragScale = 1;
    this.rag.start(w, (n, p) => {
      t1.copy(vel);
      if (spin) {
        // spin = {axis, rate, pivot}
        t2.subVectors(p, spin.pivot || w.pel);
        t1.add(t3.crossVectors(spin.axis, t2).multiplyScalar(spin.rate));
      }
      return t1.clone();
    });
    this.ragW = 1;
    this.getup = null;
  }

  get limp() {
    return this.rag.active;
  }

  // Leave the ragdoll: re-root under the body and blend into a get-up pose.
  beginGetUp() {
    const r = this.rag;
    if (!r.active) return null;
    const p = r.p;
    // which way is the chest facing?
    t1.subVectors(p.shL, p.shR);
    t2.subVectors(p.chest, p.pel);
    const fwd = V().crossVectors(t1, t2).normalize();
    const faceUp = fwd.y > 0;
    const dir = t2.clone().setY(0).normalize();
    // sitting up from the back keeps the feet end forward; from the belly the head end is forward
    const yaw = faceUp ? Math.atan2(-dir.x, -dir.z) : Math.atan2(dir.x, dir.z);
    this.getup = { t: 0, faceUp };
    return { yaw, x: p.pel.x, z: p.pel.z, faceUp };
  }

  endLimp() {
    this.rag.active = false;
    this.ragW = 0;
    this.getup = null;
  }

  // ------------------------------------------------------------------------ per-frame
  // p: {vx, vz, yaw, act, actT, look, lookUp, holding, gaitStyle, ridden, env, groundTilt}
  update(dt, p) {
    this.t += dt;
    const o = this.out;
    const L = this.look;
    const t = this.t;
    // defaults
    o.pel[0] = o.pel[1] = o.pel[2] = o.pel[3] = o.pel[4] = o.pel[5] = 0;
    o.ch[0] = L.hunch || 0;
    o.ch[1] = o.ch[2] = 0;
    o.hd[0] = 0;
    o.hd[1] = p.look || 0;
    o.hd[2] = 0;
    o.hl[0] = 0.085; o.hl[1] = -0.46; o.hl[2] = 0.05;
    o.hr[0] = -0.085; o.hr[1] = -0.46; o.hr[2] = 0.05;
    o.feet = 0;
    o.mouth = 0;
    o.brow = p.mood || 0;
    o.armSwing = 1;
    o.fast = 1;
    o.noBob = false;
    o.legFlail = 0;
    // breathing + idle weight shift: nobody is ever perfectly still
    const br = Math.sin(t * 1.7);
    o.ch[0] += br * 0.012;
    o.pel[1] += br * 0.003;
    const shift = Math.sin(t * 0.43 + L.scale * 9);
    const still = 1 - Math.min(1, this.gaitW * 1.5);
    o.pel[0] += shift * 0.025 * still;
    o.pel[5] += shift * 0.03 * still;
    o.ch[2] -= shift * 0.035 * still;
    o.hd[2] += Math.sin(t * 0.61) * 0.03 * still;

    const act = ACTS[p.act] || null;
    if (act) act(t, o, p, this);
    if (p.hold === 'R' && !(act && act.hands)) {
      o.hr[0] = -0.06; o.hr[1] = -0.3; o.hr[2] = 0.27;
      o.armSwing *= 0.6;
    } else if (p.hold === 'both' && !(act && act.hands)) {
      o.hl[0] = -0.06; o.hl[1] = -0.27; o.hl[2] = 0.3;
      o.hr[0] = 0.06; o.hr[1] = -0.27; o.hr[2] = 0.3;
      o.armSwing = 0.15;
      o.ch[0] -= 0.08;
    }

    // ---- gait -----------------------------------------------------------------
    const cy = Math.cos(p.yaw || 0);
    const sy = Math.sin(p.yaw || 0);
    const lvx = (cy * p.vx - sy * p.vz) / this.s; // velocity in body space (x = left)
    const lvz = (sy * p.vx + cy * p.vz) / this.s;
    const speed = Math.hypot(lvx, lvz);
    // turning on the spot also shuffles the feet
    let turn = 0;
    if (this.lastYaw !== null && dt > 0) {
      let dy = p.yaw - this.lastYaw;
      while (dy > Math.PI) dy -= TAU;
      while (dy < -Math.PI) dy += TAU;
      turn = clamp(dy / dt, -9, 9);
    }
    this.lastYaw = p.yaw;
    const eff = Math.max(speed, Math.abs(turn) * 0.16);
    const st = L.gait || {};
    const target = clamp(eff / 0.6, 0, 1) * (1 - o.feet);
    this.gaitW += (target - this.gaitW) * Math.min(1, dt * 11);
    const runT = clamp((speed - 2.4) / 1.8, 0, 1);
    this.runW += (runT - this.runW) * Math.min(1, dt * 7);
    const rw = this.runW;
    const short = p.shuffle ? 0.35 : 1; // trousers round the ankles
    const stride = (0.62 + 0.3 * eff) * (st.stride || 1) * short;
    this.phase = (this.phase + (dt * eff) / stride) % 1;
    const beta = lerp(0.62, 0.36, rw);
    const travel = stride * beta * (speed > 0.1 ? 1 : 0.15);
    const lift = lerp(0.075, 0.24, rw) * (st.lift || 1) * (p.shuffle ? 0.3 : 1);
    const dirx = speed > 0.05 ? lvx / speed : 0;
    const dirz = speed > 0.05 ? lvz / speed : 1;
    const foot = (off, sideX, out) => {
      const u = (this.phase + off) % 1;
      let k;
      let y = 0;
      let pitch = 0;
      if (u < beta) {
        const s = u / beta;
        k = travel * (0.5 - s);
        pitch = s < 0.18 ? -0.45 * (1 - s / 0.18) * (0.5 + rw * 0.3) : s > 0.62 ? ((s - 0.62) / 0.38) * lerp(0.6, 0.95, rw) : 0;
        y = s > 0.62 ? ((s - 0.62) / 0.38) ** 2 * 0.07 : 0;
      } else {
        const w = (u - beta) / (1 - beta);
        k = travel * (-0.5 + ease(w));
        y = Math.sin(Math.PI * Math.min(1, w * 1.05)) * lift + (1 - w) * 0.07 + rw * Math.sin(Math.PI * Math.min(1, w * 1.7)) * 0.12;
        pitch = lerp(lerp(0.7, 1.15, rw), -0.4, ease(w));
      }
      const g = this.gaitW;
      out[0] = sideX * (1 + (st.toe || 0)) + dirx * k * g;
      out[1] = y * g;
      out[2] = dirz * k * g;
      out[3] = pitch * g * dirz;
    };
    const fL = this._fl || (this._fl = [0, 0, 0, 0]);
    const fR = this._fr || (this._fr = [0, 0, 0, 0]);
    foot(0, this.hw + 0.01, fL);
    foot(0.5, -this.hw - 0.01, fR);

    const g = this.gaitW;
    const ph = this.phase * TAU;
    const bob = (st.bounce || 1) * g;
    if (!o.noBob) {
      o.pelBob = lerp(-0.012 + Math.cos(ph * 2 - beta * TAU) * 0.018, Math.cos(ph * 2 - beta * TAU) * 0.05 - 0.05, rw) * bob;
    } else o.pelBob = 0;
    const swayX = Math.sin(ph + Math.PI * (0.5 - beta)) * (st.sway || 1) * g;
    const twist = Math.cos(ph) * g * lerp(0.13, 0.2, rw) * (st.twist || 1);
    // lean into acceleration & turns
    if (this._pvx === undefined) (this._pvx = lvx), (this._pvz = lvz);
    const ax = dt > 0 ? (lvx - this._pvx) / dt : 0;
    const az = dt > 0 ? (lvz - this._pvz) / dt : 0;
    this._pvx = lvx;
    this._pvz = lvz;
    const lean = this.sLean.update(dt, [clamp(az * 0.018, -0.3, 0.35) + rw * (st.lean ?? 0.2) + speed * 0.012, clamp(-turn * speed * 0.012 - ax * 0.012, -0.3, 0.3)]);

    // ---- springs --------------------------------------------------------------
    const pel = this.sPel.update(dt, o.pel);
    const ch = this.sChest.update(dt, o.ch);
    const hd = this.sHead.update(dt, o.hd);
    // arm swing rides on top of the spring targets so it stays in time with the feet
    const sw = g * o.armSwing * lerp(0.15, 0.3, rw) * (st.arms || 1);
    const swL = -Math.cos(ph) * sw;
    const swR = Math.cos(ph) * sw;
    const hl = this.sHL.update(dt, o.hl);
    const hr = this.sHR.update(dt, o.hr);
    const fw = this.sFootW.to(dt, o.feet);
    const flO = this.sFL.update(dt, o.feet ? o.fl : fL);
    const frO = this.sFR.update(dt, o.feet ? o.fr : fR);
    const squash = this.sSquash.to(dt, 0);

    // ---- build the posed skeleton ----------------------------------------------
    const J = this.J;
    const hipH = this.hipH + (o.pelBob || 0) * (1 - fw) - g * 0.012 - rw * g * 0.02;
    J.pel.set(pel[0] + swayX * 0.022, (hipH + pel[1]) * (1 + squash * 0.35), pel[2]);
    // pelvis & chest orientation
    const pq = q1.setFromEuler(e1.set(pel[3] + lean[0] * 0.35, pel[4] + twist, pel[5] + swayX * 0.05 + lean[1] * 0.5, 'YXZ'));
    this.pelQ.copy(pq);
    const cq = q2.setFromEuler(e1.set(pel[3] * 0.4 + ch[0] + lean[0], pel[4] * 0.6 + ch[1] - twist * 0.9, ch[2] - swayX * 0.03 + lean[1], 'YXZ'));
    this.chestQ.copy(cq);
    J.hipL.set(this.hw, -0.02, 0).applyQuaternion(pq).add(J.pel);
    J.hipR.set(-this.hw, -0.02, 0).applyQuaternion(pq).add(J.pel);
    // spine bends evenly between pelvis and chest
    t1.set(0, 1, 0).applyQuaternion(pq);
    t2.set(0, 1, 0).applyQuaternion(cq);
    const spine = this.spine * (1 + squash * 0.3);
    J.chest.copy(J.pel).addScaledVector(t1, spine * 0.45).addScaledVector(t2, spine * 0.55);
    J.shL.set(this.sw, -0.085, 0).applyQuaternion(cq).add(J.chest);
    J.shR.set(-this.sw, -0.085, 0).applyQuaternion(cq).add(J.chest);
    this.headQ.setFromEuler(e1.set(ch[0] * 0.25 + hd[0], ch[1] * 0.3 + hd[1], ch[2] * 0.3 + hd[2] - lean[1] * 0.4, 'YXZ'));
    J.head.set(0, 0.075, 0.0).applyQuaternion(cq).add(J.chest);
    t1.set(0, 0.125, 0.012).applyQuaternion(this.headQ);
    J.head.add(t1);

    // hands: relative to the shoulder, carried by the chest
    const bendUp = rw * g * o.armSwing;
    J.haL.set(hl[0], hl[1] + bendUp * 0.2, hl[2] + swL + bendUp * 0.12).applyQuaternion(cq).add(J.shL);
    J.haR.set(hr[0], hr[1] + bendUp * 0.2, hr[2] + swR + bendUp * 0.12).applyQuaternion(cq).add(J.shR);
    if (p.reachL) J.haL.lerp(p.reachL, p.reachW ?? 1);
    if (p.reachR) J.haR.lerp(p.reachR, p.reachW ?? 1);
    t1.set(0.55, -0.35, -1).applyQuaternion(cq);
    solveIK(J.shL, J.haL, this.uarm, this.farm, t1, J.elL);
    t1.set(-0.55, -0.35, -1).applyQuaternion(cq);
    solveIK(J.shR, J.haR, this.uarm, this.farm, t1, J.elR);

    // feet
    const setFoot = (j, gait, over, side) => {
      const x = lerp(gait[0], over[0], fw);
      const y = lerp(gait[1], over[1], fw);
      const z = lerp(gait[2], over[2], fw);
      j.set(x, y + 0.075, z);
      j.pitch = lerp(gait[3], over[3], fw);
    };
    setFoot(J.foL, fL, flO, 1);
    setFoot(J.foR, fR, frO, -1);
    t1.set(0.18, 0, 1).applyQuaternion(pq);
    solveIK(J.hipL, J.foL, this.thigh, this.shin, t1, J.knL);
    t1.set(-0.18, 0, 1).applyQuaternion(pq);
    solveIK(J.hipR, J.foR, this.thigh, this.shin, t1, J.knR);

    // ---- ragdoll blend -----------------------------------------------------------
    if (this.rag.active) {
      this.rag.update(dt, p.env);
      this.root.updateMatrixWorld(true);
      m4.copy(this.root.matrixWorld).invert();
      for (const n of JOINTS) this.R[n].copy(this.rag.p[n]).applyMatrix4(m4);
      let w = 1;
      if (this.getup) {
        this.getup.t += dt;
        w = 1 - ease(clamp(this.getup.t / 0.55, 0, 1));
        if (w <= 0) this.endLimp();
      }
      this.ragW = w;
      if (w > 0) {
        for (const n of JOINTS) this.J[n].lerp(this.R[n], w);
        // derive orientations from the limp body
        const R = this.R;
        t2.subVectors(R.hipL, R.hipR);
        const pqR = basisQuat(new THREE.Quaternion(), t2, V().subVectors(R.chest, R.pel));
        const x = V().subVectors(R.shL, R.shR);
        const cqR = basisQuat(new THREE.Quaternion(), x, V().subVectors(R.chest, R.pel));
        const hqR = basisQuat(new THREE.Quaternion(), x, V().subVectors(R.head, R.chest));
        this.pelQ.slerp(pqR, w);
        this.chestQ.slerp(cqR, w);
        this.headQ.slerp(hqR, w);
      }
    }
    // face
    const m = this.sMouth.to(dt, o.mouth);
    const f = this.face;
    f.mouth.visible = m > 0.04;
    f.mouth.scale.set(0.034 * (1 + m * 0.25), 0.006 + 0.05 * Math.max(0, m), 0.02);
    const bw = this.sBrow.to(dt, o.brow); // + angry, - worried
    f.browL.rotation.z = bw * 0.55;
    f.browR.rotation.z = -bw * 0.55;
    f.browL.position.y = f.browY - Math.max(0, bw) * 0.012 + Math.max(0, -bw) * 0.014 + m * 0.012;
    f.browR.position.y = f.browL.position.y;
    this.skin(dt);
  }

  // Wrap the skins around whatever the skeleton is doing.
  skin(dt) {
    const J = this.J;
    const L = this.look;
    const wide = L.wide || 1;
    const belly = L.belly || 0;
    const lf = this.torso;
    const px = t1.set(1, 0, 0).applyQuaternion(this.pelQ).clone();
    const pu = V().set(0, 1, 0).applyQuaternion(this.pelQ);
    const pf = V().set(0, 0, 1).applyQuaternion(this.pelQ);
    const cx = V().set(1, 0, 0).applyQuaternion(this.chestQ);
    const cu = V().set(0, 1, 0).applyQuaternion(this.chestQ);
    const len = J.pel.distanceTo(J.chest);
    const at = (t, out) => {
      if (t <= 0) return out.copy(J.pel).addScaledVector(pu, t * len);
      if (t >= 1) return out.copy(J.chest).lerp(J.head, (t - 1) * 1.6);
      // cubic hermite through the spine
      const a = t * t * (3 - 2 * t);
      out.lerpVectors(J.pel, J.chest, a);
      const h1 = t * (1 - t) * (1 - t) * len;
      const h2 = -t * t * (1 - t) * len;
      return out.addScaledVector(pu, h1).addScaledVector(cu, h2);
    };
    const n = TORSO.length;
    for (let i = 0; i < n; i++) {
      const [t, w, d] = TORSO[i];
      at(t, lf.c[i]);
      const k = clamp(t, 0, 1);
      lf.ax[i].copy(px).lerp(cx, k);
      const b = belly * Math.exp(-((t - 0.28) ** 2) / 0.05);
      const wd = t > 1.02 ? 1 : wide;
      lf.rx[i] = w * wd + b * 0.5;
      lf.rz[i] = d * wd + b;
      if (b > 0.001) lf.c[i].addScaledVector(pf, b * 0.55);
    }
    lf.commit();

    const up = L.armR || 0.06;
    poseLimb(this.armL, J.shL, J.elL, J.haL, up * 0.96, up * 0.86, up * 0.66, cu, 0.052);
    poseLimb(this.armR, J.shR, J.elR, J.haR, up * 0.96, up * 0.86, up * 0.66, cu, 0.052);
    const lr = (L.legR || 0.085) * (this.trousersDown ? 0.78 : 1);
    poseLimb(this.legL, J.hipL, J.knL, J.foL, lr, lr * 0.84, lr * (L.cuff || 0.72), px);
    poseLimb(this.legR, J.hipR, J.knR, J.foR, lr, lr * 0.84, lr * (L.cuff || 0.72), px);

    // skirt / hakama: hem follows the feet, always wide enough to walk in
    if (this.skirt) {
      const s = this.skirt;
      const hemY = L.hem ?? 0.1;
      const mid = V().addVectors(J.foL, J.foR).multiplyScalar(0.5);
      const kn = V().addVectors(J.knL, J.knR).multiplyScalar(0.5);
      const spreadZ = Math.abs(J.foL.z - J.foR.z) * 0.5;
      const spreadX = Math.abs(J.foL.x - J.foR.x) * 0.5;
      const kz = Math.abs(J.knL.z - J.knR.z) * 0.5;
      const top = at(0.24, V());
      const N = s.R - 1;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const c = s.c[i];
        // quadratic through waist → knees → hem
        const a = (1 - u) * (1 - u);
        const b = 2 * u * (1 - u);
        const e = u * u;
        c.set(0, 0, 0).addScaledVector(top, a).addScaledVector(kn, b).addScaledVector(mid, e);
        if (mid.y < 0.4 && J.pel.y > 0.45) c.y = lerp(top.y, Math.max(hemY, mid.y - 0.02), u);
        s.ax[i].copy(px);
        const base = lerp(0.185 * wide + belly * 0.4, L.hemR || 0.24, Math.pow(u, 0.8));
        s.rx[i] = Math.max(base, spreadX * u + 0.12);
        s.rz[i] = Math.max(base * 0.82, spreadZ * e + kz * b + 0.11) + belly * (1 - u);
      }
      s.commit();
    }
    if (this.apron) {
      const s = this.apron;
      const knf = V().addVectors(J.knL, J.knR).multiplyScalar(0.5);
      const N = s.R - 1;
      const tTop = L.apronTopT ?? 0.72;
      const drop = L.apronDrop ?? 0.34;
      for (let j = 0; j <= N; j++) {
        const u = j / N; // top → hem, stored bottom-up so the cloth faces outwards
        const i = N - j;
        const c = s.c[i];
        s.ax[i].copy(px).lerp(cx, 1 - u);
        if (u < 0.6) {
          const t = lerp(tTop, 0.05, u / 0.6);
          at(t, c);
          const b = belly * Math.exp(-((t - 0.28) ** 2) / 0.05);
          s.rx[i] = 0.2 * wide + 0.018 + b * 0.5;
          s.rz[i] = 0.158 * wide + 0.018 + b;
          if (b > 0.001) c.addScaledVector(pf, b * 0.55);
        } else {
          const v = (u - 0.6) / 0.4;
          at(0.05, c);
          c.addScaledVector(pu, -drop * v);
          // pushed forward by whichever knee is leading
          t2.subVectors(knf, J.pel);
          const push = Math.max(0, Math.max(J.knL.z, J.knR.z) - J.pel.z - 0.02);
          c.addScaledVector(pf, push * v * 0.8);
          s.rx[i] = 0.215 * wide + (this.skirt ? 0.03 : 0.0);
          s.rz[i] = 0.17 * wide + (this.skirt ? 0.04 : 0.0) + 0.02 * v;
        }
      }
      s.commit();
    }

    // rigid bits
    this.headG.position.copy(J.head);
    this.headG.quaternion.copy(this.headQ);
    this.chestG.position.copy(J.chest);
    this.chestG.quaternion.copy(this.chestQ);
    this.pelG.position.copy(J.pel);
    this.pelG.quaternion.copy(this.pelQ);
    const hand = (g, el, ha) => {
      g.position.copy(ha);
      t2.subVectors(ha, el).normalize();
      // hand's -Y runs down the forearm
      basisQuat(g.quaternion, cx, t2.negate());
    };
    hand(this.handL, J.elL, J.haL);
    hand(this.handR, J.elR, J.haR);
    this.carryG.position.addVectors(J.haL, J.haR).multiplyScalar(0.5);
    this.carryG.quaternion.copy(this.chestQ);
    const shoe = (g, kn, fo) => {
      g.position.copy(fo);
      t2.subVectors(kn, fo).normalize();
      if (this.ragW > 0.3) basisQuat(g.quaternion, px, t2);
      else {
        // flat on the ground, pitched by the gait
        g.quaternion.copy(this.pelQ);
        e1.setFromQuaternion(this.pelQ, 'YXZ');
        g.quaternion.setFromEuler(e1.set(fo.pitch || 0, e1.y * 0.6 + (g === this.footL ? 0.14 : -0.14), 0, 'YXZ'));
      }
    };
    shoe(this.footL, J.knL, J.foL);
    shoe(this.footR, J.knR, J.foR);
  }

  // instant physical feedback
  jolt(kind, amt = 1) {
    if (kind === 'squash') this.sSquash.kick(0, -4 * amt);
    if (kind === 'hop') this.sPel.kick(1, 2.2 * amt);
    if (kind === 'hit') {
      this.sHead.kick(0, 9 * amt);
      this.sChest.kick(0, 4 * amt);
    }
    if (kind === 'hitBack') {
      this.sHead.kick(0, -10 * amt);
      this.sChest.kick(0, -5 * amt);
    }
  }

  dispose() {
    for (const l of [this.torso, this.armL, this.armR, this.legL, this.legR, this.skirt, this.apron]) if (l) l.geo.dispose();
    this.mat.dispose();
  }
}
