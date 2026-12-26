import * as THREE from 'three';

// Instanced pools for every little flying bit: dust, leaves, paper, water, sparkles, steam.
const MAX = 1400;

class Pool {
  constructor(scene, geo, material) {
    this.mesh = new THREE.InstancedMesh(geo, material, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color('#ffffff'));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    scene.add(this.mesh);
    this.n = 0;
    this.p = new Float32Array(MAX * 3);
    this.v = new Float32Array(MAX * 3);
    this.life = new Float32Array(MAX);
    this.max = new Float32Array(MAX);
    this.size = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.spin = new Float32Array(MAX);
    this.flat = new Uint8Array(MAX);
    this.mode = new Uint8Array(MAX); // 0 normal, 1 grow (steam), 2 flutter
    this.rot = new Float32Array(MAX);
    this.form = new Uint8Array(MAX); // 1 slab of debris, 2 stretched along travel
    this.col = new THREE.Color();
    this.dummy = new THREE.Object3D();
  }

  dispose(scene) {
    scene.remove(this.mesh);
  }

  add(x, y, z, vx, vy, vz, life, size, color, opts = {}) {
    if (this.n >= MAX) return;
    const i = this.n++;
    this.p[i * 3] = x;
    this.p[i * 3 + 1] = y;
    this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx;
    this.v[i * 3 + 1] = vy;
    this.v[i * 3 + 2] = vz;
    this.life[i] = life;
    this.max[i] = life;
    this.size[i] = size;
    this.grav[i] = opts.grav ?? 12;
    this.drag[i] = opts.drag ?? 1.5;
    this.spin[i] = opts.spin ?? (Math.random() - 0.5) * 10;
    this.flat[i] = opts.flat ? 1 : 0;
    this.mode[i] = opts.mode || 0;
    this.rot[i] = Math.random() * 6;
    this.form[i] = opts.slab ? 1 : opts.stretch ? 2 : 0;
    this.col.set(color);
    this.mesh.setColorAt(i, this.col);
    this.mesh.instanceColor.needsUpdate = true;
  }

  _swap(i, j) {
    for (let k = 0; k < 3; k++) {
      this.p[i * 3 + k] = this.p[j * 3 + k];
      this.v[i * 3 + k] = this.v[j * 3 + k];
    }
    this.life[i] = this.life[j];
    this.max[i] = this.max[j];
    this.size[i] = this.size[j];
    this.grav[i] = this.grav[j];
    this.drag[i] = this.drag[j];
    this.spin[i] = this.spin[j];
    this.flat[i] = this.flat[j];
    this.mode[i] = this.mode[j];
    this.rot[i] = this.rot[j];
    this.form[i] = this.form[j];
    this.mesh.getColorAt(j, this.col);
    this.mesh.setColorAt(i, this.col);
  }

  update(dt, time) {
    const d = this.dummy;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.n--;
        if (i !== this.n) this._swap(i, this.n);
        i--;
        continue;
      }
      const k = i * 3;
      const dr = Math.exp(-this.drag[i] * dt);
      this.v[k] *= dr;
      this.v[k + 2] *= dr;
      this.v[k + 1] = this.v[k + 1] * (this.mode[i] === 2 ? dr : 1) - this.grav[i] * dt;
      if (this.mode[i] === 2) {
        this.v[k] += Math.sin(time * 3 + i) * dt * 1.5;
        this.v[k + 2] += Math.cos(time * 2.3 + i) * dt * 1.5;
      }
      this.p[k] += this.v[k] * dt;
      this.p[k + 1] += this.v[k + 1] * dt;
      this.p[k + 2] += this.v[k + 2] * dt;
      if (this.p[k + 1] < 0.02 && this.grav[i] > 0) {
        this.p[k + 1] = 0.02;
        this.v[k + 1] *= -0.2;
        this.v[k] *= 0.6;
        this.v[k + 2] *= 0.6;
        this.spin[i] *= 0.5;
      }
      this.rot[i] += this.spin[i] * dt;
      const t = this.life[i] / this.max[i];
      let s = this.size[i];
      if (this.mode[i] === 1) s *= 0.4 + (1 - t) * 1.6;
      if (t < 0.25) s *= t / 0.25;
      d.position.set(this.p[k], this.p[k + 1], this.p[k + 2]);
      d.rotation.set(this.rot[i], this.rot[i] * 0.7, this.rot[i] * 0.3);
      if (this.form[i] === 1) d.scale.set(s * 1.5, s * 0.45, s * 0.8);
      else if (this.form[i] === 2) {
        d.scale.set(s, s, s * (1 + Math.hypot(this.v[k], this.v[k + 1], this.v[k + 2]) * 0.22));
        d.lookAt(this.p[k] + this.v[k], this.p[k + 1] + this.v[k + 1], this.p[k + 2] + this.v[k + 2]);
      } else if (this.flat[i]) d.scale.set(s, s * 0.12, s * 0.7);
      else d.scale.set(s, s, s);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

}

// a chunky five-pointed star for "seeing stars"
function starGeo() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.42 : 1;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
  g.translate(0, 0, -0.15);
  return g;
}
const R = Math.random;
const TAU = Math.PI * 2;

export class Particles {
  constructor(scene) {
    this.scene = scene;
    const white = { color: '#ffffff' };
    this.box = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(white));
    this.ball = new Pool(scene, new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshLambertMaterial(white));
    this.puff = new Pool(scene, new THREE.SphereGeometry(0.6, 10, 8), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
    this.star = new Pool(scene, starGeo(), new THREE.MeshBasicMaterial(white));
    this.glow = new Pool(scene, new THREE.SphereGeometry(0.6, 6, 5), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    this.puff.mesh.renderOrder = 5;
    this.pools = [this.box, this.ball, this.puff, this.star, this.glow];
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.86, 1, 40);
    this.ringGeo.rotateX(-Math.PI / 2);
  }
  add(...args) {
    this.box.add(...args);
  }
  addPuff(...args) {
    this.puff.add(...args);
  }
  update(dt, time) {
    for (const p of this.pools) p.update(dt, time);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt / r.dur;
      const k = 1 - (1 - Math.min(1, r.t)) ** 3;
      r.m.scale.setScalar(0.2 + k * r.r);
      r.m.material.opacity = 0.75 * (1 - r.t);
      if (r.t >= 1) {
        this.scene.remove(r.m);
        r.m.material.dispose();
        this.rings.splice(i, 1);
      }
    }
  }

  burst(x, y, z, n, colors, speed = 4, size = 0.08, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = speed * (0.4 + R() * 0.8);
      this.box.add(x, y, z, Math.cos(a) * s, speed * (0.5 + R()), Math.sin(a) * s, 0.8 + R() * 0.6, size * (0.6 + R() * 0.8), colors[i % colors.length], opts);
    }
  }
  chunk(x, y, z, vx, vy, vz, color, size) {
    this.box.add(x, y, z, vx, vy, vz, 1.6 + R() * 1.6, size, color, { grav: 17, drag: 0.7, slab: true });
  }
  chunks(x, y, z, n, colors, speed = 4, size = 0.1) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = speed * (0.3 + R());
      this.chunk(x, y, z, Math.cos(a) * s, speed * (0.5 + R() * 0.7), Math.sin(a) * s, colors[i % colors.length], size * (0.6 + R()));
    }
  }

  dust(x, y, z, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      this.puff.add(x, y + 0.07, z, Math.cos(a) * 1.3, 0.5 + R() * 0.6, Math.sin(a) * 1.3, 0.5 + R() * 0.35, 0.13 + R() * 0.1, '#f2ead9', { grav: -0.4, drag: 4, mode: 1 });
    }
  }
  dirt(x, y, z, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = 0.6 + R() * 1.8;
      this.ball.add(x, y, z, Math.cos(a) * s, 2 + R() * 3, Math.sin(a) * s, 0.8 + R() * 0.4, 0.05 + R() * 0.07, i % 2 ? '#8a6c50' : '#735841', { grav: 15 });
    }
  }
  smoke(x, y, z, color = '#a8a29a') {
    this.puff.add(x, y, z, (R() - 0.5) * 0.6, 1.4 + R(), (R() - 0.5) * 0.6, 1.5, 0.28 + R() * 0.22, color, { grav: -0.7, drag: 1, mode: 1, spin: 1 });
  }

  splash(x, y, z, n = 12) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = 0.8 + R() * 2.2;
      this.ball.add(x, y + 0.05, z, Math.cos(a) * s, 2.6 + R() * 3.4, Math.sin(a) * s, 0.75, 0.05 + R() * 0.07, i % 3 ? '#bcdfe6' : '#ffffff', { grav: 14 });
    }
    if (n > 5) this.ring(x, y + 0.04, z, Math.min(2.2, 0.5 + n * 0.05), '#eaf6f7', 0.6);
  }
  drip(x, y, z) {
    this.ball.add(x, y, z, 0, 0, 0, 0.5, 0.045, '#bcdfe6', { grav: 12 });
  }
  pee(x, y, z, vx, vy, vz) {
    this.ball.add(x, y, z, vx, vy, vz, 0.9, 0.055 + R() * 0.02, '#ecd35f', { grav: 21, drag: 0, stretch: true });
  }
  peeSplat(x, y, z, n = 2) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      this.ball.add(x, y + 0.04, z, Math.cos(a) * 0.9, 1 + R() * 0.8, Math.sin(a) * 0.9, 0.3, 0.032, '#f0dc78', { grav: 14 });
    }
  }
  goo(x, y, z, n = 14, colors = ['#c9584a']) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = 0.8 + R() * 3;
      this.ball.add(x, y, z, Math.cos(a) * s, 1 + R() * 3.4, Math.sin(a) * s, 0.8 + R() * 0.4, 0.05 + R() * 0.09, colors[i % colors.length], { grav: 15 });
    }
  }
  ink(npc) {
    const p = npc.headTop();
    this.goo(p.x, p.y - 0.15, p.z, 14, ['#3b3a4a', '#4d4a60']);
  }
  tears(npc) {
    const p = npc.headTop();
    const c = Math.cos(npc.yaw);
    const s = Math.sin(npc.yaw);
    for (const k of [-1, 1]) this.ball.add(p.x + c * k * 0.07 + s * 0.12, p.y - 0.12, p.z - s * k * 0.07 + c * 0.12, c * k * (1.2 + R()) + s * 0.6, 2.4 + R(), -s * k * (1.2 + R()) + c * 0.6, 0.8, 0.045, '#a9dbe8', { grav: 11 });
  }

  streak(x, y, z, color = '#fdf6e6') {
    this.puff.add(x, y, z, 0, 0, 0, 0.26, 0.12, color, { grav: 0, drag: 0 });
  }
  ring(x, y, z, r = 2.4, color = '#fffaf0', dur = 0.45) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.renderOrder = 6;
    this.scene.add(m);
    this.rings.push({ m, t: 0, r, dur });
  }
  stars(x, y, z, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * TAU + R();
      this.star.add(x, y, z, Math.cos(a) * 1.7, 1.8 + R() * 1.4, Math.sin(a) * 1.7, 0.75 + R() * 0.3, 0.075 + R() * 0.04, i % 2 ? '#ffd95a' : '#fff6cf', { grav: 5, drag: 1.6 });
    }
  }
  spark(x, y, z, color, sp = 2) {
    this.glow.add(x, y, z, (R() - 0.5) * sp, R() * sp, (R() - 0.5) * sp, 0.35 + R() * 0.3, 0.07, color, { grav: 4, drag: 2 });
  }
  flash(x, y, z) {
    this.glow.add(x, y, z, 0, 0, 0, 0.12, 0.5, '#ffffff', { grav: 0 });
    this.ring(x, y, z, 1.4, '#ffffff', 0.25);
  }
  firework(x, y, z, color) {
    for (let i = 0; i < 46; i++) {
      const u = R() * 2 - 1;
      const a = R() * TAU;
      const q = Math.sqrt(1 - u * u);
      const s = 4.4 + R() * 1.4;
      this.glow.add(x, y, z, Math.cos(a) * q * s, u * s + 1.6, Math.sin(a) * q * s, 0.8 + R() * 0.5, 0.11, i % 4 ? color : '#fff8dc', { grav: 4.5, drag: 2.2 });
    }
    this.flash(x, y, z);
  }
  blast(x, y, z) {
    for (let i = 0; i < 40; i++) {
      const a = R() * TAU;
      const s = 2 + R() * 6;
      this.glow.add(x, y, z, Math.cos(a) * s, 2 + R() * 6, Math.sin(a) * s, 0.5 + R() * 0.5, 0.18, ['#ffd36b', '#f29a4a', '#fff3c4'][i % 3], { grav: 6, drag: 2 });
    }
    for (let i = 0; i < 26; i++) this.puff.add(x, y, z, (R() - 0.5) * 7, 1 + R() * 4, (R() - 0.5) * 7, 1.4 + R(), 0.5 + R() * 0.4, i % 2 ? '#77706a' : '#a59d94', { grav: -0.8, drag: 2.4, mode: 1 });
    this.chunks(x, y, z, 26, ['#6d9f99', '#efe5cd', '#45403f', '#c9ced0'], 7, 0.2);
    this.ring(x, 0.1, z, 7, '#ffeec2', 0.6);
  }

  leaves(x, y, z, n, colors) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = 1.5 + R() * 3;
      this.box.add(x, y + 0.2, z, Math.cos(a) * s, 3 + R() * 4, Math.sin(a) * s, 2 + R() * 1.5, 0.13 + R() * 0.07, colors[i % colors.length], { grav: 3, drag: 2, flat: true, mode: 2 });
    }
  }
  confetti(x, y, z, n, colors) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      const s = 1 + R() * 2.5;
      this.box.add(x, y, z, Math.cos(a) * s, 2 + R() * 3, Math.sin(a) * s, 1.8 + R(), 0.1 + R() * 0.06, colors[i % colors.length], { grav: 3, drag: 2, flat: true, mode: 2 });
    }
  }
  sparkle(x, y, z, n = 8, color = '#fff3a0') {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU;
      this.star.add(x + Math.cos(a) * 0.3, y + R() * 0.4, z + Math.sin(a) * 0.3, Math.cos(a) * 0.5, 1 + R(), Math.sin(a) * 0.5, 0.8 + R() * 0.4, 0.05, color, { grav: -0.5, drag: 2 });
    }
  }
  steam(x, y, z, size = 0.35, color = '#ffffff') {
    this.puff.add(x, y, z, (R() - 0.5) * 0.3, 0.45 + R() * 0.35, (R() - 0.5) * 0.3, 2.4, size, color, { grav: -0.1, drag: 0.5, mode: 1, spin: 0.4 });
  }
  stink(x, y, z) {
    this.puff.add(x + (R() - 0.5) * 0.2, y, z + (R() - 0.5) * 0.2, 0, 0.45, 0, 1.4, 0.07, '#b3c184', { grav: -0.2, drag: 1, mode: 2, spin: 2 });
  }
  hearts(x, y, z, n = 3) {
    for (let i = 0; i < n; i++) this.ball.add(x, y, z, R() - 0.5, 1.2, R() - 0.5, 1.2, 0.1, '#f09ab4', { grav: -0.5, drag: 1 });
  }
}

// Ambient falling petals / leaves / snow around the camera.
export class Weather {
  constructor(scene, pal) {
    this.pal = pal;
    const kind = pal.particles.kind;
    this.kind = kind;
    this.count = kind === 'none' ? 0 : kind === 'snow' ? 420 : 160;
    if (!this.count) return;
    const geo = kind === 'snow' ? new THREE.IcosahedronGeometry(0.06, 0) : new THREE.BoxGeometry(0.16, 0.02, 0.11);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), this.count);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    this.pts = [];
    for (let i = 0; i < this.count; i++) {
      c.set(pal.particles.colors[i % pal.particles.colors.length]);
      this.mesh.setColorAt(i, c);
      this.pts.push({ x: (Math.random() - 0.5) * 60, y: Math.random() * 18, z: (Math.random() - 0.5) * 50, ph: Math.random() * 10, sp: 0.6 + Math.random() * 0.8 });
    }
    this.dummy = new THREE.Object3D();
    scene.add(this.mesh);
    this.scene = scene;
  }
  dispose() {
    if (this.mesh) this.scene.remove(this.mesh);
  }
  update(dt, time, cx, cz) {
    if (!this.count) return;
    const d = this.dummy;
    const snow = this.kind === 'snow';
    for (let i = 0; i < this.count; i++) {
      const p = this.pts[i];
      p.y -= dt * (snow ? 1.1 : 0.9) * p.sp;
      p.x += Math.sin(time * 0.7 + p.ph) * dt * 0.8 + dt * 0.4;
      p.z += Math.cos(time * 0.5 + p.ph) * dt * 0.5;
      if (p.y < 0) {
        p.y = 16 + Math.random() * 3;
        p.x = cx + (Math.random() - 0.5) * 60;
        p.z = cz + (Math.random() - 0.5) * 50;
      }
      let rx = p.x;
      let rz = p.z;
      // wrap around camera focus
      if (rx - cx > 30) p.x -= 60;
      if (rx - cx < -30) p.x += 60;
      if (rz - cz > 25) p.z -= 50;
      if (rz - cz < -25) p.z += 50;
      rx = p.x;
      rz = p.z;
      d.position.set(rx, p.y, rz);
      d.rotation.set(time * p.sp + p.ph, p.ph, time * 0.7 * p.sp);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
