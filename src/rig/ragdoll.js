import * as THREE from 'three';

// A small Verlet ragdoll. The character's joints become particles held together by sticks, which is all
// you need for somebody to go flying on something slippery.
const d = new THREE.Vector3();

export class Ragdoll {
  constructor(names, sticks, radii) {
    this.names = names;
    this.p = {};
    this.o = {};
    for (const n of names) {
      this.p[n] = new THREE.Vector3();
      this.o[n] = new THREE.Vector3();
    }
    this.sticks = sticks; // [a, b, stiffness, minOnlyFraction?]
    this.len = [];
    this.radii = radii;
    this.active = false;
    this.t = 0;
    this.acc = 0;
    this.speed = 0;
    this.hits = 0;
  }

  // joints in world space + a velocity for each
  start(joints, vel) {
    for (const n of this.names) {
      this.p[n].copy(joints[n]);
      const v = vel(n, joints[n]);
      this.o[n].copy(joints[n]).addScaledVector(v, -1 / 90);
    }
    this.len = this.sticks.map(([a, b]) => this.p[a].distanceTo(this.p[b]));
    this.active = true;
    this.t = 0;
    this.acc = 0;
    this.hits = 0;
    this.landed = false;
  }

  impulse(v, names) {
    for (const n of names || this.names) this.o[n].addScaledVector(v, -1 / 90);
  }

  update(dt, env) {
    this.t += dt;
    this.acc = Math.min(this.acc + dt, 0.06);
    const h = 1 / 90;
    while (this.acc >= h) {
      this.acc -= h;
      this.step(h, env);
    }
  }

  step(h, env) {
    const { p, o, names, radii, sticks, len } = this;
    const g = -24 * h * h;
    let sp = 0;
    for (const n of names) {
      const a = p[n];
      const b = o[n];
      let vx = a.x - b.x;
      let vy = a.y - b.y;
      let vz = a.z - b.z;
      const drag = env.water && a.y < 0.1 ? 0.93 : 0.998;
      vx *= drag;
      vy *= drag;
      vz *= drag;
      b.copy(a);
      a.x += vx;
      a.y += vy + (env.water && a.y < 0.05 ? -g * 0.55 : g);
      a.z += vz;
      sp += Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
    }
    this.speed = sp / names.length / h;
    for (let it = 0; it < 7; it++) {
      for (let i = 0; i < sticks.length; i++) {
        const [an, bn, k, mode] = sticks[i];
        const a = p[an];
        const b = p[bn];
        d.subVectors(b, a);
        const L = d.length() || 1e-5;
        const rest = len[i] * (mode || 1);
        if (mode && L >= rest) continue; // "keep at least this far apart"
        d.multiplyScalar(((L - rest) / L) * 0.5 * k);
        a.add(d);
        b.sub(d);
      }
      for (const n of names) {
        const a = p[n];
        const r = radii[n] || 0.06;
        const gy = env.ground(a.x, a.z, a.y) + r;
        if (a.y < gy) {
          const vy = a.y - o[n].y;
          a.y = gy;
          // friction (slippery patches barely slow you down)
          const f = env.slippery && this.t < 0.9 ? 0.03 : 0.16;
          o[n].x += (a.x - o[n].x) * f;
          o[n].z += (a.z - o[n].z) * f;
          if (it === 0 && vy < -0.03 && !this.landed && (n === 'pel' || n === 'chest' || n === 'head')) {
            this.landed = true;
            this.hits = -vy / h;
          }
          o[n].y = a.y + Math.max(0, vy * -0.18) * -1;
        }
      }
    }
    if (env.resolve) {
      for (const n of ['pel', 'chest', 'head']) {
        const a = p[n];
        const x = a.x;
        const z = a.z;
        env.resolve(a, 0.16);
        const dx = a.x - x;
        const dz = a.z - z;
        if (dx || dz) {
          for (const m of names) {
            if (m === n) continue;
            p[m].x += dx * 0.5;
            p[m].z += dz * 0.5;
          }
        }
      }
    }
  }
}
