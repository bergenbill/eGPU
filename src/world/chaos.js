import * as THREE from 'three';
import { blobGeo, box, cyl, sphere, group, fuse } from '../render/geom.js';
import { clamp, damp, dist2d, rand, pick, yawTo } from '../core/math.js';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

// ------------------------------------------------------------------------------- wet patches & splats
let discGeo = null;
function disc() {
  if (discGeo) return discGeo;
  const s = new THREE.Shape();
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + Math.sin(a * 3 + 1) * 0.09 + Math.sin(a * 5 + 2.3) * 0.06;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  discGeo = new THREE.ShapeGeometry(s);
  discGeo.rotateX(-Math.PI / 2);
  return discGeo;
}

export class Decals {
  constructor(g) {
    this.g = g;
    this.root = new THREE.Group();
    g.scene.add(this.root);
    this.list = [];
    this.k = 0;
  }
  mk(x, y, z, r, color, opacity) {
    const m = new THREE.Mesh(disc(), new THREE.MeshLambertMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.k = (this.k + 1) % 20;
    m.position.set(x, y + 0.032 + this.k * 0.0006, z);
    m.rotation.y = Math.random() * 6;
    m.scale.setScalar(r);
    m.receiveShadow = true;
    m.renderOrder = 2;
    this.root.add(m);
    return m;
  }
  // puddles merge and grow; people skid on them
  puddle(x, y, z, amount, kind = 'pee') {
    let best = null;
    for (const p of this.list) if (p.kind === kind && Math.abs(p.y - y) < 0.3 && dist2d(p.x, p.z, x, z) < p.r + 0.22) best = p;
    if (!best) {
      if (this.list.length > 60) this.drop(0);
      best = { x, y, z, r: 0.08, want: 0.1, kind, life: 75, o: kind === 'pee' ? 0.72 : 0.5, m: this.mk(x, y, z, 0.08, kind === 'pee' ? '#e6cf63' : '#8fb9c6', 0.7) };
      this.list.push(best);
    }
    best.want = Math.min(kind === 'pee' ? 0.78 : 1.1, Math.sqrt(best.want ** 2 + amount));
    best.life = 75;
    best.x += (x - best.x) * 0.02;
    best.z += (z - best.z) * 0.02;
    return best;
  }
  add(x, y, z, r, color) {
    if (this.list.length > 60) this.drop(0);
    this.list.push({ x, y, z, r: r * 0.4, want: r, kind: 'stain', life: 50, o: 0.9, m: this.mk(x, y, z, r * 0.4, color, 0.9) });
  }
  drop(i) {
    this.root.remove(this.list[i].m);
    this.list[i].m.material.dispose();
    this.list.splice(i, 1);
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life -= dt;
      p.r = damp(p.r, p.want, 9, dt);
      p.m.scale.set(p.r, 1, p.r);
      p.m.position.x = p.x;
      p.m.position.z = p.z;
      p.m.material.opacity = p.o * clamp(p.life / 8, 0, 1);
      if (p.life <= 0) this.drop(i);
    }
  }
  slipperyAt(x, z, y) {
    for (const p of this.list) if (p.kind !== 'stain' && p.r > 0.26 && Math.abs(p.y - y) < 0.4 && dist2d(p.x, p.z, x, z) < p.r * 0.85) return p;
    return null;
  }
}

// ------------------------------------------------------------------------------- smashable town
export class Breakables {
  constructor(g) {
    this.g = g;
    this.list = [];
    this.hash = new Map();
  }
  add(b) {
    b.alive = true;
    this.list.push(b);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const c of b.cols) {
      const a = c.kind === 'box' ? c : { minX: c.x - c.r, maxX: c.x + c.r, minZ: c.z - c.r, maxZ: c.z + c.r };
      x0 = Math.min(x0, a.minX); x1 = Math.max(x1, a.maxX); z0 = Math.min(z0, a.minZ); z1 = Math.max(z1, a.maxZ);
    }
    b.bb = [x0, x1, z0, z1];
    b.x = (x0 + x1) / 2;
    b.z = (z0 + z1) / 2;
  }
  at(x, z, r, speed, vel) {
    let n = 0;
    for (const b of this.list) {
      if (!b.alive || speed < b.tough) continue;
      const [x0, x1, z0, z1] = b.bb;
      const dx = x - clamp(x, x0, x1);
      const dz = z - clamp(z, z0, z1);
      if (dx * dx + dz * dz > r * r) continue;
      this.smash(b, vel, speed);
      n++;
    }
    return n;
  }
  smash(b, vel, speed = 8) {
    const g = this.g;
    b.alive = false;
    b.mesh.visible = false;
    if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
    for (const c of b.cols) {
      c.block = c.walk = c.opaque = c.nav = false;
      c.climb = null;
    }
    g.nav.refresh(...b.bb);
    const [x0, x1, z0, z1] = b.bb;
    const area = Math.max(1, (x1 - x0) * (z1 - z0));
    const n = clamp(Math.round(6 + area * 4), 6, 26);
    for (let i = 0; i < n; i++) {
      g.particles.chunk(rand(x0, x1), rand(0.15, b.h || 1), rand(z0, z1), (vel?.x || 0) * rand(0.3, 0.9) + rand(-2.4, 2.4), rand(2.5, 5.5), (vel?.z || 0) * rand(0.3, 0.9) + rand(-2.4, 2.4), pick(b.colors), rand(0.08, 0.24) * (b.big ? 1.4 : 1));
    }
    g.particles.dust(b.x, 0.2, b.z, 7);
    g.audio.sfx(b.snd || 'smashWood', { x: b.x, y: 0, z: b.z }, clamp(speed / 9, 0.5, 1));
    g.shake(0.3);
    // whatever was sitting on it goes everywhere
    for (const it of g.items.items) {
      if (it.state !== 'rest' && it.state !== 'hanging') continue;
      if (it.pos.x < x0 - 0.25 || it.pos.x > x1 + 0.25 || it.pos.z < z0 - 0.25 || it.pos.z > z1 + 0.25) continue;
      it.release(v1.set((vel?.x || 0) * rand(0.2, 0.7) + rand(-2.5, 2.5), rand(4, 7), (vel?.z || 0) * rand(0.2, 0.7) + rand(-2.5, 2.5)));
      it.loosen();
      it.touched = true;
      it.spin.set(rand(-9, 9), rand(-4, 4), rand(-9, 9));
      it.lastDisplaced = g.time;
    }
    g.noise(b.x, b.z, 13, 'crash', this);
    g.mischief('smash', { x: b.x, y: 0, z: b.z }, { points: b.points || 50, label: b.label || 'SMASH!', owner: b.owner, loud: true });
    if (b.owner) g.sufferById(b.owner, 'smashed:' + b.tag, b.hurt || 12, b.lament || 'Property damage');
    g.events.emit('smash', { b });
    if (b.onSmash) b.onSmash(vel);
  }
  byTag(tag) {
    return this.list.filter((b) => b.tag === tag && b.alive);
  }
}

// ------------------------------------------------------------------------------- bees
export class Swarm {
  constructor(g, x, y, z, first) {
    this.g = g;
    this.pos = new THREE.Vector3(x, y + 0.5, z);
    this.vel = new THREE.Vector3();
    this.t = 11;
    this.target = first || null;
    const n = 34;
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 6, 5), new THREE.MeshLambertMaterial({ color: '#ffffff' }), n);
    this.mesh.frustumCulled = false;
    this.b = [];
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      this.mesh.setColorAt(i, c.set(i % 3 ? '#e9b93f' : '#4a3621'));
      this.b.push({ a: rand(0, 6), b: rand(0, 6), r: rand(0.15, 0.62), s: rand(5, 11), y: rand(-0.4, 0.4) });
    }
    g.scene.add(this.mesh);
    this.d = new THREE.Object3D();
    this.buzz = 0;
  }
  update(dt) {
    const g = this.g;
    this.t -= dt;
    const p = g.player;
    if (!this.target || (this.target.isDown && this.target !== p) || this.target.ruined) {
      let best = Infinity;
      this.target = null;
      for (const n of g.npcs) {
        if (!n.active || n.isDown || n.beeT > g.time - 1) continue;
        const d = dist2d(n.pos.x, n.pos.z, this.pos.x, this.pos.z);
        if (d < best && d < 13) {
          best = d;
          this.target = n;
        }
      }
      if (!this.target && p && dist2d(p.pos.x, p.pos.z, this.pos.x, this.pos.z) < 9) this.target = p;
    }
    const T = this.target;
    if (T && this.t > 1) {
      v1.set(T.pos.x, T.pos.y + (T === p ? 0.7 : 1.4), T.pos.z).sub(this.pos);
      const d = v1.length();
      this.vel.addScaledVector(v1.normalize(), 26 * dt).multiplyScalar(Math.exp(-3.4 * dt));
      if (d < 0.9) {
        if (T === p) {
          if (p.state === 'move' && !(this.stungT > g.time)) {
            this.stungT = g.time + 1.6;
            p.stun(0.5, rand(-5, 5), rand(-5, 5));
            g.ui.toast('Ow! Bees do not take sides.', 'warn', 2000, 'bees');
          }
        } else T.stung();
      }
    } else this.vel.y += dt * 5;
    this.pos.addScaledVector(this.vel, dt);
    this.buzz -= dt;
    if (this.buzz <= 0) {
      this.buzz = 0.22;
      g.audio.sfx('buzz', this.pos, 0.7);
    }
    const d = this.d;
    const k = clamp(this.t, 0, 1);
    for (let i = 0; i < this.b.length; i++) {
      const b = this.b[i];
      b.a += b.s * dt;
      b.b += b.s * 0.7 * dt;
      d.position.set(this.pos.x + Math.cos(b.a) * b.r, this.pos.y + b.y + Math.sin(b.b) * 0.22, this.pos.z + Math.sin(b.a * 1.1) * b.r);
      d.scale.set(k, k * 0.8, k * 1.4);
      d.rotation.y = -b.a;
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    return this.t > 0;
  }
  dispose() {
    this.g.scene.remove(this.mesh);
  }
}

// ------------------------------------------------------------------------------- fireworks, indoors-ish
const HUES = ['#e9584a', '#f2c14e', '#6fb0c9', '#8fc177', '#d98fc0', '#f7f3e6', '#e98f4a'];
export class Fireworks {
  constructor(g, x, y, z) {
    this.g = g;
    this.x = x;
    this.y = y;
    this.z = z;
    this.fuse = 1.5;
    this.left = 22;
    this.next = 0;
    this.rk = [];
    g.audio.sfx('fuse', { x, y, z }, 1);
  }
  update(dt) {
    const g = this.g;
    if (this.fuse > 0) {
      this.fuse -= dt;
      for (let i = 0; i < 2; i++) g.particles.spark(this.x + rand(-0.2, 0.2), this.y + 0.4, this.z + rand(-0.2, 0.2), pick(HUES), 2.4);
      if (this.fuse <= 0) {
        g.events.emit('fireworks', { x: this.x, z: this.z });
        g.mischief('fireworks', { x: this.x, y: 1, z: this.z }, { points: 450, label: 'TAMAYA~!!', loud: true, silent: true });
        g.heat = Math.min(3, g.heat + 0.6);
        for (const n of g.npcs) if (n.active && !n.busyMode && !n.isDown && dist2d(n.pos.x, n.pos.z, this.x, this.z) < 15) {
          n.suffer('fireworks', 16, 'Caught in an unscheduled fireworks display');
          const a = yawTo(this.x, this.z, n.pos.x, n.pos.z);
          n.perform([{ act: 'startle', dur: rand(0.2, 0.6), icon: '!' }, { act: 'panicRun', dur: 5, go: [n.pos.x + Math.sin(a) * 9, n.pos.z + Math.cos(a) * 9], speed: 5.2, voice: 'scream', say: pick(['HANABI?! NOW?!', 'TAKE COVER!!', 'NIGERO!! (RUN!!)']) }, { act: 'brace', dur: 2 }]);
        }
      }
      return true;
    }
    this.next -= dt;
    if (this.left > 0 && this.next <= 0) {
      this.next = rand(0.14, 0.5);
      this.left--;
      const a = rand(0, 6.28);
      const low = Math.random() < 0.72;
      const sp = rand(7, 12);
      this.rk.push({ p: new THREE.Vector3(this.x, this.y + 0.5, this.z), v: new THREE.Vector3(Math.sin(a) * sp * (low ? 1 : 0.35), low ? rand(1.4, 3.6) : rand(8, 12), Math.cos(a) * sp * (low ? 1 : 0.35)), t: rand(0.5, 1.15), c: pick(HUES), w: rand(-7, 7) });
      g.audio.sfx('rocket', { x: this.x, y: 0, z: this.z }, 0.8);
    }
    for (let i = this.rk.length - 1; i >= 0; i--) {
      const r = this.rk[i];
      r.t -= dt;
      r.v.applyAxisAngle(v2.set(0, 1, 0), r.w * dt);
      r.v.y -= 4 * dt;
      r.p.addScaledVector(r.v, dt);
      g.particles.spark(r.p.x, r.p.y, r.p.z, r.c, 0.6);
      g.particles.spark(r.p.x, r.p.y, r.p.z, '#fdf6df', 0.3);
      let hit = r.t <= 0 || r.p.y < 0.15 || !!g.world.resolve({ x: r.p.x, y: r.p.y, z: r.p.z }, 0.1, 0.05);
      for (const n of g.npcs) if (!hit && n.active && r.p.y < 1.9 && dist2d(n.pos.x, n.pos.z, r.p.x, r.p.z) < 0.7) hit = true;
      if (hit) {
        this.rk.splice(i, 1);
        g.particles.firework(r.p.x, Math.max(0.4, r.p.y), r.p.z, r.c);
        g.audio.sfx('burst', r.p, 1);
        for (const n of g.npcs) if (n.active && !n.isDown && n.mode !== 'bus' && dist2d(n.pos.x, n.pos.z, r.p.x, r.p.z) < 1.5 && r.p.y < 2.4) {
          v1.set(n.pos.x - r.p.x, 0, n.pos.z - r.p.z).normalize();
          n.topple(v1.clone(), 1.1, null, { cause: 'bonk' });
          n.suffer('blasted', 14, 'Hit by a rocket');
          g.mischief('blast', n.pos, { npc: n, points: 140, label: 'Direct hit!', silent: true });
        }
        const p = g.player;
        if (p && p.state === 'move' && dist2d(p.pos.x, p.pos.z, r.p.x, r.p.z) < 0.9) p.stun(0.5, (p.pos.x - r.p.x) * 6, (p.pos.z - r.p.z) * 6);
        g.smashAt(r.p.x, r.p.z, 0.5, 5, r.v);
      }
    }
    return this.left > 0 || this.rk.length > 0;
  }
  dispose() {}
}

export { blobGeo, box, cyl, sphere, group, fuse };
