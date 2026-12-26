import * as THREE from 'three';
import { CHARACTERS } from '../game/characters.js';
import { AnimalRig } from '../rig/animal.js';
import { buildHatMesh } from '../rig/wardrobe.js';
import { fuse } from '../render/geom.js';
import { GRAV as ITEM_G } from '../world/items.js';
import { clamp, damp, dampAngle, wrapAngle, yawTo, dist2d, rand, pick } from '../core/math.js';

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const PIVOT = 0.24;
const smooth = (t) => t * t * (3 - 2 * t);

// X-ray silhouette: a soft outline shows through whatever is hiding the animal.
let SIL = null;
function addXray(root) {
  if (!SIL) {
    SIL = new THREE.MeshBasicMaterial({
      color: '#fff6e2', transparent: true, opacity: 0.42, depthFunc: THREE.GreaterDepth, depthWrite: false,
      stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.ReplaceStencilOp,
    });
  }
  const meshes = [];
  root.traverse((o) => o.isMesh && meshes.push(o));
  const seen = new Map();
  for (const o of meshes) {
    if (!seen.has(o.material)) {
      const m = o.material;
      m.stencilWrite = true;
      m.stencilRef = 1;
      m.stencilFunc = THREE.AlwaysStencilFunc;
      m.stencilZPass = THREE.ReplaceStencilOp;
      seen.set(m, true);
    }
    const s = new THREE.Mesh(o.geometry, SIL);
    s.renderOrder = 999;
    s.frustumCulled = false;
    s.raycast = () => {};
    o.add(s);
  }
}

export class Player {
  constructor(g, charId, hat, spawn) {
    this.g = g;
    this.id = charId;
    this.c = CHARACTERS[charId];
    this.rig = new AnimalRig(charId);
    this.scale = this.c.scale;
    this.pivot = new THREE.Group();
    this.pivot.rotation.order = 'YXZ';
    this.pivot.add(this.rig.root);
    this.rig.root.scale.setScalar(this.scale);
    this.rig.root.position.y = -PIVOT;
    if (hat && hat !== 'none') this.rig.hat.add(fuse(buildHatMesh(hat === 'strawHat' ? 'kasa' : hat === 'towel' ? 'towelHat' : hat), { material: this.rig.mat }));
    addXray(this.rig.root);
    g.scene.add(this.pivot);
    this.pos = new THREE.Vector3(spawn[0], 0, spawn[1]);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;
    this.state = 'move';
    this.held = null;
    this.wearing = null;
    this.grounded = true;
    this.radius = this.c.radius;
    this.height = this.id === 'monkey' ? 0.95 : 0.8;
    this.bladder = 70;
    this.belly = 2;
    this.peeing = false;
    this.peeT = 0;
    this.action = null;
    this.reach = null;
    this.reachW = 0;
    this.aiming = false;
    this.wind = 0;
    this.throwK = 0;
    this.releaseQ = false;
    this.aim = { x: 0, y: 0, z: 0, npc: null, ok: true };
    this.barkCD = 0;
    this.barkT = 0;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.skid = 0;
    this.spinA = 0;
    this.stepT = 0;
    this.stunT = 0;
    this.airT = 0;
    this.hidden = false;
    this.bush = null;
    this.sneaking = false;
    this.running = false;
    this.inWater = null;
    this.visibility = 1;
    this.focusInfo = null;
    this.social = null;
    this.climbA = 0;
    this.stillT = 0;
    this.wet = 0;
    this.safe = this.pos.clone();
    this.sync(0.016);
  }

  get unreachable() {
    return ['drain', 'perch', 'ride', 'drive'].includes(this.state) || (this.state === 'climb' && this.pos.y > 0.9) || this.pos.y > 1.3;
  }
  get hsp() {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get free() {
    return this.state === 'move' || this.state === 'perch';
  }

  dispose() {
    this.g.scene.remove(this.pivot);
  }

  moveInput() {
    const inp = this.g.input;
    if (!this.g.controlsEnabled) return { x: 0, z: 0, mag: 0 };
    const ix = (inp.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (inp.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const iz = (inp.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (inp.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    const f = this.g.rig.forward();
    const r = this.g.rig.right();
    const x = r.x * ix + f.x * iz;
    const z = r.z * ix + f.z * iz;
    const m = Math.hypot(x, z);
    return m > 0 ? { x: x / m, z: z / m, mag: 1 } : { x: 0, z: 0, mag: 0 };
  }

  // ================================================================== update
  update(dt) {
    const g = this.g;
    const ctl = g.controlsEnabled;
    const inp = g.input;
    this.barkCD -= dt;
    this.barkT = Math.max(0, this.barkT - dt / 0.38);
    this.throwK = Math.max(0, this.throwK - dt * 3.6);
    this.skid = Math.max(0, this.skid - dt);
    this.wet = Math.max(0, this.wet - dt * 0.12);
    if (this.state !== 'caught') {
      this.bladder = Math.min(100, this.bladder + dt * (this.peeing ? 0 : 2.6));
      this.belly = Math.min(3, this.belly + dt / 26);
    }
    const mv = this.moveInput();
    this.jumpBuf = ctl && inp.wasPressed('Space') ? 0.13 : this.jumpBuf - dt;

    switch (this.state) {
      case 'move':
        this.updateMove(dt, mv);
        break;
      case 'climb':
        this.updateClimb(dt, mv);
        break;
      case 'perch':
        this.updatePerch(dt, mv);
        break;
      case 'leap':
        this.updateLeap(dt);
        break;
      case 'ride':
        this.updateRide(dt, mv);
        break;
      case 'tug':
        this.updateTug(dt, mv);
        break;
      case 'carried':
        this.updateCarried(dt);
        break;
      case 'stunned':
        this.stunT -= dt;
        this.vel.x *= Math.exp(-2.2 * dt);
        this.vel.z *= Math.exp(-2.2 * dt);
        this.spinA += dt * 13 * clamp(this.stunT * 2.2, 0, 1);
        this.integrate(dt);
        if (this.stunT <= 0 && this.grounded) {
          this.state = 'move';
          this.spinA = 0;
          this.rig.jolt(0.6);
        }
        break;
      case 'bathe':
        this.updateBathe(dt, mv);
        break;
      default:
        if (this.state !== 'drive') this.vel.set(0, 0, 0);
    }

    if (this.action) this.updateAction(dt);
    if (this.reach) this.updateReach(dt);
    else this.reachW = Math.max(0, this.reachW - dt * 9);
    if (this.held && this.held.heavy) this.updateDrag(dt);

    if (ctl && !['drain', 'caught', 'drive', 'carried', 'tug', 'leap', 'stunned'].includes(this.state)) this.handleActions(dt, mv);
    else {
      this.aiming = false;
      this.wind = Math.max(0, this.wind - dt * 6);
      this.peeing = false;
      if (this.state !== 'ride') this.focusInfo = null;
      this.rInfo = null;
    }

    // hiding
    const hsp = this.hsp;
    this.bush = this.state === 'move' && this.pos.y < 0.6 ? g.world.hideAt(this.pos.x, this.pos.z) : null;
    if (this.bush && hsp > 0.5) this.bush.rustle = Math.max(this.bush.rustle, Math.min(1, hsp / 4));
    this.hidden = (this.bush && hsp < this.c.walk * 1.1 && !(this.held && this.held.heavy)) || this.state === 'drain';
    let vis = this.c.visibility;
    if (this.sneaking) vis *= 0.55;
    if (this.running && hsp > this.c.walk) vis *= 1.25;
    if (this.state === 'perch') vis *= 0.55;
    if (this.held) vis *= this.held.heavy ? 1.3 : 1.08;
    if (this.peeing) vis *= 1.25;
    this.visibility = this.hidden ? 0 : vis;
    this.sync(dt);
  }

  // ------------------------------------------------------------------ on foot
  updateMove(dt, mv) {
    const g = this.g;
    const inp = g.input;
    const c = this.c;
    const ctl = g.controlsEnabled;
    this.sneaking = ctl && inp.isDown('KeyC', 'ControlLeft', 'ControlRight') && !this.action;
    this.running = ctl && inp.isDown('ShiftLeft', 'ShiftRight') && !this.sneaking;
    let speed = this.sneaking ? c.sneak : this.running ? c.run : c.walk;
    if (this.held) speed *= this.held.heavy ? c.heavyMult : this.held.weight === 'medium' ? c.medMult : 1;
    this.inWater = this.pos.y < 0.2 ? g.world.waterAt(this.pos.x, this.pos.z) : null;
    if (this.inWater && !this.inWater.tiny) {
      speed *= this.inWater.type === 'onsen' ? 0.7 : 0.62;
      this.wet = 1;
    }
    if (this.action && this.action.lockMove) speed = 0;
    if (this.aiming) speed *= 0.5;
    if (this.peeing) speed *= 0.32;
    if (this.reach) speed *= 0.55;

    const hsp = this.hsp;
    // momentum: strong grip at low speed, a proper skid when you slam into reverse at a run
    if (this.grounded && mv.mag > 0 && hsp > 5 && (this.vel.x * mv.x + this.vel.z * mv.z) / hsp < -0.35 && this.skid <= 0) {
      this.skid = 0.24;
      g.audio.sfx('skid', this.pos, 0.6);
    }
    const tx = mv.x * speed;
    const tz = mv.z * speed;
    const accel = (this.skid > 0 ? 34 : this.grounded ? (mv.mag > 0 ? 30 : 26) : 13) * (this.running ? 1 : 0.9);
    const dx = tx - this.vel.x;
    const dz = tz - this.vel.z;
    const d = Math.hypot(dx, dz);
    if (d > 0) {
      const step = Math.min(d, accel * dt);
      this.vel.x += (dx / d) * step;
      this.vel.z += (dz / d) * step;
    }
    if (this.skid > 0 && this.grounded && Math.random() < dt * 40) g.particles.dust(this.pos.x, this.pos.y, this.pos.z, 1);

    // facing
    if (this.aiming || this.peeing) this.yaw = dampAngle(this.yaw, yawTo(this.pos.x, this.pos.z, this.aim.x, this.aim.z), 15, dt);
    else if (this.held && this.held.heavy) {
      // haul it backwards, like a goose with a rake
      this.yaw = dampAngle(this.yaw, yawTo(this.pos.x, this.pos.z, this.held.pos.x, this.held.pos.z), 9, dt);
    } else if (this.reach) this.yaw = dampAngle(this.yaw, yawTo(this.pos.x, this.pos.z, this.reach.x, this.reach.z), 18, dt);
    else if (mv.mag > 0 && !(this.action && this.action.lockMove)) {
      const want = this.skid > 0 ? Math.atan2(mv.x, mv.z) : hsp > 1.2 ? Math.atan2(this.vel.x + mv.x * 2, this.vel.z + mv.z * 2) : Math.atan2(mv.x, mv.z);
      this.yaw = dampAngle(this.yaw, want, this.skid > 0 ? 18 : 12.5, dt);
    }

    // jump, climb or pounce
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    if (ctl && this.jumpBuf > 0 && !this.action && !this.peeing) {
      const s = this.social;
      const cl = this.canClimbAhead();
      if (s && s.ride && !(this.held && !this.held.light)) {
        this.jumpBuf = 0;
        this.pounce(s.n);
        return;
      }
      if (cl) {
        this.jumpBuf = 0;
        this.startClimb(cl);
        return;
      }
      if (this.coyote > 0) {
        this.jumpBuf = 0;
        this.jump();
      }
    }
    if (ctl && inp.isDown('Space') && !this.grounded && !this.action && mv.mag > 0 && this.vel.y < 1.5) {
      const cl = this.canClimbAhead();
      if (cl) {
        this.startClimb(cl);
        return;
      }
    }
    if (!this.grounded && this.vel.y > 2.4 && !(ctl && inp.isDown('Space')) && this.jumping) {
      this.vel.y *= Math.exp(-11 * dt); // short hop if you let go
    }

    this.integrate(dt);

    // footfalls
    if (this.grounded && hsp > 0.35) {
      this.stepT += hsp * dt;
      if (this.stepT > (this.running ? 0.95 : 0.5)) {
        this.stepT = 0;
        const vol = this.sneaking ? 0.12 : this.running ? 0.75 : 0.4;
        g.audio.sfx(this.inWater ? 'wade' : this.bush ? 'rustle' : 'step', this.pos, vol);
        if (!this.sneaking) g.noise(this.pos.x, this.pos.z, (this.running ? 5 : 2.2) * c.noise * (this.bush ? 1.3 : 1), 'steps', this);
        if (this.inWater && !this.inWater.tiny) g.particles.splash(this.pos.x, 0.05, this.pos.z, 4);
        else if (this.running) g.particles.dust(this.pos.x, this.pos.y, this.pos.z, 1);
        g.music.step(this.sneaking);
      }
    }
    if (this.grounded && hsp > 0.5 && !this.reach) g.items.push(this.pos.x, this.pos.z, this.radius * 0.8, this.vel.x, this.vel.z, this.running ? 0.9 : 0.4);

    if (c.bathe && this.inWater && this.inWater.type === 'onsen' && hsp < 0.2 && !this.held && !this.action && !this.peeing) {
      this.stillT += dt;
      if (this.stillT > 0.9) {
        this.state = 'bathe';
        this.batheT = 0;
        g.audio.sfx('splash', this.pos, 0.4);
      }
    } else this.stillT = 0;
  }

  integrate(dt) {
    const g = this.g;
    const was = this.grounded;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.vel.y -= (this.vel.y > 0 ? 20 : 28) * dt;
    this.pos.y += this.vel.y * dt;
    const hit = g.world.resolve(this.pos, this.radius, was ? 0.5 : 0.28, null, { squeeze: this.c.squeeze });
    if (hit && hit.c && this.state === 'move') {
      const vn = this.vel.x * hit.nx + this.vel.z * hit.nz;
      if (vn < 0) {
        this.vel.x -= vn * hit.nx;
        this.vel.z -= vn * hit.nz;
      }
    }
    for (const n of g.npcs) {
      if (!n.active || n.ghost || n.isDown) continue;
      const dx = this.pos.x - n.pos.x;
      const dz = this.pos.z - n.pos.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const rr = this.radius + n.radius - 0.06;
      if (d < rr && this.pos.y < n.pos.y + n.height * 0.8) {
        this.pos.x = n.pos.x + (dx / d) * rr;
        this.pos.z = n.pos.z + (dz / d) * rr;
        n.bumped(this);
      }
    }
    const gy = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y, 0.5);
    if (this.pos.y <= gy + 0.001) {
      if (!was && this.vel.y < -4) {
        this.rig.jolt(clamp(-this.vel.y / 9, 0.3, 1.3));
        if (this.vel.y < -7) {
          g.particles.dust(this.pos.x, gy, this.pos.z, 6);
          g.audio.sfx('land', this.pos, 0.6);
        }
      }
      this.pos.y = gy;
      this.vel.y = 0;
      this.grounded = true;
      this.jumping = false;
      this.airT = 0;
    } else if (was && this.pos.y - gy < 0.5 && this.vel.y <= 0) {
      this.pos.y = gy;
      this.vel.y = 0;
    } else {
      this.grounded = false;
      this.airT += dt;
    }
  }

  jump() {
    if (this.held && this.held.heavy) return;
    this.vel.y = this.c.jump * (this.held && this.held.weight === 'medium' ? 0.85 : 1);
    this.grounded = false;
    this.jumping = true;
    this.coyote = 0;
    this.rig.sSq.kick(0, 3.2);
    this.g.audio.sfx('jump', this.pos, 0.4);
  }

  // ------------------------------------------------------------------ climbing & perching
  canClimbAhead() {
    if (this.held && !this.held.light) return null;
    const cl = this.g.world.findClimbable(this.pos.x, this.pos.z, this.pos.y, this.yaw, this.radius + 0.6, this.c.climbKinds);
    if (!cl || cl.top - this.pos.y < 0.5) return null;
    return cl;
  }

  startClimb(cl) {
    this.state = 'climb';
    this.climbC = cl.c;
    this.vel.set(0, 0, 0);
    this.grounded = false;
    this.yaw = yawTo(this.pos.x, this.pos.z, cl.px, cl.pz);
    const d = Math.hypot(this.pos.x - cl.px, this.pos.z - cl.pz) || 1;
    this.climbN = { x: (this.pos.x - cl.px) / d, z: (this.pos.z - cl.pz) / d };
    this.pos.x = cl.px + this.climbN.x * (this.radius - 0.08);
    this.pos.z = cl.pz + this.climbN.z * (this.radius - 0.08);
    this.pos.y += 0.12;
    this.g.audio.sfx('climb', this.pos, 0.6);
  }

  updateClimb(dt, mv) {
    const g = this.g;
    const inp = g.input;
    const c = this.climbC;
    const ctl = g.controlsEnabled;
    const into = -(mv.x * this.climbN.x + mv.z * this.climbN.z);
    const dir = ctl && (into < -0.5 || (inp.isDown('KeyS', 'ArrowDown') && into <= 0.2)) ? -1 : 1;
    // climbs in heaves rather than sliding up like a lift
    this.climbA += dt * this.c.climbSpeed * 2.9;
    const heave = 0.45 + 1.1 * Math.max(0, Math.sin(this.climbA * 2)) ** 1.5;
    this.pos.y += dir * this.c.climbSpeed * heave * (this.held ? 0.85 : 1) * dt;
    if (c.kind === 'box' && mv.mag > 0) {
      const side = mv.x * -this.climbN.z + mv.z * this.climbN.x;
      if (Math.abs(side) > 0.5) {
        this.pos.x += -this.climbN.z * side * this.c.climbSpeed * 0.6 * dt;
        this.pos.z += this.climbN.x * side * this.c.climbSpeed * 0.6 * dt;
        const px = clamp(this.pos.x, c.minX, c.maxX);
        const pz = clamp(this.pos.z, c.minZ, c.maxZ);
        if (dist2d(this.pos.x, this.pos.z, px, pz) > this.radius + 0.3) {
          this.state = 'move';
          return;
        }
      }
    }
    this.climbStepT = (this.climbStepT || 0) + dt;
    if (this.climbStepT > 0.27) {
      this.climbStepT = 0;
      g.audio.sfx('climb', this.pos, 0.3);
      g.noise(this.pos.x, this.pos.z, 2 * this.c.noise, 'climb', this);
    }
    const top = c.perch ? c.perch.y : g.world.topAt(c, this.pos.x - this.climbN.x * 0.35, this.pos.z - this.climbN.z * 0.35);
    if (this.pos.y >= top - 0.05) {
      if (c.perch) {
        this.state = 'perch';
        this.perch = c;
        this.perchT = 0;
        this.pos.set(c.perch.x, c.perch.y, c.perch.z);
        this.rig.jolt(0.6);
        g.audio.sfx('rustle', this.pos, 0.8);
        g.events.emit('perch', { c, player: this });
        for (const f of g.fixtures) if (f.onPerch) f.onPerch(this, c);
        g.shakeTree(c);
      } else if (c.walk) {
        this.pos.x -= this.climbN.x * (this.radius + 0.3);
        this.pos.z -= this.climbN.z * (this.radius + 0.3);
        this.pos.y = g.world.groundAt(this.pos.x, this.pos.z, top + 0.1, 0.6);
        this.state = 'move';
        this.grounded = true;
        this.vel.set(-this.climbN.x * 2, 0, -this.climbN.z * 2);
        this.rig.jolt(0.5);
      } else this.pos.y = top - 0.05;
      return;
    }
    if (this.pos.y <= 0) {
      this.pos.y = g.world.groundAt(this.pos.x, this.pos.z, 0.2);
      this.state = 'move';
      this.grounded = true;
      return;
    }
    if (ctl && inp.wasPressed('Space') && this.pos.y > 0.35) {
      this.jumpBuf = 0;
      this.state = 'move';
      this.vel.set(this.climbN.x * 5, 6, this.climbN.z * 5);
      this.yaw = Math.atan2(this.climbN.x, this.climbN.z);
      this.grounded = false;
      g.audio.sfx('jump', this.pos, 0.5);
    }
  }

  updatePerch(dt, mv) {
    const g = this.g;
    const inp = g.input;
    this.vel.set(0, 0, 0);
    this.perchT += dt;
    if (this.aiming || this.peeing) this.yaw = dampAngle(this.yaw, yawTo(this.pos.x, this.pos.z, this.aim.x, this.aim.z), 12, dt);
    else if (mv.mag > 0) this.yaw = dampAngle(this.yaw, Math.atan2(mv.x, mv.z), 8, dt);
    if (!g.controlsEnabled || this.perchT < 0.3) return;
    if (inp.wasPressed('Space')) {
      this.jumpBuf = 0;
      // death from above: drop onto whoever is right underneath
      const under = g.npcs.find((n) => n.canBeRidden() && dist2d(n.pos.x, n.pos.z, this.pos.x + Math.sin(this.yaw) * 1.2, this.pos.z + Math.cos(this.yaw) * 1.2) < 2.1);
      if (under && !(this.held && !this.held.light)) {
        this.pounce(under);
        return;
      }
      const dir = mv.mag > 0 ? Math.atan2(mv.x, mv.z) : this.yaw;
      this.state = 'move';
      this.pos.x += Math.sin(dir) * 0.7;
      this.pos.z += Math.cos(dir) * 0.7;
      this.vel.set(Math.sin(dir) * 6.2, 5.2, Math.cos(dir) * 6.2);
      this.yaw = dir;
      this.grounded = false;
      g.audio.sfx('jump', this.pos, 0.5);
    }
  }

  updateBathe(dt, mv) {
    const g = this.g;
    this.batheT += dt;
    this.wet = 1;
    this.vel.set(0, 0, 0);
    g.heat = Math.max(0, g.heat - dt * 0.25);
    if (this.batheT > 2 && !this.bathed) {
      this.bathed = true;
      g.events.emit('bathe', { player: this });
    }
    if (mv.mag > 0 || g.input.wasPressed('Space')) {
      this.state = 'move';
      this.bathed = false;
      g.audio.sfx('splash', this.pos, 0.3);
    }
  }

  // ================================================================== people as playground equipment
  // Arc through the air to a target; onHit fires on arrival.
  leapTo(getTarget, dur, height, onHit) {
    this.state = 'leap';
    this.action = null;
    this.reach = null;
    this.leap = { t: 0, dur, height, from: this.pos.clone(), getTarget, onHit };
    this.grounded = false;
    this.rig.sSq.kick(0, 4);
    this.g.audio.sfx('jump', this.pos, 0.7);
  }

  updateLeap(dt) {
    const l = this.leap;
    l.t += dt;
    const k = clamp(l.t / l.dur, 0, 1);
    const to = l.getTarget();
    const px = this.pos.x;
    const py = this.pos.y;
    const pz = this.pos.z;
    this.pos.lerpVectors(l.from, to, k);
    this.pos.y += Math.sin(k * Math.PI) * l.height;
    this.vel.set((this.pos.x - px) / dt, (this.pos.y - py) / dt, (this.pos.z - pz) / dt);
    this.yaw = dampAngle(this.yaw, yawTo(l.from.x, l.from.z, to.x, to.z), 14, dt);
    if (k >= 1) {
      this.leap = null;
      this.state = 'move';
      l.onHit();
    }
  }

  pounce(n) {
    const g = this.g;
    this.leapTo(() => n.headTop(v1), 0.32, 0.55, () => {
      if (!n.canBeRidden()) {
        this.vel.set(0, 3, 0);
        return;
      }
      if (this.held && !this.held.light) this.putDown(true);
      this.state = 'ride';
      this.mount = n;
      this.rideT = 0;
      this.rig.jolt(1.2);
      g.audio.sfx('boing', this.pos, 0.8);
      n.startRidden(this);
      g.events.emit('ride', { npc: n });
    });
  }

  updateRide(dt, mv) {
    const g = this.g;
    const n = this.mount;
    if (!n || n.mode !== 'ridden') {
      this.state = 'move';
      this.vel.set(rand(-2, 2), 4.5, rand(-2, 2));
      this.grounded = false;
      this.mount = null;
      return;
    }
    this.rideT += dt;
    n.headTop(this.pos);
    this.yaw = n.yaw + Math.sin(g.time * 5) * 0.2;
    this.vel.copy(n.vel);
    n.steer(mv);
    if (g.controlsEnabled && g.input.wasPressed('Space')) {
      this.jumpBuf = 0;
      this.dismount(mv);
    }
  }

  dismount(mv) {
    const n = this.mount;
    this.mount = null;
    this.state = 'move';
    const dir = mv && mv.mag > 0 ? Math.atan2(mv.x, mv.z) : n.yaw + Math.PI;
    this.vel.set(Math.sin(dir) * 4.5, 6, Math.cos(dir) * 4.5);
    this.yaw = dir;
    this.grounded = false;
    n.endRidden(false);
    this.g.audio.sfx('jump', this.pos, 0.6);
  }

  snatchHat(n) {
    const g = this.g;
    const it = n.hat;
    if (!it) return;
    if (this.held) this.putDown(true);
    this.leapTo(() => {
      n.headTop(v1);
      v1.y -= 0.35;
      return v1;
    }, 0.26, 0.35, () => {
      if (n.hat === it) {
        n.hat = null;
        it.worn = null;
        this.take(it);
        g.audio.sfx('snatch', this.pos, 1);
        n.onHatStolen(it, this);
      }
      const away = yawTo(n.pos.x, n.pos.z, this.leapFrom.x, this.leapFrom.z);
      this.vel.set(Math.sin(away) * 4.6, 3.6, Math.cos(away) * 4.6);
      this.yaw = away;
      this.grounded = false;
      this.rig.jolt(-0.6);
    });
    this.leapFrom = this.pos.clone();
  }

  yankTrousers(n) {
    const g = this.g;
    this.yaw = yawTo(this.pos.x, this.pos.z, n.pos.x, n.pos.z);
    this.reachFor(v2.set(n.pos.x, n.pos.y + 0.7, n.pos.z), 0.14, () => {
      if (!n.canPants()) return;
      n.pantsed(this);
      this.rig.jolt(0.9);
      const a = this.yaw + Math.PI;
      this.vel.set(Math.sin(a) * 3.4, 2.6, Math.cos(a) * 3.4);
      this.grounded = false;
      g.audio.sfx('zip', this.pos, 1);
    });
  }

  // ------------------------------------------------------------------ tug of war
  startTug(n, it) {
    this.state = 'tug';
    this.action = null;
    this.reach = null;
    this.peeing = false;
    this.aiming = false;
    this.tug = { n, it, v: 0, t: 0, pulse: 0 };
    this.vel.set(0, 0, 0);
    this.g.audio.sfx('creak', this.pos, 0.8);
  }

  updateTug(dt, mv) {
    const g = this.g;
    const T = this.tug;
    const inp = g.input;
    const n = T.n;
    if (!n || n.mode !== 'tug' || T.it.state !== 'held') {
      this.endTug();
      return;
    }
    T.t += dt;
    const ax = this.pos.x - n.pos.x;
    const az = this.pos.z - n.pos.z;
    const d = Math.hypot(ax, az) || 1;
    const nx = ax / d;
    const nz = az / d;
    const away = mv.mag ? mv.x * nx + mv.z * nz : 0;
    const p = n.def.strength || 0.5;
    const jerk = Math.max(0, Math.sin(T.t * 5.2)) ** 6;
    T.v += dt * (Math.max(0, away) * 0.62 * this.c.pull - p * (0.55 + jerk * 1.6) * Math.min(1, T.t * 2));
    if (g.controlsEnabled && (inp.wasPressed('Space', 'KeyE', 'KeyR') || inp.mousePressed(0))) {
      T.v += 0.135 * this.c.pull;
      T.pulse = 1;
      this.rig.jolt(0.5);
      g.audio.sfx('creak', this.pos, 0.6);
    }
    T.pulse = Math.max(0, T.pulse - dt * 6);
    this.jumpBuf = 0;
    // the pair shuffles toward whoever is winning
    const drift = clamp(T.v, -1, 1) * 1.3 + T.pulse * 1.4;
    n.pos.x += nx * drift * dt;
    n.pos.z += nz * drift * dt;
    n.collide();
    const gap = 1.32;
    this.pos.x = n.pos.x + nx * gap;
    this.pos.z = n.pos.z + nz * gap;
    g.world.resolve(this.pos, this.radius, 0.5, null, { squeeze: this.c.squeeze });
    this.pos.y = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.1, 0.5);
    this.vel.set(nx * drift, 0, nz * drift);
    this.yaw = yawTo(this.pos.x, this.pos.z, n.pos.x, n.pos.z);
    n.yaw = this.yaw + Math.PI;
    g.tugAnchor.position.set((this.pos.x + n.pos.x) / 2 + nx * 0.06, Math.max(this.pos.y, n.pos.y) + 0.72 + T.pulse * 0.03, (this.pos.z + n.pos.z) / 2 + nz * 0.06);
    g.tugAnchor.rotation.set(0, this.yaw + Math.PI / 2, Math.sin(T.t * 23) * 0.06);
    if (T.it.def.tear && T.t > 2.6) {
      // rrrrip — everybody loses, spectacularly
      const it = T.it;
      this.endTug();
      this.held = null;
      this.tearItem(it);
      n.tugResult('rip', this);
      this.stun(0.8, nx * 6, nz * 6);
      g.events.emit('tugRip', { npc: n });
      return;
    }
    if (T.v >= 1) {
      this.endTug();
      this.take(T.it);
      n.tugResult('lost', this);
      this.vel.set(nx * 7, 3, nz * 7);
      this.grounded = false;
      g.events.emit('tugWon', { npc: n, item: T.it });
      g.mischief('tug', this.pos, { points: 160, label: 'Yoink!', npc: n, silent: true });
      n.suffer('tug', 16, `Lost a tug-of-war over a ${T.it.name.toLowerCase()}`);
    } else if (T.v <= -1) {
      const it = T.it;
      this.endTug();
      this.held = null;
      n.hold(it);
      n.tugResult('won', this);
      this.stun(0.95, nx * 8, nz * 8);
      g.score.breakCombo();
    }
  }

  endTug() {
    this.tug = null;
    if (this.state === 'tug') this.state = 'move';
  }

  // ------------------------------------------------------------------ nabbed by the law
  startCarried(n) {
    this.state = 'carried';
    this.carrier = n;
    this.wriggle = 0;
    this.carryT = 0;
    this.action = null;
    this.reach = null;
    this.peeing = false;
    if (this.held) this.dropLoose(2);
  }

  updateCarried(dt) {
    const g = this.g;
    const n = this.carrier;
    if (!n || n.mode !== 'nabbed') {
      this.state = 'move';
      return;
    }
    this.carryT += dt;
    n.rig.carryG.updateWorldMatrix(true, false);
    this.pos.setFromMatrixPosition(n.rig.carryG.matrixWorld);
    this.pos.y -= 0.42;
    this.yaw = n.yaw + Math.sin(g.time * 14) * 0.25 * (1 + this.wriggle);
    this.vel.set(0, 0, 0);
    if (g.controlsEnabled && (g.input.wasPressed('Space', 'KeyE', 'KeyQ', 'KeyA', 'KeyD') || g.input.mousePressed(0))) {
      this.wriggle += 0.115 * this.c.wriggle;
      this.rig.jolt(0.7);
      g.audio.sfx('wriggle', this.pos, 0.7);
    }
    this.jumpBuf = 0;
    this.wriggle = Math.max(0, this.wriggle - dt * 0.2);
    if (this.wriggle >= 1) {
      this.state = 'move';
      this.vel.set(-Math.sin(n.yaw) * 5, 5.5, -Math.cos(n.yaw) * 5);
      this.yaw = n.yaw + Math.PI;
      this.grounded = false;
      this.carrier = null;
      n.lostPrisoner(this);
      g.events.emit('wriggleFree', { npc: n });
    }
  }

  // ================================================================== hands
  handleActions(dt, mv) {
    const g = this.g;
    const inp = g.input;
    const idle = !this.action && !this.reach;
    this.computeFocus();
    this.updateAim();

    // ---- throwing: hold to wind up, let go to let rip
    const canThrow = this.held && this.held.canThrow && (this.free || this.state === 'ride');
    const downNow = inp.mouseDown(0) || inp.mouseDown(2) || inp.isDown('KeyF');
    const pressed = inp.mousePressed(0) || inp.mousePressed(2) || inp.wasPressed('KeyF');
    if (canThrow && idle && pressed && this.heldFor > 0.12) {
      this.aiming = true;
      this.releaseQ = false;
      g.audio.sfx('windup', this.pos, 0.5);
    }
    if (this.aiming) {
      if (!canThrow) this.aiming = false;
      else {
        this.wind = Math.min(1, this.wind + dt * 5.2);
        if (!downNow) this.releaseQ = true;
        if (this.releaseQ && this.wind >= 0.72) this.throwHeld();
        else if (inp.wasPressed('KeyE')) {
          this.aiming = false; // changed your mind
          this.releaseQ = false;
          return;
        }
      }
    } else this.wind = Math.max(0, this.wind - dt * 7);
    if (this.held) this.heldFor = (this.heldFor || 0) + dt;

    // ---- grab / put down / use
    if (idle && !this.aiming && (inp.wasPressed('KeyE') || (inp.mousePressed(0) && !this.held))) this.grabOrUse();

    if (inp.wasPressed('KeyQ') && this.barkCD <= 0) this.bark();
    if (idle && inp.wasPressed('KeyR')) this.actionR();

    // ---- nature
    const canGo = idle && !this.aiming && (this.free || this.state === 'ride');
    if (canGo && inp.isDown('KeyZ') && this.bladder > 1 && (this.grounded || this.state !== 'move')) {
      if (!this.peeing && this.bladder < 8) {
        if (inp.wasPressed('KeyZ')) g.ui.toast('Running on empty. Drink something! (R at any water)', 'info', 2200, 'pee');
      } else {
        this.peeing = true;
        this.peeT += dt;
        this.bladder = Math.max(0, this.bladder - dt * 21);
        this.stream(dt);
      }
    } else {
      if (this.peeing && this.peeT > 0.5) this.rig.jolt(0.4);
      this.peeing = false;
      this.peeT = 0;
    }
    if (this.bladder <= 1) this.peeing = false;
    if (canGo && inp.wasPressed('KeyX') && !this.peeing) {
      if (this.belly >= 1) this.startPoop();
      else g.ui.toast('Nothing left in the tank. Eat a snack!', 'info', 2200, 'poop');
    }
    if (canGo && this.state === 'move' && this.grounded && inp.wasPressed('KeyT')) this.taunt();
  }

  // What is under the cursor? People first, then anything interesting, then the ground.
  updateAim() {
    const g = this.g;
    const a = this.aim;
    a.npc = null;
    a.thing = null;
    const ray = g.mouseRay();
    if (!ray) {
      a.x = this.pos.x + Math.sin(this.yaw) * 6;
      a.z = this.pos.z + Math.cos(this.yaw) * 6;
      a.y = 0;
      a.gx = a.x;
      a.gz = a.z;
      return;
    }
    const gp = g.mouseGround();
    if (gp) {
      a.gx = a.x = gp.x;
      a.gz = a.z = gp.z;
      a.y = 0;
    }
    let best = 0.62;
    const o = ray.origin;
    const d = ray.direction;
    for (const n of g.npcs) {
      if (!n.active || n === this.mount) continue;
      // distance from the cursor ray to the person's upright axis, sampled at three heights
      for (const f of [0.25, 0.6, 0.92]) {
        v1.set(n.pos.x, n.pos.y + n.height * f, n.pos.z).sub(o);
        const t = v1.dot(d);
        const q = Math.sqrt(Math.max(0, v1.lengthSq() - t * t));
        if (q < best) {
          best = q;
          a.npc = n;
        }
      }
      if (gp && !a.npc && dist2d(gp.x, gp.z, n.pos.x, n.pos.z) < 0.9) a.npc = n;
    }
    if (!a.npc) {
      let tb = 0.55;
      const test = (x, y, z, obj) => {
        v1.set(x, y, z).sub(o);
        const t = v1.dot(d);
        const q = Math.sqrt(Math.max(0, v1.lengthSq() - t * t));
        if (q < tb) {
          tb = q;
          a.thing = obj;
          a.x = x;
          a.y = y;
          a.z = z;
        }
      };
      for (const it of g.items.items) if (it.state === 'hanging') test(it.pos.x, it.pos.y + it.h * 0.4, it.pos.z, it);
      for (const f of g.fixtures) {
        if (f.aimAt) test(f.aimAt.x, f.aimAt.y, f.aimAt.z, f);
        else if (f.onPee && f.type !== 'steam') {
          tb = Math.max(tb, a.thing ? 0 : 0.75);
          test(f.pos.x, (f.pos.y || 0) + (f.type === 'vending' ? 0.9 : 0.55), f.pos.z, f);
        }
      }
    } else {
      a.x = a.npc.pos.x;
      a.z = a.npc.pos.z;
      a.y = a.npc.pos.y;
    }
  }

  throwSpeed(it) {
    return this.c.throwV * (it.weight === 'medium' ? 0.74 : 1);
  }

  handWorld(out) {
    this.rig.root.updateWorldMatrix(true, false);
    return out.copy(this.rig.J.hR).applyMatrix4(this.rig.root.matrixWorld);
  }

  // Launch velocity that actually lands on the target (leading it if it's moving).
  solveThrow(it) {
    const from = this.handWorld(new THREE.Vector3());
    const v = this.throwSpeed(it);
    const a = this.aim;
    const G = ITEM_G;
    const to = new THREE.Vector3(a.x, a.y, a.z);
    const n = a.npc;
    const headish = ['bucket', 'octopus', 'blind', 'slap', 'splat', 'stick', 'hive'].includes(it.def.hit);
    const aimH = n ? (n.isDown ? 0.2 : n.height * (it.def.hit === 'bucket' ? 1.02 : headish ? 0.86 : 0.68)) - it.h * 0.5 : 0;
    let vel = new THREE.Vector3();
    let time = 0;
    let ok = true;
    for (let k = 0; k < 3; k++) {
      if (n) to.set(n.pos.x + n.vel.x * time, n.pos.y + aimH, n.pos.z + n.vel.z * time);
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const d = Math.max(0.3, Math.hypot(dx, dz));
      const dy = to.y - from.y;
      const disc = v ** 4 - G * (G * d * d + 2 * dy * v * v);
      ok = disc >= 0;
      const tan = ok ? (v * v - Math.sqrt(disc)) / (G * d) : 1;
      const ang = Math.atan(tan);
      const c = Math.cos(ang);
      vel.set((dx / d) * v * c, v * Math.sin(ang), (dz / d) * v * c);
      time = d / (v * c);
    }
    return { from, vel, time, ok, to };
  }

  // Dots for the aiming guide.
  throwArc() {
    if (!this.held) return null;
    const s = this.solveThrow(this.held);
    const pts = [];
    const p = s.from.clone();
    const v = s.vel.clone();
    const T = s.ok ? s.time : 3;
    const h = 0.03;
    for (let t = 0; t < T; t += h) {
      pts.push(p.clone());
      v.y -= ITEM_G * h;
      p.addScaledVector(v, h);
      if (p.y < 0.02) break;
    }
    pts.push(p.clone());
    return { pts, end: s.ok ? s.to : p, ok: s.ok, npc: this.aim.npc };
  }

  throwHeld() {
    const g = this.g;
    const it = this.held;
    const s = this.solveThrow(it);
    this.held = null;
    this.aiming = false;
    this.releaseQ = false;
    this.wind = 0;
    this.throwK = 1;
    this.yaw = Math.atan2(s.vel.x, s.vel.z);
    g.items.throwItem(it, s.from, s.vel, 'player');
    it.fromHigh = this.pos.y > 1.5 || this.state === 'perch';
    this.rig.jolt(-0.5);
    g.audio.sfx('throw', this.pos, 1);
    g.noise(this.pos.x, this.pos.z, 2.5 * this.c.noise, 'throw', this);
    g.events.emit('throw', { item: it, player: this });
  }

  // ------------------------------------------------------------------ focus
  computeFocus() {
    const g = this.g;
    const c = this.c;
    let best = Infinity;
    let info = null;
    this.social = null;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const score = (x, z, bias = 0) => {
      const dx = x - this.pos.x;
      const dz = z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const dot = d > 0.05 ? (dx * fx + dz * fz) / d : 1;
      return { d, dot, s: d - dot * 0.55 - bias };
    };

    // people you could be terrible to
    if (this.state === 'move') {
      let bn = null;
      let bs = 1.5;
      for (const n of g.npcs) {
        if (!n.active || Math.abs(n.pos.y - this.pos.y) > 0.8) continue;
        const q = score(n.pos.x, n.pos.z);
        if (q.d > 1.5 || q.dot < 0.25) continue;
        if (q.s < bs) {
          bs = q.s;
          bn = n;
        }
      }
      if (bn) this.social = { n: bn, hat: !!bn.hat && !bn.isDown, pants: bn.canPants(), ride: bn.canBeRidden() };
    }

    if (!this.held) {
      for (const it of g.items.items) {
        if (it.state === 'held' || it.state === 'worn' || it.gone) continue;
        const q = score(it.pos.x, it.pos.z);
        if (q.d > this.radius + 1.05 + it.r) continue;
        const dy = it.pos.y - this.pos.y;
        if (dy > c.reach + (it.state === 'hanging' ? 0.4 : 0) || dy < -0.9) continue;
        if (q.dot < 0.15 && q.d > this.radius + it.r + 0.12) continue;
        if (it.def.stink && q.s + 0.5 > best) continue;
        const s = q.s + (it.def.stink ? 0.35 : 0);
        if (s < best) {
          best = s;
          info = { kind: 'item', target: it, label: it.state === 'planted' ? `Pull up ${it.name}` : it.heavy ? `Drag ${it.name}` : it.def.stink ? 'Pick up... that' : `Grab ${it.name}` };
        }
      }
    }
    for (const f of g.fixtures) {
      if (!f.interactInfo) continue;
      const fi = f.interactInfo(this);
      if (!fi) continue;
      const q = score(f.pos.x, f.pos.z, 0.2 + (fi.bias || 0));
      if (q.s < best) {
        best = q.s;
        info = { kind: 'fixture', target: f, label: fi.label };
      }
    }
    if (this.social && this.social.hat && !this.held && best > this.social.n.pos.distanceTo(this.pos) - 0.75) {
      const n = this.social.n;
      info = { kind: 'hat', target: n, label: `Snatch ${n.hisHer} ${n.hat.name.replace(/^(Grandma's|Priest's|Driver's) /, '').toLowerCase()}` };
    }
    if (this.held) {
      let use = null;
      for (const f of g.fixtures) {
        const fi = f.useInfo && f.useInfo(this, this.held);
        if (fi) {
          use = { kind: 'use', target: f, label: fi.label };
          break;
        }
      }
      if (use) info = use;
      else if (!info || info.kind !== 'fixture' || !info.target.withItem) info = { kind: 'drop', label: this.held.heavy ? 'Let go' : 'Put down' };
    }
    this.focusInfo = info;

    // R: context verb
    let r = null;
    const h = this.held;
    if (h) {
      if (c.wash && this.inWater && !h.heavy && !h.washed) r = { label: `Wash the ${h.name.toLowerCase()}`, do: () => this.washHeld() };
      else if (h.def.wear && !this.wearing) r = { label: `Wear the ${h.name.toLowerCase()}`, do: () => this.wear() };
      else if (h.def.food || h.def.drink) r = { label: `${h.def.food ? 'Eat' : 'Drink'} the ${h.name.toLowerCase()}`, do: () => this.eat() };
      else if (h.def.tear) r = { label: `Tear up the ${h.name.toLowerCase()}`, do: () => this.tearHeld() };
    } else if (this.social && this.social.pants) {
      const n = this.social.n;
      r = { label: `Yank ${n.hisHer} trousers down`, do: () => this.yankTrousers(n) };
    } else {
      const t = this.findTear();
      if (t) r = { label: t.label, do: () => this.tearTarget(t) };
      else if (this.bladder < 88 && this.waterNear()) r = { label: 'Have a drink', do: () => this.drinkWater() };
      else if (this.wearing) r = { label: `Take off the ${this.wearing.name.toLowerCase()}`, do: () => this.unwear() };
    }
    this.rInfo = r;
  }

  findTear() {
    let best = null;
    let bd = Infinity;
    for (const f of this.g.fixtures) {
      const ti = f.tearInfo && f.tearInfo(this);
      if (!ti) continue;
      const d = dist2d(f.pos.x, f.pos.z, this.pos.x, this.pos.z);
      if (d < bd) {
        bd = d;
        best = { f, label: ti.label, time: ti.time || 1 };
      }
    }
    return best;
  }

  waterNear() {
    const g = this.g;
    if (this.pos.y > 0.6) return null;
    for (const [dx, dz] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) {
      const w = g.world.waterAt(this.pos.x + dx, this.pos.z + dz);
      if (w) return w;
    }
    return null;
  }

  actionR() {
    if (this.rInfo) this.rInfo.do();
  }

  grabOrUse() {
    const info = this.focusInfo;
    if (!info) return;
    if (info.kind === 'use') info.target.use(this, this.held);
    else if (info.kind === 'drop') this.putDown();
    else if (info.kind === 'fixture') info.target.interact(this);
    else if (info.kind === 'hat') this.snatchHat(info.target);
    else if (info.kind === 'item') this.grab(info.target);
  }

  // ------------------------------------------------------------------ grabbing
  // The hand travels to the thing, closes on it, and only then does it come along.
  reachFor(p, dur, onContact = () => {}) {
    this.reach = { x: p.x, y: p.y, z: p.z, t: 0, dur, onContact, done: false };
  }

  updateReach(dt) {
    const r = this.reach;
    r.t += dt;
    if (r.follow) {
      r.x = r.follow.pos.x;
      r.y = r.follow.pos.y + r.follow.h * 0.5;
      r.z = r.follow.pos.z;
    }
    if (!r.done) {
      this.reachW = smooth(clamp(r.t / r.dur, 0, 1));
      if (r.t >= r.dur) {
        r.done = true;
        r.onContact();
        this.reachW = Math.min(this.reachW, 0.9);
        this.reach = null;
      }
    }
  }

  grab(it) {
    const g = this.g;
    if (it.state === 'planted') {
      this.yaw = yawTo(this.pos.x, this.pos.z, it.pos.x, it.pos.z);
      this.reachFor(v1.set(it.pos.x, it.pos.y + 0.3, it.pos.z), 0.1, () => {
        this.startAction('pull', 0.62, {
          target: it, lockMove: true, anim: 'tugItem',
          onTick: (k) => {
            it.wob = 0.12 + k * 0.25;
            if (Math.random() < 0.25) g.particles.dirt(it.pos.x, 0.1, it.pos.z, 1);
          },
          onDone: () => {
            if (it.state !== 'planted') return;
            it.state = 'rest';
            g.audio.sfx('pop', it.pos, 1);
            g.particles.dirt(it.pos.x, 0.1, it.pos.z, 12);
            this.rig.jolt(1);
            // comes out all at once: a little stumble backwards
            this.vel.set(-Math.sin(this.yaw) * 3.2, 2.2, -Math.cos(this.yaw) * 3.2);
            this.grounded = false;
            g.events.emit('pulled', { item: it });
            this.pickUp(it, 'planted');
          },
        });
      });
      return;
    }
    this.reachFor(v1.set(it.pos.x, it.pos.y + it.h * 0.5, it.pos.z), it.heavy ? 0.12 : 0.11, () => {
      if (it.state === 'held' || it.gone) return;
      this.pickUp(it, it.state);
    });
    this.reach.follow = it;
  }

  // Take an item into hand/mouth without any fuss about ownership.
  take(it) {
    this.held = it;
    this.heldFor = 0;
    if (it.heavy) {
      it.loosen();
      it.state = 'held';
      it.holder = { by: this, anchor: () => null };
      return;
    }
    const jaw = it.light && it.def.jaw !== null;
    this.holdStyle = it.weight === 'medium' ? 'over' : jaw ? 'jaw' : 'hands';
    it.holdOn(this, () => (this.state === 'tug' ? this.g.tugAnchor : this.holdStyle === 'jaw' && !this.aiming && this.throwK <= 0 && this.wind < 0.1 && !['eat', 'tear'].includes(this.action?.anim) ? this.rig.jaw : this.rig.hold), { rot: it.def.jaw || null });
  }

  pickUp(it, from) {
    const g = this.g;
    const wasHome = it.atHome() && from !== 'air';
    it.touched = true;
    this.take(it);
    this.rig.jolt(0.35);
    g.audio.sfx(it.def.stink ? 'squelch' : 'grab', it.pos, 0.7);
    g.events.emit('pickup', { item: it, fromHome: wasHome, fromState: from });
    if (it.owner && (wasHome || !it.stolen)) {
      it.stolen = true;
      if (wasHome) g.mischief('steal', it.pos, { item: it, points: it.def.value, label: 'Snatched!', owner: it.owner });
    }
    if (from === 'hanging' && it.type === 'lantern') g.events.emit('lanternDown', { item: it });
    if (it.type === 'hive') g.releaseBees(it);
  }

  putDown(silent) {
    const g = this.g;
    const it = this.held;
    if (!it) return;
    this.held = null;
    if (it.heavy) {
      it.release();
      it.vel.set(0, 0, 0);
    } else {
      const d = this.radius + it.r + 0.1;
      const e = { x: this.pos.x + Math.sin(this.yaw) * d, y: this.pos.y + 0.12, z: this.pos.z + Math.cos(this.yaw) * d };
      g.world.resolve(e, it.r, 0.6);
      const gy = this.state === 'perch' ? this.pos.y : g.world.groundAt(e.x, e.z, this.pos.y + 1.05, 0.1);
      g.items.putDown(it, e.x, Math.max(gy, this.pos.y) + 0.14, e.z, this.yaw);
      this.reachFor(v1.set(e.x, gy + 0.1, e.z), 0.09, () => {});
    }
    if (!silent) g.audio.sfx('drop', it.pos, 0.5);
    g.events.emit('drop', { item: it, player: this });
  }

  dropLoose(up = 2.5) {
    const it = this.held;
    if (!it) return null;
    this.held = null;
    it.release(v1.set(rand(-1.5, 1.5), up, rand(-1.5, 1.5)));
    it.spin.set(rand(-7, 7), 0, rand(-7, 7));
    return it;
  }

  updateDrag(dt) {
    const g = this.g;
    const it = this.held;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const want = this.radius + it.r + 0.22;
    const dx = it.pos.x - this.pos.x;
    const dz = it.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (d > want) {
      it.pos.x = this.pos.x + (dx / d) * want;
      it.pos.z = this.pos.z + (dz / d) * want;
    }
    const e = { x: it.pos.x, y: it.pos.y, z: it.pos.z };
    g.world.resolve(e, it.r * 0.8, 0.32);
    it.pos.x = e.x;
    it.pos.z = e.z;
    const gy = g.world.groundAt(it.pos.x, it.pos.z, Math.max(it.pos.y, this.pos.y) + 0.1, 0.35);
    it.pos.y = damp(it.pos.y, gy, 14, dt);
    it.yaw = dampAngle(it.yaw, Math.atan2(-dx, -dz), 4, dt);
    it.quat.setFromEuler(new THREE.Euler(Math.sin(g.time * 17) * 0.03 * clamp(this.hsp, 0, 1), it.yaw, 0));
    it.mesh.position.copy(it.pos);
    it.mesh.quaternion.copy(it.quat);
    void fx;
    void fz;
    if (dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) > want + 0.9) {
      this.putDown();
      return;
    }
    if (this.hsp > 0.4) {
      this.dragT = (this.dragT || 0) + dt;
      if (this.dragT > 0.3) {
        this.dragT = 0;
        g.audio.sfx('drag', it.pos, 0.5);
        g.noise(it.pos.x, it.pos.z, 3.5, 'drag', this);
        g.particles.dust(it.pos.x, it.pos.y, it.pos.z, 1);
      }
    }
    const w = g.world.waterAt(it.pos.x, it.pos.z);
    if (w && !w.tiny && it.pos.y < 0.2) {
      this.held = null;
      it.release();
      g.items.enterWater(it, w);
    }
  }

  // ------------------------------------------------------------------ hats
  wear() {
    if (!this.held) return;
    const it = this.held;
    this.held = null;
    this.wearing = it;
    it.wearOn(this, () => this.rig.hat);
    this.rig.jolt(0.5);
    this.g.audio.sfx('pop', this.pos, 0.6);
    this.g.events.emit('wear', { item: it });
  }
  unwear() {
    const it = this.wearing;
    this.wearing = null;
    it.worn = null;
    this.take(it);
  }
  onHatLost(it) {
    if (this.wearing === it) this.wearing = null;
  }

  // ------------------------------------------------------------------ timed actions
  startAction(kind, dur, o) {
    this.action = { kind, dur, t: 0, ...o };
    this.peeing = false;
  }

  updateAction(dt) {
    const a = this.action;
    a.t += dt;
    if (a.hold && !this.g.input.isDown(a.hold)) {
      this.action = null;
      if (a.onCancel) a.onCancel();
      return;
    }
    if (a.onTick) a.onTick(a.t / a.dur, dt);
    if (a.t >= a.dur) {
      this.action = null;
      if (a.onDone) a.onDone();
    }
  }

  eat() {
    if (!this.held) return;
    const g = this.g;
    const it = this.held;
    const drink = !it.def.food;
    this.startAction('eat', drink ? 0.8 : 1.0, {
      target: it, anim: 'eat', lockMove: true,
      onTick: () => {
        if (Math.random() < 0.18) {
          g.audio.sfx(drink ? 'gulp' : 'munch', this.pos, 0.6);
          if (!drink) g.particles.goo(this.pos.x + Math.sin(this.yaw) * 0.3, this.pos.y + 0.6, this.pos.z + Math.cos(this.yaw) * 0.3, 2, ['#f0e6d2', '#e2c79a']);
        }
      },
      onDone: () => {
        if (this.held !== it) return;
        this.held = null;
        if (it.def.food) this.belly = Math.min(3, this.belly + 1);
        this.bladder = Math.min(100, this.bladder + (it.def.drink || 12));
        g.events.emit('eat', { item: it, player: this });
        g.mischief('eat', this.pos, { item: it, points: 40, label: drink ? 'Glug!' : 'Munch!', owner: it.owner });
        if (it.owner) g.sufferById(it.owner, 'ate:' + it.type, 10, `Something ate the ${it.name.toLowerCase()}`);
        it.remove();
        g.audio.sfx('burp', this.pos, 0.7);
      },
    });
  }

  drinkWater() {
    const g = this.g;
    this.startAction('drinkWater', 1.5, {
      anim: 'drinkWater', lockMove: true, hold: 'KeyR',
      onTick: (k, dt) => {
        this.bladder = Math.min(100, this.bladder + dt * 42);
        if (Math.random() < 0.16) g.audio.sfx('gulp', this.pos, 0.5);
      },
      onDone: () => {},
    });
  }

  washHeld() {
    if (!this.held) return;
    const g = this.g;
    const it = this.held;
    this.startAction('wash', 0.9, {
      target: it, anim: 'tear', lockMove: true,
      onTick: () => Math.random() < 0.3 && g.particles.splash(this.pos.x, 0.05, this.pos.z, 2),
      onDone: () => {
        it.washed = true;
        g.particles.sparkle(this.pos.x, this.pos.y + 0.6, this.pos.z, 12);
        g.audio.sfx('wash', this.pos, 1);
        g.events.emit('wash', { item: it, player: this });
      },
    });
  }

  tearHeld() {
    if (!this.held) return;
    const it = this.held;
    this.startAction('tear', this.c.tearTime, {
      target: it, anim: 'tear', lockMove: true, onTick: () => this.tearTick(it.pos),
      onDone: () => {
        if (this.held !== it) return;
        this.held = null;
        this.tearItem(it);
      },
    });
  }

  tearTarget(t) {
    this.yaw = yawTo(this.pos.x, this.pos.z, t.f.pos.x, t.f.pos.z);
    this.startAction('tear', t.time * this.c.tearTime, {
      target: t.f, anim: 'tear', lockMove: true, onTick: () => this.tearTick(this.pos),
      onDone: () => t.f.tearComplete(this),
    });
  }

  tearTick(p) {
    if (Math.random() < 0.2) {
      this.g.audio.sfx('tearTick', p, 0.5);
      this.g.particles.confetti(p.x, p.y + 0.4, p.z, 1, ['#f7f2e6', '#e4dcc8']);
    }
  }

  tearItem(it) {
    const g = this.g;
    const p = it.pos.clone();
    g.audio.sfx('tear', p, 1);
    const cols = it.type === 'futon' ? ['#e7a1ac', '#f7f0e0', '#ffffff'] : it.type === 'lantern' ? ['#cf6050', '#f3e2b4'] : ['#f7f3e8', '#e8e0ce', '#d8cfba'];
    g.particles.confetti(p.x, p.y + 0.3, p.z, it.heavy ? 50 : 24, cols);
    g.events.emit('tearItem', { item: it, player: this });
    g.mischief('tear', p, { item: it, points: Math.round(it.def.value * 0.8) + 40, label: 'Shredded!', owner: it.owner });
    if (it.owner) g.sufferById(it.owner, 'tore:' + it.type, 15, `${it.name} torn to shreds`);
    it.remove();
  }

  // ------------------------------------------------------------------ nature calls
  stream(dt) {
    const g = this.g;
    const J = this.rig.J;
    this.rig.root.updateWorldMatrix(true, false);
    const from = v1.copy(J.pel);
    from.z += 0.12;
    from.y += this.state === 'ride' ? 0 : 0.02;
    from.applyMatrix4(this.rig.root.matrixWorld);
    // It goes where the mouse is: pick an arc, then solve for the speed that lands it there.
    const a = this.aim;
    let tx = a.gx ?? a.x;
    let tz = a.gz ?? a.z;
    let ty = 0;
    if (a.npc) {
      tx = a.npc.pos.x;
      tz = a.npc.pos.z;
      ty = a.npc.pos.y + (from.y > a.npc.pos.y + 1.4 ? a.npc.height * 0.9 : 0.5);
    } else if (a.thing) {
      tx = a.x;
      tz = a.z;
      ty = a.y || 0;
    }
    const strength = Math.min(1, 0.25 + this.bladder / 30);
    const d = clamp(dist2d(from.x, from.z, tx, tz), 0.35, 3.3) * strength;
    const vy = 1.7 + d * 0.62;
    const drop = Math.max(-0.35, from.y - ty);
    const tf = (vy + Math.sqrt(Math.max(0.2, vy * vy + 42 * drop))) / 21;
    const sp = d / tf;
    const wob = Math.sin(g.time * 9) * 0.04;
    const dir = Math.atan2(tx - from.x, tz - from.z);
    const off = clamp(wrapAngle(dir - this.yaw), -0.7, 0.7);
    const vel = v2.set(Math.sin(this.yaw + off + wob) * sp, vy, Math.cos(this.yaw + off + wob) * sp);
    g.stream(from, vel, dt, this);
  }

  startPoop() {
    const g = this.g;
    if (this.state === 'ride') {
      // on the head. yes, really.
      const n = this.mount;
      this.belly -= 1;
      this.dismount(null);
      n.poopedOn(this);
      return;
    }
    this.startAction('poop', 0.85, {
      anim: 'poop', lockMove: true,
      onDone: () => {
        this.belly -= 1;
        const bx = this.pos.x - Math.sin(this.yaw) * 0.42;
        const bz = this.pos.z - Math.cos(this.yaw) * 0.42;
        g.dropPoop(bx, this.pos.y + 0.25, bz, this);
        this.rig.jolt(-0.8);
        this.vel.set(Math.sin(this.yaw) * 1.6, 0, Math.cos(this.yaw) * 1.6);
      },
    });
    g.audio.sfx('strain', this.pos, 0.7);
  }

  taunt() {
    const g = this.g;
    this.startAction('taunt', 1.5, {
      anim: 'taunt', lockMove: true,
      onTick: () => Math.random() < 0.14 && g.audio.sfx('slap', this.pos, 0.5),
      onDone: () => {},
    });
    g.taunt(this);
  }

  bark() {
    const g = this.g;
    this.barkCD = 0.5;
    this.barkT = 1;
    const hiss = this.c.barkKind === 'hiss';
    g.audio.bark(this.c.barkKind, this.held ? this.held.type : null, this.pos);
    g.ui.barkText(this.pos, hiss ? 'シャーッ!' : 'キーッ!');
    g.particles.ring(this.pos.x, this.pos.y + 0.5, this.pos.z);
    g.bark(this);
  }

  // ------------------------------------------------------------------ misfortune
  stun(t, vx, vz) {
    if (['drain', 'caught', 'drive', 'carried'].includes(this.state)) return;
    this.action = null;
    this.reach = null;
    this.peeing = false;
    this.perch = null;
    this.mount = null;
    if (this.held && !this.held.heavy) this.dropLoose(3);
    else if (this.held) this.putDown(true);
    this.state = 'stunned';
    this.stunT = t;
    this.spinA = 0;
    this.vel.set(vx, 4.6, vz);
    this.grounded = false;
    this.aiming = false;
  }

  teleport(x, z, y = 0) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.state = 'move';
    this.action = null;
    this.reach = null;
    this.perch = null;
    this.mount = null;
    this.tug = null;
    this.carrier = null;
    this.spinA = 0;
    this.grounded = true;
    this.sync(0.016);
  }

  // ================================================================== drawing
  sync(dt) {
    if (SIL) SIL.visible = this.state !== 'bathe' && !this.inWater; // water isn't hiding you, you're in it
    const g = this.g;
    const st = this.state;
    const act = this.action;
    this.pivot.visible = st !== 'drain' && !this.invisible;
    this.pivot.position.set(this.pos.x, this.pos.y + PIVOT, this.pos.z);
    this.pivot.rotation.set(st === 'stunned' ? this.spinA : 0, this.yaw, 0);
    let mode = 'move';
    if (st === 'climb') mode = 'climb';
    else if (st === 'perch') mode = 'perch';
    else if (st === 'bathe') mode = 'bathe';
    else if (st === 'ride') mode = 'ride';
    else if (st === 'drive') mode = 'drive';
    else if (st === 'tug') mode = 'tug';
    else if (st === 'stunned' || st === 'carried') mode = 'tumble';
    if (act && act.anim) mode = act.anim === 'tugItem' ? 'tug' : act.anim === 'squat' ? 'poop' : act.anim;
    if (this.peeing) mode = 'pee';
    const h = this.held;
    let hold = null;
    if (h && !h.heavy) hold = this.holdStyle === 'jaw' ? (this.aiming || this.wind > 0.1 ? 'hands' : 'jaw') : this.holdStyle === 'over' ? 'over' : 'hands';
    let reach = null;
    let reachW = this.reachW;
    const local = (x, y, z) => {
      const dx = x - this.pos.x;
      const dz = z - this.pos.z;
      const c = Math.cos(this.yaw);
      const s = Math.sin(this.yaw);
      return new THREE.Vector3((c * dx - s * dz) / this.scale, (y - this.pos.y) / this.scale, (s * dx + c * dz) / this.scale);
    };
    if (this.reach) this._reachP = local(this.reach.x, this.reach.y, this.reach.z);
    if (reachW > 0) reach = this._reachP;
    let both = false;
    if (h && h.heavy) {
      reach = local(h.pos.x, h.pos.y + h.h * 0.55, h.pos.z);
      reachW = 1;
      both = true;
    } else if (act && act.kind === 'pull' && act.target) {
      reach = local(act.target.pos.x, act.target.pos.y + 0.34, act.target.pos.z);
      reachW = 1;
      both = true;
    }
    this.rig.update(dt, {
      vx: this.vel.x, vz: this.vel.z, vy: this.vel.y, yaw: this.yaw,
      mode, k: act ? act.t / act.dur : this.tug ? 0.5 - this.tug.v * 0.4 : 0.5,
      up: hold === 'over' || hold === 'hands' || (h && h.heavy) || (this.wind > 0.05) ? 1 : 0,
      hold, holdW: h ? clamp(h.r * 0.8, 0.05, 0.24) : 0.08,
      wind: this.wind, throwK: this.throwK, bark: this.barkT,
      sneak: this.sneaking ? 1 : 0, air: !this.grounded && st === 'move' && this.airT > 0.06,
      climb: this.climbA * 2, steer: g.bus && st === 'drive' ? g.bus.steer : 0,
      reach, reachW, reachBoth: both,
      look: this.aiming ? 0 : this.lookYaw || 0,
    });
  }
}

export { wrapAngle, pick };
