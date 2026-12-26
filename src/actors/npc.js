import * as THREE from 'three';
import { HumanRig } from '../rig/human.js';
import { LOOKS } from '../rig/looks.js';
import { Stain } from '../rig/stain.js';
import { clamp, damp, dampAngle, wrapAngle, yawTo, angleOff, dist2d, rand, pick } from '../core/math.js';
import * as S from './scripts.js';

const PRIORITY = {
  routine: 0, watch: 1, boardBus: 1, investigate: 2, tidy: 2, retrieve: 3, return: 3, lookback: 3, search: 4,
  broken: 4, giveup: 5, tired: 5, alert: 6, chase: 6, lunge: 7, perform: 7, tug: 8, nabbed: 8, blindrun: 9, ridden: 9, limp: 10, getup: 10, bus: 11,
};
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

export class NPC {
  constructor(g, def) {
    this.g = g;
    this.def = def;
    this.id = def.id;
    this.name = def.name;
    this.look = LOOKS[def.look];
    this.hisHer = def.pronoun || 'their';
    this.rig = new HumanRig(def.look);
    this.scale = this.rig.s;
    this.root = this.rig.root;
    g.scene.add(this.root);
    const home = def.homeAt || g.poi[def.home];
    this.pos = new THREE.Vector3(home[0], 0, home[1]);
    this.prev = this.pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = rand(-3, 3);
    this.radius = 0.34;
    this.height = this.rig.height;
    this.active = true;
    this.ghost = false;
    this.mode = 'routine';
    this.modeT = 0;
    this.data = {};
    this.stepI = Math.floor(g.rng.range(0, def.routine.length));
    this.stepPhase = 'go';
    this.stepT = 0;
    this.stepDur = 0;
    this.act = null;
    this.actT = 0;
    this.path = null;
    this.pathI = 0;
    this.repathT = 0;
    this.stuckT = 0;
    this.stuckN = 0;
    this.lastPos = this.pos.clone();
    this.awareness = 0;
    this.grudge = 0;
    this.lookYaw = 0;
    this.lbT = rand(3, 6);
    this.lungeCD = 0;
    this.noticeCD = 0;
    this.percT = Math.random() * 0.1;
    this.chore = Math.random();
    this.sleeping = false;
    this.held = null;
    this.hat = null;
    this.icon = null;
    this.iconT = 0;
    this.bubble = null;
    this.bubbleT = 0;
    this.sinceSaw = 99;
    this.fearT = 0;
    this.pee = 0;
    this.peeCD = 0;
    this.slipCD = 0;
    this.bumpCD = 0;
    this.wet = 0;
    this.stains = [];
    // their day: 100 = lovely, 0 = ruined
    this.peace = 100;
    this.ruined = false;
    this.log = [];
    this.kinds = new Set();
    this.prop = null;
    this.env = {
      ground: (x, z, y) => g.world.groundAt(x, z, y + 0.1, 0.35),
      resolve: (p, r) => {
        g.world.resolve(p, r, 0.1);
      },
      slippery: false,
      water: false,
    };
    this.buildProps();
    if (this.look.hat) {
      const it = g.items.spawn({ type: this.look.hat, x: this.pos.x, y: 1.6, z: this.pos.z, owner: this.id });
      it.isHatOf = this;
      this.wearHat(it);
    }
    this.sync(0.016);
  }

  // ------------------------------------------------------------------ bits & pieces
  get species() {
    return this.g.player && this.g.player.id === 'raccoon' ? 'raccoon' : 'monkey';
  }
  get diff() {
    return this.g.diff;
  }
  get isDown() {
    return this.mode === 'limp' || this.mode === 'getup';
  }
  get busyMode() {
    return PRIORITY[this.mode] >= 7;
  }
  pt(at) {
    if (typeof at === 'string') {
      const p = this.g.poi[at];
      if (!p) console.warn('missing poi', at);
      return p || [0, 0];
    }
    return at;
  }
  distTo(o) {
    return dist2d(this.pos.x, this.pos.z, o.pos.x, o.pos.z);
  }
  forward(out = v1) {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  buildProps() {
    const b = S.buildProps();
    this.props = b;
    for (const p of Object.values(b)) {
      p.visible = false;
      this.rig.handR.add(p);
    }
  }
  setProp(name) {
    if (this.prop === name) return;
    this.prop = name;
    for (const [k, p] of Object.entries(this.props)) p.visible = k === name && !this.held;
  }

  wearHat(it) {
    this.hat = it;
    it.wearOn(this, () => this.rig.face.hat);
    it.off.set(0, 0, 0);
    it.pop = 0;
  }
  onHatLost(it) {
    if (this.hat === it) this.hat = null;
  }
  popHat(vel) {
    const it = this.hat;
    if (!it) return;
    this.hat = null;
    it.worn = null;
    it.release(v2.set(vel.x * 0.5 + rand(-1, 1), 3.6, vel.z * 0.5 + rand(-1, 1)));
    it.spin.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    it.lastDisplaced = this.g.time;
  }

  say(text, dur = 1.9, mood = 'talk') {
    const lines = this.def.lines[text];
    if (lines) {
      if (['thief', 'shoo'].includes(text)) mood = 'shout';
      if (text === 'giveup') mood = 'grumble';
      text = pick(lines);
    }
    const p = this.g.player;
    this.bubble = text.replace('{animal}', this.species).replace('{item}', (this.wants || (p && p.held) || { name: 'thing' }).name.toLowerCase());
    this.bubbleT = dur;
    this.g.audio.voice(this.def.voice, mood, this.pos);
  }
  setIcon(t, dur = 1.4) {
    this.icon = t;
    this.iconT = dur;
  }

  // ------------------------------------------------------------------ their day, and how you ruined it
  suffer(kind, amount, label) {
    const g = this.g;
    if (!g.player) return;
    const fresh = !this.kinds.has(kind);
    this.kinds.add(kind);
    const dmg = amount * (fresh ? 1 : 0.3) * (this.ruined ? 0 : 1);
    const before = this.peace;
    this.peace = Math.max(0, this.peace - dmg);
    if (label && (fresh || this.log.length < 3)) this.log.push({ label, t: g.clock });
    this.grudge = Math.min(3, this.grudge + 0.5);
    g.events.emit('suffer', { npc: this, kind, label, fresh });
    g.ui.moodPop(this, before, this.peace, label, fresh);
    if (this.peace <= 0 && !this.ruined) this.breaking = true;
  }

  // Overnight, they forgive. Mostly.
  newDay() {
    this.rig.endLimp();
    this.peace = 100;
    this.ruined = false;
    this.breaking = false;
    this.log = [];
    this.kinds.clear();
    this.grudge = 0;
    this.awareness = 0;
    this.poopy = 0;
    this.clean();
    this.clearFace();
    this.rig.setTrousersDown(false);
    this.active = true;
    this.root.visible = true;
    this.setMode('routine');
    const home = this.def.homeAt || this.g.poi[this.def.home];
    this.pos.set(home[0], 0, home[1]);
    this.prev.copy(this.pos);
    this.vel.set(0, 0, 0);
    if (this.look.hat && !this.hat) {
      const it = this.g.items.items.find((i) => i.isHatOf === this && i.state !== 'gone' && !i.stashed && i.state !== 'held');
      if (it) this.wearHat(it);
    }
    this.stepI = 0;
    this.stepPhase = 'go';
  }

  // ------------------------------------------------------------------ mode plumbing
  setMode(mode, data = {}) {
    if (this.mode === 'chase' && !['chase', 'lunge', 'alert'].includes(mode)) this.g.onChaseEnd(this);
    if (this.mode === 'lunge' && !['chase', 'limp'].includes(mode)) this.g.onChaseEnd(this);
    if (this.mode === 'routine' && this.stepPhase === 'do' && this.curStep.bath && !['routine', 'lookback', 'watch'].includes(mode)) {
      this.g.events.emit('grandpaOut', { npc: this });
      this.stepI = (this.stepI + 1) % this.def.routine.length;
    }
    if (mode !== 'routine' && mode !== 'lookback' && mode !== 'watch') this.stepPhase = 'go';
    this.mode = mode;
    this.modeT = 0;
    this.data = data;
    this.path = null;
    this.sleeping = false;
    this.repathT = 0;
  }
  can(mode) {
    return this.active && (PRIORITY[mode] ?? 0) >= (PRIORITY[this.mode] ?? 0);
  }
  interrupt(mode, data) {
    if (!this.can(mode)) return false;
    this.setMode(mode, data);
    return true;
  }
  setAct(a) {
    if (this.act !== a) {
      this.act = a;
      this.actT = 0;
    }
  }

  // Play out a scripted reaction: a list of beats, each a pose with sound, speech, movement.
  perform(script, then) {
    this.dropHeld(true);
    this.setProp(null);
    this.setMode('perform', { script: script.filter(Boolean), i: -1, t: 0, then });
    this.nextBeat();
  }
  nextBeat() {
    const d = this.data;
    d.i++;
    d.t = 0;
    const b = d.script[d.i];
    if (!b) {
      const then = d.then;
      this.setMode('routine');
      if (this.breaking) this.meltdown();
      else if (then) then(this);
      return;
    }
    this.path = null;
    if (b.say) this.say(b.say, b.sayDur || Math.max(1.3, b.dur || 1.5), b.mood || 'shout');
    if (b.icon) this.setIcon(b.icon, b.dur);
    if (b.sfx) this.g.audio.sfx(b.sfx, this.pos, 1);
    if (b.voice) this.g.audio.voice(this.def.voice, b.voice, this.pos);
    if (b.loud) this.g.gasp(this);
    const m = this.mode;
    if (b.start) b.start(this);
    if (this.mode !== m) return;
    if (b.go) d.go = typeof b.go === 'function' ? b.go(this) : b.go;
    else d.go = null;
  }

  // ------------------------------------------------------------------ limp bodies
  flop(o) {
    const g = this.g;
    if (!this.active || this.mode === 'bus') return;
    this.dropHeld(true);
    this.setProp(null);
    if (this.held) this.dropHeld(true);
    if (this.mode === 'ridden' && g.player.mount === this) {
      const p = g.player;
      p.mount = null;
      p.state = 'move';
      p.vel.set(o.vel.x * 0.4, 6.4, o.vel.z * 0.4);
      p.grounded = false;
    }
    this.rig.endLimp();
    this.setMode('limp', { after: o.after || null, min: o.min ?? 1.0, slippery: o.slippery, cause: o.cause, thud: false, still: 0, spin: o.spinner });
    this.sync(0);
    this.env.slippery = !!o.slippery;
    this.rig.goLimp(o.vel, o.spin || null);
    if (this.hat && (o.hat ?? Math.random() < 0.55)) this.popHat(o.vel);
  }

  // Classic: feet go one way, the rest of the day goes the other.
  slip(cause, power = 1, after) {
    const g = this.g;
    if (this.slipCD > 0 || !this.active) return;
    this.slipCD = 2.5;
    const sp = Math.max(1.4, Math.hypot(this.vel.x, this.vel.z));
    const f = this.forward(new THREE.Vector3()).clone();
    const vel = f.clone().multiplyScalar(0.9 + sp * 0.62);
    vel.y = 3.1 + power * 0.75;
    g.audio.sfx('slipWhistle', this.pos, 1);
    g.ui.comic(this.headTop(v2), pick(['ツルッ!', 'つるーん!']), 'slip');
    this.flop({
      vel, spin: { axis: new THREE.Vector3(f.z, 0, -f.x), rate: -(6.6 + power * 1.3) }, slippery: true, cause, min: 1.25,
      after: after || ((n) => n.perform(S.fellOver(n), S.whoDidThat)),
    });
    g.events.emit('slip', { npc: this, cause });
    g.hitStop(0.05);
  }

  topple(dir, power = 1, after, opts = {}) {
    const vel = new THREE.Vector3(dir.x * 3.4 * power, 2.4 + power * 1.5, dir.z * 3.4 * power);
    const axis = new THREE.Vector3(dir.z, 0, -dir.x);
    this.flop({ vel, spin: { axis, rate: (opts.back ? 3.6 : 4.4) * power }, after: after || ((n) => n.perform(S.fellOver(n), S.whoDidThat)), cause: opts.cause || 'topple', min: opts.min, hat: opts.hat });
  }

  updateLimp(dt) {
    const g = this.g;
    const d = this.data;
    const rag = this.rig.rag;
    if (!rag.active) {
      this.finishLimp();
      return;
    }
    const p = rag.p.pel;
    this.pos.x = p.x;
    this.pos.z = p.z;
    const w = g.world.waterAt(p.x, p.z);
    this.env.water = !!(w && !w.tiny);
    if (rag.landed && !d.thud) {
      d.thud = true;
      const hard = clamp(rag.hits / 6, 0.4, 1.4);
      if (w && !w.tiny) this.splashDown(w);
      else {
        g.audio.sfx('thud', this.pos, hard);
        g.particles.dust(p.x, g.world.groundAt(p.x, p.z, p.y, 0.5), p.z, 10);
        g.shake(0.22 * hard);
        this.g.audio.voice(this.def.voice, 'oof', this.pos);
        // dominoes
        for (const o of g.npcs) {
          if (o === this || !o.active || o.isDown || o.ghost || this.distTo(o) > 0.85) continue;
          v1.set(o.pos.x - this.pos.x, 0, o.pos.z - this.pos.z).normalize();
          o.topple(v1.clone(), 0.75);
          o.suffer('domino', 10, `Flattened by ${this.name}`);
          g.mischief('domino', o.pos, { npc: o, points: 120, label: 'Dominoes!', silent: true });
          g.events.emit('domino', { npc: o });
        }
      }
    }
    if (w && !w.tiny && p.y < 0.2 && !d.wetted) {
      d.wetted = true;
      if (!d.thud) this.splashDown(w);
    }
    if (Math.hypot(rag.p.chest.x - rag.o.chest.x, rag.p.chest.z - rag.o.chest.z) * 90 > 3 && this.modeT > 0.1) g.smashAt(p.x, p.z, 0.45, 4, this.vel);
    d.still = rag.speed < 1.1 ? d.still + dt : 0;
    if ((this.modeT > d.min && d.still > 0.25) || this.modeT > d.min + 1.8) {
      const up = this.rig.beginGetUp();
      this.yaw = up.yaw;
      this.pos.set(up.x, 0, up.z);
      this.collide();
      const after = d.after;
      const daze = { poop: 1.5, pee: 1.1, bonk: 1.6, crash: 1.7, wall: 1.7, fish: 1.5, bus: 1.9, slip: 0.8 }[d.cause] || 0;
      this.setMode('getup', { after, faceUp: up.faceUp, daze: up.faceUp ? daze : 0 });
      this.setAct(daze && up.faceUp ? 'dazed' : up.faceUp ? 'getupBack' : 'getupFront');
      this.actT = 0;
      if (daze > 1.4) {
        this.setIcon('💫', daze);
        g.audio.sfx('birdies', this.pos, 0.8);
      }
    }
  }

  splashDown(w) {
    const g = this.g;
    g.audio.sfx('splash', this.pos, 1);
    g.particles.splash(this.pos.x, 0.1, this.pos.z, 34);
    this.soak(w.type === 'paddy' ? 'mud' : 'water');
    this.suffer('soaked', 16, w.type === 'paddy' ? 'Face-first into a rice paddy' : `Took a swim in the ${w.name || 'pond'}`);
    g.events.emit('npcSoaked', { npc: this, water: w });
  }
  soak(kind) {
    this.wet = 1;
    this.rig.mat.color.set(kind === 'mud' ? '#b09a80' : '#c3d3de');
  }

  finishLimp() {
    const d = this.data;
    const after = d.after;
    this.setMode('routine');
    if (this.breaking) this.meltdown();
    else if (after) after(this);
  }

  // ================================================================== frame
  update(dt) {
    if (!this.active) return;
    const g = this.g;
    this.modeT += dt;
    this.actT += dt;
    this.iconT -= dt;
    if (this.iconT <= 0) this.icon = null;
    this.bubbleT -= dt;
    if (this.bubbleT <= 0) this.bubble = null;
    this.noticeCD -= dt;
    this.fearT -= dt;
    this.slipCD -= dt;
    this.bumpCD -= dt;
    this.lungeCD -= dt;
    this.peeCD -= dt;
    this.sinceSaw += dt;
    this.grudge = Math.max(0, this.grudge - dt / 80);
    if (this.peeCD <= 0) this.pee = Math.max(0, this.pee - dt * 0.5);
    if (this.wet > 0) {
      this.wet = Math.max(0, this.wet - dt / 45);
      if (Math.random() < dt * 5 * this.wet) g.particles.drip(this.pos.x + rand(-0.2, 0.2), this.pos.y + rand(0.3, 1.2), this.pos.z + rand(-0.2, 0.2));
      if (this.wet <= 0) this.rig.mat.color.set('#ffffff');
    }
    if (this.poopy > 0) {
      this.poopy -= dt;
      if (Math.random() < dt * 3) g.particles.stink(this.pos.x, this.pos.y + 0.9, this.pos.z);
    }

    this.percT -= dt;
    if (this.percT <= 0) {
      this.percT = 0.08;
      this.perceive(0.08);
    }

    let act = null;
    let sp = 0;
    this.shuffle = this.rig.trousersDown;
    const fn = this['do_' + this.mode];
    if (fn) {
      const r = fn.call(this, dt);
      if (r) [act, sp] = r;
    } else this.setMode('routine');
    this.setAct(act);
    void sp;

    if (!this.active) return;
    // standing about in the hot spring still means standing IN the hot spring
    if (!this.isDown && !['bus', 'ridden', 'nabbed'].includes(this.mode) && this.pos.y < 0.15 && Math.hypot(this.vel.x, this.vel.z) < 0.2 && g.world.waterAt(this.pos.x, this.pos.z)) this.collide();
    // hazards underfoot
    if (!this.isDown && this.mode !== 'nabbed' && this.slipCD <= 0) g.checkHazards(this);

    // keep out of each other's way (or crash into each other, if one of them is in a state)
    if (!this.isDown) {
      const mine = Math.hypot(this.vel.x, this.vel.z);
      const wild = ['ridden', 'blindrun'].includes(this.mode) || (this.mode === 'perform' && mine > 3);
      for (const o of g.npcs) {
        if (o === this || !o.active || o.ghost || o.isDown) continue;
        const dx = this.pos.x - o.pos.x;
        const dz = this.pos.z - o.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.68 && d > 1e-3) {
          if (wild && mine > 2.6 && o.slipCD <= 0) {
            o.slipCD = 2;
            const dir = new THREE.Vector3(-dx / d, 0, -dz / d);
            o.topple(dir, 1);
            o.suffer('crash', 12, `Run over by ${this.name}`);
            g.mischief('domino', o.pos, { npc: o, points: 120, label: 'Collision!', silent: true });
            g.events.emit('domino', { npc: o });
            this.topple(dir.clone().multiplyScalar(-1), 0.8);
            break;
          }
          const push = (0.68 - d) * 0.5;
          this.pos.x += (dx / d) * push;
          this.pos.z += (dz / d) * push;
        }
      }
    }
    this.sync(dt);
  }

  // ------------------------------------------------------------------ daily routine
  get curStep() {
    return this.def.routine[this.stepI];
  }

  do_routine(dt) {
    const g = this.g;
    if (this.breaking) {
      this.meltdown();
      return null;
    }
    if (this.ruined) {
      this.setMode('broken');
      return null;
    }
    const st = this.curStep;
    const at = this.pt(st.at);
    if (this.def.officer && g.heat >= 2 && g.lastMischief && g.time - g.lastMischief.t < 25 && this.reportT !== g.lastMischief.t) {
      this.reportT = g.lastMischief.t;
      this.say('Reports of a rascal!', 2);
      g.audio.sfx('whistle', this.pos, 0.6);
      this.interrupt('investigate', { x: g.lastMischief.x, z: g.lastMischief.z, run: true, dur: 4 });
      return null;
    }
    if (this.stepPhase === 'go') {
      this.setProp(st.prop && !this.held ? st.prop : this.def.officer ? 'net' : null);
      if (this.goTo(at[0], at[1], this.def.walk, dt, 0.4)) {
        this.stepPhase = 'do';
        this.stepT = 0;
        this.stepDur = rand(st.dur[0], st.dur[1]);
        if (st.grab) this.tryGrab(st.grab);
        if (st.nap && Math.random() < st.nap) this.sleeping = true;
        S.hook(this, st, 'start', 0);
      }
      return [this.prop === 'net' ? 'net' : null];
    }
    this.stepT += dt;
    if (st.seat) {
      this.pos.x = damp(this.pos.x, st.seat[0], 8, dt);
      this.pos.z = damp(this.pos.z, st.seat[1], 8, dt);
    }
    if (st.face !== undefined) this.yaw = dampAngle(this.yaw, Array.isArray(st.face) ? yawTo(this.pos.x, this.pos.z, st.face[0], st.face[1]) : st.face, 6, dt);
    S.hook(this, st, 'tick', dt);
    if (this.sleeping && Math.random() < dt * 0.9) this.setIcon('💤', 1.4);

    // ---- "...is somebody there?" ----
    const p = g.player;
    if (p && !this.sleeping && g.controlsEnabled) {
      const d = this.distTo(p);
      if (d < 9.5 && this.awareness < 0.5 && !p.hidden && !p.unreachable && !this.canSee()) {
        this.lbT -= dt * (d < 4 ? 1.5 : 1) * (1 + this.grudge * 0.25) * (this.def.vigilant ? 1.3 : 1);
        if (this.lbT <= 0) {
          this.lbT = rand(4.5, 8.5);
          this.setMode('lookback', { yaw0: this.yaw, side: Math.random() < 0.5 ? -1 : 1, d });
          return ['listen'];
        }
      }
    }
    if (this.stepT >= this.stepDur) {
      if (st.put) this.putBack(st.put);
      S.hook(this, st, 'end', 0);
      if (st.seat) {
        this.pos.x = at[0];
        this.pos.z = at[1];
      }
      this.sleeping = false;
      this.advance();
    }
    this.seated = !!st.seated;
    return [this.sleeping ? (st.bath ? 'bathe' : 'sleep') : st.act];
  }

  advance() {
    const r = this.def.routine;
    const guard = this.grudge >= 1.6 && r.some((x) => x.guard);
    let i = (this.stepI + 1) % r.length;
    if (guard) {
      for (let k = 0; k < r.length && !r[i].guard; k++) i = (i + 1) % r.length;
      if (!this.guardSaid) {
        this.guardSaid = true;
        this.say(pick(['Not leaving my post again.', "I've got my eye out for you...", 'Nobody touch ANYTHING.']), 2.2, 'grumble');
      }
    } else this.guardSaid = false;
    this.stepI = i;
    this.stepPhase = 'go';
  }

  // Daruma-san ga koronda: they stop, listen... and whip round. Freeze or hide!
  do_lookback(dt) {
    const g = this.g;
    const p = g.player;
    const d = this.data;
    const TELL = 0.72;
    if (this.modeT < TELL) {
      if (!d.told) {
        d.told = true;
        this.setIcon('…', TELL);
        g.audio.sfx('pon', this.pos, 1);
      }
      return ['listen'];
    }
    if (!d.turned) {
      d.turned = true;
      d.to = yawTo(this.pos.x, this.pos.z, p.pos.x, p.pos.z) + rand(-0.35, 0.35);
      g.audio.sfx('whip', this.pos, 0.8);
      this.setIcon('?', 1.4);
      this.rig.sPel.kick(4, 6);
      this.awareness = Math.min(this.awareness, 0.2);
      this.noticeCD = 0;
    }
    this.yaw = dampAngle(this.yaw, d.to, 15, dt);
    this.lookYaw = Math.sin((this.modeT - TELL) * 3.4) * 0.35;
    if (this.modeT > TELL + 1.55) {
      const near = this.distTo(p);
      if (this.sinceSaw < 1.4 && near < 9 && this.awareness < 0.98) g.closeCall(this, near);
      if (Math.random() < 0.6) this.say(pick(['...must be the wind.', 'Hmm. Nothing.', 'Kinoseika... (My imagination)', '...cat?']), 1.5, 'grumble');
      const st = this.stepT;
      this.setMode('routine');
      this.stepPhase = 'do';
      this.stepT = st;
      this.lookYaw = 0;
    }
    return ['peer'];
  }

  // Arms folded, or hands to the cheeks. Hang around too close and it turns into shooing.
  do_watch(dt) {
    const g = this.g;
    const p = g.player;
    const w = this.data;
    this.face(p.pos.x, p.pos.z, dt, 7);
    const d = this.distTo(p);
    const near = d < 2.3 && !p.unreachable && p.state === 'move';
    w.near = near ? (w.near || 0) + dt : Math.max(0, (w.near || 0) - dt);
    if (w.near > 0.9 && !w.shooed) {
      w.shooed = true;
      this.say('shoo', 1.7);
      this.setIcon(null, 0);
    }
    if (w.near > 2.9 && g.graceT <= 0) {
      this.alarm('shoo');
      return null;
    }
    const long = w.act ? 2.6 : 2.2;
    if ((this.modeT > long && !near) || this.sinceSaw > 1.2) this.setMode('routine');
    return [w.act && this.modeT < 2.2 ? w.act : w.shooed && near ? 'fist' : 'armsCrossed'];
  }

  do_investigate(dt) {
    const d = this.data;
    if (!d.there) {
      const sp = d.run ? this.def.run * 0.72 : this.def.walk * 1.25;
      if (this.goTo(d.x, d.z, sp, dt, 1.4) || this.modeT > 12) {
        d.there = true;
        d.t = 0;
      }
      return [null];
    }
    d.t += dt;
    this.lookYaw = Math.sin(d.t * 2.6) * 1.1;
    if (Math.random() < dt * 0.8) this.yaw += rand(-1.6, 1.6);
    if (d.t > (d.dur || 2.4)) {
      this.lookYaw = 0;
      if (Math.random() < 0.4) this.say(pick(['Hmm... nothing.', 'Hen da na... (Strange)']), 1.4, 'grumble');
      this.setMode('routine');
    }
    return ['peer'];
  }

  do_search(dt) {
    this.lookYaw = Math.sin(this.modeT * 2.4) * 1.1;
    if (Math.random() < dt * 1.1) this.data.y = this.yaw + rand(-2.2, 2.2);
    if (this.data.y !== undefined) this.yaw = dampAngle(this.yaw, this.data.y, 7, dt);
    if (this.modeT > 3) {
      this.lookYaw = 0;
      this.setMode('routine');
    }
    return ['peer'];
  }

  do_giveup(dt) {
    if (this.data.x !== undefined) this.face(this.data.x, this.data.z, dt, 6);
    if (this.modeT > 2.1) this.setMode('routine');
    return [this.data.act || 'fist'];
  }
  do_tired() {
    if (this.modeT > 2.4) this.setMode('routine');
    return ['pant'];
  }

  do_perform(dt) {
    const d = this.data;
    const b = d.script[d.i];
    if (!b) {
      this.nextBeat();
      return null;
    }
    d.t += dt;
    let done = d.t >= (b.dur ?? 1);
    if (d.go) {
      const arrived = this.goTo(d.go[0], d.go[1], b.speed || this.def.run * 0.8, dt, b.arrive ?? 0.7);
      if (arrived) {
        if (b.wander && d.t < b.dur) d.go = b.wander(this);
        else done = true;
      }
    } else if (b.face) {
      const f = b.face(this);
      if (f) this.face(f[0], f[1], dt, 7);
    }
    if (b.spin) this.yaw += b.spin * dt;
    if (b.tick) b.tick(this, dt, d.t);
    if (this.mode !== 'perform' || this.data !== d) return null;
    if (done) {
      if (b.end) b.end(this);
      if (this.mode === 'perform' && this.data === d) this.nextBeat();
      return this.mode === 'perform' && this.data.script[this.data.i] ? [this.data.script[this.data.i].act] : null;
    }
    this.seated = !!b.seated;
    return [b.act];
  }

  do_limp(dt) {
    this.updateLimp(dt);
    return null;
  }
  do_getup() {
    const d = this.data;
    if (d.daze && this.modeT < d.daze) {
      if (Math.random() < 0.08) this.g.particles.stars(this.headTop(v1).x, v1.y + 0.1, v1.z, 1);
      return ['dazed'];
    }
    if (d.daze && !d.up) {
      d.up = true;
      this.setAct('getupBack');
      this.actT = 0.5; // already sitting
    }
    if (this.modeT > d.daze + (d.faceUp ? (d.daze ? 0.95 : 1.45) : 1.3)) {
      this.finishLimp();
      return null;
    }
    return [d.faceUp ? 'getupBack' : 'getupFront'];
  }

  do_blindrun(dt) {
    // something over their eyes: career about until they hit something
    const g = this.g;
    const d = this.data;
    d.dir += Math.sin(g.time * 2.3 + this.pos.x) * dt * 2.6 + rand(-1, 1) * dt * 3;
    const hit = this.careen(d.dir, d.speed || 3.1, dt);
    if (hit) {
      this.bonkInto(hit, 'blind');
      return null;
    }
    if (this.modeT > d.dur) {
      this.clearFace();
      this.perform([{ act: 'startle', dur: 0.5, say: pick(['Pwah!!', 'I can see!!', 'WHO DID THAT?!']) }], S.whoDidThat);
      return null;
    }
    return [d.act || 'blind'];
  }

  do_ridden(dt) {
    const g = this.g;
    const d = this.data;
    const p = g.player;
    const st = d.steer;
    if (st && st.mag) d.dir = dampAngle(d.dir, Math.atan2(st.x, st.z), 3.4, dt);
    else d.dir += Math.sin(g.time * 2.9) * dt * 2.2;
    d.dir += rand(-1, 1) * dt * 2.4;
    const hit = this.careen(d.dir, 4.3 + Math.sin(g.time * 3) * 0.6, dt);
    if (hit) {
      this.bonkInto(hit, 'ridden');
      return null;
    }
    const w = g.world.waterAt(this.pos.x, this.pos.z);
    if (w && !w.tiny && this.modeT > 0.4) {
      const f = this.forward(new THREE.Vector3());
      this.flop({ vel: new THREE.Vector3(f.x * 4, 3.4, f.z * 4), spin: { axis: new THREE.Vector3(f.z, 0, -f.x), rate: 5 }, after: (n) => n.perform(S.soaked(n), S.whoDidThat), cause: 'ridden' });
      g.mischief('rodeo', this.pos, { npc: this, points: 250, label: 'Rode into the drink!', silent: true });
      return null;
    }
    if (Math.random() < dt * 1.1) this.say(pick(['GET IT OFF!!', 'TASUKETE!! (HELP!!)', 'IT HAS MY HAIR!', 'I CAN\'T SEE!', 'WHY ME?!']), 1.3, 'shout');
    if (this.modeT > 7.5) {
      const f = this.forward(new THREE.Vector3());
      p.vel.set(0, 6, 0);
      this.flop({ vel: new THREE.Vector3(f.x * 3.6, 3, f.z * 3.6), spin: { axis: new THREE.Vector3(f.z, 0, -f.x), rate: 5 }, cause: 'ridden', after: (n) => n.perform(S.fellOver(n), S.whoDidThat) });
      return null;
    }
    return ['ridden'];
  }

  do_tug() {
    if (this.g.player.state !== 'tug') this.setMode('search');
    return ['tug'];
  }

  do_nabbed(dt) {
    // the officer marching you out of town at arm's length
    const g = this.g;
    this.goTo(-47.5, 26, this.def.walk * 1.5, dt, 1.5);
    if (Math.random() < dt * 0.6) this.say(pick(['Hold STILL!', 'You have the right to remain fluffy.', 'Straight back to the woods!', 'Ow! No biting!']), 1.6);
    if (this.modeT > 7.5) {
      g.escorted(this);
      this.setMode('giveup', { act: 'salute' });
    }
    return ['carry'];
  }

  do_boardBus(dt) {
    const d = this.data;
    if (d.bus.state !== 'stopped') {
      this.setMode('routine');
      return null;
    }
    if (this.goTo(d.x, d.z, this.def.walk * 1.7, dt, 0.7)) d.bus.takeAboard(this);
    return [null];
  }
  do_bus() {
    return null;
  }

  do_broken(dt) {
    // day comprehensively ruined
    const g = this.g;
    const p = g.player;
    const spot = this.pt(this.def.brokenAt || this.def.home);
    if (!this.data.there) {
      if (this.goTo(spot[0], spot[1], this.def.walk * 0.8, dt, 0.9) || this.modeT > 20) this.data.there = true;
      return ['holdHead'];
    }
    if (p && this.distTo(p) < 3.4 && this.canSee()) {
      if (!this.data.flinch) {
        this.data.flinch = 3;
        this.say(pick(['Not again... please...', 'IT\'S BACK!!', 'Take it! Take everything!']), 1.8, 'shout');
      }
      this.face(p.pos.x, p.pos.z, dt, 6);
      return ['tremble'];
    }
    this.data.flinch = Math.max(0, (this.data.flinch || 0) - dt);
    if (Math.random() < dt * 0.12) this.say(pick(this.def.lines.broken || ['Why...', 'My day...', 'I want to go home.']), 2.4, 'cry');
    if (Math.random() < dt * 3 && this.def.brokenAct === 'cry') g.particles.tears(this);
    return [this.def.brokenAct || 'sulk'];
  }

  // Run in a direction, blindly. Returns the collision if they ran into something solid.
  careen(dir, speed, dt) {
    this.yaw = dampAngle(this.yaw, dir, 7, dt);
    this.pos.x += Math.sin(this.yaw) * speed * dt;
    this.pos.z += Math.cos(this.yaw) * speed * dt;
    const bx = this.pos.x;
    const bz = this.pos.z;
    if (this.g.smashAt(this.pos.x, this.pos.z, 0.55, speed, this.vel)) return { nx: -Math.sin(this.yaw), nz: -Math.cos(this.yaw), smashed: true };
    const hit = this.g.world.resolve(this.pos, this.radius, 0.45);
    this.pos.y = this.g.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.1, 0.5);
    if (hit && this.modeT > 0.35) {
      const into = -(Math.sin(this.yaw) * hit.nx + Math.cos(this.yaw) * hit.nz);
      if (into > 0.55) return hit;
      this.yaw += 0.1;
      if (this.data.dir !== undefined) this.data.dir += (Math.random() < 0.5 ? 1 : -1) * dt * 9;
    }
    void bx;
    void bz;
    return null;
  }

  bonkInto(hit, how) {
    const g = this.g;
    g.audio.sfx('bonkWall', this.pos, 1);
    g.shake(0.35);
    g.ui.comic(this.headTop(v2), 'ゴンッ!', 'bonk');
    g.particles.stars(this.pos.x, this.pos.y + 1.5, this.pos.z, 7);
    const back = new THREE.Vector3(hit.nx, 0, hit.nz);
    this.clearFace();
    this.suffer('wall', 14, 'Ran headlong into something solid');
    g.mischief('bonkwall', this.pos, { npc: this, points: how === 'ridden' ? 220 : 140, label: 'BONK!', silent: true });
    g.events.emit('bonkWall', { npc: this, how });
    this.flop({ vel: back.clone().multiplyScalar(2.6).setY(2.2), spin: { axis: new THREE.Vector3(back.z, 0, -back.x), rate: 5 }, cause: 'wall', min: 1.6, after: (n) => n.perform(S.seeingStars(n), S.whoDidThat) });
  }

  // ------------------------------------------------------------------ senses
  eyeY() {
    return this.pos.y + this.height * 0.92;
  }
  visionRange() {
    let r = this.def.vision * this.diff.vision * (1 + this.grudge * 0.1);
    if (this.sleeping) r *= 0.1;
    if (this.id === 'grandma' && !this.hat) r *= 0.25; // no glasses
    if (this.mode === 'routine' && this.curStep.bath) r *= 0.8;
    return r;
  }
  canSee(full = false) {
    const g = this.g;
    const p = g.player;
    if (!p || p.state === 'drain' || p.state === 'caught' || p.invisible) return false;
    if (['limp', 'getup', 'blindrun', 'ridden', 'bus'].includes(this.mode)) return false;
    const d = this.distTo(p);
    if (p.hidden && d > 1.2) return false;
    const range = this.visionRange() * (full ? 1.4 : 1) * Math.max(0.4, p.visibility);
    if (d > range) return false;
    if (d > 1.1 && !full) {
      const wide = ['investigate', 'search', 'lookback'].includes(this.mode) ? 1.25 : 1;
      if (angleOff(this.yaw + this.lookYaw, this.pos.x, this.pos.z, p.pos.x, p.pos.z) > this.def.fov * wide) return false;
    }
    return g.world.losClear(this.pos.x, this.eyeY(), this.pos.z, p.pos.x, p.pos.y + 0.4, p.pos.z);
  }
  canSeePoint(x, y, z, range = 12, wide = 1) {
    if (this.sleeping || this.busyMode) return false;
    const d = dist2d(this.pos.x, this.pos.z, x, z);
    if (d > range * this.diff.vision) return false;
    if (d > 1.5 && angleOff(this.yaw + this.lookYaw, this.pos.x, this.pos.z, x, z) > this.def.fov * wide) return false;
    return this.g.world.losClear(this.pos.x, this.eyeY(), this.pos.z, x, y + 0.3, z);
  }

  perceive(dt) {
    const g = this.g;
    const p = g.player;
    if (!p || PRIORITY[this.mode] >= 6 || this.mode === 'broken') return;
    if (this.canSee()) {
      this.sinceSaw = 0;
      const d = this.distTo(p);
      let rate = (0.75 + 2.3 * (1 - d / Math.max(1, this.visionRange()))) * this.diff.aware;
      const still = p.hsp < 0.25 && !p.action && !p.peeing;
      const mine = p.held && (p.held.owner === this.id || p.held.def.special);
      if (still && !mine) rate *= this.mode === 'lookback' ? 0.12 : 0.28; // freeze!
      else if (p.sneaking) rate *= 0.6;
      if (mine) rate *= 2.2;
      if (p.peeing || (p.action && p.action.kind === 'poop')) rate *= 2;
      if (['investigate', 'search', 'lookback'].includes(this.mode)) rate *= 1.35;
      if (g.heat >= 2) rate *= 1.3;
      this.awareness = Math.min(1.1, this.awareness + dt * rate);
      if (this.awareness >= 1 && this.noticeCD <= 0) this.notice(mine);
    } else this.awareness = Math.max(0, this.awareness - dt * 0.4);
    // glance toward whatever they're half-aware of
    if (this.mode === 'routine' && this.awareness > 0.22) {
      const want = wrapAngle(yawTo(this.pos.x, this.pos.z, p.pos.x, p.pos.z) - this.yaw);
      this.lookYaw = damp(this.lookYaw, clamp(want, -1.1, 1.1), 7, dt);
    } else if (this.mode === 'routine') this.lookYaw = damp(this.lookYaw, 0, 4, dt);

    this.chore -= dt;
    if (this.chore > 0 || this.sleeping) return;
    this.chore = 0.6;
    if (PRIORITY[this.mode] < 3) {
      const it = this.findMine();
      if (it) {
        if (Math.random() < 0.6) this.say(pick([`My ${it.name.toLowerCase()}!`, 'Now how did that get there?', 'Mou...']), 1.7, 'grumble');
        this.interrupt('retrieve', { item: it });
        return;
      }
    }
    if (PRIORITY[this.mode] < 2) {
      for (const f of g.fixtures) {
        if (!f.needsTidy || !f.needsTidy(this)) continue;
        if (f.tidyClaim && f.tidyClaim !== this && f.tidyClaim.mode === 'tidy') continue;
        if (!this.canSeePoint(f.pos.x, f.pos.y || 0, f.pos.z, 13, 1.3)) continue;
        f.tidyClaim = this;
        this.interrupt('tidy', { f });
        break;
      }
    }
  }

  findMine() {
    const g = this.g;
    for (const it of g.items.items) {
      if (it.owner !== this.id || it.stashed) continue;
      if (it.state !== 'rest' && !(it.state === 'float' && g.world.waterAt(it.pos.x, it.pos.z)?.walkable)) continue;
      if (!it.isHatOf && it.atHome()) continue;
      if (g.time - it.lastDisplaced < 0.8 || g.inHideout(it.pos.x, it.pos.z) || it.pos.y > 2.2) continue;
      if (dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) > 15) continue;
      if (!this.canSeePoint(it.pos.x, it.pos.y, it.pos.z, it.isHatOf ? 9 : 14, 1.25)) continue;
      return it;
    }
    return null;
  }

  notice(mine) {
    const g = this.g;
    const p = g.player;
    this.awareness = 0.5;
    this.noticeCD = 2.6;
    const d = this.distTo(p);
    g.events.emit('spotted', { npc: this });
    const rude = p.peeing || (p.action && p.action.kind === 'poop');
    const wrecking = p.action && ['tear', 'rummage', 'pull'].includes(p.action.kind);
    const loot = p.held && p.held.owner && g.heat >= 0.8;
    const cross = this.grudge >= 1 || g.heat >= 1.8;
    const law = this.def.officer && (g.heat >= 1 || rude || wrecking || loot);
    if (mine || law || (cross && d < 9) || (wrecking && d < 5)) this.alarm(mine ? 'thief' : 'shoo');
    else if (rude) {
      // not their problem, but they'll be telling people about it
      this.interrupt('watch', { act: pick(['horror', 'point', 'holdNose']) });
      this.say(pick(['Is it... is it going right THERE?', 'Nature is disgusting.', 'Oh no. Oh NO.', "I'm trying to have a nice day!", 'There are toilets!!']), 2.2, 'shout');
      this.setIcon('!', 1.2);
    } else if (loot || wrecking) {
      this.interrupt('watch', { act: 'point' });
      this.say(pick(['Thief! THIEF!', "That's not yours!", 'Dorobou!! (Thief!)']), 1.9, 'shout');
      g.heat = Math.min(3, g.heat + 0.15);
      const o = g.npcById(p.held && p.held.owner);
      if (o && o !== this) o.hear(p.pos.x, p.pos.z, 'bark', p, 0.5);
    } else {
      this.setIcon('?', 1.2);
      if (Math.random() < 0.5) this.say('spot', 1.8);
      this.interrupt('watch', {});
    }
  }

  // The beat between seeing you and coming for you.
  alarm(reason) {
    const g = this.g;
    if (this.fearT > 0) return;
    // three's company: past that, bystanders stay bystanders. And everyone gets a breather after a shove.
    if (reason !== 'thief' && !this.def.officer && (g.graceT > 0 || g.chasers.size >= 3)) {
      if (this.mode !== 'watch') this.interrupt('watch', { act: 'point' });
      return;
    }
    if (!this.interrupt('alert', { reason })) return;
    this.setIcon('!', 1.4);
    g.audio.sfx('alarm', this.pos, 1);
    this.rig.jolt('hop', 0.8);
    this.dropHeld(true);
    this.setProp(this.def.officer ? 'net' : null);
  }
  do_alert(dt) {
    const p = this.g.player;
    this.face(p.pos.x, p.pos.z, dt, 14);
    if (this.modeT > 0.5) this.startChase(this.data.reason);
    return ['point'];
  }

  startChase(reason) {
    const g = this.g;
    const p = g.player;
    if (this.fearT > 0) return;
    if (!this.can('chase')) return;
    this.setMode('chase', { reason, t: 0, seen: p.pos.clone(), seenT: g.time, stamina: this.def.stamina * this.diff.stamina * (1 + this.grudge * 0.12), below: 0 });
    this.say(reason === 'thief' ? 'thief' : 'shoo', 2);
    if (this.def.officer) g.audio.sfx('whistle', this.pos, 1);
    g.onChaseStart(this);
    for (const o of g.npcs) {
      if (o === this || !o.active || o.ruined) continue;
      const d = this.distTo(o);
      if (d < (this.def.loud ? 17 : 11)) {
        o.awareness = Math.max(o.awareness, 0.55);
        if (o.def.officer && g.heat >= 1) o.interrupt('investigate', { x: p.pos.x, z: p.pos.z, run: true, dur: 3 });
      }
    }
  }

  do_chase(dt) {
    const g = this.g;
    const p = g.player;
    const c = this.data;
    c.t += dt;
    const sees = this.canSee(true);
    if (sees) {
      c.seen.copy(p.pos);
      c.seenT = g.time;
      this.sinceSaw = 0;
    }
    if (p.state === 'caught' || p.state === 'carried') {
      this.setMode('watch');
      return null;
    }
    if (c.t > c.stamina) {
      this.setMode('tired');
      this.say('giveup', 2);
      this.setIcon('💦', 2);
      g.onEscape(this, 'tired', c.t);
      return ['pant'];
    }
    if (dist2d(p.pos.x, p.pos.z, -50.5, 34.5) < 7) {
      if (dist2d(this.pos.x, this.pos.z, -50.5, 34.5) < 13) {
        this.say(pick(["I'm not going in there...", 'Too many bugs in that bamboo!']), 2, 'grumble');
        this.setMode('giveup', { x: p.pos.x, z: p.pos.z });
        g.onEscape(this, 'home', c.t);
        return ['fist'];
      }
    }
    if (p.state === 'drive') {
      this.setMode('giveup', { x: p.pos.x, z: p.pos.z });
      return ['fist'];
    }
    if (p.unreachable && sees) {
      if (this.goTo(p.pos.x, p.pos.z, this.def.run * 0.8, dt, 1.6)) {
        c.below += dt;
        this.face(p.pos.x, p.pos.z, dt, 8);
        this.rig.jolt('hop', dt * 3);
        if (c.below > 3) {
          this.say('giveup', 2);
          this.setMode('giveup', { x: p.pos.x, z: p.pos.z });
          g.onEscape(this, 'up', c.t);
        }
        return ['fist'];
      }
      return ['chaseRun'];
    }
    if (g.time - c.seenT > 1.3 || p.state === 'drain') {
      if (this.goTo(c.seen.x, c.seen.z, this.def.run * 0.85, dt, 0.8) || g.time - c.seenT > 6) {
        this.setIcon('?', 2);
        this.setMode('search');
        g.onEscape(this, 'hid', c.t);
        return ['peer'];
      }
      return [null];
    }
    this.goTo(p.pos.x, p.pos.z, this.def.run * this.diff.speed * (c.t < 0.7 ? 1.1 : 1), dt, 0.1, true);
    const d = this.distTo(p);
    const level = Math.abs(p.pos.y - this.pos.y) < 0.9;
    if (d < 0.78 && level && !p.unreachable && p.state !== 'stunned' && p.state !== 'leap') {
      this.nab();
      return null;
    }
    // close enough to gamble on a dive?
    if (d < 2.5 && d > 1.05 && level && this.lungeCD <= 0 && p.hsp > 3 && !p.held?.heavy) {
      this.lungeCD = rand(4, 6.5);
      this.setMode('lunge', { t: 0, keep: c });
      return ['windupLunge'];
    }
    return ['chaseRun'];
  }

  do_lunge(dt) {
    const g = this.g;
    const p = g.player;
    const d = this.data;
    if (!d.dove) {
      this.face(p.pos.x + p.vel.x * 0.16, p.pos.z + p.vel.z * 0.16, dt, 10);
      this.pos.x += Math.sin(this.yaw) * this.def.run * 0.8 * dt;
      this.pos.z += Math.cos(this.yaw) * this.def.run * 0.8 * dt;
      this.collide();
      if (!d.told) {
        d.told = true;
        g.audio.sfx('lungeTell', this.pos, 1);
      }
      if (this.modeT > 0.3) {
        // launch!
        d.dove = true;
        const f = this.forward(new THREE.Vector3());
        const caught = this.distTo(p) < 1.0;
        if (caught && !p.unreachable) {
          this.nab();
          return null;
        }
        this.g.audio.voice(this.def.voice, 'shout', this.pos);
        this.flop({
          vel: new THREE.Vector3(f.x * 6.8, 2.6, f.z * 6.8), spin: { axis: new THREE.Vector3(f.z, 0, -f.x), rate: 4.6 }, cause: 'dive', min: 0.95, slippery: true,
          after: (n) => {
            n.suffer('dive', 8, 'Dived for a monkey. Got pavement.');
            if (n.canSee(true) && Math.random() < 0.6) n.startChase('shoo');
            else n.perform([{ act: 'stomp', dur: 1.4, say: pick(['SO CLOSE!', 'Kuso!!', 'Slippery little...!']) }]);
          },
        });
        this.data.dive = true;
        this.data.watch = 0.5;
        g.divers.push({ n: this, t: 0.55, got: false });
      }
      return ['windupLunge'];
    }
    return null;
  }

  // Got you. What happens next depends on what you're holding and who they are.
  nab() {
    const g = this.g;
    const p = g.player;
    const d = this.distTo(p) || 1;
    const nx = (p.pos.x - this.pos.x) / d;
    const nz = (p.pos.z - this.pos.z) / d;
    g.onChaseEnd(this);
    if (p.held && !p.held.heavy && !p.held.def.stink) {
      this.setMode('tug', {});
      this.say(pick(['LET GO!', 'Give it BACK!', 'Hanase!! (Let go!!)']), 2, 'shout');
      p.startTug(this, p.held);
      g.events.emit('tugStart', { npc: this });
      return;
    }
    if (this.def.officer) {
      this.setMode('nabbed');
      this.say('caught', 2.2, 'shout');
      p.startCarried(this);
      g.audio.sfx('nab', this.pos, 1);
      return;
    }
    if (p.held) {
      const it = p.held;
      if (it.heavy) p.putDown(true);
      else p.dropLoose(2);
    }
    // the boot
    p.stun(0.85, nx * 8.5, nz * 8.5);
    g.audio.sfx('shove', p.pos, 1);
    g.shake(0.4);
    g.score.breakCombo();
    g.events.emit('caughtBy', { npc: this });
    g.graceT = 4.5;
    for (const o of [...g.chasers]) if (o !== this && !o.def.officer) o.setMode('watch', {});
    this.grudge = Math.max(0, this.grudge - 1);
    this.say('shoo', 1.6);
    this.rig.sPel.kick(3, -7);
    this.setMode('giveup', { x: p.pos.x, z: p.pos.z });
  }

  tugResult(how, p) {
    const g = this.g;
    const d = this.distTo(p) || 1;
    const back = new THREE.Vector3((this.pos.x - p.pos.x) / d, 0, (this.pos.z - p.pos.z) / d);
    if (how === 'won') {
      this.setMode('return', { item: this.held });
      this.say(pick(['HA! Got it!', 'Nice try, furball!']), 1.8, 'happy');
      return;
    }
    g.audio.sfx('snap', this.pos, 1);
    this.flop({ vel: new THREE.Vector3(back.x * 4.2, 3, back.z * 4.2), spin: { axis: new THREE.Vector3(back.z, 0, -back.x), rate: 6 }, cause: 'tug', after: (n) => n.perform(S.fellOver(n), S.whoDidThat) });
  }

  lostPrisoner() {
    const f = this.forward(new THREE.Vector3());
    this.suffer('wriggle', 14, 'The prisoner wriggled free');
    this.g.mischief('wriggle', this.pos, { npc: this, points: 150, label: 'Slipped free!', silent: true });
    this.flop({ vel: new THREE.Vector3(f.x * 2.6, 2.4, f.z * 2.6), spin: { axis: new THREE.Vector3(f.z, 0, -f.x), rate: 4.4 }, cause: 'wriggle', after: (n) => n.startChase('shoo') });
  }

  // ------------------------------------------------------------------ hearing
  hear(x, z, kind, src, frac) {
    if (!this.active || PRIORITY[this.mode] >= 4) return;
    const loud = ['crash', 'bell', 'taiko', 'bin', 'splash', 'bark', 'clatter'].includes(kind);
    if (this.sleeping) {
      if (loud && frac < 0.8) {
        this.perform([{ act: 'startle', dur: 0.9, say: 'FUGA?!', icon: '!' }], (n) => n.setMode('investigate', { x, z, dur: 2 }));
      }
      return;
    }
    if (!loud) {
      this.awareness = Math.min(0.95, this.awareness + 0.16 * (1 - frac));
      if (this.mode === 'routine' && this.stepPhase === 'do' && this.awareness > 0.35) this.lbT = Math.min(this.lbT, 0.25);
      return;
    }
    if (PRIORITY[this.mode] <= 2) {
      this.setIcon('?', 1.6);
      this.interrupt('investigate', { x, z, run: ['crash', 'bell', 'taiko'].includes(kind), dur: 2.6 });
    }
  }

  onBark(p, d, radius) {
    const g = this.g;
    if (this.busyMode || this.mode === 'bus') return;
    const calm = this.mode !== 'chase' && this.mode !== 'alert';
    const seen = this.canSee(true);
    const away = new THREE.Vector3(this.pos.x - p.pos.x, 0, this.pos.z - p.pos.z).normalize();
    if (p.c.barkKind === 'hiss') {
      if (!seen) {
        if (calm) this.hear(p.pos.x, p.pos.z, 'bark', p, d / radius);
        return;
      }
      if (g.time < (this.hissImmune || 0)) {
        if (Math.random() < 0.5) this.say(pick(["You don't scare me!", 'Not falling for that twice!']), 1.4);
        return;
      }
      this.hissImmune = g.time + 14;
      this.fearT = 3;
      this.perform([
        { act: 'startle', dur: 0.35, icon: '!' },
        { act: 'scared', dur: 1.6, say: pick(['Eek! It might bite!', 'N-nice raccoon...']), go: [this.pos.x + away.x * 3.4, this.pos.z + away.z * 3.4], speed: 2.4 },
      ]);
      this.suffer('hiss', 6, 'Hissed at');
      g.mischief('scare', this.pos, { npc: this, points: 60, label: 'Hisss!', silent: true });
      return;
    }
    if (!calm) return;
    const close = d < 2.6;
    const dropped = this.held;
    const surprise = !seen || this.sleeping;
    g.mischief('scare', this.pos, { npc: this, points: close && surprise ? 110 : 60, label: close && surprise ? 'Jumped out of their skin!' : 'Startled!', silent: true });
    if (dropped) g.events.emit('npcDrop', { npc: this, item: dropped });
    if (close && surprise) {
      this.suffer('jumpscare', 12, 'Screamed at from behind');
      if (Math.random() < 0.65) {
        this.rig.jolt('hop', 2);
        this.topple(away, 0.85, (n) => n.perform(S.fellOver(n), S.whoDidThat), { cause: 'scare' });
        this.g.audio.voice(this.def.voice, 'scream', this.pos);
        return;
      }
    } else this.suffer('bark', 5, 'Screeched at');
    this.perform([{ act: 'startle', dur: 0.95, icon: '!', say: pick(['HIII!!', 'Uwaa!', 'KYAA!']) }], S.whoDidThat);
  }

  witness(kind, pos, opts) {
    const g = this.g;
    if (!this.active || this.busyMode || this.ruined) return false;
    const mine = opts.owner === this.id;
    const sees = this.canSeePoint(pos.x, pos.y || 0, pos.z, opts.loud ? 15 : 11, 1.2) || (mine && this.canSee());
    if (!sees) return false;
    this.grudge = Math.min(3, this.grudge + (mine ? 0.8 : 0.35));
    if (this.mode === 'chase' || this.mode === 'alert') return true;
    if (this.canSee(true) && (mine || this.def.officer || (g.heat >= 1.8 && this.grudge >= 1))) this.alarm(mine ? 'thief' : 'shoo');
    else if (this.canSee(true)) {
      this.interrupt('watch', { act: pick(['point', 'horror', 'shrug']) });
      this.setIcon('!', 1.2);
    } else {
      this.setIcon('!', 1.2);
      this.interrupt('investigate', { x: pos.x, z: pos.z, run: true, dur: 2.4 });
    }
    return true;
  }

  // ================================================================== being hit, soiled, robbed
  headTop(out = new THREE.Vector3()) {
    const h = this.rig.J.head;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const k = this.scale;
    return out.set(this.pos.x + (c * h.x + s * h.z) * k, this.pos.y + h.y * k + 0.11, this.pos.z + (-s * h.x + c * h.z) * k);
  }

  hitZone(x, y, z, r) {
    if (this.mode === 'bus') return null;
    if (this.isDown) return dist2d(x, z, this.pos.x, this.pos.z) < 0.6 + r && y < this.pos.y + 0.7 ? 'body' : null;
    this.headTop(v1);
    v1.y -= 0.12;
    if (v1.distanceTo(v2.set(x, y, z)) < 0.24 + r) return 'head';
    if (dist2d(x, z, this.pos.x, this.pos.z) > 0.3 + r) return null;
    if (y > v1.y - 0.1 || y < this.pos.y - 0.1) return null;
    return y < this.pos.y + 0.62 * this.scale ? 'legs' : 'body';
  }

  // Returns true if the item was consumed / stuck, false to let it bounce off.
  onHitByItem(it, sp, zone, dir) {
    const g = this.g;
    const kind = it.def.hit || 'bonk';
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    g.hitStop(sp > 11 ? 0.075 : 0.045);
    g.shake(0.16 + sp * 0.012);
    const fromFront = angleOff(this.yaw, 0, 0, -dir.x, -dir.z) < 1.4;
    this.rig.jolt(fromFront ? 'hitBack' : 'hit', 1);
    g.events.emit('hitNpc', { npc: this, item: it, zone, onHead: zone === 'head', fromHigh: !!it.fromHigh });
    const pts = (n, label) => g.mischief('hit', this.pos, { npc: this, points: it.fromHigh ? n * 1.5 : n, label: it.fromHigh ? label + ' (from above!)' : label, silent: true });
    this.grudge = Math.min(3, this.grudge + 0.7);
    if (this.isDown) {
      g.audio.sfx('bonk', this.pos, 1);
      pts(60, 'Kicked while down!');
      return false;
    }
    switch (kind) {
      case 'splat': {
        g.items.splat(it, true);
        g.particles.goo(it.pos.x, it.pos.y, it.pos.z, 22, it.def.splat);
        this.stain(zone, it.def.splat[0], it.def.nasty ? 1.25 : 1);
        if (it.def.nasty) {
          this.poopy = 40;
          pts(260, 'DIRECT HIT!');
          g.ui.comic(this.headTop(v2), 'ベチャッ!', 'splat');
          this.suffer('flung', 26, 'Hit in the face with... oh no');
          g.events.emit('poopHit', { npc: this, zone });
          this.perform(S.poopHit(this, zone), S.whoDidThat);
        } else {
          pts(110, 'Splat!');
          g.ui.comic(this.headTop(v2), 'ベチャ!', 'splat');
          this.suffer('splat', 13, `Wearing ${it.name.toLowerCase()}`);
          this.perform([{ act: 'blind', dur: 0.8, sfx: 'splat' }, { act: 'gag', dur: 0.7, say: pick(['My FACE!', 'It\'s in my NOSE!', 'Yada!!']) }], S.whoDidThat);
        }
        return true;
      }
      case 'slap': {
        // a full-bodied fish to the chops: spins them like a top
        g.audio.sfx('fishSlap', this.pos, 1);
        g.ui.comic(this.headTop(v2), 'ビターン!', 'slap');
        g.particles.stars(this.pos.x, this.pos.y + 1.5, this.pos.z, 6);
        pts(180, 'Fish slap!');
        this.suffer('fish', 18, 'Slapped with a fish');
        g.events.emit('fishSlap', { npc: this, item: it });
        this.perform([{ act: 'panicRun', dur: 0.75, spin: 19, voice: 'scream' }], (n) => n.topple(flat, 0.9, (m) => m.perform(S.seeingStars(m), S.whoDidThat), { cause: 'fish' }));
        return false;
      }
      case 'octopus': {
        pts(240, 'Face hugger!');
        g.audio.sfx('squelch', this.pos, 1);
        this.suffer('octopus', 24, 'Had an octopus on their face');
        g.events.emit('octopus', { npc: this });
        this.putOnFace(it, [0, -0.06, 0.13], [1.35, 0, 0]);
        g.particles.ink(this);
        this.interrupt('blindrun', { dir: this.yaw, dur: 5.5, speed: 3.6, act: 'swat' });
        this.say('IT\'S SUCKING MY FACE!!', 2.2, 'scream');
        return true;
      }
      case 'bucket': {
        pts(240, 'Bucket head!');
        g.audio.sfx('bucketHead', this.pos, 1);
        this.suffer('bucket', 20, 'Wore a bucket');
        g.events.emit('bucketHead', { npc: this, item: it, fromHigh: it.fromHigh });
        this.putOnFace(it, [0, 0.03, 0], [Math.PI, 0, 0]);
        this.interrupt('blindrun', { dir: this.yaw, dur: 5.5, speed: 2.6, act: 'blind' });
        this.say('Who turned out the lights?!', 2.2, 'muffled');
        return true;
      }
      case 'blind': {
        pts(130, 'Peekaboo!');
        g.audio.sfx('impact:soft', this.pos, 1);
        this.suffer('blind', 12, `Blinded by ${it.name.toLowerCase()}`);
        this.putOnFace(it, [0, -0.12, 0.1], [0.25, 0, 0]);
        this.interrupt('blindrun', { dir: this.yaw, dur: 3, speed: 2.8, act: 'blind' });
        this.say('Mmmph?!', 1.4, 'muffled');
        return true;
      }
      case 'stick': {
        pts(80, 'Stuck!');
        this.putOnFace(it, [0.1, 0.0, 0.08], [0, 0, 0.7]);
        this.data.stuck = it;
        this.suffer('dango', 8, 'Has a dango stuck to their face');
        this.perform([{ act: 'startle', dur: 0.4 }, { act: 'lookaround', dur: 1.2, say: '...what is that smell?', mood: 'talk' }], S.whoDidThat);
        return true;
      }
      case 'crash':
        g.items.shatter(it);
        pts(190, 'CRASH!');
        g.particles.stars(this.pos.x, this.pos.y + 1.5, this.pos.z, 9);
        this.suffer('crash:' + it.type, 20, `${it.name} to the ${zone === 'head' ? 'head' : 'ribs'}`);
        this.topple(flat, 1.05, (n) => n.perform(S.seeingStars(n), S.whoDidThat), { cause: 'crash', hat: true });
        return true;
      case 'hive':
        g.releaseBees(it, this);
        return true;
      case 'soft':
        this.setIcon('?', 1);
        this.perform([{ act: 'startle', dur: 0.5 }], S.whoDidThat);
        return false;
      default: {
        g.audio.sfx('bonk', this.pos, 1);
        g.ui.comic(this.headTop(v2), zone === 'head' ? 'ゴンッ!' : 'ドスッ!', 'bonk');
        const hard = zone === 'head' && (sp > 12 || it.fromHigh || it.weight === 'medium');
        pts(hard ? 150 : 90, hard ? 'Out cold!' : 'Bonk!');
        this.suffer('bonk', hard ? 15 : 9, `Bonked by a ${it.name.toLowerCase()}`);
        if (hard) {
          g.particles.stars(this.pos.x, this.pos.y + 1.5, this.pos.z, 8);
          this.topple(flat, 0.85, (n) => n.perform(S.seeingStars(n), S.whoDidThat), { cause: 'bonk', hat: true, back: true });
        } else if (zone === 'legs') this.topple(flat.multiplyScalar(-1), 0.7);
        else this.perform([{ act: 'startle', dur: 0.4, say: pick(this.def.lines.hit || ['ITAI!!', 'OW!']) }, { act: 'coverHead', dur: 0.7 }], S.whoDidThat);
        return false;
      }
    }
  }

  putOnFace(it, off, rot) {
    this.clearFace();
    this.onFace = it;
    it.holdOn(this, () => this.rig.headG, { off, rot });
  }
  clearFace() {
    const it = this.onFace;
    this.onFace = null;
    if (!it || it.state !== 'held' || it.heldBy !== this) return;
    it.release(v2.set(rand(-1.5, 1.5), 3.2, rand(-1.5, 1.5)));
    it.spin.set(rand(-6, 6), 0, rand(-6, 6));
    it.lastDisplaced = this.g.time;
  }

  stain(zone, color, size = 1) {
    if (this.stains.length > 5) this.stains.shift().remove();
    this.stains.push(new Stain(this.rig, zone, color, size));
  }
  clean() {
    for (const s of this.stains) s.remove();
    this.stains = [];
    this.poopy = 0;
    this.rig.tintLegs(null);
  }

  // Warm rain.
  peedOn(dt, zone, high) {
    const g = this.g;
    if (this.mode === 'bus' || !this.active) return;
    this.pee += dt;
    this.peeCD = 0.6;
    if (this.isDown || ['ridden', 'blindrun', 'tug', 'nabbed'].includes(this.mode)) {
      if (this.pee > 0.6) {
        this.pee = -2;
        this.rig.tintLegs('#d9c36a');
        this.suffer('peed', 24, 'Got rained on. Not by the sky.');
        g.mischief('peed', this.pos, { npc: this, points: 220, label: 'Insult to injury!', silent: true });
        g.events.emit('peedOn', { npc: this, high });
      }
      return;
    }
    if (!this.peeing) {
      if (this.mode === 'perform' && this.data.pee) return;
      this.peeing = true;
      const n = this;
      const lines = high ? ['Hm? Rain?', 'Ame...? (Rain...?)', 'The forecast said sunny...'] : ['...?', '...why is my leg warm?'];
      this.perform([
        { act: high ? 'rainPalm' : 'slowRealise', dur: high ? 2.1 : 1.15, say: pick(lines), mood: 'talk', sayDur: 1.6, tick: (m, h, t) => {
          if (n.pee > (high ? 0.85 : 0.7) && t > (high ? 1.35 : 0.8)) n.data.t = 99;
        } },
        { act: 'startle', dur: 0.01, start: () => {
          n.peeing = false;
          if (n.pee < 0.35) {
            n.setMode('routine');
            return;
          }
          n.pee = 0;
          n.rig.tintLegs('#d9c36a');
          n.suffer('peed', 24, high ? 'It was not rain' : 'Mistaken for a lamp post');
          g.mischief('peed', n.pos, { npc: n, points: high ? 300 : 220, label: high ? 'That\'s no rain cloud!' : 'Marked!', silent: true });
          g.events.emit('peedOn', { npc: n, high });
          n.perform(S.peeFreak(n, high), S.whoDidThat);
        } },
      ]);
      this.data.pee = true;
    }
  }

  poopedOn() {
    const g = this.g;
    g.audio.sfx('plop', this.pos, 1);
    this.stain('hat', '#7b5638', 1.5);
    this.poopy = 60;
    this.suffer('poopHat', 34, 'Used as a toilet');
    g.mischief('poopHat', this.pos, { npc: this, points: 400, label: 'A NEW HAT!', silent: true });
    g.events.emit('poopHat', { npc: this });
    this.perform([{ act: 'slowRealise', dur: 0.9, say: '...', mood: 'talk' }, { act: 'rainPalm', dur: 0.9 }, ...S.poopHit(this, 'head').slice(1)], S.whoDidThat);
  }

  onHatStolen(it, p) {
    const g = this.g;
    this.suffer('hat:' + it.type, it.type === 'wig' ? 32 : 16, it.type === 'wig' ? 'EVERYONE saw the wig come off' : `Lost ${this.hisHer} ${it.name.toLowerCase()}`);
    g.mischief('hat', this.pos, { npc: this, item: it, points: it.def.value, label: it.type === 'wig' ? 'IT\'S A WIG!!' : 'Yoink!', silent: true });
    g.events.emit('hatStolen', { npc: this, item: it });
    it.stolen = true;
    it.touched = true;
    g.heat = Math.min(3, g.heat + 0.25);
    if (it.type === 'wig') g.gasp(this, 'laugh');
    this.perform(S.hatGone(this, it), (n) => (n.id === 'grandma' ? n.setMode('search') : n.canSee(true) ? n.startChase('thief') : n.setMode('search')));
  }

  canPants() {
    return !!this.def.trousers && !this.rig.trousersDown && !this.busyMode && !this.isDown && !(this.mode === 'routine' && this.seated && this.stepPhase === 'do');
  }
  pantsed() {
    const g = this.g;
    this.rig.setTrousersDown(true);
    this.suffer('pants', 28, 'Boxers revealed to the whole town (hearts)');
    g.mischief('pants', this.pos, { npc: this, points: 260, label: 'I see London...!', silent: true });
    g.events.emit('pantsed', { npc: this });
    g.gasp(this, 'laugh');
    this.perform(S.pantsDown(this), (n) => (n.canSee(true) ? n.startChase('shoo') : n.setMode('search')));
  }
  pantsUp() {
    this.rig.setTrousersDown(false);
  }

  canBeRidden() {
    return this.active && !this.isDown && !['ridden', 'tug', 'nabbed', 'bus', 'boardBus'].includes(this.mode) && !(this.mode === 'routine' && this.stepPhase === 'do' && this.curStep.bath);
  }
  startRidden(p) {
    const g = this.g;
    this.dropHeld(true);
    this.setProp(null);
    this.setMode('ridden', { dir: this.yaw, steer: null });
    this.suffer('ridden', 22, `Had a ${this.species} on ${this.hisHer} head`);
    g.mischief('ride', this.pos, { npc: this, points: 180, label: 'Giddy up!', silent: true });
    this.g.audio.voice(this.def.voice, 'scream', this.pos);
    g.gasp(this, 'laugh');
    void p;
  }
  endRidden(crashed) {
    if (this.mode !== 'ridden') return;
    if (!crashed) this.perform([{ act: 'dazed', dur: 0.01 }, { act: 'panicRun', dur: 1.2, spin: 7 }], S.whoDidThat);
  }
  steer(mv) {
    if (this.mode === 'ridden') this.data.steer = mv;
  }

  // A small furry thing just barrelled through their legs.
  bumped(p) {
    if (this.bumpCD > 0 || this.busyMode || this.mode === 'bus') return;
    const sp = p.hsp;
    if (sp < 5.6) return;
    this.bumpCD = 2.5;
    if (this.mode === 'chase' || this.mode === 'alert') return;
    const g = this.g;
    const dir = new THREE.Vector3(-p.vel.x / sp, 0, -p.vel.z / sp);
    g.audio.sfx('bonk', this.pos, 0.8);
    g.hitStop(0.05);
    this.suffer('tripped', 11, 'Knocked flying by something small and fast');
    g.mischief('trip', this.pos, { npc: this, points: 110, label: 'Strike!', silent: true });
    g.events.emit('tripped', { npc: this });
    this.topple(dir, 0.95);
  }

  stung() {
    const g = this.g;
    if (this.busyMode && this.mode !== 'perform') return;
    if (this.beeT > g.time) return;
    this.beeT = g.time + 12;
    this.suffer('bees', 24, 'Bees. So many bees.');
    g.events.emit('bees', { npc: this });
    g.mischief('bees', this.pos, { npc: this, points: 240, label: 'BEES!', silent: true });
    const w = g.nearestWater(this.pos.x, this.pos.z);
    this.perform([
      { act: 'swat', dur: 0.7, say: 'HACHI DA!! (BEES!!)', loud: true },
      { act: 'swat', dur: 9, go: [w[0], w[1]], speed: this.def.run * 0.95, arrive: 0.9, tick: (n) => Math.random() < 0.03 && n.say(pick(['OW! OW! OW!', 'NOT THE FACE!', 'Itai itai itai!']), 0.9) },
      { act: 'panicRun', dur: 0.01, start: (n) => {
        const a = yawTo(n.pos.x, n.pos.z, w[2], w[3]);
        n.flop({ vel: new THREE.Vector3(Math.sin(a) * 5.5, 4.4, Math.cos(a) * 5.5), spin: { axis: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), rate: 5 }, cause: 'bees', min: 1.4, after: (m) => m.perform(S.soaked(m), S.whoDidThat) });
      } },
    ]);
  }

  diveAway(from, vel) {
    // out of the way of a bus
    if (this.busyMode || this.isDown || this.mode === 'bus') return;
    const side = (this.pos.x - from.x) * vel.z - (this.pos.z - from.z) * vel.x > 0 ? 1 : -1;
    const l = Math.hypot(vel.x, vel.z) || 1;
    const d = new THREE.Vector3((vel.z / l) * side, 0, (-vel.x / l) * side);
    this.g.audio.voice(this.def.voice, 'scream', this.pos);
    this.yaw = Math.atan2(d.x, d.z);
    this.suffer('dodge', 12, 'Dived out of the path of a bus');
    this.g.mischief('dodge', this.pos, { npc: this, points: 90, label: 'Look out!', silent: true });
    this.flop({ vel: d.clone().multiplyScalar(6.2).setY(3.4), spin: { axis: new THREE.Vector3(d.z, 0, -d.x), rate: 4.6 }, cause: 'dodge', min: 1.1, after: (n) => n.perform([{ act: 'fist', dur: 1.5, say: pick(['ARE YOU INSANE?!', 'Who gave a MONKEY a licence?!', 'ABUNAI!! (DANGER!!)']) }]) });
  }
  busHit(vel) {
    if (this.mode === 'bus' || !this.active || this.slipCD > 0) return;
    this.slipCD = 1.5;
    const g = this.g;
    const sp = Math.hypot(vel.x, vel.z);
    g.audio.sfx('boing', this.pos, 1);
    g.ui.comic(this.headTop(v2), 'ドーン!', 'bonk');
    this.suffer('bus', 30, 'Bounced off a bus');
    g.mischief('bushit', this.pos, { npc: this, points: 300, label: 'AIRBORNE!', silent: true });
    g.events.emit('busHit', { npc: this });
    g.hitStop(0.07);
    this.flop({ vel: new THREE.Vector3(vel.x * 0.9, 5.2 + sp * 0.36, vel.z * 0.9), spin: { axis: new THREE.Vector3(vel.z, 0, -vel.x).normalize(), rate: rand(5, 9) }, cause: 'bus', min: 1.8, hat: true, after: (n) => n.perform(S.seeingStars(n), S.whoDidThat) });
  }

  meltdown() {
    if (this.ruined) return;
    this.breaking = false;
    this.ruined = true;
    const g = this.g;
    g.onRuined(this);
    this.perform(S.meltdown(this), (n) => n.setMode('broken'));
  }

  // ------------------------------------------------------------------ chores
  do_retrieve(dt) {
    const g = this.g;
    const d = this.data;
    const it = d.item;
    if (!it || it.gone || it.stashed || it.state === 'held' || it.state === 'worn' || it.pos.y > 2.2) {
      if (it && it.heldBy === g.player && this.canSee(true)) this.alarm('thief');
      else this.setMode(it && it.heldBy ? 'search' : 'routine');
      return null;
    }
    if (!d.pick) {
      if (this.goTo(it.pos.x, it.pos.z, this.def.walk * 1.4, dt, 0.72)) {
        d.pick = true;
        d.t = 0;
      } else if (this.modeT > 25) this.setMode('routine');
      return [null];
    }
    d.t += dt;
    this.face(it.pos.x, it.pos.z, dt, 8);
    if (d.t > 0.5) {
      if (it.isHatOf === this) {
        this.wearHat(it);
        it.off.set(0, -0.8, 0);
        this.say(pick(['There. Better.', 'Nobody saw. Good.']), 1.5, 'grumble');
        this.setMode('routine');
        return null;
      }
      this.hold(it);
      this.setMode('return', { item: it });
    }
    return ['pickup'];
  }

  do_return(dt) {
    const g = this.g;
    const it = this.data.item;
    if (!it || this.held !== it) {
      this.setMode('routine');
      return null;
    }
    if (this.goTo(it.home.x, it.home.z, this.def.walk * 1.2, dt, 1.0) || this.modeT > 40) {
      this.held = null;
      if (it.def.coin && it.owner === 'priest') {
        const box = g.fixtureByKey('offering');
        if (box) box.coins = Math.min(8, box.coins + 1);
        it.remove();
      } else it.resetHome();
      g.events.emit('itemReturned', { item: it, npc: this });
      this.setMode('routine');
      return ['pickup'];
    }
    return [null];
  }

  do_tidy(dt) {
    const f = this.data.f;
    if (!f || !f.needsTidy || !f.needsTidy(this)) {
      if (f && f.tidyClaim === this) f.tidyClaim = null;
      this.setMode('routine');
      return null;
    }
    const tp = f.tidyPoint || f.pos;
    if (!this.data.on) {
      if (this.goTo(tp.x, tp.z, this.def.walk * 1.2, dt, 1.0)) {
        this.data.on = true;
        this.data.t = 0;
        if (f.tidyLine) this.say(f.tidyLine, 2, 'grumble');
      } else if (this.modeT > 25) this.setMode('routine');
      return [null];
    }
    this.data.t += dt;
    this.face(f.pos.x, f.pos.z, dt, 6);
    if (f.tidyAct === 'sweep') this.setProp('broom');
    if (this.data.t > (f.tidyTime || 3)) {
      f.tidy(this);
      f.tidyClaim = null;
      this.setMode('routine');
    }
    return [f.tidyAct || 'tidy'];
  }

  // ------------------------------------------------------------------ hands
  tryGrab(type) {
    if (this.held) return;
    const it = this.g.items.items.find((i) => i.type === type && i.owner === this.id && i.free && i.atHome(1.2) && dist2d(i.pos.x, i.pos.z, this.pos.x, this.pos.z) < 3.5);
    if (it) this.hold(it);
    else if (this.g.items.items.some((i) => i.type === type && i.owner === this.id)) {
      this.say(pick(['Eh? Where did I put my {i}?', 'My {i}... it was RIGHT here.']).replace('{i}', type.replace(/([A-Z])/g, ' $1').toLowerCase()), 2.2, 'grumble');
      this.suffer('missing:' + type, 5, null);
    }
  }
  putBack(type) {
    const it = this.held;
    if (it && it.type === type) {
      this.held = null;
      it.resetHome();
    }
  }
  hold(it) {
    if (this.held) this.dropHeld();
    this.setProp(null);
    this.held = it;
    it.holdOn(this, () => (it.light ? this.rig.handR : this.rig.carryG), it.light ? { off: [0, -0.05, 0.06] } : {});
  }
  dropHeld(fling) {
    const it = this.held;
    if (!it) return null;
    this.held = null;
    it.release(v2.set(Math.sin(this.yaw) * (fling ? 1.4 : 0.2) + rand(-0.6, 0.6), fling ? 3.4 : 0.4, Math.cos(this.yaw) * (fling ? 1.4 : 0.2) + rand(-0.6, 0.6)));
    if (fling) it.spin.set(rand(-7, 7), 0, rand(-7, 7));
    it.lastDisplaced = this.g.time;
    return it;
  }

  // ------------------------------------------------------------------ getting about
  face(x, z, dt, rate = 8) {
    this.yaw = dampAngle(this.yaw, yawTo(this.pos.x, this.pos.z, x, z), rate, dt);
  }
  collide() {
    const g = this.g;
    g.world.resolve(this.pos, this.radius, 0.55);
    this.pos.y = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.1 + (this.wade || 0), 0.55);
    // up to the knees in it, unless they're sitting in the bath already
    const w = this.pos.y < 0.15 ? g.world.waterAt(this.pos.x, this.pos.z) : null;
    const bathing = this.mode === 'routine' && this.stepPhase === 'do' && this.curStep.bath;
    const deep = !w || w.tiny || bathing || this.isDown ? 0 : w.type === 'paddy' ? 0.14 : 0.4;
    this.wade = damp(this.wade || 0, deep, 7, 1 / 60);
    this.pos.y -= this.wade;
  }

  goTo(x, z, speed, dt, arrive = 0.4, chasing = false) {
    const g = this.g;
    if (this.shuffle) speed = Math.min(speed, 1.2);
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (d < arrive) {
      this.path = null;
      return true;
    }
    this.repathT -= dt;
    const moved = !this.goal || Math.hypot(this.goal[0] - x, this.goal[1] - z) > (chasing ? 0.7 : 1.0);
    if (!this.path || moved || this.repathT <= 0) {
      this.path = g.nav.lineFree(this.pos.x, this.pos.z, x, z) ? [[x, z]] : g.nav.findPath(this.pos.x, this.pos.z, x, z) || [[x, z]];
      this.pathI = 0;
      if (this.path.length > 1 && Math.hypot(this.path[0][0] - this.pos.x, this.path[0][1] - this.pos.z) < 0.6) this.pathI = 1;
      this.goal = [x, z];
      this.repathT = chasing ? 0.4 : 3;
    }
    let tgt = this.path[Math.min(this.pathI, this.path.length - 1)];
    let td = Math.hypot(tgt[0] - this.pos.x, tgt[1] - this.pos.z);
    while (td < 0.45 && this.pathI < this.path.length - 1) {
      this.pathI++;
      tgt = this.path[this.pathI];
      td = Math.hypot(tgt[0] - this.pos.x, tgt[1] - this.pos.z);
    }
    if (this.pathI >= this.path.length - 1 && td < 0.45 && d < arrive + 1.4) {
      this.path = null;
      return true;
    }
    const want = Math.atan2(tgt[0] - this.pos.x, tgt[1] - this.pos.z);
    this.yaw = dampAngle(this.yaw, want, chasing ? 9 : 6.5, dt);
    const off = Math.abs(wrapAngle(want - this.yaw));
    this.spd = damp(this.spd || 0, speed * (1 - Math.min(0.75, off / 2)), speed > 3 ? 5 : 7, dt);
    this.pos.x += Math.sin(this.yaw) * this.spd * dt;
    this.pos.z += Math.cos(this.yaw) * this.spd * dt;
    this.collide();
    this.stuckT += dt;
    if (this.stuckT > 1) {
      if (this.pos.distanceTo(this.lastPos) < 0.15 * speed) {
        this.repathT = 0;
        if (++this.stuckN > 4) {
          this.stuckN = 0;
          this.path = null;
          this.stuckT = 0;
          this.lastPos.copy(this.pos);
          return true;
        }
      } else this.stuckN = 0;
      this.stuckT = 0;
      this.lastPos.copy(this.pos);
    }
    g.items.push(this.pos.x, this.pos.z, this.radius * 0.7, Math.sin(this.yaw) * this.spd, Math.cos(this.yaw) * this.spd, 0.4);
    return false;
  }

  // ------------------------------------------------------------------ drawing
  sync(dt) {
    const g = this.g;
    if (dt > 0) {
      const ix = (this.pos.x - this.prev.x) / dt;
      const iz = (this.pos.z - this.prev.z) / dt;
      const l = Math.hypot(ix, iz);
      const k = l > 9 ? 0 : 1; // teleports aren't running
      const a = Math.min(1, dt * 16);
      this.vel.x += (ix * k - this.vel.x) * a;
      this.vel.z += (iz * k - this.vel.z) * a;
      if (this.mode !== 'routine' || this.stepPhase !== 'go') if (l < 0.1) this.spd = 0;
    }
    this.prev.copy(this.pos);
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    const seatedStep = this.mode === 'routine' && this.stepPhase === 'do' && this.curStep.seat;
    if (seatedStep) this.root.position.y = 0;
    const hold = this.held ? (this.held.light ? 'R' : 'both') : this.prop && !['broom', 'beater'].includes(this.prop) ? 'R' : null;
    const mood = this.mode === 'chase' ? 1 : this.peace > 66 ? 0 : this.peace > 33 ? 0.5 : 0.75;
    this.rig.update(dt, {
      vx: seatedStep || this.isDown ? 0 : this.vel.x, vz: seatedStep || this.isDown ? 0 : this.vel.z, yaw: this.yaw,
      act: this.act, actT: this.actT, look: this.isDown ? 0 : this.lookYaw, hold, seated: this.seated, shuffle: this.shuffle, mood,
      env: this.env,
    });
  }

  dispose() {
    this.g.scene.remove(this.root);
    this.rig.dispose();
  }
}
