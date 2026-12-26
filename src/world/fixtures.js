import * as THREE from 'three';
import { box, cyl, sphere, blob, cone, torus, revolve, slab, group, fuse } from '../render/geom.js';
import { mat } from '../render/materials.js';
import { COMMON as C } from './palette.js';
import * as TX from '../render/textures.js';
import { vendingMesh, roofMesh, shade } from './props.js';
import { TRASH_LOOT } from './itemDefs.js';
import { dist2d, rand, pick, clamp, damp, yawTo } from '../core/math.js';
import { Fireworks } from './chaos.js';

const v = new THREE.Vector3();

export const FORTUNES = [
  ['大吉', 'Great Blessing', 'A fish will fall into your hands today.'],
  ['大吉', 'Great Blessing', 'Everything you steal will be very shiny.'],
  ['吉', 'Blessing', 'The bus is always late. Use this.'],
  ['吉', 'Blessing', 'Grandma sees all. Grandma forgives nothing.'],
  ['中吉', 'Middle Blessing', 'A bucket is a hat if you believe.'],
  ['小吉', 'Small Blessing', 'Beware of brooms.'],
  ['小吉', 'Small Blessing', 'Your lucky number is ¥100.'],
  ['末吉', 'Future Blessing', 'The golden cat waits for a worthy thief.'],
  ['凶', 'Curse', 'Someone is watching you. (It is the officer.)'],
  ['凶', 'Curse', 'You will step in something. Or someone else will.'],
  ['大凶', 'Great Curse', 'Tie this paper to the rack... or tear it up. Your call.'],
  ['吉', 'Blessing', 'Hot springs cure all worries.'],
  ['中吉', 'Middle Blessing', 'Trash is just treasure nobody loved enough.'],
];

class Fixture {
  constructor(g, spec) {
    this.g = g;
    this.spec = spec;
    this.type = spec.type;
    this.key = spec.key !== undefined ? spec.type + spec.key : spec.type;
    this.pos = new THREE.Vector3(spec.x, spec.y || 0, spec.z);
    this.root = new THREE.Group();
    this.root.position.copy(this.pos);
    g.fixtureRoot.add(this.root);
  }
  near(p, r, yTol = 0.8) {
    return dist2d(p.pos.x, p.pos.z, this.pos.x, this.pos.z) < r && Math.abs(p.pos.y - this.pos.y) < yTol;
  }
  update() {}
  dispose() {
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}

// ---------------------------------------------------------------------------- leaf pile
class LeafPile extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.amount = 1;
    const pile = group();
    const cols = g.pal.leafPile;
    pile.add(blob(0.95, cols[0], { y: 0.02, sy: 0.52, amp: 0.1, seed: 3 }));
    pile.add(blob(0.6, cols[1], { x: 0.35, y: 0.12, z: 0.2, sy: 0.5, amp: 0.12, seed: 2 }));
    for (let i = 0; i < 120; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 1.28;
      const h = Math.max(0, 1 - (r / 1.0) ** 2) * 0.5;
      const m = box(0.2, 0.014, 0.14, cols[i % cols.length], { x: Math.cos(a) * r, y: h + 0.03 + Math.random() * 0.04, z: Math.sin(a) * r, ry: Math.random() * 3, rx: rand(-0.6, 0.6), rz: rand(-0.4, 0.4), r: 0 });
      pile.add(m);
    }
    this.pile = fuse(pile);
    this.root.add(this.pile);
    this.tidyAct = 'sweep';
    this.tidyTime = 6;
    this.tidyLine = 'Mou... my leaves.';
  }
  setAmount(a) {
    this.amount = clamp(a, 0, 1);
    const s = 0.15 + this.amount * 0.85;
    this.pile.scale.set(s, Math.max(0.05, this.amount), s);
    this.pile.visible = this.amount > 0.03;
  }
  regrow(d) {
    this.setAmount(this.amount + d);
  }
  scatter(by) {
    if (this.amount < 0.45) return;
    const g = this.g;
    g.particles.leaves(this.pos.x, 0.2, this.pos.z, Math.round(80 * this.amount), g.pal.leafPile);
    g.audio.sfx('leaves', this.pos, 1);
    this.setAmount(0);
    g.noise(this.pos.x, this.pos.z, 7, 'clatter', this);
    g.mischief('leaves', this.pos, { points: 120, label: 'Leaf storm!', owner: 'priest' });
    g.sufferById('priest', 'leaves' + this.spec.key, 14, 'Two hours of sweeping, undone in one second');
    g.events.emit('leafScatter', { f: this, by });
  }
  update() {
    const p = this.g.player;
    if (!p || this.amount < 0.45) return;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (p.pos.y < 0.6 && sp > 2.6 && p.state === 'move' && dist2d(p.pos.x, p.pos.z, this.pos.x, this.pos.z) < 1.15) this.scatter('run');
  }
  hitTest(it) {
    return this.amount > 0.45 && it.pos.y < 0.7 && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 1.1;
  }
  onItemHit() {
    this.scatter('throw');
  }
  onBark(p, d) {
    if (d < 2.6) this.scatter('bark');
  }
  onBus() {
    this.scatter('bus');
  }
  needsTidy(npc) {
    return npc.id === 'priest' && this.amount < 0.9;
  }
  tidy() {
    this.setAmount(1);
  }
}

// ---------------------------------------------------------------------------- shrine bell
class BellRope extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.swing = 0;
    this.cd = 0;
    this.pivot = group({ y: 2.95 });
    this.root.add(this.pivot);
    const b = group();
    b.add(sphere(0.3, '#d6b04c', { y: -0.18, sy: 0.92 }));
    b.add(torus(0.3, 0.03, '#b8923a', { y: -0.18, rx: Math.PI / 2 }));
    b.add(box(0.5, 0.05, 0.06, '#8a6a30', { y: 0.1 }));
    for (let i = 0; i < 15; i++) b.add(sphere(0.085, ['#c9604d', '#f4efe2', '#c9604d', '#e9d9a8'][i % 4], { y: -0.52 - i * 0.125, sy: 0.95, rz: 0.4 }));
    b.add(revolve([[0, -0.42], [0.16, -0.4], [0.1, -0.05], [0.06, 0], [0, 0]], '#c9604d', { y: -2.3, seg: 14 }));
    this.pivot.add(fuse(b));
  }
  interactInfo(p) {
    if (p.held || !this.near(p, 1.25, 0.7)) return null;
    return { label: 'Swing on the bell rope' };
  }
  interact(p) {
    p.yaw = yawTo(p.pos.x, p.pos.z, this.pos.x, this.pos.z);
    p.reachFor(v.set(this.pos.x, p.pos.y + 0.7, this.pos.z), 0.14);
    p.startAction('tug', 0.4, { anim: 'tear', lockMove: true, onDone: () => this.ring(p) });
  }
  ring(by, quiet) {
    if (this.cd > 0) return;
    const g = this.g;
    this.cd = 1.2;
    this.swing = 1;
    g.audio.sfx('shrineBell', this.pos, quiet ? 0.35 : 1);
    if (by === g.player || by?.thrower === g.player || by?.byPlayer) {
      g.noise(this.pos.x, this.pos.z, 24, 'bell', this);
      g.mischief('bell', this.pos, { points: 150, label: 'Ding-a-ling!', owner: 'priest', loud: true });
      g.sufferById('priest', 'bell', 7, 'Unauthorised bell-ringing');
      g.events.emit('bellRing', { byPlayer: true });
      g.shake(0.2);
    }
  }
  hitTest(it) {
    return Math.abs(it.pos.y - (this.pos.y + 2.8)) < 0.7 && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.7;
  }
  onItemHit(it) {
    this.ring(it);
  }
  update(dt) {
    this.cd -= dt;
    this.swing = Math.max(0, this.swing - dt * 0.5);
    this.pivot.rotation.x = Math.sin(this.g.time * 6.5) * this.swing * 0.38;
    this.pivot.rotation.z = Math.cos(this.g.time * 4.6) * this.swing * 0.14 + Math.sin(this.g.time * 0.9) * 0.015;
  }
}

// ---------------------------------------------------------------------------- offering box
class OfferingBox extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.coins = 5;
    const b = group();
    b.add(box(1.4, 0.5, 0.7, C.woodDark, { y: 0.26 }));
    for (let i = 0; i < 9; i++) b.add(box(0.07, 0.07, 0.62, C.wood, { x: -0.6 + i * 0.15, y: 0.56, rz: 0.78 }));
    for (const k of [-1, 1]) {
      b.add(box(1.5, 0.1, 0.09, C.wood, { y: 0.56, z: k * 0.35 }));
      b.add(box(0.09, 0.1, 0.78, C.wood, { x: k * 0.71, y: 0.56 }));
      b.add(box(0.12, 0.58, 0.12, C.wood, { x: k * 0.66, y: 0.28, z: 0.33 }));
    }
    b.add(box(0.42, 0.26, 0.03, '#e2c36a', { y: 0.29, z: 0.36 }));
    this.root.add(fuse(b));
    g.world.addBoxC(spec.x, spec.z, 1.4, 0.7, this.pos.y + 0.62, { walk: true, opaque: false, tag: 'offering' });
  }
  interactInfo(p) {
    if (p.held || this.coins <= 0 || !this.near(p, 1.55, 0.8)) return null;
    return { label: 'Fish for coins' };
  }
  interact(p) {
    const g = this.g;
    p.yaw = yawTo(p.pos.x, p.pos.z, this.pos.x, this.pos.z);
    p.startAction('rummage', p.c.rummageTime + 0.2, {
      lockMove: true, anim: 'dig',
      onDone: () => {
        if (this.coins <= 0) return;
        this.coins--;
        const it = g.items.spawnLoose({ type: 'coin', x: this.pos.x + rand(-0.3, 0.3), y: this.pos.y + 0.7, z: this.pos.z + 0.45, owner: 'priest' }, v.set(rand(-0.5, 0.5), 3.4, 1.7));
        it.home.set(this.pos.x, this.pos.y + 0.62, this.pos.z);
        it.touched = true;
        g.audio.sfx('coin', this.pos, 1);
        g.noise(this.pos.x, this.pos.z, 3.5, 'clatter', this);
        g.mischief('offering', this.pos, { points: 100, label: 'Sacrilege!', owner: 'priest' });
        g.events.emit('coinTaken', {});
      },
    });
  }
  refill() {
    this.coins = 5;
  }
}

// ---------------------------------------------------------------------------- vending machine
let vendIdx = 0;
class Vending extends Fixture {
  constructor(g, spec) {
    super(g, { ...spec, key: vendIdx++ });
    this.m = vendingMesh(spec.theme);
    this.m.rotation.y = spec.ry || 0;
    this.root.add(this.m);
    const ry = spec.ry || 0;
    this.fx = Math.sin(ry);
    this.fz = Math.cos(ry);
    const alongX = Math.abs(this.fz) > 0.5;
    this.col = g.world.addBoxC(spec.x, spec.z, alongX ? 0.95 : 0.8, alongX ? 0.8 : 0.95, 1.95, { walk: true, climb: 'wall', opaque: true, tag: 'vending' });
    this.front = new THREE.Vector3(spec.x + this.fx * 0.75, 0, spec.z + this.fz * 0.75);
    this.pending = 0;
    this.wet = 0;
    this.spew = 0;
    this.dead = false;
    this.breakable = {
      mesh: this.root, cols: [this.col], tag: 'vending', tough: 5.5, h: 1.8, big: true, snd: 'smashMetal', colors: [spec.theme === 'red' ? '#c9604d' : '#6d93a8', '#eef2ef', '#c9ced0'], points: 180, label: 'Exact change!',
      onSmash: (vel) => {
        this.dead = true;
        for (let i = 0; i < 9; i++) this.can(v.set((vel?.x || 0) * 0.4 + rand(-4, 4), rand(4, 8), (vel?.z || 0) * 0.4 + rand(-4, 4)));
      },
    };
  }
  can(vel) {
    const g = this.g;
    if (g.items.byType('can').length > 26) return null;
    const it = g.items.spawnLoose({ type: 'can', variant: Math.floor(Math.random() * 4), x: this.front.x, y: 0.4, z: this.front.z }, vel);
    it.spin.set(rand(-12, 12), 0, rand(-12, 12));
    return it;
  }
  useInfo(p, item) {
    if (item.type !== 'coin' || this.dead) return null;
    if (dist2d(p.pos.x, p.pos.z, this.front.x, this.front.z) > 1.2 || p.pos.y > 0.6) return null;
    return { label: 'Put the coin in the vending machine' };
  }
  use(p, item) {
    p.held = null;
    item.remove();
    this.vend(p);
  }
  vend(by) {
    this.g.audio.sfx('coin', this.pos, 0.8);
    this.pending = 0.9;
    this.by = by;
  }
  hitTest(it) {
    if (this.dead || it.pos.y > 2.05) return false;
    return it.type === 'coin' ? dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.8 : it.def.w !== 'light' && it.vel.length() > 7 && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.75;
  }
  onItemHit(it) {
    if (it.type === 'coin') {
      it.remove();
      this.vend(this.g.player);
      this.g.ui.toast('Trick shot! The coin went right in!', 'good');
    } else {
      this.wob = 1;
      this.can(v.set(this.fx * 3, 3, this.fz * 3));
      this.g.audio.sfx('vend', this.pos, 1);
    }
  }
  // Electronics and moisture: a short story.
  onPee(dt) {
    if (this.dead || this.spew > 0) return;
    const g = this.g;
    this.wet += dt;
    if (Math.random() < 0.5) g.particles.spark(this.front.x, rand(0.3, 1.3), this.front.z, '#fff0a0', 3);
    if (Math.random() < 0.12) g.audio.sfx('zip', this.pos, 0.5);
    if (this.wet > 0.7) {
      this.spew = 3.2;
      this.nextCan = 0;
      g.audio.sfx('alarm', this.pos, 0.8);
      g.noise(this.pos.x, this.pos.z, 16, 'alarm', this);
      g.mischief('shortCircuit', this.pos, { points: 260, label: 'SHORT CIRCUIT!', loud: true });
      g.events.emit('vendPee', { f: this });
      g.stirPlayer && g.stirPlayer(this);
    }
  }
  update(dt) {
    const g = this.g;
    if (this.dead) return;
    this.wob = Math.max(0, (this.wob || 0) - dt * 2);
    if (this.spew > 0) {
      this.spew -= dt;
      this.wob = 1;
      this.nextCan -= dt;
      if (Math.random() < 0.4) g.particles.spark(this.pos.x + rand(-0.5, 0.5), rand(0.5, 2), this.pos.z + rand(-0.4, 0.4), '#fff0a0', 4);
      if (this.nextCan <= 0) {
        this.nextCan = 0.16;
        const it = this.can(v.set(this.fx * rand(6, 11) + rand(-2.5, 2.5), rand(2, 5), this.fz * rand(6, 11) + rand(-2.5, 2.5)));
        if (it) it.thrower = this;
        g.audio.sfx('vend', this.pos, 0.6);
      }
      if (this.spew <= 0) {
        this.wet = -20;
        g.particles.smoke(this.pos.x, 2, this.pos.z);
      }
    }
    this.m.rotation.z = Math.sin(g.time * 47) * 0.035 * this.wob;
    this.m.position.x = Math.sin(g.time * 61) * 0.02 * this.wob;
    if (this.pending > 0) {
      this.pending -= dt;
      if (this.pending <= 0) {
        g.audio.sfx('vend', this.pos, 1);
        this.can(v.set(this.fx * 1.6, 1.6, this.fz * 1.6));
        g.events.emit('vending', { f: this });
        g.mischief('vend', this.pos, { points: 80, label: 'Kachunk! Juice!', silent: true });
      }
    }
    for (const it of g.items.items) {
      if (it.type !== 'coin' || (it.state !== 'rest' && it.state !== 'air')) continue;
      if (dist2d(it.pos.x, it.pos.z, this.front.x, this.front.z) < 0.55 && it.pos.y < 1) {
        it.remove();
        this.vend(g.player);
      }
    }
  }
}

// ---------------------------------------------------------------------------- trash bin
let binIdx = 0;
class TrashBin extends Fixture {
  constructor(g, spec) {
    super(g, { ...spec, key: binIdx++ });
    this.upright = true;
    this.loot = 2;
    const b = group();
    b.add(revolve([[0, 0], [0.27, 0], [0.32, 0.82], [0.35, 0.82], [0.35, 0.87], [0.3, 0.87], [0.28, 0.5], [0, 0.5]], '#7e9b88', { seg: 18 }));
    for (const y of [0.2, 0.46, 0.68]) b.add(torus(0.292 + y * 0.03, 0.013, '#6b8875', { y, rx: Math.PI / 2 }));
    b.add(revolve([[0, 0.02], [0.37, -0.03], [0.37, 0.02], [0.2, 0.12], [0, 0.13]], '#6b8875', { y: 0.89, seg: 18, crease: 0.4 }));
    b.add(torus(0.07, 0.018, '#5b7565', { y: 1.03 }));
    this.body = fuse(b);
    this.root.add(this.body);
    const sp = group();
    const jc = ['#f1ece0', '#cfc6b0', '#c96a55', '#8fb0b5', '#e2bf5c', '#b9a37d'];
    for (let i = 0; i < 11; i++) sp.add(i % 3 ? blob(rand(0.06, 0.12), jc[i % 6], { x: rand(-0.5, 0.5), y: 0.05, z: rand(0.4, 1.35), detail: 1, seed: i + 1, sy: 0.6 }) : box(0.16, 0.1, 0.12, jc[i % 6], { x: rand(-0.5, 0.5), y: 0.05, z: rand(0.4, 1.3), ry: rand(0, 3) }));
    this.spill = fuse(sp);
    this.spill.visible = false;
    this.root.add(this.spill);
    this.tipT = 0;
    this.col = g.world.addCircle({ x: spec.x, z: spec.z, r: 0.34, top: 0.9, walk: true, tag: 'bin' });
    this.tidyAct = 'tidy';
    this.tidyTime = 3.5;
    this.tidyLine = 'Who did this...?';
  }
  interactInfo(p) {
    if (p.held || !this.near(p, 1.2, 0.8)) return null;
    if (p.c.rummage && this.loot > 0) return { label: 'Rummage through the trash' };
    if (this.upright) return { label: 'Knock over the trash bin' };
    return null;
  }
  interact(p) {
    const g = this.g;
    p.yaw = yawTo(p.pos.x, p.pos.z, this.pos.x, this.pos.z);
    if (p.c.rummage && this.loot > 0) {
      p.startAction('rummage', p.c.rummageTime + 0.3, {
        lockMove: true, anim: 'dig',
        onDone: () => {
          if (this.upright) this.tip(p, true);
          this.giveLoot(p);
        },
      });
    } else {
      this.tip(p);
    }
  }
  giveLoot(p) {
    const g = this.g;
    if (this.loot <= 0) return;
    this.loot--;
    const r = Math.random();
    const tier = r < 0.03 ? 'legendary' : r < 0.15 ? 'rare' : r < 0.45 ? 'uncommon' : 'common';
    const type = pick(TRASH_LOOT[tier]);
    const it = g.items.spawnLoose({ type, variant: Math.floor(Math.random() * 4), x: this.pos.x + rand(-0.3, 0.3), y: 0.6, z: this.pos.z + rand(-0.3, 0.3) }, v.set(rand(-1.4, 1.4), 5, rand(-1.4, 1.4)));
    if (tier === 'rare' || tier === 'legendary') {
      g.ui.toast(`Rare find: ${it.name}!`, 'good');
      g.particles.sparkle(it.pos.x, 0.8, it.pos.z, 16);
      g.audio.sfx('rare', it.pos, 1);
    }
    g.events.emit('rummage', { item: it, tier });
  }
  tip(by, quiet) {
    const g = this.g;
    if (!this.upright) return;
    this.upright = false;
    const ang = by && by.pos ? yawTo(by.pos.x, by.pos.z, this.pos.x, this.pos.z) : 0;
    this.root.rotation.y = ang;
    this.tipT = 0.001;
    this.spill.visible = true;
    g.audio.sfx('binCrash', this.pos, 1);
    g.particles.chunks(this.pos.x + Math.sin(ang) * 0.7, 0.4, this.pos.z + Math.cos(ang) * 0.7, 12, ['#f1ece0', '#cfc6b0', '#c96a55', '#8fb0b5', '#e2bf5c'], 2.8, 0.1);
    g.noise(this.pos.x, this.pos.z, quiet ? 5 : 9, 'bin', this);
    g.mischief('bin', this.pos, { points: 70, label: 'Trash party!', loud: !quiet });
    g.events.emit('binTipped', { f: this });
    if (!g.player.c.rummage) {
      g.items.spawnLoose({ type: pick(TRASH_LOOT.common), variant: 1, x: this.pos.x, y: 0.5, z: this.pos.z }, v.set(Math.sin(ang) * 2.4, 2.4, Math.cos(ang) * 2.4));
    }
  }
  hitTest(it) {
    return this.upright && it.pos.y < 1 && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.55;
  }
  onItemHit(it) {
    this.tip(it);
  }
  update(dt) {
    const p = this.g.player;
    if (this.upright && p && p.pos.y < 0.5 && Math.hypot(p.vel.x, p.vel.z) > 5.5 && dist2d(p.pos.x, p.pos.z, this.pos.x, this.pos.z) < 0.75) this.tip(p);
    if (this.tipT > 0 && this.tipT < 1) {
      this.tipT = Math.min(1, this.tipT + dt * 2.6);
      // falls, bounces, settles
      const t = this.tipT;
      const k = t < 0.55 ? (t / 0.55) ** 2 : 1 - Math.sin(((t - 0.55) / 0.45) * Math.PI) * 0.12;
      this.body.rotation.x = k * (Math.PI / 2 - 0.05);
      this.body.position.y = 0.33 * k;
      this.spill.scale.setScalar(0.3 + 0.7 * k);
    }
  }
  onBus(b) {
    this.tip(b);
  }
  needsTidy() {
    return !this.upright;
  }
  tidy() {
    this.upright = true;
    this.tipT = 0;
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = 0;
    this.root.rotation.y = 0;
    this.spill.visible = false;
    if (this.loot < 1) this.loot = 1;
  }
}

// ---------------------------------------------------------------------------- drain (raccoon highway)
class Drain extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    m.add(box(1.02, 0.05, 1.02, '#a9a59b', { y: 0.02 }));
    m.add(box(0.84, 0.05, 0.84, '#7b807f', { y: 0.03 }));
    for (let i = 0; i < 5; i++) m.add(box(0.7, 0.054, 0.07, '#4f5353', { y: 0.032, z: -0.29 + i * 0.145, r: 0 }));
    this.root.add(fuse(m));
    this.name = spec.name;
    g.drains.push(this);
  }
  interactInfo(p) {
    if (!this.near(p, 1.0, 0.5)) return null;
    if (!p.c.squeeze) return p.held ? null : { label: 'Drain (too small for Kiki)' };
    return { label: 'Slip into the drain' };
  }
  interact(p) {
    const g = this.g;
    if (!p.c.squeeze) {
      g.ui.toast("Kiki's too big for the drain. Doro could squeeze in!", 'info');
      return;
    }
    if (p.held && p.held.heavy) {
      g.ui.toast("That won't fit down the drain.", 'info');
      return;
    }
    g.enterDrain(this);
  }
}

// ---------------------------------------------------------------------------- taiko drum
class Taiko extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    for (const s of [-1, 1]) {
      m.add(box(0.13, 1.35, 0.13, C.woodDark, { x: s * 0.72, y: 0.67 }));
      m.add(box(0.13, 0.12, 0.9, C.woodDark, { x: s * 0.72, y: 0.06 }));
      m.add(box(0.1, 0.7, 0.1, C.woodDark, { x: s * 0.6, y: 0.32, rz: s * 0.4 }));
    }
    m.add(box(1.5, 0.11, 0.14, C.woodDark, { y: 0.3 }));
    this.root.add(fuse(m));
    const d = group();
    d.add(cyl(0.5, 0.5, 0.8, '#a8604c', { rx: Math.PI / 2, seg: 24, bevel: 0.03 }));
    d.add(cyl(0.6, 0.6, 0.44, '#b46a54', { rx: Math.PI / 2, seg: 24, bevel: 0.1 }));
    d.add(cyl(0.46, 0.46, 0.83, '#f3ead4', { rx: Math.PI / 2, seg: 24, bevel: 0.01 }));
    for (let i = 0; i < 16; i++) for (const k of [-1, 1]) d.add(sphere(0.026, '#45403f', { x: Math.cos((i / 16) * 6.283) * 0.5, y: Math.sin((i / 16) * 6.283) * 0.5, z: k * 0.33 }));
    d.add(torus(0.17, 0.03, '#a8604c', { z: 0.415 }));
    this.drum = fuse(d);
    this.drum.position.y = 1.05;
    this.root.add(this.drum);
    g.world.addCircle({ x: spec.x, z: spec.z, r: 0.65, top: 1.6, walk: true, opaque: false, tag: 'taiko' });
    this.cd = 0;
    this.wob = 0;
  }
  interactInfo(p) {
    if (p.held || !this.near(p, 1.4, 1)) return null;
    return { label: 'Bang the taiko drum' };
  }
  interact(p) {
    p.yaw = yawTo(p.pos.x, p.pos.z, this.pos.x, this.pos.z);
    p.startAction('tug', 0.24, { lockMove: true, anim: 'tear', onDone: () => this.boom(p) });
  }
  boom() {
    const g = this.g;
    if (this.cd > 0) return;
    this.cd = 0.5;
    this.wob = 1;
    g.audio.sfx('taiko', this.pos, 1);
    g.shake(0.45);
    g.noise(this.pos.x, this.pos.z, 20, 'taiko', this);
    g.mischief('taiko', this.pos, { points: 100, label: 'DON!', owner: 'priest', loud: true });
    g.particles.ring(this.pos.x, 1.05, this.pos.z, 3, '#fffaf0', 0.4);
    g.sufferById('priest', 'taiko', 7, 'A drum solo nobody asked for');
    g.events.emit('taiko', {});
  }
  hitTest(it) {
    return dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.75 && it.pos.y > 0.4 && it.pos.y < 1.8;
  }
  onItemHit() {
    this.boom();
  }
  update(dt) {
    this.cd -= dt;
    this.wob = Math.max(0, this.wob - dt * 3);
    this.drum.scale.setScalar(1 + Math.sin(this.g.time * 40) * 0.04 * this.wob);
  }
}

// ---------------------------------------------------------------------------- wind chime
class WindChime extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.pivot = group({ y: spec.y });
    const w = group();
    w.add(cyl(0.006, 0.006, 0.3, '#f4f0e6', { y: 0.06 }));
    w.add(revolve([[0.1, -0.1], [0.13, -0.02], [0.1, 0.07], [0, 0.1]], '#b7d6dc', { y: -0.02, seg: 16 }));
    w.add(sphere(0.04, '#c96a55', { y: 0.0, z: 0.12, sz: 0.3 }));
    w.add(box(0.1, 0.26, 0.008, '#f7efdb', { y: -0.34, r: 0 }));
    this.pivot.add(fuse(w));
    this.root.position.y = 0;
    this.root.add(this.pivot);
    this.t = rand(3, 8);
    this.swing = 0;
  }
  update(dt) {
    this.t -= dt;
    this.swing = Math.max(0, this.swing - dt);
    if (this.t <= 0) {
      this.t = rand(5, 12);
      this.swing = 0.5;
      this.g.audio.sfx('furin', this.pos, 0.35);
    }
    this.pivot.rotation.z = Math.sin(this.g.time * 4) * this.swing * 0.3;
  }
  hitTest(it) {
    return Math.abs(it.pos.y - this.spec.y) < 0.5 && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.5;
  }
  onItemHit() {
    this.swing = 1.5;
    this.g.audio.sfx('furin', this.pos, 1);
    this.g.events.emit('windchime', {});
  }
}

// ---------------------------------------------------------------------------- scarecrow
class Scarecrow extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.torn = false;
    const w = group();
    w.add(cyl(0.05, 0.06, 2.0, C.wood, { y: 1.0 }));
    w.add(cyl(0.04, 0.04, 1.7, C.wood, { y: 1.38, rz: Math.PI / 2 }));
    w.add(revolve([[0, 0], [0.34, 0], [0.3, 0.3], [0.24, 0.72], [0.12, 0.86], [0, 0.86]], '#7791a8', { y: 0.72, seg: 16 }));
    for (const s of [-1, 1]) {
      w.add(cyl(0.13, 0.17, 0.62, '#7791a8', { x: s * 0.44, y: 1.38, rz: s * Math.PI / 2 }));
      for (let i = 0; i < 5; i++) w.add(cone(0.025, 0.26, '#d9bd7c', { x: s * 0.86, y: 1.38 + (i - 2) * 0.035, z: (i % 2) * 0.05, rz: -s * (Math.PI / 2 + (i - 2) * 0.2) }));
    }
    for (const [x, y, c] of [[0.13, 1.0, '#c98a7a'], [-0.1, 1.24, '#e2cf96']]) w.add(box(0.14, 0.14, 0.03, c, { x, y, z: 0.29, rz: 0.2, rx: -0.1 }));
    w.add(box(0.56, 0.1, 0.1, '#c96a55', { y: 1.55, z: 0.1, r: 0.04 }));
    for (let i = 0; i < 9; i++) w.add(cone(0.03, 0.34, '#d9bd7c', { x: Math.cos(i * 0.7) * 0.22, y: 0.62, z: Math.sin(i * 0.7) * 0.22, rx: Math.PI, rz: Math.cos(i * 0.7) * 0.25 }));
    w.add(sphere(0.21, '#ead9b2', { y: 1.76, sy: 1.08 }));
    for (const k of [-1, 1]) for (const r of [0.78, -0.78]) w.add(box(0.085, 0.016, 0.012, '#5c4a40', { x: k * 0.075, y: 1.8, z: 0.2, rz: r, r: 0 }));
    w.add(box(0.13, 0.016, 0.012, '#5c4a40', { y: 1.69, z: 0.2, r: 0 }));
    this.whole = fuse(w);
    this.root.add(this.whole);
    const k = group();
    k.add(cyl(0.05, 0.06, 2.0, C.wood, { y: 1.0, rz: 0.12 }));
    k.add(blob(0.5, '#d9bd7c', { y: 0.04, sy: 0.35, seed: 2 }));
    k.add(box(0.5, 0.05, 0.4, '#7791a8', { x: 0.5, y: 0.03, ry: 0.5 }));
    k.add(sphere(0.2, '#ead9b2', { x: -0.5, y: 0.17, z: 0.3 }));
    this.wreck = fuse(k);
    this.wreck.visible = false;
    this.root.add(this.wreck);
    g.world.addCircle({ x: spec.x, z: spec.z, r: 0.22, top: 2.0, climb: 'pole', tag: 'scarecrow', perch: { x: spec.x, y: 2.05, z: spec.z } });
    this.tidyAct = 'repair';
    this.tidyTime = 6;
    this.tidyLine = 'My poor kakashi!';
  }
  tearInfo(p) {
    if (this.torn || !this.near(p, 1.3, 0.8)) return null;
    return { label: 'Tear the scarecrow apart', time: 1.1 };
  }
  tearComplete(p) {
    const g = this.g;
    if (this.torn) return;
    this.torn = true;
    this.whole.visible = false;
    this.wreck.visible = true;
    g.audio.sfx('tear', this.pos, 1);
    g.particles.confetti(this.pos.x, 1.2, this.pos.z, 60, ['#d9bd7c', '#c4a565', '#e6d09a', '#7791a8']);
    g.mischief('scarecrow', this.pos, { points: 180, label: 'Straw storm!', owner: 'farmer' });
    g.events.emit('scarecrowTorn', {});
    for (const it of g.items.items) {
      if (it.type === 'strawHat' && it.state === 'hanging' && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.5) {
        it.release(v.set(rand(-2, 2), 4, 2));
        it.loosen();
      }
    }
    g.sufferById('farmer', 'scarecrow', 14, 'His oldest friend, disembowelled');
  }
  needsTidy(npc) {
    return this.torn && npc.id === 'farmer';
  }
  tidy() {
    this.repair();
  }
  repair() {
    this.torn = false;
    this.whole.visible = true;
    this.wreck.visible = false;
  }
}

// ---------------------------------------------------------------------------- persimmon tree
class FruitTree extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.fruit = 3;
    this.regrowT = 0;
  }
  onPerch(p, c) {
    if (dist2d(c.x ?? 0, c.z ?? 0, this.pos.x, this.pos.z) > 0.6) return;
    this.onShake();
  }
  onShake() {
    const g = this.g;
    if (this.fruit <= 0) return;
    for (let i = 0; i < this.fruit; i++) {
      const a = rand(0, Math.PI * 2);
      g.items.spawnLoose({ type: 'persimmon', x: this.pos.x + Math.cos(a) * 1.2, y: 3, z: this.pos.z + Math.sin(a) * 1.2 }, v.set(Math.cos(a) * 1.5, 1, Math.sin(a) * 1.5));
    }
    this.fruit = 0;
    g.audio.sfx('rustle', this.pos, 1);
    g.particles.leaves(this.pos.x, 3, this.pos.z, 12, g.pal.green);
    g.events.emit('treeShake', {});
    g.ui.toast('Persimmons tumble out of the tree!', 'good');
  }
  update(dt) {
    if (this.fruit < 3) {
      this.regrowT += dt;
      if (this.regrowT > 60) {
        this.regrowT = 0;
        this.fruit++;
      }
    }
  }
}

// ---------------------------------------------------------------------------- well
class Well extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    m.add(revolve([[0, 0], [0.92, 0], [0.88, 0.1], [0.82, 0.12], [0.82, 0.78], [0.88, 0.8], [0.88, 0.9], [0.64, 0.9], [0.64, 0.6], [0, 0.6]], C.stone, { seg: 20 }));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) m.add(box(0.42, 0.17, 0.1, i % 2 ? C.stoneDark : C.stoneLight, { x: Math.sin(((i + (r % 2) * 0.5) / 9) * 6.283) * 0.81, y: 0.24 + r * 0.21, z: Math.cos(((i + (r % 2) * 0.5) / 9) * 6.283) * 0.81, ry: ((i + (r % 2) * 0.5) / 9) * 6.283, r: 0.03 }));
    m.add(cyl(0.62, 0.62, 0.02, '#4c5f64', { y: 0.62, seg: 20, bevel: 0 }));
    for (const k of [-1, 1]) m.add(box(0.13, 2.15, 0.13, C.wood, { x: k * 0.8, y: 1.07 }));
    m.add(cyl(0.05, 0.05, 1.7, C.woodDark, { y: 1.85, rz: Math.PI / 2 }));
    m.add(cyl(0.12, 0.12, 0.42, '#c9b58a', { y: 1.85, rz: Math.PI / 2 }));
    m.add(cyl(0.012, 0.012, 1.0, '#c9b58a', { y: 1.35, z: 0.1 }));
    m.add(roofMesh(1.8, 0.95, 2.12, 0.5, 0.3, g.pal.roof, null, 'x', g.pal.snow));
    this.root.add(fuse(m, { ao: true }));
    const c = g.world.addCircle({ x: spec.x, z: spec.z, r: 0.82, top: 0.88, walk: false, tag: 'well' });
    c.itemPass = true;
  }
  update() {
    const g = this.g;
    for (const it of g.items.items) {
      if (it.state !== 'air') continue;
      if (it.pos.y > 1.3 || it.pos.y < 0.3) continue;
      if (dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) > 0.62) continue;
      g.audio.sfx('plop', this.pos, 1);
      g.particles.splash(this.pos.x, 0.9, this.pos.z, 8);
      g.events.emit('wellDrop', { item: it });
      g.mischief('well', this.pos, { points: 80, label: 'Plop!', owner: it.owner, item: it });
      it.remove();
    }
    // things resting on the rim fall in
    for (const it of g.items.items) {
      if (it.state === 'rest' && it.pos.y > 0.7 && it.pos.y < 1 && dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < 0.62) {
        it.release();
      }
    }
  }
}

// ---------------------------------------------------------------------------- hideout stash
class Stash extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.r = spec.r;
    const m = group();
    const straw = ['#d9bd7c', '#c4a565', '#e6d09a', '#cfae6c'];
    m.add(cyl(spec.r, spec.r, 0.06, '#cdb07a', { y: 0.03, seg: 28 }));
    for (let r = 0; r < 3; r++) for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r * 0.12;
      const q = spec.r + 0.02 + r * 0.16;
      m.add(cyl(0.1, 0.1, 0.72, straw[(i + r) % 4], { x: Math.cos(a) * q, y: 0.12 + r * 0.13, z: Math.sin(a) * q, rx: Math.PI / 2, ry: 0, rz: 0, order: 'YXZ' }).rotateZ(a + 0.12 + rand(-0.12, 0.12)));
    }
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2;
      const q = Math.sqrt(Math.random()) * (spec.r - 0.25);
      m.add(box(0.34, 0.02, 0.05, straw[i % 4], { x: Math.cos(a) * q, y: 0.07 + Math.random() * 0.03, z: Math.sin(a) * q, ry: Math.random() * 3, r: 0 }));
    }
    const log = group({ x: -spec.r - 1.0, z: 0.4, ry: 0.5 });
    log.add(cyl(0.56, 0.6, 2.1, C.trunk, { y: 0.55, rz: Math.PI / 2, seg: 18, bevel: 0.06 }));
    log.add(cyl(0.42, 0.42, 2.14, '#5a463a', { y: 0.55, rz: Math.PI / 2, seg: 18, bevel: 0 }));
    log.add(blob(0.32, '#9bb57a', { x: 0.3, y: 1.08, sy: 0.35 }));
    log.add(blob(0.2, '#8aa96b', { x: -0.35, y: 1.06, z: 0.2, sy: 0.35, seed: 3 }));
    m.add(log);
    const sign = group({ x: spec.r + 0.95, z: -0.5, ry: -0.4 });
    sign.add(box(0.09, 1.1, 0.09, C.woodDark, { y: 0.55 }));
    sign.add(slab([[-0.45, -0.24], [0.4, -0.22], [0.47, 0], [0.41, 0.23], [-0.44, 0.22]], 0.07, C.woodLight, { y: 1.05 }));
    m.add(sign);
    this.root.add(fuse(m, { ao: true }));
    const txt = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.35), new THREE.MeshLambertMaterial({ map: TX.signTex('ひみつ基地', '#c49f74', '#5a4436') }));
    txt.position.set(spec.r + 0.95 + Math.sin(-0.4) * 0.045, 1.05, -0.5 + Math.cos(-0.4) * 0.045);
    txt.rotation.y = -0.4;
    this.root.add(txt);
    this.glow = 0;
  }
  update(dt) {
    const g = this.g;
    for (const it of g.items.items) {
      const inside = dist2d(it.pos.x, it.pos.z, this.pos.x, this.pos.z) < this.r + 0.3;
      if (!it.stashed && inside && it.state === 'rest') {
        it.stashed = true;
        g.onStash(it);
      } else if (it.stashed && (!inside || it.state === 'gone' || it.state === 'held')) {
        it.stashed = false;
      }
    }
    if (Math.random() < dt * 0.6) g.particles.sparkle(this.pos.x + rand(-1.5, 1.5), 0.3, this.pos.z + rand(-1.5, 1.5), 1, '#fff6c0');
  }
}

// ---------------------------------------------------------------------------- public restroom
class Toilet extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.busy = 0;
  }
  interactInfo(p) {
    if (!this.near(p, 1.3, 0.6) || p.held) return null;
    return { label: 'Use the restroom (how civilised!)' };
  }
  interact(p) {
    const g = this.g;
    if (p.bladder < 15 && p.belly < 1) {
      g.ui.toast("You don't need to go. Have a drink or a snack first.", 'info');
      return;
    }
    p.state = 'drain';
    p.rig.root.visible = false;
    this.busy = 2.4;
    g.audio.sfx('door', this.pos, 0.8);
  }
  update(dt) {
    if (this.busy <= 0) return;
    const g = this.g;
    this.busy -= dt;
    if (this.busy < 1.2 && !this.flushed) {
      this.flushed = true;
      g.audio.sfx('flush', this.pos, 1);
    }
    if (this.busy <= 0) {
      this.flushed = false;
      const p = g.player;
      p.state = 'move';
      p.rig.root.visible = true;
      p.teleport(this.pos.x - 0.6, this.pos.z);
      p.bladder = 0;
      p.belly = 0;
      g.audio.sfx('door', this.pos, 0.8);
      g.particles.sparkle(p.pos.x, 0.6, p.pos.z, 14);
      g.ui.toast('How civilised. Nobody will ever believe it.', 'good');
      g.events.emit('civilized', {});
      g.mischief('civilized', this.pos, { points: 200, label: 'So civilised!', silent: true });
    }
  }
}

// ---------------------------------------------------------------------------- onsen steam
class Steam extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.warm = 0;
  }
  // somebody has warmed up the spring
  onPee(dt) {
    const was = this.warm;
    this.warm = Math.min(1.5, this.warm + dt);
    if (was < 0.6 && this.warm >= 0.6) {
      this.g.events.emit('onsenPee', {});
      this.g.mischief('onsenPee', this.pos, { points: 300, label: 'Warmed it up!', silent: true });
      this.t = 25;
    }
  }
  update(dt) {
    if (this.t > 0) this.t -= dt;
    else this.warm = Math.max(0, this.warm - dt * 0.2);
    const g = this.g;
    const s = this.spec;
    const rate = g.pal.snow ? 7 : 3.5;
    if (Math.random() < dt * rate) {
      const a = rand(0, Math.PI * 2);
      const r = Math.sqrt(Math.random());
      g.particles.steam(s.x + Math.cos(a) * s.rx * r, 0.1, s.z + Math.sin(a) * s.rz * r, g.pal.snow ? 0.45 : 0.32, this.warm > 0.6 && Math.random() < 0.6 ? '#f0e4a0' : '#ffffff');
    }
  }
}

// ---------------------------------------------------------------------------- koi
class Koi extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.fish = [];
    const cols = [['#e39a5a', '#f7f1e6'], ['#f7f1e6', '#d4705a'], ['#e8c36a', '#e39a5a'], ['#f7f1e6', '#57504e'], ['#d4705a', '#f7f1e6'], ['#f7f1e6', '#e39a5a']];
    for (let i = 0; i < spec.n; i++) {
      const f = group();
      f.add(sphere(0.12, cols[i][0], { sz: 2.4, sy: 0.5 }));
      f.add(sphere(0.08, cols[i][1], { z: 0.08, y: 0.03, sz: 1.5, sy: 0.4 }));
      f.add(cone(0.09, 0.2, cols[i][0], { z: -0.34, rx: Math.PI / 2, sx: 0.3 }));
      f.position.y = 0.04;
      this.root.add(f);
      this.fish.push({ m: f, a: rand(0, 6), sp: rand(0.2, 0.4), rr: rand(0.4, 0.95) });
    }
    this.root.position.y = 0;
    this.feedT = 0;
    this.feedPt = null;
  }
  feed(x, z) {
    this.feedT = 6;
    this.feedPt = [x - this.pos.x, z - this.pos.z];
  }
  update(dt) {
    const s = this.spec;
    this.feedT -= dt;
    for (const f of this.fish) {
      f.a += f.sp * dt * (this.feedT > 0 ? 2 : 1);
      let x = Math.cos(f.a) * s.rx * f.rr;
      let z = Math.sin(f.a) * s.rz * f.rr;
      if (this.feedT > 0 && this.feedPt) {
        const fx = clamp(this.feedPt[0], -s.rx * 0.8, s.rx * 0.8);
        const fz = clamp(this.feedPt[1], -s.rz * 0.8, s.rz * 0.8);
        x = x * 0.3 + fx * 0.7;
        z = z * 0.3 + fz * 0.7;
      }
      const px = f.m.position.x;
      const pz = f.m.position.z;
      f.m.position.x += (x - px) * Math.min(1, dt * 2);
      f.m.position.z += (z - pz) * Math.min(1, dt * 2);
      const dx = f.m.position.x - px;
      const dz = f.m.position.z - pz;
      if (Math.abs(dx) + Math.abs(dz) > 1e-4) f.m.rotation.y = Math.atan2(dx, dz);
      f.m.children[2].rotation.y = Math.sin(this.g.time * 8 + f.a) * 0.5;
    }
  }
}

// ---------------------------------------------------------------------------- pigeons
let birdIdx = 0;
class Birds extends Fixture {
  constructor(g, spec) {
    super(g, { ...spec, key: birdIdx++ });
    this.birds = [];
    this.root.position.set(0, 0, 0);
    for (let i = 0; i < spec.n; i++) {
      const bb = group();
      const pc = ['#a3a9b0', '#b7b2ac', '#8f979f'][i % 3];
      bb.add(sphere(0.12, pc, { sz: 1.45, sy: 0.92, y: 0.02 }));
      bb.add(sphere(0.075, shade(pc, 0.8), { y: 0.13, z: 0.13 }));
      bb.add(sphere(0.08, '#7f9b92', { y: 0.07, z: 0.1, sy: 0.7 }));
      bb.add(cone(0.02, 0.06, '#e2a65a', { y: 0.12, z: 0.22, rx: Math.PI / 2 }));
      bb.add(box(0.1, 0.02, 0.16, shade(pc, 0.8), { z: -0.2, y: 0.0 }));
      for (const k of [-1, 1]) {
        bb.add(sphere(0.012, '#45403f', { x: k * 0.06, y: 0.15, z: 0.17 }));
        bb.add(cyl(0.008, 0.008, 0.1, '#d98a7a', { x: k * 0.04, y: -0.08 }));
      }
      const b = fuse(bb);
      const wing = (k) => {
        const w = group();
        w.add(sphere(0.1, shade(pc, 0.92), { x: k * 0.07, sy: 0.25, sz: 1.3 }));
        const f = fuse(w);
        f.position.set(k * 0.07, 0.06, 0);
        b.add(f);
        return f;
      };
      const wl = wing(-1);
      const wr = wing(1);
      this.root.add(b);
      const hx = spec.x + rand(-2, 2);
      const hz = spec.z + rand(-2, 2);
      b.position.set(hx, 0.1, hz);
      this.birds.push({ m: b, wl, wr, hx, hz, state: 'peck', t: rand(0, 3), vx: 0, vy: 0, vz: 0 });
    }
    this.scaredT = 0;
  }
  scare(src) {
    const g = this.g;
    if (this.scaredT > 0) return;
    this.scaredT = 14;
    for (const b of this.birds) {
      const a = yawTo(src.x, src.z, b.m.position.x, b.m.position.z) + rand(-0.6, 0.6);
      b.state = 'fly';
      b.vx = Math.sin(a) * rand(4, 6);
      b.vz = Math.cos(a) * rand(4, 6);
      b.vy = rand(3, 5);
    }
    g.audio.sfx('flap', { x: this.spec.x, y: 0, z: this.spec.z }, 1);
    g.events.emit('birdsScatter', {});
    g.mischief('birds', { x: this.spec.x, y: 0, z: this.spec.z }, { points: 30, label: 'Flap flap!', silent: true });
  }
  onBark(p, d) {
    if (d < 12) this.scare(p.pos);
  }
  update(dt) {
    const g = this.g;
    const p = g.player;
    this.scaredT -= dt;
    if (p && this.scaredT <= 0 && dist2d(p.pos.x, p.pos.z, this.spec.x, this.spec.z) < 4 && Math.hypot(p.vel.x, p.vel.z) > 3) this.scare(p.pos);
    for (const b of this.birds) {
      if (b.state === 'fly') {
        b.m.position.x += b.vx * dt;
        b.m.position.y += b.vy * dt;
        b.m.position.z += b.vz * dt;
        b.m.rotation.y = Math.atan2(b.vx, b.vz);
        const f = Math.sin(g.time * 30) * 0.8;
        b.wl.rotation.z = f;
        b.wr.rotation.z = -f;
        if (this.scaredT < 6) {
          b.state = 'return';
        }
      } else if (b.state === 'return') {
        const dx = b.hx - b.m.position.x;
        const dz = b.hz - b.m.position.z;
        const d = Math.hypot(dx, dz);
        const f = Math.sin(g.time * 30) * 0.8;
        b.wl.rotation.z = f;
        b.wr.rotation.z = -f;
        if (d < 0.3) {
          b.m.position.set(b.hx, 0.1, b.hz);
          b.state = 'peck';
          b.wl.rotation.z = 0;
          b.wr.rotation.z = 0;
        } else {
          const sp = Math.min(d, 6 * dt);
          b.m.position.x += (dx / d) * sp;
          b.m.position.z += (dz / d) * sp;
          b.m.position.y = Math.max(0.1, Math.min(b.m.position.y, d * 0.5));
          b.m.rotation.y = Math.atan2(dx, dz);
        }
      } else {
        b.t -= dt;
        if (b.t <= 0) {
          b.t = rand(0.5, 2.5);
          if (Math.random() < 0.4) {
            b.hx = this.spec.x + rand(-2.2, 2.2);
            b.hz = this.spec.z + rand(-2.2, 2.2);
          }
        }
        const dx = b.hx - b.m.position.x;
        const dz = b.hz - b.m.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          b.m.position.x += (dx / d) * Math.min(d, dt * 0.6);
          b.m.position.z += (dz / d) * Math.min(d, dt * 0.6);
          b.m.rotation.y = Math.atan2(dx, dz);
        }
        b.m.rotation.x = Math.max(0, Math.sin(g.time * 6 + b.hx)) * 0.5;
      }
    }
  }
}

// ---------------------------------------------------------------------------- jizo hat stands
let hsIdx = 0;
class HatStand extends Fixture {
  constructor(g, spec) {
    super(g, { ...spec, key: hsIdx++ });
    this.hatItem = null;
  }
  useInfo(p, item) {
    if (!item.def.hat || this.hatItem || !this.near(p, 1.25, 0.6)) return null;
    return { label: `Put the ${item.name.toLowerCase()} on the Jizo statue` };
  }
  use(p, item) {
    const g = this.g;
    p.held = null;
    item.release();
    item.state = 'hanging';
    item.sleeping = true;
    item.pos.set(this.pos.x, this.spec.y - 0.06 - (item.def.grip || 0), this.pos.z);
    item.mesh.position.copy(item.pos);
    item.yaw = 0;
    item.mesh.rotation.set(0, 0, 0);
    item.pop = 1;
    this.hatItem = item;
    g.particles.hearts(this.pos.x, 1.4, this.pos.z, 4);
    g.audio.sfx('chime', this.pos, 0.8);
    g.ui.toast('The Jizo looks warmer already. (Just like the old Kasa-Jizo tale!)', 'good');
    g.events.emit('jizoHat', { item });
    g.mischief('jizoHat', this.pos, { points: 150, label: 'Kasa Jizo!', silent: true });
  }
  update() {
    if (this.hatItem && (this.hatItem.state !== 'hanging' || this.hatItem.gone)) this.hatItem = null;
  }
}

// ---------------------------------------------------------------------------- omikuji fortunes
class Omikuji extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    for (const k of [-1, 1]) m.add(box(0.12, 1.55, 0.12, C.wood, { x: k * 1.05, y: 0.77 }));
    m.add(box(2.4, 0.1, 0.14, C.wood, { y: 1.55 }));
    for (let r = 0; r < 3; r++) m.add(cyl(0.013, 0.013, 2.1, '#cdb98e', { y: 0.55 + r * 0.36, rz: Math.PI / 2 }));
    const kn = group();
    for (let r = 0; r < 3; r++) for (let i = 0; i < 13; i++) {
      const x = -0.96 + i * 0.16 + rand(-0.03, 0.03);
      kn.add(box(0.075, 0.05, 0.05, '#fbf7ec', { x, y: 0.55 + r * 0.36, z: rand(-0.02, 0.02) }));
      kn.add(box(0.05, 0.13, 0.02, i % 4 ? '#fbf7ec' : '#f3dcd8', { x: x + 0.01, y: 0.48 + r * 0.36, z: 0.03, rz: rand(-0.3, 0.3), r: 0 }));
    }
    this.knots = fuse(kn);
    const fb = group({ x: 1.5 });
    fb.add(box(0.44, 0.06, 0.44, C.woodDark, { y: 0.03 }));
    fb.add(box(0.36, 0.46, 0.36, '#c96a55', { y: 0.28 }));
    fb.add(box(0.4, 0.07, 0.4, '#e2c36a', { y: 0.53 }));
    fb.add(cyl(0.08, 0.08, 0.03, '#5a463a', { y: 0.57 }));
    m.add(fb);
    this.root.add(fuse(m, { ao: true }), this.knots);
    g.world.addBoxC(spec.x, spec.z, 2.3, 0.25, 1.5, { opaque: false, tag: 'omikuji' });
    g.world.addBoxC(spec.x + 1.5, spec.z, 0.35, 0.35, 0.55, { walk: true, opaque: false, tag: 'omikujibox' });
    this.draws = 6;
    this.torn = false;
    this.tidyAct = 'repair';
    this.tidyTime = 4;
    this.tidyLine = 'The fortunes! How unlucky...';
  }
  interactInfo(p) {
    if (p.held || this.draws <= 0) return null;
    if (dist2d(p.pos.x, p.pos.z, this.pos.x + 1.5, this.pos.z) > 1.2) return null;
    return { label: 'Draw a fortune (omikuji)' };
  }
  interact(p) {
    const g = this.g;
    p.startAction('tug', 0.6, {
      lockMove: true, anim: 'dig',
      onDone: () => {
        this.draws--;
        const f = pick(FORTUNES);
        const it = g.items.spawn({ type: 'omikuji', x: this.pos.x + 1.5, y: p.pos.y + 0.6, z: this.pos.z, owner: null });
        p.pickUp(it);
        g.audio.sfx('chime', this.pos, 0.8);
        g.ui.fortune(f);
        g.events.emit('fortune', { f });
      },
    });
  }
  tearInfo(p) {
    if (this.torn || !this.near(p, 1.5, 0.8)) return null;
    return { label: 'Tear down the fortunes', time: 1.1 };
  }
  tearComplete() {
    const g = this.g;
    if (this.torn) return;
    this.torn = true;
    this.knots.visible = false;
    g.audio.sfx('tear', this.pos, 1);
    g.particles.confetti(this.pos.x, 1, this.pos.z, 40, ['#fbf7ec', '#ffffff', '#f0e8d8']);
    g.mischief('omikuji', this.pos, { points: 130, label: 'Bad luck!', owner: 'priest' });
    g.events.emit('omikujiTorn', {});
  }
  needsTidy(npc) {
    return this.torn && npc.id === 'priest';
  }
  tidy() {
    this.repair();
  }
  repair() {
    this.torn = false;
    this.knots.visible = true;
  }
}

// ---------------------------------------------------------------------------- shoji screen panels
class Shoji extends Fixture {
  constructor(g, spec) {
    super(g, { ...spec, key: spec.i });
    this.torn = false;
    this.mat = new THREE.MeshLambertMaterial({ map: TX.shojiTex(false) });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.2), this.mat);
    m.position.set(0, 1.62, 0);
    this.root.add(m);
    m.receiveShadow = true;
    const fr = group();
    fr.add(box(3.75, 0.09, 0.07, C.woodDark, { y: 2.72 }));
    fr.add(box(3.75, 0.09, 0.07, C.woodDark, { y: 0.53 }));
    for (const x of [-1.84, 0, 1.84]) fr.add(box(0.08, 2.2, 0.06, C.woodDark, { x, y: 1.62 }));
    this.root.add(fuse(fr));
    this.pos.y = 0.5;
    this.tidyAct = 'repair';
    this.tidyTime = 5;
    this.tidyLine = 'Ara ara... my shoji!';
  }
  tearInfo(p) {
    if (this.torn) return null;
    if (Math.abs(p.pos.x - this.pos.x) > 1.6 || p.pos.z < this.pos.z || p.pos.z - this.pos.z > 1.3) return null;
    return { label: 'Poke a hole in the paper screen', time: 0.5 };
  }
  tearComplete() {
    const g = this.g;
    if (this.torn) return;
    this.torn = true;
    this.mat.map = TX.shojiTex(true);
    this.mat.needsUpdate = true;
    g.audio.sfx('rip', this.pos, 1);
    g.particles.confetti(this.pos.x, 1.4, this.pos.z + 0.2, 20, ['#f6f1e3', '#ffffff']);
    g.mischief('shoji', this.pos, { points: 150, label: 'Poke!', owner: 'grandma' });
    g.sufferById('grandma', 'shoji' + this.spec.i, 13, 'A monkey-shaped hole in the paper screen');
    g.events.emit('shojiTear', { i: this.spec.i });
  }
  hitTest(it) {
    return !this.torn && Math.abs(it.pos.x - this.pos.x) < 1.7 && Math.abs(it.pos.z - this.pos.z) < 0.4 && it.pos.y > 0.5 && it.pos.y < 2.7;
  }
  onItemHit() {
    this.tearComplete();
  }
  needsTidy(npc) {
    return this.torn && npc.id === 'grandma';
  }
  get tidyPoint() {
    return { x: this.pos.x, z: this.pos.z + 1.6 };
  }
  tidy() {
    this.torn = false;
    this.mat.map = TX.shojiTex(false);
    this.mat.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------- honour-system coin box
class CoinBox extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    m.add(box(0.26, 0.26, 0.2, '#7e9fb0', { y: 0.13 }));
    m.add(box(0.28, 0.04, 0.22, '#5f8292', { y: 0.27 }));
    m.add(box(0.12, 0.02, 0.03, '#45403f', { y: 0.29, r: 0 }));
    this.root.add(fuse(m));
    this.coins = 3;
  }
  interactInfo(p) {
    if (p.held || this.coins <= 0 || !this.near(p, 1.2, 1.2)) return null;
    return { label: 'Shake the honesty box' };
  }
  interact(p) {
    const g = this.g;
    p.startAction('rummage', p.c.rummageTime, {
      lockMove: true, anim: 'dig',
      onDone: () => {
        this.coins--;
        g.items.spawnLoose({ type: 'coin', x: this.pos.x, y: this.pos.y + 0.4, z: this.pos.z + 0.3 }, v.set(rand(-0.5, 0.5), 2.5, 1.5));
        g.audio.sfx('coin', this.pos, 1);
        g.mischief('coinbox', this.pos, { points: 40, label: 'Dishonest!', silent: true });
      },
    });
  }
}

// ---------------------------------------------------------------------------- the dango grill
class Grill extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    m.add(box(1.0, 0.62, 0.7, '#6b6763', { y: 0.55 }));
    m.add(box(1.08, 0.08, 0.78, '#55514e', { y: 0.88 }));
    m.add(box(0.86, 0.04, 0.56, '#3f3b39', { y: 0.92 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.add(box(0.09, 0.3, 0.09, '#55514e', { x: sx * 0.42, y: 0.13, z: sz * 0.27 }));
    for (let i = 0; i < 8; i++) m.add(cyl(0.01, 0.01, 0.62, '#a9aeb0', { x: -0.38 + i * 0.108, y: 0.965, rx: Math.PI / 2 }));
    for (let i = 0; i < 4; i++) {
      m.add(cyl(0.01, 0.01, 0.62, C.woodPale, { x: -0.3 + i * 0.2, y: 1.0, z: 0.08, rx: Math.PI / 2 }));
      for (let k = 0; k < 3; k++) m.add(sphere(0.055, ['#e6c79a', '#d9ae78', '#efdcb8'][k], { x: -0.3 + i * 0.2, y: 1.0, z: -0.16 + k * 0.11 }));
    }
    this.root.add(fuse(m, { ao: true }));
    this.coals = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.03, 0.5), new THREE.MeshBasicMaterial({ color: '#f0803c' }));
    this.coals.position.y = 0.93;
    this.root.add(this.coals);
    this.col = g.world.addBoxC(spec.x, spec.z, 1.0, 0.7, 0.98, { opaque: false, walk: true, tag: 'grill' });
    this.lit = true;
    this.t = 0;
    this.dampT = 0;
    this.tidyAct = 'pray';
    this.tidyTime = 4;
    this.tidyLine = 'Who... put my fire out?';
  }
  setLit(on) {
    this.lit = on;
    this.coals.material.color.set(on ? '#f0803c' : '#57504c');
  }
  douse(kind) {
    if (!this.lit) return;
    const g = this.g;
    this.setLit(false);
    this.t = 40;
    g.audio.sfx('sizzle', this.pos, 1);
    for (let i = 0; i < 12; i++) g.particles.steam(this.pos.x + rand(-0.4, 0.4), 1, this.pos.z + rand(-0.3, 0.3), 0.3, kind === 'pee' ? '#f0e8b0' : '#ffffff');
    g.events.emit('grillOut', { kind });
    g.mischief('grillOut', this.pos, { points: kind === 'pee' ? 260 : 160, label: kind === 'pee' ? 'Extinguished!' : 'Psshhh!', owner: 'dango' });
    g.sufferById('dango', 'grill', kind === 'pee' ? 28 : 16, kind === 'pee' ? 'Secret sauce was not the recipe' : 'Grill put out mid-service');
  }
  onPee(dt) {
    this.dampT += dt;
    if (this.lit && Math.random() < 0.3) this.g.particles.steam(this.pos.x + rand(-0.3, 0.3), 1, this.pos.z, 0.16, '#f0e8b0');
    if (this.dampT > 0.55) this.douse('pee');
  }
  hitTest(it) {
    return it.pos.y < 1.5 && it.pos.y > 0.4 && Math.abs(it.pos.x - this.pos.x) < 0.6 + it.r && Math.abs(it.pos.z - this.pos.z) < 0.45 + it.r;
  }
  onItemHit(it) {
    this.taste(it);
  }
  taste(it) {
    const g = this.g;
    if (!this.lit) return;
    if (it.def.fireworks) {
      it.remove();
      g.chaos.push(new Fireworks(g, this.pos.x, 1.0, this.pos.z));
      g.sufferById('dango', 'grillfire', 24, 'Fireworks: not a grilling accessory');
    } else if (it.def.bucket && it.full) this.douse('water');
  }
  useInfo(p, item) {
    if (!item.def.fireworks || !this.lit || !this.near(p, 1.5, 0.9)) return null;
    return { label: 'Put the fireworks on the grill. Do it.' };
  }
  use(p, item) {
    p.held = null;
    item.release();
    this.taste(item);
    p.startAction('flee', 0.1, { anim: 'tear' });
  }
  update(dt) {
    const g = this.g;
    this.dampT = Math.max(0, this.dampT - dt * 0.3);
    if (this.lit) {
      if (Math.random() < dt * 2.2) g.particles.steam(this.pos.x + rand(-0.3, 0.3), 1.05, this.pos.z + rand(-0.2, 0.2), 0.14, '#efe9e0');
      if (Math.random() < dt * 0.8) g.particles.spark(this.pos.x, 1, this.pos.z, '#ffb45a', 1);
      for (const it of g.items.items) if (it.def.fireworks && (it.state === 'rest' || it.state === 'air') && this.hitTest(it)) this.taste(it);
    } else {
      this.t -= dt;
      if (this.t <= 0) this.setLit(true);
    }
  }
  needsTidy(npc) {
    return !this.lit && npc.id === 'dango';
  }
  tidy() {
    this.setLit(true);
  }
}

// ---------------------------------------------------------------------------- the town cat: not involved, thank you
class Cat extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const c = '#e6b27e';
    const w = '#f7f0e2';
    const b = group();
    b.add(sphere(0.2, c, { y: 0.14, sx: 1.5, sy: 0.72 }));
    b.add(sphere(0.12, w, { x: 0.12, y: 0.1, z: 0.08, sy: 0.7 }));
    for (let i = 0; i < 3; i++) b.add(box(0.035, 0.02, 0.2, '#cf935c', { x: -0.15 + i * 0.1, y: 0.275 - Math.abs(i - 1) * 0.02, rx: 0 }));
    b.add(torus(0.21, 0.035, c, { y: 0.05, x: -0.04, z: 0.04, rx: Math.PI / 2, arc: 2.6 }));
    this.body = fuse(b);
    const h = group();
    h.add(sphere(0.105, c, { sy: 0.9 }));
    h.add(sphere(0.05, w, { y: -0.03, z: 0.075, sy: 0.7 }));
    for (const k of [-1, 1]) {
      h.add(cone(0.042, 0.08, c, { x: k * 0.06, y: 0.1, rz: -k * 0.2 }));
      h.add(box(0.036, 0.007, 0.01, '#5c4a40', { x: k * 0.045, y: 0.012, z: 0.097, rz: k * 0.2, r: 0 }));
    }
    h.add(sphere(0.012, '#d98a7a', { y: -0.01, z: 0.122 }));
    this.head = fuse(h);
    this.head.position.set(0.24, 0.16, 0.1);
    this.head.rotation.y = 0.5;
    this.root.add(this.body, this.head);
    this.mad = 0;
    this.up = 0;
  }
  onBark(p, d) {
    if (d < 6) this.wake();
  }
  onPee() {
    this.wake();
  }
  wake() {
    const g = this.g;
    if (this.mad > 0) return;
    this.mad = 5;
    g.audio.sfx('hiss', this.pos, 0.8);
    g.ui.comic(v.set(this.pos.x, this.pos.y + 0.8, this.pos.z).clone(), 'フシャーッ', 'slap');
    g.particles.stars(this.pos.x, this.pos.y + 0.4, this.pos.z, 3);
    g.events.emit('catHiss', {});
  }
  update(dt) {
    const g = this.g;
    this.mad = Math.max(0, this.mad - dt);
    this.up = damp(this.up, this.mad > 0 ? 1 : 0, 9, dt);
    const br = Math.sin(g.time * 1.7) * 0.025;
    this.body.scale.set(1 - this.up * 0.2, 1 + br + this.up * 0.75 + (this.mad > 0 ? Math.sin(g.time * 50) * 0.02 : 0), 1);
    this.head.position.y = 0.16 + this.up * 0.2 + br * 0.2;
    this.head.rotation.x = this.up * -0.15;
    this.head.rotation.z = (1 - this.up) * -0.25;
    if (this.mad <= 0 && Math.random() < dt * 0.25) g.particles.stink && g.ui.zzz && g.ui.zzz(this.pos);
  }
}

// ---------------------------------------------------------------------------- tock
class Shishi extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const m = group();
    m.add(blob(0.42, C.stone, { y: 0.1, sy: 0.6, seed: 3, flat: 0.3, detail: 2 }));
    m.add(cyl(0.26, 0.26, 0.03, C.water, { x: 0.05, y: 0.36 }));
    for (const k of [-1, 1]) m.add(cyl(0.035, 0.035, 0.75, C.bamboo, { x: -0.55, y: 0.37, z: k * 0.13 }));
    m.add(cyl(0.05, 0.05, 1.15, C.bamboo, { x: -1.05, y: 0.57 }));
    m.add(cyl(0.04, 0.04, 0.6, C.bamboo, { x: -0.86, y: 1.0, rz: 1.25 }));
    this.root.add(fuse(m, { ao: true }));
    this.arm = fuse((() => {
      const a = group();
      a.add(cyl(0.055, 0.055, 1.0, '#b3c886', { rz: Math.PI / 2 }));
      return a;
    })());
    this.arm.position.set(-0.55, 0.62, 0);
    this.root.add(this.arm);
    this.t = 0;
    g.world.addCircle({ x: spec.x - 0.4, z: spec.z, r: 0.45, top: 0.6, opaque: false, tag: 'shishi' });
  }
  update(dt) {
    this.t += dt;
    const T = 7;
    const k = this.t % T;
    let a = -0.32;
    if (k > T - 0.75) a = -0.32 + Math.sin(((k - (T - 0.75)) / 0.75) * Math.PI) * 0.75;
    this.arm.rotation.z = a;
    const n = Math.floor(this.t / T);
    if (n !== this.n) {
      this.n = n;
      this.g.audio.sfx('tock', this.pos, 0.6);
      this.g.particles.splash(this.pos.x, 0.4, this.pos.z, 3);
    }
  }
}

// ---------------------------------------------------------------------------- egret & frogs
class Egret extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    const w = '#fbfaf4';
    const b = group();
    b.add(sphere(0.16, w, { y: 0.62, sz: 1.75, sy: 0.9 }));
    b.add(cone(0.1, 0.3, w, { y: 0.6, z: -0.36, rx: -Math.PI / 2 - 0.2 }));
    for (const k of [-1, 1]) b.add(cyl(0.012, 0.012, 0.6, '#57504c', { x: k * 0.05, y: 0.28 }));
    this.body = fuse(b);
    const n = group();
    n.add(cyl(0.035, 0.05, 0.34, w, { y: 0.14, rx: 0.5, z: 0.08 }));
    n.add(cyl(0.03, 0.035, 0.32, w, { y: 0.4, rx: -0.35, z: 0.1 }));
    n.add(sphere(0.06, w, { y: 0.56, z: 0.07, sz: 1.3 }));
    n.add(cone(0.02, 0.22, '#e2b45a', { y: 0.55, z: 0.24, rx: Math.PI / 2 }));
    for (const k of [-1, 1]) n.add(sphere(0.01, '#45403f', { x: k * 0.045, y: 0.57, z: 0.12 }));
    this.neck = fuse(n);
    this.neck.position.set(0, 0.7, 0.2);
    this.wings = [-1, 1].map((k) => {
      const f = group();
      f.add(sphere(0.3, w, { x: k * 0.27, sy: 0.12, sz: 0.62 }));
      const q = fuse(f);
      q.position.set(k * 0.08, 0.7, 0);
      q.visible = false;
      return q;
    });
    this.b = new THREE.Group();
    this.b.add(this.body, this.neck, ...this.wings);
    this.root.add(this.b);
    this.home = this.pos.clone();
    this.st = 'stand';
    this.t = 3;
    this.yaw = 0.6;
    this.dip = 0;
  }
  onBark(p, d) {
    if (d < 14) this.fly(p);
  }
  fly(p) {
    if (this.st !== 'stand') return;
    this.st = 'fly';
    this.t = 0;
    this.from = this.pos.clone();
    const spots = [[-22, 13], [-38, 13], [-37, 24], [-20, 24], [-16, 11]];
    let best = spots[0];
    let bd = -1;
    for (const s of spots) {
      const d = dist2d(s[0], s[1], p.pos.x, p.pos.z) + rand(0, 6);
      if (d > bd) {
        bd = d;
        best = s;
      }
    }
    this.to = new THREE.Vector3(best[0], 0, best[1]);
    this.g.audio.sfx('flap', this.pos, 0.7);
  }
  update(dt) {
    const p = this.g.player;
    this.t += dt;
    if (this.st === 'fly') {
      const k = clamp(this.t / 4, 0, 1);
      const e = k * k * (3 - 2 * k);
      this.pos.lerpVectors(this.from, this.to, e);
      this.pos.y = Math.sin(k * Math.PI) * 4;
      this.yaw = yawTo(this.from.x, this.from.z, this.to.x, this.to.z);
      this.wings.forEach((w, i) => {
        w.visible = true;
        w.rotation.z = (i ? 1 : -1) * (0.1 + Math.sin(this.t * 13) * 0.7);
      });
      if (k >= 1) {
        this.st = 'stand';
        this.pos.y = 0;
        for (const w of this.wings) w.visible = false;
      }
    } else {
      if (p && dist2d(p.pos.x, p.pos.z, this.pos.x, this.pos.z) < 3.4) this.fly(p);
      if (Math.random() < dt * 0.25) this.dipT = 0.7;
    }
    this.dipT = Math.max(0, (this.dipT || 0) - dt);
    this.dip = damp(this.dip, this.dipT > 0 ? 1.9 : Math.sin(this.g.time * 0.7) * 0.06, 12, dt);
    this.neck.rotation.x = this.dip;
    this.b.rotation.y = this.yaw;
    this.root.position.copy(this.pos);
  }
}

class Frogs extends Fixture {
  constructor(g, spec) {
    super(g, spec);
    this.f = [];
    for (let i = 0; i < 4; i++) {
      const m = group();
      m.add(sphere(0.09, '#93b375', { y: 0.06, sy: 0.7, sz: 1.2 }));
      for (const k of [-1, 1]) {
        m.add(sphere(0.03, '#a9c78a', { x: k * 0.045, y: 0.12, z: 0.06 }));
        m.add(sphere(0.012, '#45403f', { x: k * 0.05, y: 0.13, z: 0.085 }));
        m.add(sphere(0.045, '#86a868', { x: k * 0.08, y: 0.03, z: -0.05, sy: 0.6, sz: 1.4 }));
      }
      const f = fuse(m);
      const a = (i / 4) * 6.28 + 0.6;
      const x = Math.cos(a) * (spec.rx + 0.9);
      const z = Math.sin(a) * (spec.rz + 0.8);
      f.position.set(x, 0.24, z);
      f.rotation.y = rand(0, 6);
      this.root.add(f);
      this.f.push({ m: f, x, z, a, t: -1 });
    }
  }
  update(dt) {
    const p = this.g.player;
    for (const f of this.f) {
      if (f.t < 0) {
        if (p && dist2d(p.pos.x, p.pos.z, this.pos.x + f.x, this.pos.z + f.z) < 1.9) {
          f.t = 0;
          this.g.audio.sfx('boing', this.pos, 0.25);
        }
        continue;
      }
      const was = f.t;
      f.t += dt;
      const k = Math.min(1, f.t / 0.5);
      f.m.position.set(f.x * (1 - k * 0.6), 0.24 * (1 - k) + Math.sin(k * Math.PI) * 0.8, f.z * (1 - k * 0.6));
      if (was < 0.5 && f.t >= 0.5) {
        this.g.particles.splash(this.pos.x + f.x * 0.4, 0.05, this.pos.z + f.z * 0.4, 7);
        this.g.audio.sfx('plop', this.pos, 0.6);
        f.m.visible = false;
      }
      if (f.t > 14) {
        f.t = -1;
        f.m.visible = true;
        f.m.position.set(f.x, 0.24, f.z);
      }
    }
  }
}

const TYPES = {
  leafpile: LeafPile,
  bell: BellRope,
  offering: OfferingBox,
  vending: Vending,
  trash: TrashBin,
  drain: Drain,
  taiko: Taiko,
  windchime: WindChime,
  scarecrow: Scarecrow,
  fruittree: FruitTree,
  well: Well,
  stash: Stash,
  toilet: Toilet,
  steam: Steam,
  koi: Koi,
  birds: Birds,
  hatstand: HatStand,
  omikuji: Omikuji,
  shoji: Shoji,
  coinbox: CoinBox,
  grill: Grill,
  cat: Cat,
  shishi: Shishi,
  egret: Egret,
  frogs: Frogs,
};

export function createFixture(g, spec) {
  const Cls = TYPES[spec.type];
  if (!Cls) {
    console.warn('unknown fixture', spec.type);
    return null;
  }
  return new Cls(g, spec);
}

export function resetFixtureCounters() {
  vendIdx = 0;
  binIdx = 0;
  birdIdx = 0;
  hsIdx = 0;
}
