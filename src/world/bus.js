import * as THREE from 'three';
import { box, cyl, sphere, torus, revolve, group, fuse, slab } from '../render/geom.js';
import * as TX from '../render/textures.js';
import { clamp, damp, dampAngle, dist2d, rand, pick, wrapAngle } from '../core/math.js';

const CREAM = '#efe5cd';
const TEAL = '#6d9f99';
const HL = 2.75; // half length
const HW = 1.06;
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

// The Momiji-chō town bus: a rounded old bonnet bus. Runs to a timetable, until somebody furry takes the wheel.
export class Bus {
  constructor(g) {
    this.g = g;
    this.type = 'bus';
    this.key = 'bus';
    this.pos = new THREE.Vector3(95, 0, 1.55);
    this.vel = new THREE.Vector3();
    this.yaw = -Math.PI / 2; // heading west
    this.steer = 0;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group(); // suspension
    this.root.add(this.tilt);
    g.fixtureRoot.add(this.root);
    this.build();
    this.state = 'away';
    this.t = 5;
    this.withItem = true;
    this.stopX = 15;
    this.speed = 0;
    this.yawV = 0;
    this.roll = 0;
    this.rollV = 0;
    this.pitch = 0;
    this.pitchV = 0;
    this.damage = 0;
    this.honkT = 0;
    this.blockT = 0;
    this.passenger = null;
    this.noBoard = false;
    this.wheelA = 0;
    this.col = { kind: 'box', minX: 0, maxX: 0, minZ: 0, maxZ: 0, top: 2.4, walk: true, climb: 'wall', opaque: true, block: true, tag: 'bus', stamp: 0 };
    this.fade = 1;
    this.smashes = 0;
  }

  build() {
    const b = group();
    // body: two-tone tub, bonnet, bumpers
    b.add(box(2.1, 0.78, 5.0, TEAL, { y: 0.78, z: -0.25, r: 0.16 }));
    b.add(box(2.12, 0.07, 5.02, '#e9bf4c', { y: 1.13, z: -0.25, r: 0.03 }));
    b.add(box(1.5, 0.62, 1.0, TEAL, { y: 0.74, z: 2.35, r: 0.2 }));
    b.add(box(1.36, 0.2, 0.96, '#7fb0aa', { y: 1.04, z: 2.32, r: 0.09 }));
    for (const s of [-1, 1]) {
      b.add(sphere(0.3, TEAL, { x: s * 0.86, y: 0.68, z: 2.12, sx: 0.8, sy: 0.85, sz: 1.5 })); // wings
      b.add(cyl(0.15, 0.15, 0.12, '#f7f0dc', { x: s * 0.62, y: 0.86, z: 2.83, rx: Math.PI / 2 }));
      b.add(torus(0.155, 0.022, '#c9ced0', { x: s * 0.62, y: 0.86, z: 2.88 }));
    }
    for (let i = 0; i < 5; i++) b.add(box(0.7 - Math.abs(i - 2) * 0.05, 0.035, 0.04, '#c9ced0', { y: 0.6 + i * 0.09, z: 2.86, r: 0.012 }));
    b.add(box(1.9, 0.14, 0.14, '#c9ced0', { y: 0.42, z: 2.92, r: 0.05 }));
    b.add(box(2.0, 0.14, 0.14, '#c9ced0', { y: 0.42, z: -2.82, r: 0.05 }));
    for (const s of [-1, 1]) b.add(sphere(0.07, '#c9584a', { x: s * 0.86, y: 0.8, z: -2.77, sz: 0.5 }));
    // pillars
    const P = '#efe5cd';
    for (const s of [-1, 1]) for (const z of [1.72, 0.92, 0.1, -0.72, -1.54, -2.4]) b.add(box(0.08, 0.86, 0.1, P, { x: s * 1.0, y: 1.56, z, r: 0.03 }));
    b.add(box(2.06, 0.16, 0.1, P, { y: 2.0, z: 1.74, r: 0.04 }));
    b.add(box(1.96, 0.86, 0.08, P, { y: 1.5, z: -2.68, r: 0.04 }));
    b.add(box(0.9, 0.42, 0.1, '#a9c7ce', { y: 1.62, z: -2.71, r: 0.05 }));
    // floor, seats, dashboard
    b.add(box(1.9, 0.06, 4.7, '#a58a6b', { y: 0.62, z: -0.3 }));
    for (const z of [-0.35, -1.15, -1.95]) for (const s of [-1, 1]) {
      b.add(box(0.66, 0.16, 0.5, '#b0655a', { x: s * 0.6, y: 0.88, z, r: 0.06 }));
      b.add(box(0.66, 0.5, 0.13, '#b0655a', { x: s * 0.6, y: 1.12, z: z - 0.25, r: 0.05 }));
    }
    b.add(box(0.6, 0.16, 0.5, '#5b5a58', { x: -0.52, y: 0.88, z: 0.75, r: 0.06 }));
    b.add(box(0.6, 0.52, 0.12, '#5b5a58', { x: -0.52, y: 1.12, z: 0.5, r: 0.05 }));
    b.add(box(1.9, 0.3, 0.26, '#5b5a58', { y: 1.0, z: 1.56, r: 0.08 }));
    this.tilt.add(fuse(b));
    this.steerW = fuse((() => {
      const w = group();
      w.add(torus(0.2, 0.02, '#3a3735', {}));
      w.add(box(0.36, 0.03, 0.03, '#3a3735', {}));
      return w;
    })());
    this.steerW.position.set(-0.52, 1.24, 1.28);
    this.steerW.rotation.x = -0.9;
    this.tilt.add(this.steerW);
    // glass
    const glass = new THREE.MeshLambertMaterial({ color: '#bcd9df', transparent: true, opacity: 0.26, depthWrite: false });
    const pane = (w, h, x, y, z, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      this.tilt.add(m);
    };
    for (const s of [-1, 1]) pane(4.1, 0.8, s * 1.01, 1.56, -0.34, (s * Math.PI) / 2);
    pane(1.9, 0.74, 0, 1.58, 1.78, 0);
    // roof can fade away to show who's driving
    const roof = group();
    roof.add(box(2.14, 0.34, 4.55, CREAM, { y: 2.12, z: -0.42, r: 0.16 }));
    roof.add(box(1.7, 0.16, 4.1, '#f7efdb', { y: 2.3, z: -0.42, r: 0.07 }));
    roof.add(box(1.3, 0.3, 0.16, '#4d5f5c', { y: 2.26, z: 1.82, r: 0.05 }));
    this.roof = fuse(roof);
    this.roofMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
    this.roof.traverse((o) => o.isMesh && (o.material = this.roofMat));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.22), new THREE.MeshLambertMaterial({ map: TX.signTex('もみじ町 行', '#4d5f5c', '#f7efdb') }));
    sign.position.set(0, 2.26, 1.91);
    this.roof.add(sign);
    this.tilt.add(this.roof);
    // wheels
    this.wheels = [];
    const w = group();
    w.add(cyl(0.4, 0.4, 0.26, '#45403f', { rz: Math.PI / 2, bevel: 0.05 }));
    w.add(cyl(0.2, 0.2, 0.28, '#e4dcc6', { rz: Math.PI / 2 }));
    w.add(box(0.29, 0.06, 0.3, '#c9c1ac', {}));
    for (const [x, z, f] of [[0.92, 1.95, 1], [-0.92, 1.95, 1], [0.92, -1.75, 0], [-0.92, -1.75, 0]]) {
      const hub = new THREE.Group();
      const spin = fuse(w);
      hub.add(spin);
      hub.position.set(x, 0.4, z);
      this.root.add(hub);
      this.wheels.push({ hub, spin, f });
    }
    this.root.visible = false;
  }

  // ---------------------------------------------------------------- helpers
  local(x, y, z, out = v1) {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return out.set(this.pos.x + c * x + s * z, this.pos.y + y, this.pos.z - s * x + c * z);
  }
  toLocal(x, z) {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const dx = x - this.pos.x;
    const dz = z - this.pos.z;
    return [c * dx - s * dz, s * dx + c * dz];
  }
  // distance from a point to the bus's side
  gap(x, z) {
    const [lx, lz] = this.toLocal(x, z);
    return Math.hypot(Math.max(0, Math.abs(lx) - HW), Math.max(0, Math.abs(lz) - HL));
  }
  get onRoad() {
    return this.state !== 'away';
  }

  setCol() {
    const c = Math.abs(Math.cos(this.yaw));
    const s = Math.abs(Math.sin(this.yaw));
    const ex = c * HW + s * HL - 0.1;
    const ez = s * HW + c * HL - 0.1;
    this.col.minX = this.pos.x - ex;
    this.col.maxX = this.pos.x + ex;
    this.col.minZ = this.pos.z - ez;
    this.col.maxZ = this.pos.z + ez;
  }
  solid(on) {
    const d = this.g.world.dynamic;
    const i = d.indexOf(this.col);
    if (on && i < 0) d.push(this.col);
    if (!on && i >= 0) d.splice(i, 1);
  }

  // ---------------------------------------------------------------- hijack!
  interactInfo(p) {
    if (!this.onRoad || this.state === 'driven' || p.state !== 'move') return null;
    if (Math.hypot(this.vel.x, this.vel.z) > 3 || this.damage >= 100) return null;
    if (this.gap(p.pos.x, p.pos.z) > 1.1 || p.pos.y > 1) return null;
    if (p.held && this.g.inHideout(p.pos.x, p.pos.z)) return null; // you're unloading, not leaving
    return { label: this.damage > 40 ? 'Steal what\'s left of the bus!' : 'Steal the bus!', bias: 3 };
  }
  interact(p) {
    const g = this.g;
    const drv = g.npcById('driver');
    this.state = 'driven';
    this.solid(false);
    p.action = null;
    p.reach = null;
    // whatever you were dragging rides in the back
    if (p.held && p.held.heavy) {
      this.cargo = p.held;
      p.putDown(true);
      this.cargo.rodeBus = true;
    }
    p.state = 'drive';
    p.vel.set(0, 0, 0);
    this.hijackT = 0;
    this.honks = 0;
    if (drv && !drv.active) {
      // the previous management leaves through the window
      drv.active = true;
      drv.root.visible = true;
      drv.setMode('routine');
      this.local(-1.7, 0, 1.0, drv.pos);
      drv.prev.copy(drv.pos);
      const s = this.local(-1, 0, 0, v2).sub(this.pos).normalize();
      drv.yaw = Math.atan2(s.x, s.z);
      drv.suffer('hijack', 45, 'Bus stolen by wildlife');
      drv.say('WAAAH!! MY BUS!!', 2.4, 'scream');
      drv.flop({ vel: new THREE.Vector3(s.x * 5, 5.2, s.z * 5), spin: { axis: new THREE.Vector3(s.z, 0, -s.x), rate: 6 }, cause: 'bus', min: 1.4, hat: true, after: (n) => n.perform([{ act: 'horror', dur: 1.2 }, { act: 'panicRun', dur: 6, speed: 5.4, go: () => [this.pos.x, this.pos.z], say: 'THAT\'S NOT HOW YOU— STOP!!' }]) });
    }
    if (!this.passenger) this.depart();
    if (this.passenger) this.passenger.say(pick(['Driver...? You look different.', 'THERE\'S A MONKEY DRIVING!!', 'Is this the express?!']), 2.6, 'shout');
    g.audio.sfx('busStart', this.pos, 1);
    g.events.emit('hijack', {});
    g.mischief('hijack', this.pos, { points: 500, label: 'GRAND THEFT BUS!', silent: true });
    g.ui.comic(this.local(0, 2.8, 1), '出発進行!', 'bonk');
    g.ui.toast('W/S go & reverse · A/D steer · Q horn · Space brake · E bail out', 'info', 6000, 'bus');
    g.heat = Math.min(3, g.heat + 1);
  }

  bail() {
    const g = this.g;
    const p = g.player;
    if (this.cargo) {
      const it = this.cargo;
      this.cargo = null;
      this.local(-1.9, 0.5, -0.8, it.pos);
      it.release(new THREE.Vector3(this.vel.x * 0.3, 2, this.vel.z * 0.3));
      it.mesh.visible = true;
    }
    this.state = 'loose';
    this.t = 0;
    const s = this.local(-1, 0, 0, v2).sub(this.pos).normalize();
    this.local(-1.75, 0.6, 0.9, p.pos);
    p.state = 'move';
    p.vel.set(this.vel.x * 0.55 + s.x * 5, 6, this.vel.z * 0.55 + s.z * 5);
    p.grounded = false;
    p.yaw = Math.atan2(s.x, s.z);
    g.audio.sfx('jump', p.pos, 0.7);
    if (Math.hypot(this.vel.x, this.vel.z) > 7) {
      g.events.emit('bailOut', {});
      g.ui.toast('Nobody is driving the bus.', 'warn', 2400);
    }
  }

  // ---------------------------------------------------------------- frame
  update(dt) {
    const g = this.g;
    this.honkT -= dt;
    this.t -= dt;
    if (this.state === 'away') {
      this.root.visible = false;
      if (this.t <= 0) this.arrive();
      return;
    }
    this.root.visible = true;
    if (this.cargo) {
      const it = this.cargo;
      this.local(0.05, 0.55, -1.5, it.pos);
      it.state = 'rest';
      it.sleeping = true;
      it.yaw = this.yaw;
      it.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      it.mesh.position.copy(it.pos);
      it.mesh.quaternion.copy(it.quat);
    }
    const drv = g.npcById('driver');
    if (this.state === 'driven') this.drive(dt);
    else if (this.state === 'loose') this.coast(dt);
    else if (this.state === 'dead') this.dead(dt);
    else this.timetable(dt);

    // people on board sit in it, not on it
    const seat = (n, x, y, z, act) => {
      this.local(x, y, z, n.pos);
      n.pos.y += Math.sin(g.time * 23) * 0.01 * Math.min(1, this.speed);
      n.prev.copy(n.pos);
      n.vel.set(0, 0, 0);
      n.yaw = this.yaw;
      n.root.visible = true;
      n.root.position.copy(n.pos);
      n.root.rotation.y = n.yaw;
      n.rig.update(dt, { vx: 0, vz: 0, yaw: n.yaw, act, actT: 1, look: 0, env: n.env });
    };
    if (drv && !drv.active && ['arriving', 'stopped', 'leaving'].includes(this.state)) seat(drv, -0.52, 0.5, 0.78, 'drive');
    if (this.passenger) seat(this.passenger, 0.58, 0.5, -0.38, this.state === 'driven' || this.state === 'loose' ? (this.speed > 4 ? 'panicSeat' : 'sit') : 'sit');

    // suspension
    const hv = Math.hypot(this.vel.x, this.vel.z);
    this.speed = hv;
    this.rollV += (-this.roll * 60 - this.rollV * 5 + this.yawV * hv * 0.32) * dt;
    this.roll = clamp(this.roll + this.rollV * dt, -0.35, 0.35);
    const fwd = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
    const acc = (fwd - (this.pf || 0)) / Math.max(dt, 1e-3);
    this.pf = fwd;
    this.pitchV += (-this.pitch * 70 - this.pitchV * 6 - clamp(acc, -30, 30) * 0.16) * dt;
    this.pitch = clamp(this.pitch + this.pitchV * dt, -0.2, 0.2);
    this.wheelA += (fwd * dt) / 0.4;
    const idle = ['stopped', 'arriving', 'leaving', 'driven'].includes(this.state) ? Math.sin(g.time * 46) * 0.004 : 0;
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.tilt.position.y = idle + (this.bounce = damp(this.bounce || 0, 0, 7, dt));
    this.tilt.rotation.set(this.pitch, 0, this.roll);
    this.steerW.rotation.z = this.steer * 3;
    for (const w of this.wheels) {
      w.hub.rotation.y = w.f ? this.steer * 0.9 : 0;
      w.spin.rotation.x = this.wheelA;
    }
    const wantFade = this.state === 'driven' ? 0.16 : 1;
    this.fade = damp(this.fade, wantFade, 7, dt);
    this.roofMat.opacity = this.fade;
    this.roofMat.depthWrite = this.fade > 0.6;
    this.roof.traverse((o) => o.isMesh && (o.castShadow = this.fade > 0.6));
    g.audio.engine(this.state === 'dead' ? 0 : 0.25 + Math.min(1, hv / 14), this.pos, this.state === 'driven');
    if (this.damage > 55 && Math.random() < dt * (this.damage / 9)) {
      this.local(rand(-0.4, 0.4), 1.2, 2.3);
      g.particles.smoke(v1.x, v1.y, v1.z, this.damage > 85 ? '#5b5652' : '#a8a29a');
    }
  }

  arrive() {
    const g = this.g;
    this.state = 'arriving';
    this.pos.set(95, 0, 1.55);
    this.yaw = -Math.PI / 2;
    this.vel.set(-9, 0, 0);
    this.steer = 0;
    this.yawV = 0;
    this.damage = 0;
    this.solid(true);
    const drv = g.npcById('driver');
    if (drv) {
      drv.active = false;
      drv.setMode('bus');
      drv.clean();
      drv.rig.setTrousersDown(false);
    }
    if (g.player && dist2d(g.player.pos.x, g.player.pos.z, this.stopX, 4) < 26) g.ui.toast('🚌 The bus is coming!', 'info', 2400, 'bus');
  }

  blocked() {
    const g = this.g;
    const hit = (x, z, y) => {
      const [lx, lz] = this.toLocal(x, z);
      return lz > HL - 0.4 && lz < HL + 2.4 && Math.abs(lx) < HW + 0.35 && y < 1.5;
    };
    const p = g.player;
    if (p && p.state !== 'drain' && hit(p.pos.x, p.pos.z, p.pos.y)) return 'player';
    for (const n of g.npcs) if (n.active && hit(n.pos.x, n.pos.z, 0)) return n;
    return null;
  }

  timetable(dt) {
    const g = this.g;
    let want = 0;
    if (this.state === 'arriving') {
      const d = this.pos.x - this.stopX;
      want = Math.min(9.5, Math.max(1.1, d * 0.8));
      if (d < 0.1) {
        this.state = 'stopped';
        this.t = 22;
        this.vel.set(0, 0, 0);
        this.pitchV = 0.6;
        g.audio.sfx('busDoor', this.pos, 1);
        g.events.emit('busArrive', {});
        this.dropOff();
      }
    } else if (this.state === 'stopped') {
      this.board();
      if (this.t <= 0) {
        this.state = 'leaving';
        g.audio.sfx('busDoor', this.pos, 0.8);
        this.depart();
      }
    } else {
      want = 9.5;
      if (this.pos.x < -95) {
        this.state = 'away';
        this.t = 16 + Math.random() * 12;
        this.solid(false);
        return;
      }
    }
    if (this.state !== 'stopped') {
      const b = this.blocked();
      if (b) {
        this.blockT += dt;
        if (b !== 'player' && this.blockT > 2.2) {
          want = 1.4;
          b.pos.z += (b.pos.z > this.pos.z ? 1 : -1) * dt * 2.5;
        } else want = 0;
        if (this.honkT <= 0) {
          this.honkT = 1.7;
          g.audio.sfx('busHorn', this.pos, 1);
          if (b === 'player') {
            const drv = g.npcById('driver');
            if (drv) {
              drv.bubble = pick(['MOVE IT!', 'I have a TIMETABLE!', 'Shoo! Shoo!']);
              drv.bubbleT = 1.4;
            }
            g.events.emit('busBlocked', {});
            g.mischief('busBlock', this.pos, { points: 60, label: 'Traffic jam!', silent: true });
          } else if (b.say) b.say(pick(['Sorry, sorry!', 'Sumimasen!']), 1.4);
        }
      } else this.blockT = 0;
    }
    const cur = -this.vel.x;
    const k = want < cur ? 9 : 4;
    this.vel.set(-(cur + clamp(want - cur, -k * dt, k * dt)), 0, 0);
    this.pos.addScaledVector(this.vel, dt);
    this.setCol();
    // it is still a bus
    const p = g.player;
    if (p && p.state === 'move' && p.pos.y < 2.2 && this.gap(p.pos.x, p.pos.z) < p.radius - 0.05 && Math.abs(this.vel.x) > 2.5) p.stun(0.8, this.vel.x * 0.9, p.pos.z > this.pos.z ? 5 : -5);
    if (p && p.pos.y > 2.2 && this.gap(p.pos.x, p.pos.z) <= 0) {
      p.pos.x += this.vel.x * dt;
      if (this.state === 'leaving' && this.pos.x < -38) g.events.emit('busRide', {});
    }
  }

  // ---------------------------------------------------------------- somebody with a tail is driving
  drive(dt) {
    const g = this.g;
    const p = g.player;
    const inp = g.input;
    const ctl = g.controlsEnabled;
    this.hijackT += dt;
    const thr = ctl ? (inp.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (inp.isDown('KeyS', 'ArrowDown') ? 1 : 0) : 0;
    const st = ctl ? (inp.isDown('KeyA', 'ArrowLeft') ? 1 : 0) - (inp.isDown('KeyD', 'ArrowRight') ? 1 : 0) : 0;
    const brake = ctl && inp.isDown('Space');
    this.physics(dt, thr, st, brake);
    if (ctl && inp.wasPressed('KeyQ')) {
      g.audio.sfx('busHorn', this.pos, 1);
      for (const n of g.npcs) if (n.active && dist2d(n.pos.x, n.pos.z, this.pos.x, this.pos.z) < 13 && !n.busyMode && !n.ruined) n.perform([{ act: 'startle', dur: 0.8, icon: '!' }]);
    }
    if (p.state === 'drive') {
      this.local(-0.52, 0.95, 0.8, p.pos);
      p.yaw = this.yaw;
      p.vel.copy(this.vel);
      p.sync(dt);
    }
    if (ctl && this.hijackT > 0.5 && inp.wasPressed('KeyE')) {
      this.bail();
      return;
    }
    if (this.damage >= 100) this.die();
  }

  coast(dt) {
    const g = this.g;
    this.physics(dt, 0, 0, this.t < -1.2);
    if (this.damage >= 100) {
      this.die();
      return;
    }
    if (this.speed < 0.4) {
      this.setCol();
      this.solid(true);
    }
    // recovered once everybody has stopped looking
    if (this.t < -28 && g.player && dist2d(g.player.pos.x, g.player.pos.z, this.pos.x, this.pos.z) > 22) this.recover();
  }

  die() {
    const g = this.g;
    if (this.state === 'dead') return;
    if (this.state === 'driven') this.bail();
    this.state = 'dead';
    this.t = 0;
    this.local(0, 1.4, 1.8);
    g.particles.blast(v1.x, v1.y, v1.z);
    g.audio.sfx('blast', this.pos, 1);
    g.shake(0.9);
    g.ui.comic(v1, 'ドッカーン!!', 'bonk');
    g.events.emit('busWrecked', {});
    g.mischief('wreck', this.pos, { points: 400, label: 'TOTALLED!', silent: true });
    for (const n of g.npcs) if (n.active && dist2d(n.pos.x, n.pos.z, this.pos.x, this.pos.z) < 4.5) {
      v2.set(n.pos.x - this.pos.x, 0, n.pos.z - this.pos.z).normalize();
      n.topple(v2.clone(), 1.5, null, { cause: 'bus' });
    }
    const s = this.passenger;
    if (s) this.eject(s, 7);
    g.sufferById('driver', 'wreck', 60, 'Watched the bus explode');
  }
  dead(dt) {
    this.vel.multiplyScalar(Math.exp(-3 * dt));
    this.pos.addScaledVector(this.vel, dt);
    this.setCol();
    this.solid(true);
    if (this.t < -45 && this.g.player && dist2d(this.g.player.pos.x, this.g.player.pos.z, this.pos.x, this.pos.z) > 20) this.recover();
  }
  recover() {
    const g = this.g;
    if (this.passenger) {
      const s = this.passenger;
      this.passenger = null;
      s.active = true;
      s.setMode('routine');
      s.pos.set(this.stopX - 3, 0, 3.4);
      s.prev.copy(s.pos);
    }
    this.solid(false);
    this.state = 'away';
    this.t = 35;
    this.vel.set(0, 0, 0);
    const drv = g.npcById('driver');
    if (drv) {
      drv.setMode('bus');
      drv.active = false;
      drv.root.visible = false;
    }
  }

  eject(n, power = 5) {
    const g = this.g;
    this.passenger = null;
    n.active = true;
    n.root.visible = true;
    n.setMode('routine');
    this.local(1.7, 0.3, -0.4, n.pos);
    n.prev.copy(n.pos);
    const s = this.local(1, 0, 0, v2).sub(this.pos).normalize();
    n.suffer('ejected', 22, 'Thrown from a moving bus');
    n.flop({ vel: new THREE.Vector3(s.x * power + this.vel.x * 0.5, 4.8, s.z * power + this.vel.z * 0.5), spin: { axis: new THREE.Vector3(s.z, 0, -s.x), rate: 7 }, cause: 'bus', min: 1.6 });
    g.events.emit('ejected', { npc: n });
  }

  physics(dt, thr, st, brake) {
    const g = this.g;
    let sn = Math.sin(this.yaw);
    let cs = Math.cos(this.yaw);
    let f = this.vel.x * sn + this.vel.z * cs;
    let lx = this.vel.x * cs - this.vel.z * sn; // sideways slip
    const w = g.world.waterAt(this.pos.x, this.pos.z);
    const wet = w && !w.tiny;
    const top = wet ? 5.5 : 14.5;
    if (brake) f -= Math.sign(f) * Math.min(Math.abs(f), 17 * dt);
    else if (thr > 0) f += (f < 0 ? 16 : 9.5 * (1 - f / top)) * dt;
    else if (thr < 0) f -= (f > 0 ? 16 : 7 * (1 + f / 6)) * dt;
    else f *= Math.exp(-0.55 * dt);
    if (wet) f *= Math.exp(-1.2 * dt);
    const lim = 0.62 - Math.min(0.32, Math.abs(f) * 0.026);
    this.steer = damp(this.steer, st * lim, 7, dt);
    const want = (f * Math.tan(this.steer)) / 3.4;
    this.yawV = damp(this.yawV, want, brake ? 3 : 9, dt);
    this.yaw = wrapAngle(this.yaw + this.yawV * dt);
    lx *= Math.exp(-(brake ? 2.2 : 5.5) * dt);
    lx -= this.yawV * f * dt * 0.38;
    sn = Math.sin(this.yaw);
    cs = Math.cos(this.yaw);
    this.vel.set(sn * f + cs * lx, 0, cs * f - sn * lx);
    this.pos.addScaledVector(this.vel, dt);
    const hv = Math.hypot(this.vel.x, this.vel.z);

    if (Math.abs(lx) > 1.6 || (brake && hv > 4)) {
      this.local(0.9, 0, -1.7);
      g.particles.dust(v1.x, 0, v1.z, 1);
      this.local(-0.9, 0, -1.7);
      g.particles.dust(v1.x, 0, v1.z, 1);
      this.skT = (this.skT || 0) - dt;
      if (this.skT <= 0) {
        this.skT = 0.3;
        g.audio.sfx('tyre', this.pos, 0.6);
      }
    }
    if (wet && hv > 1.5 && Math.random() < dt * 24) {
      this.local(rand(-1, 1), 0, rand(1, 2.6));
      g.particles.splash(v1.x, 0.05, v1.z, 7);
      if (Math.random() < 0.3) g.audio.sfx('splash', this.pos, 0.5);
    }

    // hits
    for (const z of [2.05, 0.7, -0.7, -2.05]) {
      this.local(0, 0, z);
      const x = v1.x;
      const zz = v1.z;
      const smashed = g.smashAt(x, zz, 1.12, hv, this.vel);
      if (smashed) {
        const k = 1 - 0.09 * smashed;
        this.vel.multiplyScalar(Math.max(0.6, k));
        this.damage += 2.2 * smashed;
        this.pitchV += 0.5;
        this.bounce = 0.07;
        this.smashes += smashed;
      }
      const e = { x, y: 0, z: zz };
      const hit = g.world.resolve(e, 1.02, 0.32, this.col);
      if (hit) {
        const px = e.x - x;
        const pz = e.z - zz;
        this.pos.x += px;
        this.pos.z += pz;
        const vn = this.vel.x * hit.nx + this.vel.z * hit.nz;
        if (vn < 0) {
          const imp = -vn;
          this.vel.x -= vn * hit.nx * 1.35;
          this.vel.z -= vn * hit.nz * 1.35;
          const arm = (x - this.pos.x) * hit.nz - (zz - this.pos.z) * hit.nx;
          this.yawV += clamp(-arm * imp * 0.1, -2, 2);
          if (imp > 3) this.crash(imp, x - hit.nx, zz - hit.nz);
        }
      }
    }
    // people and things in the road
    for (const n of g.npcs) {
      if (!n.active || n.mode === 'bus') continue;
      const [ax, az] = this.toLocal(n.pos.x, n.pos.z);
      const inside = Math.abs(ax) < HW + 0.3 && Math.abs(az) < HL + 0.3;
      if (inside) {
        if (hv > 2 && !(n.isDown && n.modeT < 0.9)) n.busHit(this.vel);
        else if (hv <= 2) {
          n.pos.x += cs * Math.sign(ax || 1) * dt * 3;
          n.pos.z -= sn * Math.sign(ax || 1) * dt * 3;
        }
        continue;
      }
      const dirF = Math.sign(f) * az;
      if (hv > 4 && dirF > 0 && dirF - HL < hv * 0.62 && Math.abs(ax) < 1.7 && !n.dodged) {
        n.dodged = true;
        setTimeout(() => (n.dodged = false), 2600);
        if (Math.random() < 0.72) n.diveAway(this.pos, this.vel);
      }
    }
    for (const it of g.items.items) {
      if ((it.state !== 'rest' && it.state !== 'air') || it.pos.y > 1.6 || hv < 2) continue;
      if (this.gap(it.pos.x, it.pos.z) > 0.05) continue;
      if (it.def.splat) g.items.splat(it);
      else if (g.time - (it.busT || -9) > 0.5) {
        it.busT = g.time;
        it.state = 'air';
        it.sleeping = false;
        it.vel.set(this.vel.x * rand(0.9, 1.3) + rand(-2, 2), rand(3, 6), this.vel.z * rand(0.9, 1.3) + rand(-2, 2));
        it.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
      }
    }
    for (const f2 of g.fixtures) if (f2.onBus && this.gap(f2.pos.x, f2.pos.z) < 0.3 && hv > 2) f2.onBus(this);
    this.setCol();
  }

  crash(imp, x, z) {
    const g = this.g;
    if (g.time - (this.crashT || -9) < 0.25) return;
    this.crashT = g.time;
    const k = clamp(imp / 12, 0.2, 1);
    this.damage += imp * 2.1;
    this.pitchV += imp * 0.12;
    this.bounce = 0.1 * k;
    g.audio.sfx('crash', { x, y: 0, z }, 0.5 + k * 0.5);
    g.shake(0.35 + k * 0.7);
    g.hitStop(0.03 + k * 0.05);
    g.particles.chunks(x, 1, z, Math.round(4 + k * 9), [TEAL, CREAM, '#c9ced0'], 4 + k * 3, 0.1);
    g.noise(x, z, 16, 'crash', this);
    if (imp > 6) g.ui.comic(v2.set(x, 2.4, z), pick(['ガシャーン!', 'ドガッ!']), 'bonk');
    g.mischief('crash', { x, y: 0, z }, { points: 60, label: 'CRUNCH!', silent: true });
    g.events.emit('busCrash', { imp });
    if (imp > 8.5 && this.passenger) this.eject(this.passenger, 6);
  }

  // ---------------------------------------------------------------- the salaryman's commute
  board() {
    const s = this.g.npcById('salary');
    if (!s || !s.active || this.passenger || this.noBoard || this.t < 5.4 || s.ruined) return;
    if (s.mode === 'routine' && dist2d(s.pos.x, s.pos.z, this.stopX - 2.4, 3.4) < 9) s.setMode('boardBus', { bus: this, x: this.stopX - 2.4, z: 3.05 });
  }
  takeAboard(s) {
    if (this.state !== 'stopped' || this.passenger) return false;
    if (s.held) s.putBack(s.held.type);
    if (s.held) s.dropHeld(false);
    s.active = false;
    s.setMode('bus');
    this.passenger = s;
    this.g.events.emit('salaryBoard', {});
    return true;
  }
  depart() {
    const g = this.g;
    const s = g.npcById('salary');
    if (this.noBoard) {
      this.noBoard = false;
      return;
    }
    if (s && !this.passenger && s.active && !s.ruined) {
      s.suffer('bus-missed', 26, 'Missed the bus. And the meeting. And the promotion.');
      g.events.emit('missedBus', {});
      g.mischief('missBus', s.pos, { points: 300, label: 'Missed the bus!', silent: true });
      if (!s.busyMode) s.perform([{ act: 'panicRun', dur: 3, go: () => [this.pos.x + 3, 3.2], speed: 5.4, say: 'MATTE!!! (WAIT!!!)' }, { act: 'despair', dur: 2.6, say: 'My promotion...', mood: 'cry' }]);
    }
  }
  dropOff() {
    const s = this.passenger;
    if (!s) return;
    this.passenger = null;
    s.active = true;
    s.pos.set(this.stopX - 2.4, 0, 3.3);
    s.prev.copy(s.pos);
    s.setMode('routine');
    s.stepI = 0;
    s.say(pick(['Forgot my briefcase again...', 'Wrong bus. Again.', 'Meeting cancelled!']), 2.4);
    this.noBoard = true;
  }
  dispose() {
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}

export { dampAngle, revolve, slab };
