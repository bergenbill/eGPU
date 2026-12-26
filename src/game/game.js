import * as THREE from 'three';
import { createRenderer, Lighting, CameraRig } from '../render/renderer.js';
import { Particles, Weather } from '../render/particles.js';
import { vcFadeMat } from '../render/materials.js';
import { Input } from '../core/input.js';
import { EventBus } from '../core/events.js';
import { RNG, dateSeed, dateKey } from '../core/rng.js';
import { loadSave, writeSave, resetSave } from '../core/save.js';
import { clamp, damp, dist2d, rand, pick, yawTo } from '../core/math.js';
import { World } from '../world/physics.js';
import { NavGrid } from '../world/nav.js';
import { SEASONS } from '../world/palette.js';
import { buildTown, BOUNDS } from '../world/town.js';
import { ItemManager } from '../world/items.js';
import { createFixture, resetFixtureCounters } from '../world/fixtures.js';
import { Decals, Breakables, Swarm } from '../world/chaos.js';
import { Bus } from '../world/bus.js';
import { Player } from '../actors/player.js';
import { NPC } from '../actors/npc.js';
import { NPC_DEFS } from '../actors/npcDefs.js';
import { poopFreak, whoDidThat } from '../actors/scripts.js';
import { AudioEngine } from '../audio/audio.js';
import { Music } from '../audio/music.js';
import { UI } from '../ui/ui.js';
import { Score } from './score.js';
import { TaskManager } from './tasks.js';
import { CHARACTERS, HATS } from './characters.js';
import { buildPaper } from './paper.js';
import { AimFx } from './aimfx.js';

const DIFFICULTY = {
  chill: { vision: 0.8, stamina: 0.7, aware: 0.7, speed: 0.92 },
  normal: { vision: 1, stamina: 1, aware: 1, speed: 1 },
  sharp: { vision: 1.18, stamina: 1.3, aware: 1.35, speed: 1.05 },
};
const RUSH_TIME = 300;
const SPAWN = [-48.2, 30.8];
const HOME = [-50.5, 34.5];
const DUSK = 18.2;
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const TITLE_FOCUS = new THREE.Vector3(1, 0, -21);

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = createRenderer(canvas);
    this.camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 1, 220);
    this.rig = new CameraRig(this.camera);
    this.input = new Input(canvas);
    this.audio = new AudioEngine();
    this.music = new Music(this.audio);
    this.save = loadSave();
    this.events = new EventBus();
    this.ui = new UI(this);
    this.time = 0;
    this.paused = false;
    this.controlsEnabled = false;
    this.player = null;
    this.npcs = [];
    this.fixtures = [];
    this.drains = [];
    this.divers = [];
    this.chaos = [];
    this.chasers = new Set();
    this.timers = [];
    this.heat = 0;
    this.graceT = 0;
    this.tension = 0;
    this.stopT = 0;
    this.slowT = 0;
    this.clock = 8;
    this.dayCount = 0;
    this.mode = 'title';
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.mouseV = new THREE.Vector3();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.audio.setVolumes(this.save.settings.music, this.save.settings.sfx);
    const unlockAudio = () => {
      this.audio.init();
      this.music.init();
      this.audio.setVolumes(this.save.settings.music, this.save.settings.sfx);
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  persist() {
    writeSave(this.save);
  }
  resetProgress() {
    this.save = resetSave();
    this.persist();
  }
  get diff() {
    return this.diffCfg || DIFFICULTY.normal;
  }

  // ================================================================== world lifecycle
  buildWorld(seasonId, seed) {
    this.disposeWorld();
    resetFixtureCounters();
    this.rng = new RNG(seed);
    this.season = SEASONS[seasonId] || SEASONS.autumn;
    this.pal = this.season;
    this.scene = new THREE.Scene();
    this.lighting = new Lighting(this.scene);
    this.lighting.setPalette(this.pal);
    this.world = new World(BOUNDS);
    this.fixtureRoot = new THREE.Group();
    this.scene.add(this.fixtureRoot);
    this.tugAnchor = new THREE.Object3D();
    this.scene.add(this.tugAnchor);
    this.poi = {};
    this.drains = [];
    this.fixtures = [];
    this.npcs = [];
    this.divers = [];
    this.chaos = [];
    this.chasers.clear();
    const town = buildTown(this, this.pal, this.rng);
    this.town = town;
    this.poi = town.poi;
    this.scene.add(town.root);
    this.rig.occluders = town.occluders;
    this.particles = new Particles(this.scene);
    this.weather = new Weather(this.scene, this.pal);
    this.stains = new Decals(this);
    this.breakables = new Breakables(this);
    for (const b of town.breakables) this.breakables.add(b);
    this.items = new ItemManager(this);
    for (const spec of town.items) this.items.spawn(spec);
    for (const spec of town.fixtures) {
      const f = createFixture(this, spec);
      if (!f) continue;
      this.fixtures.push(f);
      if (f.breakable) this.breakables.add(f.breakable);
    }
    this.nav = new NavGrid(this.world);
    this.washPoints = [[-47.4, -18.6], this.poi.chozuya, [45.5, -8.3], this.poi.fountain, [36, -38.5]].filter(Boolean);
    for (const def of NPC_DEFS) {
      const n = new NPC(this, def);
      this.npcs.push(n);
      if (def.offstage) {
        n.active = false;
        n.setMode('bus');
        n.root.visible = false;
        if (n.hat) n.hat.mesh.visible = false;
      }
      if (def.carries) n.hold(this.items.spawn({ type: def.carries, x: n.pos.x, y: 1, z: n.pos.z, owner: n.id }));
    }
    this.bus = new Bus(this);
    this.fixtures.push(this.bus);
    this.music.setAmbience(this.pal.ambience);
    this.aimFx = new AimFx(this);
  }

  disposeWorld() {
    this.timers = [];
    if (!this.scene) return;
    if (this.player) this.player.dispose();
    this.player = null;
    if (this.particles.dispose) this.particles.dispose();
    this.scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if ((o.isMesh || o.isPoints) && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    });
    if (this.lighting && this.lighting.dispose) this.lighting.dispose();
    this.scene = null;
    this.audio.engine(0, null, false);
    this.tasks && this.tasks.dispose();
    this.tasks = null;
    this.events.clear();
    this.ui.clearWorld();
  }

  titleWorld() {
    this.mode = 'title';
    this.controlsEnabled = false;
    this.buildWorld('autumn', 12345);
    this.clock = 9.5;
    this.heat = 0;
    this.tension = 0;
    this.rig.orbit = true;
    this.rig.orbitT = 0;
    this.rig.zoom = 46;
    this.rig.pitchT = this.rig.pitch = 0.52;
    this.lighting.setExtent && this.lighting.setExtent(46);
    this.rig.snap(TITLE_FOCUS);
    this.ui.showHUD(false);
    this.ui.titleScreen();
  }

  quitToTitle() {
    this.paused = false;
    this.controlsEnabled = false;
    this.ui.fade(true);
    setTimeout(() => {
      this.titleWorld();
      this.ui.fade(false);
    }, 450);
  }

  // ================================================================== start a day
  startGame(opts) {
    this.lastOpts = opts;
    this.ui.fade(true);
    this.audio.init();
    this.music.init();
    setTimeout(() => {
      this._start(opts);
      this.ui.fade(false);
    }, 380);
  }
  restart() {
    if (this.lastOpts) this.startGame(this.lastOpts);
  }

  _start({ mode, char, season }) {
    const s = this.save;
    this.mode = mode;
    this.diffCfg = DIFFICULTY[s.settings.difficulty] || DIFFICULTY.normal;
    let seed = (Math.random() * 1e9) | 0;
    let seasonId = season || 'autumn';
    if (mode === 'daily') {
      seed = dateSeed();
      seasonId = new RNG(seed).pick(Object.keys(SEASONS));
    } else if (mode === 'rush') seasonId = new RNG(seed).pick(Object.keys(SEASONS));
    this.buildWorld(seasonId, seed);
    this.rig.orbit = false;
    this.lighting.setExtent && this.lighting.setExtent(21);
    this.player = new Player(this, char, s.hats.equipped[char] || 'none', SPAWN);
    this.score = new Score(this);
    this.heat = 0;
    this.tension = 0;
    this.lastMischief = null;
    this.stashedOnce = new Set();
    this.timeLeft = RUSH_TIME;
    this.warned30 = false;
    this.lastNudge = 0;
    this.clock = 8;
    this.dayCount = 0;
    this.ended = false;
    this.huntT = 5;
    this.sessionUnlocks = null;
    this.sessionStats = this.freshStats();
    this.tasks = new TaskManager(this, mode, char, s);
    this.hookEvents();
    this.rig.zoom = 24;
    this.rig.yaw = this.rig.yawTarget = 0;
    this.rig.snap(this.player.pos);
    this.ui.showHUD(true);
    this.ui.show(null);
    this.ui.buildCard();
    this.controlsEnabled = true;
    this.paused = false;
    s.stats.days++;
    this.persist();
    const c = CHARACTERS[char];
    if (mode === 'story') this.ui.titleCard('もみじ町', 'It is a lovely morning in Momiji-chō,', `and you are a horrible ${c.id === 'monkey' ? 'monkey' : 'raccoon'}.`);
    else this.ui.titleCard(this.season.jp, mode === 'rush' ? 'Mayhem Rush' : 'Daily Mischief', mode === 'rush' ? 'Five minutes. Clear the list for more.' : dateKey());
    if (!s.seenHelp) {
      s.seenHelp = true;
      this.persist();
      this.after(5.5, () => this.ui.toast('WASD to move, Shift to run, C to sneak, / for every key', 'info', 7000));
      this.after(14, () => this.ui.toast('Tab opens your notebook of horrible ideas', 'info', 6000));
    }
  }

  freshStats() {
    return { stolen: 0, chases: 0, escapes: 0, caught: 0, stashed: 0, tasks: 0, slips: 0, smashed: 0, ruined: 0, close: 0, peed: 0 };
  }

  hookEvents() {
    const s = this.save;
    const st = () => this.sessionStats;
    const on = (k, f) => this.events.on(k, f);
    on('taskDone', () => st().tasks++);
    on('slip', () => {
      st().slips++;
      s.stats.slips++;
    });
    on('smash', () => {
      st().smashed++;
      s.stats.smashed++;
    });
    on('peedOn', () => {
      st().peed++;
      s.stats.peed++;
    });
    // slapstick deserves a moment
    on('slip', (e) => this.moment(e.npc, 0.32));
    on('busHit', (e) => this.moment(e.npc, 0.3));
    on('poopHit', (e) => this.moment(e.npc, 0.3));
    // Taking the Golden Lucky Cat sets the whole town off
    on('pickup', (e) => {
      if (e.item.type !== 'goldCat' || this.catAlarm > this.time) return;
      this.catAlarm = this.time + 60;
      const p = this.player;
      this.heat = Math.max(this.heat, 2.2);
      this.lastMischief = { x: p.pos.x, z: p.pos.z, t: this.time };
      this.ui.bigText('招き猫', 'Everybody heard that.');
      this.shake(0.6);
      for (const n of this.npcs) {
        if (!n.active || n.ruined) continue;
        if (dist2d(n.pos.x, n.pos.z, p.pos.x, p.pos.z) < 32) {
          n.awareness = Math.max(n.awareness, 0.9);
          n.sleeping = false;
          n.interrupt('investigate', { x: p.pos.x, z: p.pos.z, run: true, dur: 2 });
        }
      }
      const dg = this.npcById('dango');
      if (dg && dg.active) dg.say('My lucky cat!! Somebody stop that thief!', 3, 'shout');
    });
  }

  // ================================================================== services for actors & fixtures
  after(sec, fn) {
    this.timers.push({ t: sec, fn });
  }
  fixtureByKey(key) {
    return this.fixtures.find((f) => f.key === key) || null;
  }
  npcById(id) {
    return this.npcs.find((n) => n.id === id) || null;
  }
  sufferById(id, kind, amt, label) {
    const n = this.npcById(id);
    if (n && n.active) n.suffer(kind, amt, label);
  }
  inHideout(x, z) {
    return dist2d(x, z, HOME[0], HOME[1]) < 4.5;
  }
  shake(a) {
    if (this.save.settings.shake) this.rig.shake = Math.min(1.2, Math.max(this.rig.shake, a));
  }
  hitStop(t) {
    this.stopT = Math.max(this.stopT, t);
  }
  // a blink of slow motion and a look, if it happened nearby and you had a hand in it
  moment(n, t = 0.3) {
    const p = this.player;
    if (!p || this.momentCD > this.time) return;
    const d = dist2d(p.pos.x, p.pos.z, n.pos.x, n.pos.z);
    if (d > 15) return;
    this.momentCD = this.time + 3;
    this.slowT = t;
    if (d > 2.5) this.rig.peek(n.pos, 1.5);
    this.photoReq = { n, t: 0.3 };
  }
  // the Shimbun has a photographer somewhere, and they are very quick
  takePhoto(n) {
    const c = this.canvas;
    const s = this.ui.project(n.pos.x, n.pos.y + 0.8, n.pos.z);
    if (!s.vis) return;
    const k = c.width / window.innerWidth;
    const w = Math.min(c.width, 470 * k);
    const h = w * 0.62;
    const cv = document.createElement('canvas');
    cv.width = 470;
    cv.height = 291;
    cv.getContext('2d').drawImage(c, clamp(s.x * k - w / 2, 0, c.width - w), clamp(s.y * k - h / 2, 0, Math.max(0, c.height - h)), w, h, 0, 0, 470, 291);
    try {
      const src = cv.toDataURL('image/jpeg', 0.8);
      const last = n.log.length ? n.log[n.log.length - 1].label : '';
      this.ui.photos = this.ui.photos.filter((p) => p.npc !== n.id);
      this.ui.photos.unshift({ npc: n.id, src, caption: last ? `${n.name}, moments after. "${last}."` : `${n.name}, photographed at a difficult moment.` });
      this.ui.photos.length = Math.min(this.ui.photos.length, 8);
    } catch (e) {
      /* a canvas we may not read back: no photo today */
    }
  }

  mouseRay() {
    const m = this.input.mouse;
    if (!m.inside) return null;
    this.raycaster.setFromCamera({ x: m.nx, y: m.ny }, this.camera);
    return this.raycaster.ray;
  }
  mouseGround() {
    const ray = this.mouseRay();
    if (!ray) return null;
    this.groundPlane.constant = -(this.player ? Math.min(this.player.pos.y, this.player.state === 'move' ? this.player.pos.y : 0) : 0);
    return ray.intersectPlane(this.groundPlane, this.mouseV);
  }

  noise(x, z, r, kind, src) {
    for (const n of this.npcs) {
      if (!n.active) continue;
      const d = dist2d(x, z, n.pos.x, n.pos.z);
      const rr = r * (n.def.vigilant ? 1.2 : 1);
      if (d < rr) n.hear(x, z, kind, src, d / rr);
    }
  }

  bark(p) {
    this.save.stats.barks++;
    const r = p.c.barkRadius;
    for (const n of this.npcs) {
      if (!n.active) continue;
      const d = dist2d(p.pos.x, p.pos.z, n.pos.x, n.pos.z);
      if (d < r) n.onBark(p, d, r);
      else if (d < r * 1.8) n.hear(p.pos.x, p.pos.z, 'bark', p, d / (r * 1.8));
    }
    for (const f of this.fixtures) if (f.onBark) f.onBark(p, dist2d(p.pos.x, p.pos.z, f.pos.x, f.pos.z));
    this.events.emit('bark', {});
  }

  // Slapping your own backside at somebody. A declaration of war.
  taunt(p) {
    let any = 0;
    for (const n of this.npcs) {
      if (!n.active || n.busyMode || n.isDown || n.ruined || !n.canSee(true)) continue;
      any++;
      n.suffer('taunt', 5, `Mooned by a ${n.species}`);
      n.grudge = Math.min(3, n.grudge + 1);
      if (n.mode !== 'chase') n.alarm('shoo');
    }
    if (any) this.mischief('taunt', p.pos, { points: 50 * any, label: any > 1 ? `Mooned ${any} people` : 'Come and get it!', silent: true });
    this.events.emit('taunt', { n: any });
  }

  // Anyone watching reacts to something terrible or hilarious happening to a neighbour.
  gasp(n, kind) {
    for (const o of this.npcs) {
      if (o === n || !o.active || o.ruined || o.sleeping || !['routine', 'watch'].includes(o.mode)) continue;
      if (dist2d(o.pos.x, o.pos.z, n.pos.x, n.pos.z) > 11 || !this.world.losClear(o.pos.x, o.eyeY(), o.pos.z, n.pos.x, n.pos.y + 1, n.pos.z)) continue;
      const face = [n.pos.x, n.pos.z];
      this.after(rand(0.25, 0.8), () => {
        if (!['routine', 'watch'].includes(o.mode) || o.ruined) return;
        o.yaw = yawTo(o.pos.x, o.pos.z, face[0], face[1]);
        if (kind === 'laugh') o.perform([{ act: 'laughMad', dur: rand(1.6, 2.4), say: pick(['Pfff—', 'HAHAHA!', 'I shouldn\'t laugh...', 'Oh, that\'s wonderful.']), mood: 'happy' }]);
        else o.perform([{ act: pick(['point', 'startle', 'horror']), dur: rand(1.1, 1.7), icon: '!', say: pick(['Are you ALRIGHT?', 'Oh my!', 'Daijōbu?!', 'What was THAT?']), mood: 'talk' }]);
      });
    }
  }

  mischief(kind, pos, opts = {}) {
    if (!this.player || !this.score) return;
    const pts = opts.points || 0;
    const key = kind + ':' + (opts.item ? opts.item.id : opts.npc ? opts.npc.id : Math.round(pos.x) + ',' + Math.round(pos.z));
    if (pts) this.score.add(pts, opts.label, pos, key);
    let witnessed = !!opts.witnessed;
    if (!opts.silent) for (const n of this.npcs) if (n.witness(kind, pos, opts)) witnessed = true;
    if (witnessed && !opts.silent) {
      this.heat = Math.min(3, this.heat + (opts.loud ? 0.38 : 0.26));
      this.lastMischief = { x: pos.x, z: pos.z, t: this.time };
    }
    if (kind === 'steal') {
      this.save.stats.stolen++;
      this.sessionStats.stolen++;
    }
    this.events.emit('mischief', { kind, witnessed, item: opts.item, npc: opts.npc });
  }

  // ------------------------------------------------------------------ mess
  dropPoop(x, y, z, p) {
    const hidden = !!p.bush;
    const old = this.items.byType('poop').filter((i) => i.state === 'rest');
    if (old.length >= 6) old[0].remove();
    const it = this.items.spawnLoose({ type: 'poop', x, y, z }, v1.set(rand(-0.3, 0.3), 0.6, rand(-0.3, 0.3)));
    it.thrower = y > 1.4 ? 'player' : null; // bombs away
    it.hitSet = it.hitSet || new Set();
    it.fromHigh = y > 1.4;
    this.audio.sfx('plop', p.pos, 0.8);
    this.save.stats.poops++;
    this.events.emit('poop', { hidden });
    this.mischief('poop', p.pos, { points: 20, label: hidden ? 'Discreet.' : 'Phew!', silent: true });
    // anyone who sees that has questions
    for (const n of this.npcs) if (n.active && !n.busyMode && n.canSee()) n.awareness = Math.max(n.awareness, 0.8);
  }

  // Follow the arc and see who, or what, it lands on.
  stream(from, vel, dt, p) {
    const P = this.particles;
    for (let i = 0; i < 2; i++) P.pee(from.x, from.y, from.z, vel.x * rand(0.96, 1.04), vel.y * rand(0.97, 1.03), vel.z * rand(0.96, 1.04));
    this.peeSnd = (this.peeSnd || 0) - dt;
    if (this.peeSnd <= 0) {
      this.peeSnd = 0.13;
      this.audio.sfx('trickle', from, 0.35);
    }
    const q = v1.copy(from);
    const v = v2.copy(vel);
    const h = 0.03;
    for (let t = 0; t < 1.6; t += h) {
      v.y -= 21 * h;
      q.addScaledVector(v, h);
      for (const n of this.npcs) {
        if (!n.active || n === p.mount) continue;
        const zone = n.hitZone(q.x, q.y, q.z, 0.12);
        if (!zone) continue;
        n.peedOn(dt, zone, from.y - n.pos.y > 1.5);
        if (Math.random() < 0.5) P.peeSplat(q.x, q.y, q.z, 1);
        return;
      }
      for (const f of this.fixtures) {
        if (!f.onPee || f.type === 'steam') continue;
        const r = f.type === 'vending' ? 0.75 : f.type === 'cat' ? 0.5 : 0.7;
        if (q.y < f.pos.y + (f.type === 'vending' ? 2 : 1.1) && dist2d(q.x, q.z, f.pos.x, f.pos.z) < r) {
          f.onPee(dt);
          if (Math.random() < 0.5) P.peeSplat(q.x, q.y, q.z, 1);
          return;
        }
      }
      for (const it of this.items.items) {
        if (it.state !== 'rest' || it.peed || q.y > it.pos.y + it.h + 0.1 || dist2d(q.x, q.z, it.pos.x, it.pos.z) > it.r + 0.1) continue;
        it.peedT = (it.peedT || 0) + dt;
        if (it.peedT < 0.5) continue;
        it.peed = true;
        if (it.owner) {
          this.mischief('itemPee', it.pos, { item: it, points: 70, label: 'Seasoned.', owner: it.owner });
          this.sufferById(it.owner, 'peeitem:' + it.type, 10, `Something is wrong with the ${it.name.toLowerCase()}`);
        }
      }
      const w = q.y < 0.12 && this.world.waterAt(q.x, q.z);
      const gy = this.world.groundAt(q.x, q.z, q.y + 0.12, 0.2);
      if (q.y <= gy || w) {
        if (w && !w.tiny) {
          if (Math.random() < 0.4) P.splash(q.x, 0.04, q.z, 1);
          if (w.type === 'onsen') for (const f of this.fixtures) if (f.type === 'steam') f.onPee(dt);
        } else {
          this.stains.puddle(q.x, gy, q.z, dt * 0.13, 'pee');
          if (Math.random() < 0.5) P.peeSplat(q.x, gy + 0.03, q.z, 1);
        }
        return;
      }
      const e = { x: q.x, y: q.y, z: q.z };
      if (this.world.resolve(e, 0.04, 0.05)) {
        if (Math.random() < 0.6) P.peeSplat(q.x, q.y, q.z, 1);
        const g2 = this.world.groundAt(e.x, e.z, q.y, 0.2);
        this.stains.puddle(e.x, g2, e.z, dt * 0.1, 'pee');
        return;
      }
    }
  }

  // Is there anything on the floor that ought to end somebody's dignity?
  checkHazards(n) {
    if (n.mode === 'bus' || n.pos.y > 0.9) return;
    const sp = Math.hypot(n.vel.x, n.vel.z);
    if (sp < 0.5) return;
    for (const it of this.items.items) {
      if (!it.def.slip || it.state !== 'rest' || it.pos.y > n.pos.y + 0.4) continue;
      if (dist2d(it.pos.x, it.pos.z, n.pos.x, n.pos.z) > 0.24 + it.r) continue;
      if (it.type === 'poop') {
        this.particles.goo(it.pos.x, it.pos.y + 0.05, it.pos.z, 10, it.def.splat);
        this.audio.sfx('squelch', it.pos, 1);
        this.stains.add(it.pos.x, it.pos.y, it.pos.z, 0.3, it.def.splat[0]);
        it.remove();
        n.suffer('poop', 26, 'Stepped in it. Properly.');
        this.events.emit('stepPoop', { npc: n });
        this.mischief('stepPoop', n.pos, { npc: n, points: 300, label: 'Squelch.', silent: true });
        n.slip('poop', 1.4, (m) => m.perform(poopFreak(m), whoDidThat));
        return;
      }
      // small round things shoot out from underfoot
      it.release(v1.set(-n.vel.x * 0.9 + rand(-1, 1), 2.6, -n.vel.z * 0.9 + rand(-1, 1)));
      it.spin.set(rand(-9, 9), 0, rand(-9, 9));
      n.suffer('slipitem', 14, `Undone by a ${it.name.toLowerCase()}`);
      this.mischief('slip', n.pos, { npc: n, points: 160, label: 'Whoops!', silent: true });
      n.slip(it.type, it.def.slip);
      return;
    }
    const d = this.stains.slipperyAt(n.pos.x, n.pos.z, n.pos.y);
    if (d && (sp > 1.1 || Math.random() < 0.5)) {
      d.life = Math.min(d.life, 14);
      this.particles.splash(n.pos.x, n.pos.y + 0.03, n.pos.z, 5);
      if (d.kind === 'pee') n.rig.tintLegs('#d9c36a');
      n.suffer('slip' + d.kind, 18, d.kind === 'pee' ? 'Slipped in a puddle. It was not rainwater.' : 'Slipped in a puddle');
      this.mischief('slip', n.pos, { npc: n, points: 190, label: d.kind === 'pee' ? 'Wet floor!' : 'Splash!', silent: true });
      n.slip(d.kind, 1);
    }
  }

  // ------------------------------------------------------------------ destruction
  smashAt(x, z, r, speed, vel) {
    return this.breakables.at(x, z, r, speed, vel);
  }
  smashByTag(tag, speed) {
    for (const b of this.breakables.byTag(tag)) this.breakables.smash(b, null, speed);
  }
  shakeTree(c) {
    const cx = c.x ?? (c.minX + c.maxX) / 2;
    const cz = c.z ?? (c.minZ + c.maxZ) / 2;
    for (const t of this.town.trees) {
      if (dist2d(t.x, t.z, cx, cz) > 0.7) continue;
      t.shake = 1;
      if (t.canopy) this.particles.leaves(t.x, t.cy, t.z, 16, t.colors || this.pal.leafPile);
      this.audio.sfx('leaves', { x: t.x, y: 0, z: t.z }, 0.7);
      for (const it of this.items.items) if (it.state === 'hanging' && it.type === 'hive' && dist2d(it.pos.x, it.pos.z, t.x, t.z) < 2.4) this.items.knockLoose(it, null);
    }
  }
  releaseBees(it, npc) {
    if (it.state === 'gone') return;
    const { x, y, z } = it.pos;
    this.particles.chunks(x, y + 0.2, z, 10, ['#cf9f55', '#b98840', '#e6c27c'], 3, 0.1);
    this.audio.sfx('impact:crunch', it.pos, 1);
    it.remove();
    this.chaos.push(new Swarm(this, x, y, z, npc || null));
    this.ui.toast('Hachi! Bees! Leave!', 'warn', 2200, 'bees');
  }
  nearestWater(x, z) {
    let best = null;
    let bd = Infinity;
    for (const w of this.world.waters) {
      if (w.tiny || w.type === 'well') continue;
      const cx = w.kind === 'box' ? clamp(x, w.minX + 0.6, w.maxX - 0.6) : w.x;
      const cz = w.kind === 'box' ? clamp(z, w.minZ + 0.6, w.maxZ - 0.6) : w.z;
      const d = dist2d(x, z, cx, cz);
      if (d < bd) {
        bd = d;
        best = [cx, cz, w];
      }
    }
    if (!best) return [x, z, x, z + 1];
    const [cx, cz, w] = best;
    const dx = x - cx;
    const dz = z - cz;
    const l = Math.hypot(dx, dz) || 1;
    const r = w.kind === 'box' ? 1.7 : Math.min(w.rx || w.r, w.rz || w.r) + 1.1;
    const f = this.nav.nearestFree(cx + (dx / l) * r, cz + (dz / l) * r);
    const e = f ? this.nav.toWorld(f[0], f[1]) : [cx + (dx / l) * r, cz + (dz / l) * r];
    return [e[0], e[1], cx, cz];
  }
  nearestWash(x, z) {
    let best = this.washPoints[0];
    let bd = Infinity;
    for (const w of this.washPoints) {
      const d = dist2d(x, z, w[0], w[1]);
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    return best;
  }
  // meltdown helpers: people throwing their own livelihoods about
  flingPlanted(n) {
    const it = this.items.items.find((i) => i.state === 'planted' && dist2d(i.pos.x, i.pos.z, n.pos.x, n.pos.z) < 7);
    const at = v2.set(n.pos.x, 1.4, n.pos.z);
    if (!it) return this.flingFrom(n, 'daikon');
    it.release(v1.set(rand(-6, 6), rand(6, 9), rand(-6, 6)));
    it.pos.copy(at);
    it.spin.set(rand(-9, 9), 0, rand(-9, 9));
    it.thrower = n;
    it.touched = true;
    this.particles.dirt(it.pos.x, 0.1, it.pos.z, 8);
    this.audio.sfx('pop', n.pos, 0.8);
  }
  flingFrom(n, type) {
    if (this.items.byType(type).length > 16) return;
    const a = rand(0, 6.28);
    const it = this.items.spawnLoose({ type, x: n.pos.x, y: 1.4, z: n.pos.z }, v1.set(Math.sin(a) * rand(3, 8), rand(3, 7), Math.cos(a) * rand(3, 8)));
    it.thrower = n;
    it.spin.set(rand(-9, 9), 0, rand(-9, 9));
    this.audio.sfx('throw', n.pos, 0.6);
  }

  // ------------------------------------------------------------------ home, drains, hats
  onStash(item) {
    const s = this.save;
    if (!this.player) return;
    this.events.emit('stash', { item });
    if (item.type === 'goldCat' && item.rodeBus) this.events.emit('catBus', {});
    if (this.stashedOnce.has(item.id)) return;
    this.stashedOnce.add(item.id);
    this.sessionStats.stashed++;
    const pts = Math.round(item.def.value * (item.washed ? 2 : 1)) + 50;
    this.score.add(pts, item.washed ? 'Mine! (sparkling)' : 'Mine!', item.pos, 'stash:' + item.id);
    this.audio.sfx('rare', item.pos, 0.6);
    this.particles.sparkle(item.pos.x, item.pos.y + 0.3, item.pos.z, 10);
    const isNew = !s.collection[item.type];
    s.collection[item.type] = (s.collection[item.type] || 0) + 1;
    if (isNew) this.ui.toast(`New treasure: ${item.name}`, 'gold');
    if (item.def.cosmetic) this.unlockHat(item.def.cosmetic);
    if (item.owner) this.sufferById(item.owner, 'lost:' + item.type, 12, `${item.name}: gone for good`);
    this.checkUnlocks();
    this.persist();
  }
  unlockHat(id) {
    const s = this.save;
    if (!HATS[id] || s.hats.unlocked.includes(id)) return;
    s.hats.unlocked.push(id);
    this.persist();
    this.ui.toast(`New hat: ${HATS[id].name}. Wear it from the character screen.`, 'gold', 5000);
    this.audio.sfx('unlock', null, 1);
    if (this.sessionUnlocks) this.sessionUnlocks.push('Hat: ' + HATS[id].name);
  }
  checkUnlocks() {
    const s = this.save;
    if (s.story.monkey.done.length >= 6 || s.story.raccoon.done.length >= 6 || (this.tasks && this.tasks.completedCount >= 6)) this.unlockHat('hachimaki');
    if (s.story.monkey.done.includes('goldCat') || s.story.raccoon.done.includes('goldCat')) this.unlockHat('kitsune');
    if (s.stats.caught >= 3) this.unlockHat('policeCap');
    if (Object.keys(s.collection).length >= 20) this.unlockHat('sakura');
  }

  enterDrain(d) {
    const p = this.player;
    p.state = 'drain';
    p.vel.set(0, 0, 0);
    p.rig.root.visible = false;
    this.audio.sfx('splash', d.pos, 0.5);
    this.particles.splash(d.pos.x, 0.05, d.pos.z, 6);
    this.ui.openDrainMenu(d, this.drains, (to) => this.exitDrain(d, to));
    this.drainFrom = d;
  }
  exitDrain(from, to) {
    const p = this.player;
    this.ui.closeDrainMenu();
    p.state = 'move';
    p.rig.root.visible = true;
    p.teleport(to.pos.x + 0.9, to.pos.z + 0.3);
    p.vel.y = 4.5;
    p.grounded = false;
    this.audio.sfx('splash', to.pos, 0.6);
    this.particles.splash(to.pos.x, 0.05, to.pos.z, 8);
    if (to !== from) this.events.emit('drainTravel', { from, to });
    this.rig.snap(p.pos);
  }

  // ------------------------------------------------------------------ being chased
  onChaseStart(npc) {
    if (this.chasers.has(npc)) return;
    this.chasers.add(npc);
    this.save.stats.chases++;
    this.sessionStats.chases++;
    this.heat = Math.min(3, this.heat + 0.15);
    this.events.emit('chasers', { n: this.chasers.size });
  }
  onChaseEnd(npc) {
    if (this.chasers.delete(npc)) this.events.emit('chasers', { n: this.chasers.size });
  }
  onEscape(npc, how, chaseT = 0) {
    if (!this.player || chaseT < 1.5) return;
    this.sessionStats.escapes++;
    this.score.add(80, how === 'up' ? 'Out of reach!' : how === 'hid' ? 'Vanished.' : how === 'home' ? 'Home free!' : 'Worn out!', this.player.pos, 'escape:' + npc.id);
    this.audio.sfx('escape', null, 1);
    this.music.stinger('escape');
    this.events.emit('escape', { npc, how });
  }
  // They turned round. They looked right at you. They saw a perfectly ordinary bit of scenery.
  closeCall(n, d) {
    this.sessionStats.close++;
    this.save.stats.closeCalls++;
    this.score.add(d < 3.5 ? 200 : 110, d < 3.5 ? 'Didn\'t even breathe.' : 'Close call...', this.player.pos, 'close:' + n.id);
    this.audio.sfx('phew', this.player.pos, 0.8);
    this.events.emit('closeCall', { npc: n, d });
  }
  updateDivers(dt) {
    const p = this.player;
    for (let i = this.divers.length - 1; i >= 0; i--) {
      const d = this.divers[i];
      d.t -= dt;
      const dd = Math.hypot(d.n.pos.x - p.pos.x, d.n.pos.z - p.pos.z);
      d.min = Math.min(d.min ?? 9, dd);
      if (!d.got && dd < 0.72 && p.pos.y < 0.75 && !p.unreachable && ['move', 'bathe'].includes(p.state)) {
        // flattened by a flying pensioner
        d.got = true;
        this.divers.splice(i, 1);
        if (p.held && !p.held.heavy) p.dropLoose(3);
        p.stun(1.0, d.n.vel.x * 0.4 + rand(-2, 2), d.n.vel.z * 0.4 + rand(-2, 2));
        this.score.breakCombo();
        this.shake(0.4);
        this.audio.sfx('shove', p.pos, 1);
        continue;
      }
      if (d.t > 0) continue;
      this.divers.splice(i, 1);
      if (d.min < 2.2) {
        this.slowT = 0.22;
        this.ui.barkText(p.pos, 'Olé!', '');
        this.score.add(180, 'Missed me!', p.pos, 'dive:' + d.n.id);
        this.audio.sfx('phew', p.pos, 0.7);
      }
      this.events.emit('lungeMiss', { npc: d.n });
    }
  }
  // Marched to the edge of town and released, with a stern look.
  escorted(npc) {
    const p = this.player;
    p.state = 'move';
    p.carrier = null;
    p.vel.set(-4, 5, 4);
    p.grounded = false;
    this.save.stats.caught++;
    this.sessionStats.caught++;
    this.score.breakCombo();
    this.heat = Math.max(0, this.heat - 1.2);
    this.audio.sfx('caught', null, 1);
    this.music.stinger('caught');
    this.ui.toast('Released back into the wild. For now.', 'info', 3200);
    this.events.emit('caught', { npc });
    this.checkUnlocks();
    this.persist();
  }

  // ------------------------------------------------------------------ milestones
  onRuined(n) {
    this.sessionStats.ruined++;
    this.save.stats.ruined++;
    this.events.emit('ruined', { npc: n });
    this.ui.ruined(n);
    this.audio.sfx('gong', null, 1);
    this.music.stinger('ruined');
    this.score.add(500, 'Day ruined.', n.pos, 'ruin:' + n.id);
    if (dist2d(n.pos.x, n.pos.z, this.player.pos.x, this.player.pos.z) < 18) this.rig.peek(n.pos, 3);
    this.persist();
  }
  onFinaleUnlocked() {
    this.ui.toast('One last thing has been added to the town page of your notebook.', 'gold', 6000);
    const cat = this.items.byType('goldCat')[0];
    if (cat) this.particles.sparkle(cat.pos.x, cat.pos.y + 0.5, cat.pos.z, 30);
    this.ui.buildCard();
  }
  onMainCardComplete() {
    const p = this.player;
    this.ui.bigText('大成功', 'Nobody will ever forget this. Nobody will ever be allowed to.');
    this.particles.confetti(p.pos.x, 2, p.pos.z, 120, ['#c9604d', '#e2bf5c', '#fbf7ec', '#8fa97a']);
    this.audio.sfx('unlock', null, 1);
    this.checkUnlocks();
  }
  onRushCardCleared() {
    this.timeLeft += 45;
    this.ui.bigText('+45 s', 'List cleared. Here is another.');
    this.score.addFlat(250);
    this.particles.confetti(this.player.pos.x, 2, this.player.pos.z, 60, ['#c9604d', '#e2bf5c', '#fbf7ec']);
  }

  setPaused(on) {
    if (this.mode === 'title' || this.ended) return;
    this.paused = on;
    if (on) this.audio.engine(0, null, false);
    this.ui.show(on ? 'pause' : null);
  }

  // Dusk: the evening paper lands. Then everybody goes to bed and forgives nothing.
  endDay() {
    this.paused = true;
    this.controlsEnabled = false;
    this.audio.engine(0, null, false);
    this.ui.newspaper(buildPaper(this), () => {
      this.ui.fade(true);
      setTimeout(() => {
        this.dayCount++;
        this.newDay();
        this.paused = false;
        this.controlsEnabled = true;
        this.ui.fade(false);
      }, 420);
    });
  }
  newDay() {
    this.bus.passenger = null; // everybody woke up at home
    this.clock = 7.8;
    this.heat = 0;
    this.sessionStats = this.freshStats();
    const p = this.player;
    if (p.state === 'drive') this.bus.bail();
    if (this.bus.state !== 'away') this.bus.recover();
    for (const n of this.npcs) {
      if (n.def.offstage) continue;
      n.newDay && n.newDay();
    }
    this.chasers.clear();
    p.state = 'move';
    p.action = null;
    p.rig.root.visible = true;
    p.teleport(SPAWN[0], SPAWN[1]);
    this.rig.snap(p.pos);
    this.ui.buildCard();
    this.ui.titleCard(this.season.jp, 'A new day dawns.', 'They have all decided to put it behind them.');
  }

  endRush() {
    if (this.ended) return;
    this.ended = true;
    this.controlsEnabled = false;
    const s = this.save;
    const p = this.player;
    const score = this.score.points;
    this.audio.engine(0, null, false);
    this.ui.bigText('Time!', 'The sun goes down on Momiji-chō.');
    this.sessionUnlocks = [];
    let best = false;
    if (this.mode === 'rush') {
      if (score > s.best.rush[p.id]) {
        s.best.rush[p.id] = score;
        best = true;
      }
    } else {
      const k = dateKey();
      if (!s.best.daily[k] || score > s.best.daily[k]) {
        s.best.daily[k] = score;
        best = true;
      }
    }
    if (score >= 12000) this.unlockHat('crown');
    if (this.score.bestCombo > s.stats.bestCombo) s.stats.bestCombo = this.score.bestCombo;
    this.checkUnlocks();
    this.persist();
    const rank = score >= 26000 ? 'Yōkai of Momiji-chō' : score >= 17000 ? 'Town Legend' : score >= 10000 ? 'Public Menace' : score >= 5000 ? 'Little Terror' : score >= 2000 ? 'Mild Nuisance' : 'Harmless Woodland Creature';
    const st = this.sessionStats;
    const unl = this.sessionUnlocks;
    const paper = buildPaper(this);
    this.after(2.4, () => {
      this.ui.results({
        title: this.mode === 'rush' ? 'Mayhem Rush' : `Daily Mischief ${dateKey()}`, score, rank, best, paper,
        rows: [
          ['Pranks ticked off', st.tasks],
          ['Lists cleared', Math.max(0, (this.tasks.cardNumber || 1) - 1)],
          ['People slipped over', st.slips],
          ['Things smashed', st.smashed],
          ['Days ruined', st.ruined],
          ['Close calls', st.close],
          ['Getaways', st.escapes],
          ['Best combo', '×' + this.score.bestCombo],
        ],
        unlocks: unl,
      });
    });
  }

  // ================================================================== loop
  update(rawDt) {
    const inp = this.input;
    if (this.ui.sheetOpen) {
      if (inp.wasPressed('Escape', 'Slash', 'F1')) this.ui.back();
    } else if (this.mode !== 'title') this.globalKeys(inp);
    else if (this.ui.current === 'select' && inp.wasPressed('Escape')) this.ui.show('title');
    if (this.paused) return;
    // frame-freezes and slow motion
    let dt = rawDt;
    if (this.stopT > 0) {
      this.stopT -= rawDt;
      dt = rawDt * 0.05;
    } else if (this.slowT > 0) {
      this.slowT -= rawDt;
      dt = rawDt * 0.35;
    }
    this.time += dt;
    this.graceT = Math.max(0, this.graceT - dt);
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        t.fn();
      }
    }
    if (!this.scene) return;
    this.updateClock(dt);
    if (this.paused) return;

    const p = this.player;
    if (p) p.update(dt);
    for (const n of this.npcs) n.update(dt);
    this.items.update(dt);
    for (let i = this.fixtures.length - 1; i >= 0; i--) this.fixtures[i].update(dt);
    for (let i = this.chaos.length - 1; i >= 0; i--) {
      if (this.chaos[i].update(dt) === false) {
        this.chaos[i].dispose();
        this.chaos.splice(i, 1);
      }
    }
    this.stains.update(dt);
    if (this.score) this.score.update(dt);

    if (p) {
      this.updateDivers(dt);
      this.updateHeat(dt, p);
      this.updateTension(dt, p);
      const sp = p.hsp;
      const drive = p.state === 'drive';
      this.rig.setMood(p.sneaking ? 1 : 0, this.chasers.size ? 1 : 0, drive ? clamp(0.35 + this.bus.speed / 14, 0, 1) : 0, this.tension, dt);
      this.music.setMood({
        chase: this.chasers.size, sneak: p.sneaking && sp > 0.3, tension: this.tension, drive,
        active: sp > 0.6 || (this.score && this.score.comboT > 0) || p.state === 'climb', tense: this.heat >= 2,
      });
      this.audio.setListener(p.pos.x, p.pos.z, this.rig.yaw);
      this.aimFx.update(dt);
      this.rig.update(rawDt, p.pos, p.vel, inp);
      const pts = [v1.copy(p.pos).setY(p.pos.y + 0.5), new THREE.Vector3(p.pos.x, p.pos.y + 0.15, p.pos.z), new THREE.Vector3(p.pos.x + 0.35, p.pos.y + 0.7, p.pos.z), new THREE.Vector3(p.pos.x - 0.35, p.pos.y + 0.7, p.pos.z), new THREE.Vector3(p.pos.x + Math.sin(p.yaw) * 1.6, p.pos.y + 0.4, p.pos.z + Math.cos(p.yaw) * 1.6)];
      for (const n of this.chasers) pts.push(new THREE.Vector3(n.pos.x, 1, n.pos.z));
      if (!drive) this.rig.updateOccluders(pts, rawDt);
      this.updateTrees(rawDt, p.pos);
    } else {
      this.music.setMood({ chase: 0, sneak: false, active: false, tension: 0 });
      this.rig.update(rawDt, TITLE_FOCUS, null, null);
      this.audio.setListener(0, -18, this.rig.yaw);
      this.updateTrees(rawDt, null);
    }
    this.animateScenery();
    const focus = p ? p.pos : TITLE_FOCUS;
    this.lighting.update(focus, this.clock, this.tension);
    this.particles.update(dt, this.time);
    this.weather.update(dt, this.time, focus.x, focus.z);
    this.music.update(rawDt);
    this.music.updateAmbience(rawDt, clamp((this.clock - 16.5) / 2, 0, 1));
    if (p) this.ui.update(rawDt);
  }

  globalKeys(inp) {
    const ui = this.ui;
    if (ui.paperOpen) {
      if (ui.paperT > 0.8 && (inp.wasPressed('Space', 'Enter', 'KeyE', 'Escape') || inp.bPressed.size)) ui.closePaper();
      return;
    }
    if (ui.fortuneOpen && ui.fortuneT > 0.6 && (inp.pressed.size || inp.bPressed.size)) {
      ui.closeFortune();
      inp.pressed.clear();
      inp.bPressed.clear();
    }
    if (ui.drainOpen) {
      for (let i = 1; i <= 9; i++) if (inp.wasPressed('Digit' + i) && ui.drainOptions[i - 1]) ui.drainPick(ui.drainOptions[i - 1]);
      if (inp.wasPressed('Escape')) this.exitDrain(this.drainFrom, this.drainFrom);
    } else if (inp.wasPressed('Escape', 'KeyP')) {
      if (ui.bookOpen) ui.toggleBook(false);
      else if (ui.current === 'pause') this.setPaused(false);
      else if (!ui.current) this.setPaused(true);
    }
    if (this.ended) return;
    if (inp.wasPressed('Tab') && (!this.paused || ui.bookOpen)) ui.toggleBook();
    if (this.paused) return;
    if (inp.wasPressed('KeyH')) ui.showHint();
    if (inp.wasPressed('KeyM')) ui.toggleMap();
    if (inp.wasPressed('Slash', 'F1')) ui.openControls();
  }

  updateClock(dt) {
    if (this.mode === 'story') {
      this.clock += dt / 78;
      if (this.clock >= DUSK && !this.chasers.size && this.player.state !== 'drive') this.endDay();
      else if (this.clock >= DUSK + 1) this.endDay();
    } else if (this.mode === 'rush' || this.mode === 'daily') {
      if (!this.ended) {
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.endRush();
        }
      }
      this.clock = 8 + clamp(1 - this.timeLeft / RUSH_TIME, 0, 1) * 10;
      if (this.timeLeft < 30 && !this.warned30) {
        this.warned30 = true;
        this.ui.toast('30 seconds!', 'warn');
      } else if (this.timeLeft > 40) this.warned30 = false;
    } else this.clock = 9.5 + Math.sin(this.time * 0.02) * 0.5;
    // a nudge when nothing has been ticked off for a good while
    if (this.player && this.tasks && this.save.settings.hints && this.controlsEnabled) {
      const since = this.time - Math.max(this.tasks.lastCompleteT, this.lastNudge || 0);
      if (since > 170) {
        this.lastNudge = this.time;
        this.ui.toast('Short of ideas? Press H for a hint about whoever is nearest.', 'info', 5000);
      }
    }
  }

  updateHeat(dt, p) {
    let seen = false;
    for (const n of this.npcs) if (n.active && n.sinceSaw < 1) seen = true;
    let cool = seen ? 0 : 0.05;
    if (this.inHideout(p.pos.x, p.pos.z)) cool += 0.2;
    if (p.state === 'drain') cool += 0.08;
    if (p.state === 'bathe') cool += 0.12;
    if (p.hidden) cool += 0.04;
    this.heat = Math.max(0, this.heat - cool * dt);
    if (this.heat >= 2.7) {
      this.huntT -= dt;
      const o = this.npcById('officer');
      if (this.huntT <= 0 && o && ['routine', 'search', 'watch'].includes(o.mode)) {
        this.huntT = 8;
        o.interrupt('investigate', { x: p.pos.x + rand(-4, 4), z: p.pos.z + rand(-4, 4), run: true, dur: 2 });
      }
    }
    if (p.state === 'bathe' && p.batheT > 1.8) {
      const gp = this.npcById('grandpa');
      if (gp && gp.mode === 'routine' && gp.curStep.bath && gp.stepPhase === 'do' && dist2d(gp.pos.x, gp.pos.z, p.pos.x, p.pos.z) < 8) {
        gp.sleeping = false;
        gp.say('bath', 3);
        gp.perform([{ act: 'startle', dur: 0.8, icon: '!' }], (n) => n.setMode('routine'));
      }
    }
    // someone has warmed up the spring, and Grandpa has just worked out how
    const st = this.fixtures.find((f) => f.type === 'steam');
    if (st && st.warm > 0.6) {
      const gp = this.npcById('grandpa');
      if (gp && gp.mode === 'routine' && gp.curStep.bath && gp.stepPhase === 'do' && !gp.warmed) {
        gp.warmed = true;
        gp.suffer('warmed', 30, 'The bath got warmer. Then he found out why.');
        gp.perform([
          { act: 'slowRealise', dur: 1.7, say: pick(['Ahh. Somebody\'s topped up the hot water.', 'Mm. Lovely and warm.']), mood: 'happy' },
          { act: 'slowRealise', dur: 1.0, say: '...why is it yellow?', mood: 'talk' },
          { act: 'scream', dur: 1.0, say: 'OUT! OUT! OUT!!', voice: 'scream', loud: true },
          { act: 'panicRun', dur: 5, go: () => [36.5, -37], speed: 5 },
          { act: 'gag', dur: 1 },
        ], whoDidThat);
        this.after(60, () => (gp.warmed = false));
      }
    }
  }

  // How hard should the player be holding their breath right now?
  updateTension(dt, p) {
    let t = 0;
    const up = p.sneaking || p.peeing || !!p.action || !!(p.held && p.held.owner);
    for (const n of this.npcs) {
      if (!n.active || n.ruined || n.isDown || n.busyMode || n.mode === 'chase') continue;
      const d = dist2d(n.pos.x, n.pos.z, p.pos.x, p.pos.z);
      if (d > 11) continue;
      let k = Math.min(1, n.awareness) * 0.85 * (1 - d / 16);
      if (n.mode === 'lookback') k = Math.max(k, n.data.turned ? 1 : 0.8) * (d < 8 ? 1 : 0.5);
      else if (n.mode === 'alert') k = 1;
      else if (up && d < 5.5) k = Math.max(k, 0.3 + (1 - d / 5.5) * 0.45);
      t = Math.max(t, k);
    }
    if (p.state === 'drive' || this.chasers.size) t = 0;
    this.tension = damp(this.tension, t, t > this.tension ? 5 : 1.7, dt);
    if (this.tension > 0.42) {
      this.beatT = (this.beatT || 0) - dt;
      if (this.beatT <= 0) {
        this.beatT = 1.0 - (this.tension - 0.42) * 0.85;
        this.audio.sfx('heart', null, 0.35 + (this.tension - 0.42) * 0.9);
        this.ui.beat = 1;
      }
    }
  }

  // Tree canopies between the camera and the action turn see-through; all of them breathe a little.
  updateTrees(dt, pp) {
    const cam = this.camera.position;
    const t0 = this.time;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let len2 = 1;
    if (pp) {
      dx = pp.x - cam.x;
      dy = pp.y + 0.5 - cam.y;
      dz = pp.z - cam.z;
      len2 = dx * dx + dy * dy + dz * dz;
    }
    for (const b of this.town.strings) {
      const over = pp && b.z > Math.min(pp.z, cam.z) - 0.4 && b.z < Math.max(pp.z, cam.z) + 1 && Math.abs(pp.x) < 9;
      b.k = damp(b.k, over ? 0.12 : 1, 7, dt);
      for (const m of b.mats) m.opacity = b.k;
    }
    for (const t of this.town.trees) {
      if (!t.canopy) continue;
      const near = Math.abs(t.x - (pp ? pp.x : 0)) < 24 && Math.abs(t.z - (pp ? pp.z : -20)) < 24;
      if (t.shake > 0) t.shake = Math.max(0, t.shake - dt * 1.4);
      if (near) {
        const s = t.shake || 0;
        t.canopy.rotation.z = Math.sin(t0 * 0.9 + t.x) * 0.012 + Math.sin(t0 * 31) * 0.07 * s;
        t.canopy.rotation.x = Math.sin(t0 * 0.7 + t.z) * 0.01 + Math.cos(t0 * 27) * 0.05 * s;
      }
      let fade = false;
      if (pp && near) {
        const cx = t.x - cam.x;
        const cy = t.cy - cam.y;
        const cz = t.z - cam.z;
        const k = clamp((cx * dx + cy * dy + cz * dz) / len2, 0, 1);
        const qx = cam.x + dx * k - t.x;
        const qy = cam.y + dy * k - t.cy;
        const qz = cam.z + dz * k - t.z;
        fade = k < 0.99 && qx * qx + qy * qy * 1.6 + qz * qz < t.cr * t.cr * 1.05;
      }
      const cur = t.fade ?? 1;
      const want = fade ? 0.22 : 1;
      if (Math.abs(cur - want) > 0.01) {
        t.fade = damp(cur, want, 9, dt);
        if (!t.solid) t.solid = t.canopy.material;
        if (!t.ghost) t.ghost = vcFadeMat().clone();
        t.canopy.material = t.ghost;
        t.ghost.opacity = t.fade;
        t.ghost.depthWrite = t.fade > 0.6;
      } else if (want === 1 && t.solid && t.canopy.material !== t.solid) {
        t.fade = 1;
        t.canopy.material = t.solid;
      }
    }
  }

  animateScenery() {
    const t = this.time;
    for (const s of this.town.sway) s.m.rotation.x = (s.base || 0) + Math.sin(t * 1.3 + s.ph) * s.amp;
    for (const gl of this.town.glints) gl.m.position.x = gl.x + Math.sin(t * 0.35 + gl.ph) * 0.35;
    for (const h of this.world.hides) {
      if (!(h.rustle > 0) || !h.mesh) continue;
      h.rustle = Math.max(0, h.rustle - 0.034);
      h.mesh.rotation.z = Math.sin(t * 30) * 0.05 * h.rustle;
      h.mesh.scale.setScalar(1 + h.rustle * 0.05);
    }
  }

  render() {
    if (!this.scene) return;
    this.renderer.render(this.scene, this.camera);
    const q = this.photoReq;
    if (q && this.player && !this.paused) {
      q.t -= 1 / 60;
      if (q.t <= 0) {
        this.photoReq = null;
        this.takePhoto(q.n);
      }
    }
  }
}
