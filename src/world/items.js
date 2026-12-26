import * as THREE from 'three';
import { ITEM_DEFS, itemName } from './itemDefs.js';
import { fuse } from '../render/geom.js';
import { clamp, dist2d, rand } from '../core/math.js';

export const GRAV = 21;
let NEXT_ID = 1;
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const s1 = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const e1 = new THREE.Euler();

export class Item {
  constructor(mgr, spawn) {
    const def = ITEM_DEFS[spawn.type];
    if (!def) throw new Error('Unknown item ' + spawn.type);
    this.mgr = mgr;
    this.g = mgr.g;
    this.id = NEXT_ID++;
    this.type = spawn.type;
    this.variant = spawn.variant;
    this.def = def;
    this.name = itemName(spawn.type, spawn.variant);
    this.owner = spawn.owner || null;
    this.r = def.r;
    this.h = def.h;
    this.weight = def.w;
    this.pos = new THREE.Vector3(spawn.x, spawn.y || 0, spawn.z);
    this.home = this.pos.clone();
    this.homeState = spawn.state || 'rest';
    this.homeYaw = this.yaw = spawn.yaw ?? mgr.g.rng.range(0, Math.PI * 2);
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion().setFromEuler(e1.set(0, this.yaw, 0));
    this.spin = new THREE.Vector3();
    this.state = this.homeState;
    this.holder = null; // { by, anchor() -> Object3D, off, rot }
    this.sleeping = true;
    this.stolen = false;
    this.stashed = false;
    this.washed = false;
    this.thrower = null;
    this.hitSet = new Set();
    this.floatT = Math.random() * 10;
    this.lostT = 0;
    this.lastDisplaced = 0;
    this.pop = 0;
    this.off = new THREE.Vector3(); // decaying offset from the hand, so grabs glide instead of snapping
    this.offQ = new THREE.Quaternion();
    this.swing = new THREE.Vector3();
    this.lastAnchor = new THREE.Vector3();
    this.worn = null;

    this.mesh = new THREE.Group();
    this.body = fuse(def.build(spawn.variant));
    this.mesh.add(this.body);
    this.alt = null;
    this.dress();
    this.mesh.position.copy(this.pos);
    this.mesh.quaternion.copy(this.quat);
    mgr.root.add(this.mesh);
  }

  // show the right version for planted / hanging things
  dress() {
    if (this.alt) this.mesh.remove(this.alt);
    this.alt = null;
    const b = this.state === 'planted' ? this.def.buildPlanted : this.state === 'hanging' ? this.def.buildHanging : null;
    if (b) {
      this.alt = fuse(b(this.variant));
      this.mesh.add(this.alt);
    }
    this.body.visible = !this.alt;
  }

  get light() {
    return this.weight === 'light';
  }
  get heavy() {
    return this.weight === 'heavy';
  }
  get canThrow() {
    return this.weight !== 'heavy';
  }
  get heldBy() {
    return this.holder ? this.holder.by : null;
  }
  get free() {
    return this.state === 'rest' || this.state === 'air' || this.state === 'float';
  }
  get gone() {
    return this.state === 'gone' || this.state === 'sunk';
  }
  atHome(tol = 1.0) {
    return dist2d(this.pos.x, this.pos.z, this.home.x, this.home.z) < tol && Math.abs(this.pos.y - this.home.y) < 0.6;
  }

  loosen() {
    if (this.alt) {
      this.mesh.remove(this.alt);
      this.alt = null;
    }
    this.body.visible = true;
  }

  // Put this in somebody's hands. `anchor` returns the Object3D it should ride on.
  holdOn(by, anchor, opts = {}) {
    this.loosen();
    if (this.worn) this.worn.onHatLost(this);
    this.worn = null;
    const a = anchor();
    a.updateWorldMatrix(true, false);
    a.matrixWorld.decompose(v1, q1, s1);
    this.state = 'held';
    this.sleeping = true;
    this.vel.set(0, 0, 0);
    this.holder = { by, anchor, off: opts.off || null, rot: opts.rot || null };
    this.off.subVectors(this.pos, v1);
    this.offQ.copy(q1).invert().multiply(this.quat);
    this.lastAnchor.copy(v1);
    this.pop = 1;
    this.stashed = false;
  }

  wearOn(wearer, anchor) {
    this.loosen();
    this.holdOn(wearer, anchor);
    this.state = 'worn';
    this.worn = wearer;
  }

  // Let go: becomes a free body where it is.
  release(vel) {
    this.holder = null;
    if (this.worn) {
      const w = this.worn;
      this.worn = null;
      w.onHatLost(this);
    }
    this.state = 'air';
    this.sleeping = false;
    this.thrower = null;
    this.vel.copy(vel || v1.set(0, 0, 0));
    e1.setFromQuaternion(this.quat, 'YXZ');
    this.yaw = e1.y;
  }

  resetHome() {
    this.holder = null;
    this.worn = null;
    this.pos.copy(this.home);
    this.vel.set(0, 0, 0);
    this.yaw = this.homeYaw;
    this.quat.setFromEuler(e1.set(0, this.yaw, 0));
    this.state = this.homeState;
    this.dress();
    this.mesh.visible = true;
    this.mesh.position.copy(this.pos);
    this.mesh.quaternion.copy(this.quat);
    this.mesh.scale.set(1, 1, 1);
    this.sleeping = true;
    this.stashed = false;
    this.pop = 0.6;
  }

  remove() {
    this.state = 'gone';
    this.holder = null;
    if (this.worn) this.worn.onHatLost(this);
    this.worn = null;
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
  }
}

export class ItemManager {
  constructor(g) {
    this.g = g;
    this.items = [];
    this.root = new THREE.Group();
    g.scene.add(this.root);
  }

  spawn(spec) {
    const it = new Item(this, spec);
    this.items.push(it);
    return it;
  }
  spawnLoose(spec, vel) {
    const it = this.spawn(spec);
    it.state = 'air';
    it.dress();
    it.sleeping = false;
    if (vel) it.vel.copy(vel);
    return it;
  }
  byType(type) {
    return this.items.filter((i) => i.type === type && i.state !== 'gone');
  }

  throwItem(it, from, vel, thrower) {
    it.release(vel);
    it.pos.copy(from);
    it.thrower = thrower;
    it.hitSet.clear();
    it.thrownT = this.g.time;
    const sp = vel.length();
    // tumble end over end around the axis across the throw
    it.spin.set(vel.z, 0, -vel.x).normalize().multiplyScalar(it.def.spinRate ?? clamp(sp * 0.9, 4, 16));
    it.pop = 0.8;
  }

  putDown(it, x, y, z, yaw) {
    it.release();
    it.pos.set(x, y, z);
    it.yaw = yaw ?? it.yaw;
    it.quat.setFromEuler(e1.set(0, it.yaw, 0));
    it.spin.set(0, 0, 0);
  }

  update(dt) {
    const g = this.g;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.state === 'gone') {
        if (it.def.temp) this.items.splice(i, 1);
        continue;
      }
      it.pop = Math.max(0, it.pop - dt * 5);
      if (it.state === 'held' || it.state === 'worn') this.follow(it, dt);
      else if (it.state === 'sunk') {
        it.lostT += dt;
        it.mesh.position.y = it.pos.y - it.lostT * 0.35;
        if (it.lostT > 1.6) {
          it.remove();
          g.events.emit('itemLost', { item: it });
        }
        continue;
      } else if (it.state === 'planted' || it.state === 'hanging') {
        if (it.state === 'hanging') {
          it.wob = (it.wob || 0) * Math.exp(-dt * 1.6);
          const w = Math.sin(g.time * 1.3 + it.id) * 0.05 + Math.sin(g.time * 8) * it.wob;
          it.mesh.rotation.set(w * 0.4, it.yaw, w);
        } else if (it.wob) {
          it.wob *= Math.exp(-dt * 6);
          it.mesh.rotation.z = Math.sin(g.time * 40) * it.wob;
        }
      } else if (it.state === 'float') this.float(it, dt);
      else if (!it.sleeping) this.step(it, dt);
      // little squash when something gets picked up, lands or is bumped
      const p = it.pop;
      const k = Math.sin(p * Math.PI * 2.2) * p * 0.22;
      it.mesh.scale.set(1 - k * 0.6, 1 + k, 1 - k * 0.6);
    }
  }

  follow(it, dt) {
    const h = it.holder;
    const a = h.anchor();
    if (!a) return;
    a.updateWorldMatrix(true, false);
    a.matrixWorld.decompose(v1, q1, s1);
    if (h.rot) q1.multiply(q2.setFromEuler(e1.set(h.rot[0], h.rot[1], h.rot[2])));
    if (h.off) v1.add(v2.set(h.off[0], h.off[1], h.off[2]).applyQuaternion(q1));
    // anchored at the item's middle unless it's worn
    const cy = it.state === 'worn' ? 0 : it.def.grip ?? it.h * 0.5;
    const k = Math.exp(-dt * (it.state === 'worn' ? 26 : 15));
    it.off.multiplyScalar(k);
    it.offQ.slerp(q2.identity(), 1 - Math.exp(-dt * 13));
    // swing from the hand's acceleration
    v2.subVectors(v1, it.lastAnchor).divideScalar(Math.max(dt, 1e-3));
    it.lastAnchor.copy(v1);
    it.handVel = it.handVel || new THREE.Vector3();
    const ax = (v2.x - it.handVel.x) * 0.016;
    const az = (v2.z - it.handVel.z) * 0.016;
    it.handVel.lerp(v2, 0.35);
    if (it.state === 'held') {
      it.swing.x += clamp(az, -0.5, 0.5) - it.swing.x * Math.min(1, dt * 9);
      it.swing.z += clamp(-ax, -0.5, 0.5) - it.swing.z * Math.min(1, dt * 9);
      it.swing.x = clamp(it.swing.x, -0.7, 0.7);
      it.swing.z = clamp(it.swing.z, -0.7, 0.7);
    } else it.swing.set(0, 0, 0);
    it.quat.copy(q2.setFromEuler(e1.set(it.swing.x, 0, it.swing.z))).multiply(q1).multiply(it.offQ);
    it.pos.copy(v1).add(it.off);
    it.pos.sub(v2.set(0, cy, 0).applyQuaternion(it.quat));
    it.mesh.position.copy(it.pos);
    it.mesh.quaternion.copy(it.quat);
  }

  float(it, dt) {
    const g = this.g;
    it.floatT += dt;
    const w = g.world.waterAt(it.pos.x, it.pos.z);
    if (!w) {
      it.state = 'air';
      it.sleeping = false;
      return;
    }
    it.vel.x += Math.sin(it.floatT * 0.3 + it.id) * dt * 0.08;
    it.vel.z += Math.cos(it.floatT * 0.23 + it.id * 2) * dt * 0.08;
    it.vel.x *= Math.exp(-dt * 1.5);
    it.vel.z *= Math.exp(-dt * 1.5);
    const nx = it.pos.x + it.vel.x * dt;
    const nz = it.pos.z + it.vel.z * dt;
    if (g.world.waterAt(nx, nz) === w) {
      it.pos.x = nx;
      it.pos.z = nz;
    } else it.vel.multiplyScalar(-1);
    it.pos.y = 0.03 + Math.sin(it.floatT * 2) * 0.02;
    it.quat.setFromEuler(e1.set(Math.sin(it.floatT * 1.3) * 0.14, it.yaw + it.floatT * 0.1, Math.cos(it.floatT * 1.1) * 0.14));
    it.mesh.position.copy(it.pos);
    it.mesh.quaternion.copy(it.quat);
  }

  step(it, dt) {
    const g = this.g;
    const world = g.world;
    const sub = it.thrower && it.vel.lengthSq() > 60 ? 2 : 1;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      it.vel.y -= GRAV * h;
      it.pos.addScaledVector(it.vel, h);
      if (it.thrower && this.strike(it)) break;
      if (it.state !== 'air' && it.state !== 'rest') return;
    }
    if (it.state !== 'air' && it.state !== 'rest') return;

    // streak behind a hard throw
    if (it.thrower && it.vel.lengthSq() > 70) g.particles.streak(it.pos.x, it.pos.y + it.h * 0.5, it.pos.z, it.def.trail || '#fdf6e6');

    // walls
    const e = { x: it.pos.x, y: it.pos.y, z: it.pos.z };
    const hit = world.resolve(e, it.r, 0.15, null, { item: true });
    if (hit) {
      it.pos.x = e.x;
      it.pos.z = e.z;
      const vn = it.vel.x * hit.nx + it.vel.z * hit.nz;
      if (vn < 0) {
        it.vel.x -= 1.4 * vn * hit.nx;
        it.vel.z -= 1.4 * vn * hit.nz;
        it.spin.multiplyScalar(-0.5);
        if (-vn > 3) this.impact(it, -vn, hit);
        if (it.state === 'gone') return;
      }
    }

    // surfaces
    const gy = world.groundAt(it.pos.x, it.pos.z, it.pos.y + 0.05, Math.max(0.3, -it.vel.y * dt + 0.1));
    let grounded = false;
    if (it.pos.y <= gy) {
      grounded = true;
      it.pos.y = gy;
      const vy = -it.vel.y;
      if (vy > 2.4) {
        this.impact(it, vy + Math.hypot(it.vel.x, it.vel.z) * 0.35, null);
        if (it.state === 'gone') return;
        it.vel.y = vy * (it.def.bounce ?? (it.def.roll ? 0.36 : 0.27));
        it.pop = Math.min(1, vy * 0.09);
        it.spin.multiplyScalar(0.6).x += rand(-3, 3);
        it.vel.x *= 0.72;
        it.vel.z *= 0.72;
      } else it.vel.y = 0;
      const fr = it.def.roll ? 1.1 : it.def.slick ? 1.4 : 7;
      it.vel.x *= Math.exp(-fr * dt);
      it.vel.z *= Math.exp(-fr * dt);
      if (it.state === 'air' && Math.abs(it.vel.y) < 0.01 && Math.hypot(it.vel.x, it.vel.z) < 0.45) {
        it.state = 'rest';
        it.thrower = null;
        g.events.emit('itemRest', { item: it });
      }
      if (it.state === 'rest' && Math.hypot(it.vel.x, it.vel.z) < 0.05 && it.vel.y === 0) {
        it.vel.set(0, 0, 0);
        // settle flat before sleeping
        q1.setFromEuler(e1.set(0, it.yaw, 0));
        if (it.quat.angleTo(q1) < 0.02) {
          it.sleeping = true;
          it.quat.copy(q1);
        }
      }
    } else if (it.state === 'rest') it.state = 'air';

    if (it.pos.y < 0.25) {
      const w = world.waterAt(it.pos.x, it.pos.z);
      if (w && !w.tiny) {
        this.enterWater(it, w);
        return;
      }
    }

    // rotation
    const w = it.spin.length();
    if (!grounded && w > 0.1) it.quat.premultiply(q1.setFromAxisAngle(v1.copy(it.spin).divideScalar(w), w * dt));
    else if (it.def.roll && Math.hypot(it.vel.x, it.vel.z) > 0.12) {
      const sp = Math.hypot(it.vel.x, it.vel.z);
      it.quat.premultiply(q1.setFromAxisAngle(v1.set(it.vel.z / sp, 0, -it.vel.x / sp), (sp / Math.max(0.05, it.r)) * dt));
      it.yaw = Math.atan2(it.vel.x, it.vel.z);
    } else if (grounded) {
      it.quat.slerp(q1.setFromEuler(e1.set(0, it.yaw, 0)), 1 - Math.exp(-11 * dt));
    }
    // spin about the middle, not the base
    const c = it.h * 0.5;
    v1.set(0, c, 0).applyQuaternion(it.quat);
    it.mesh.position.set(it.pos.x - v1.x, it.pos.y + c - v1.y, it.pos.z - v1.z);
    it.mesh.quaternion.copy(it.quat);
    if (Math.hypot(it.vel.x, it.vel.z) > 0.1) it.lastDisplaced = g.time;
    it.pos.y = clamp(it.pos.y, -1, 40);
  }

  // Did a flying thing just hit somebody or something? Returns true if the flight is over.
  strike(it) {
    const g = this.g;
    const sp = it.vel.length();
    if (sp < 3) return false;
    const cy = it.pos.y + it.h * 0.5;
    for (const n of g.npcs) {
      if (!n.active || it.hitSet.has(n) || it.thrower === n) continue;
      const zone = n.hitZone(it.pos.x, cy, it.pos.z, it.r);
      if (!zone) continue;
      it.hitSet.add(n);
      const dir = v1.copy(it.vel).normalize().clone();
      const used = n.onHitByItem(it, sp, zone, dir);
      if (it.state !== 'air') return true;
      if (!used) {
        // rebound with some hang time so you can enjoy it
        it.vel.x = it.vel.x * -0.18 + rand(-0.8, 0.8);
        it.vel.z = it.vel.z * -0.18 + rand(-0.8, 0.8);
        it.vel.y = 3.4 + Math.random();
        it.spin.multiplyScalar(-1.4);
        it.thrower = null;
      }
      return true;
    }
    for (const f of g.fixtures) {
      if (!f.hitTest || it.hitSet.has(f) || !f.hitTest(it)) continue;
      it.hitSet.add(f);
      f.onItemHit(it, sp);
      if (it.state !== 'air') return true;
    }
    for (const b of this.items) {
      if (b.state !== 'hanging' || b === it) continue;
      v2.set(b.pos.x - it.pos.x, b.pos.y + b.h * 0.3 - cy, b.pos.z - it.pos.z);
      if (v2.length() < it.r + b.r + 0.15) {
        this.knockLoose(b, it.vel);
        it.vel.multiplyScalar(0.4);
      }
    }
    return false;
  }

  knockLoose(b, vel) {
    const g = this.g;
    b.release(new THREE.Vector3((vel?.x || 0) * 0.35, 1.2, (vel?.z || 0) * 0.35));
    b.loosen();
    b.spin.set(rand(-6, 6), 0, rand(-6, 6));
    b.lastDisplaced = g.time;
    g.audio.sfx('impact:' + b.def.snd, b.pos, 0.8);
    g.events.emit('knockedDown', { item: b });
    if (b.type === 'lantern') {
      g.events.emit('lanternDown', { item: b });
      g.mischief('lantern', b.pos, { points: 60, label: 'Lantern down!' });
    }
    if (b.type === 'hive') g.releaseBees(b);
  }

  impact(it, speed, wall) {
    const g = this.g;
    const loud = Math.min(1, speed / 11);
    g.audio.sfx('impact:' + it.def.snd, it.pos, loud);
    if (it.def.splat && speed > 5) {
      this.splat(it);
      return;
    }
    if (it.def.fragile && speed > 7) {
      this.shatter(it);
      return;
    }
    if (it.type === 'hive') {
      g.releaseBees(it);
      return;
    }
    g.noise(it.pos.x, it.pos.z, Math.min(9.5, 2.5 + speed * 0.7), 'clatter', it);
    if (speed > 5) g.particles.dust(it.pos.x, it.pos.y, it.pos.z, 4);
    g.events.emit('itemImpact', { item: it, speed, wall });
  }

  splat(it, silent) {
    const g = this.g;
    const c = it.def.splat;
    g.particles.goo(it.pos.x, it.pos.y + 0.1, it.pos.z, 16, c);
    g.audio.sfx('splat', it.pos, 1);
    if (!silent) {
      g.stains.add(it.pos.x, it.pos.y, it.pos.z, 0.34, c[0]);
      g.noise(it.pos.x, it.pos.z, 6, 'clatter', it);
    }
    g.events.emit('splat', { item: it });
    it.remove();
  }

  shatter(it) {
    const g = this.g;
    g.audio.sfx('shatter', it.pos, 1);
    g.particles.chunks(it.pos.x, it.pos.y + 0.15, it.pos.z, 9, it.def.shards || ['#eee7d8', '#c3d3d8', '#8fa58d'], 3.4, 0.09);
    g.noise(it.pos.x, it.pos.z, 12, 'crash', it);
    g.mischief('break', it.pos, { item: it, points: 90, label: 'Smashed!', owner: it.owner, loud: true });
    g.events.emit('shatter', { item: it });
    if (it.owner) g.sufferById(it.owner, 'broke:' + it.type, 14, `Broke the ${it.name.toLowerCase()}`);
    it.remove();
  }

  enterWater(it, w) {
    const g = this.g;
    g.audio.sfx('splash', it.pos, it.heavy ? 1 : 0.7);
    g.particles.splash(it.pos.x, 0.05, it.pos.z, it.heavy ? 26 : 14);
    g.noise(it.pos.x, it.pos.z, 8, 'splash', it);
    const thrown = !!it.thrower;
    g.events.emit('itemWater', { item: it, water: w, thrown });
    if (it.owner && it.touched) {
      g.mischief('splash', it.pos, { item: it, points: it.def.laundry ? 90 : 60, label: 'Splash!', owner: it.owner });
      g.sufferById(it.owner, 'soaked:' + it.type, 14, `${it.name} went for a swim`);
    }
    it.thrower = null;
    if (it.type === 'hive') g.releaseBees(it);
    if (it.state === 'gone') return;
    if (it.def.floats || w.type === 'onsen' || it.def.laundry || it.def.bucket || it.def.hat || it.type === 'ball') {
      it.state = 'float';
      it.vel.multiplyScalar(0.25);
      it.vel.y = 0;
    } else {
      it.state = 'sunk';
      it.lostT = 0;
      it.pos.y = 0.02;
    }
  }

  // Feet scuffing loose things along.
  push(x, z, r, vx, vz, strength = 0.6) {
    for (const it of this.items) {
      if ((it.state !== 'rest' && it.state !== 'air') || it.heavy || it.def.slip) continue;
      if (it.pos.y > 0.6 || it.thrower) continue;
      const dx = it.pos.x - x;
      const dz = it.pos.z - z;
      const d = Math.hypot(dx, dz);
      const rr = r + it.r;
      if (d >= rr || d < 1e-4) continue;
      const nx = dx / d;
      const nz = dz / d;
      const sp = Math.hypot(vx, vz);
      const kick = (sp * strength + 0.7) * (it.weight === 'medium' ? 0.55 : 1);
      it.pos.x = x + nx * rr;
      it.pos.z = z + nz * rr;
      it.vel.set(nx * kick + vx * 0.3, sp > 3 ? rand(1, 2.2) : it.vel.y, nz * kick + vz * 0.3);
      it.spin.set(rand(-5, 5), 0, rand(-5, 5));
      it.state = 'air';
      it.sleeping = false;
      if (sp > 3) g_kick(this.g, it);
    }
  }
}

function g_kick(g, it) {
  if (g.time - (it.kickT || 0) < 0.25) return;
  it.kickT = g.time;
  g.audio.sfx('impact:' + it.def.snd, it.pos, 0.35);
}

export { ONE, m4 };
