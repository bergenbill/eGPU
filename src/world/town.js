import * as THREE from 'three';
import { box, cyl, sphere, blob, cone, prism, torus, revolve, slab, group, fuse, bakeStatic } from '../render/geom.js';
import { mat, vcMat } from '../render/materials.js';
import { COMMON as C } from './palette.js';
import * as P from './props.js';

// Momiji-chō town layout. North is -Z (up the screen), the main road runs east-west along z=0.
//
//   farm (NW)      shrine (N)        onsen (NE)
//        \          torii            grandma's house (E)
//   ======= shotengai shopping street ======
//   ====================== main road (bus) =====================
//   rice paddies (SW)   bus stop + park (S)    veggie stand (SE)
//   bamboo hideout (far SW)

export const BOUNDS = { minX: -60, maxX: 60, minZ: -62, maxZ: 44 };

export class TownBuilder {
  constructor(g, pal, rng) {
    this.g = g;
    this.world = g.world;
    this.pal = pal;
    this.rng = rng;
    this.root = new THREE.Group();
    this.staticRoot = new THREE.Group();
    this.dyn = new THREE.Group();
    this.root.add(this.dyn);
    this.occluders = [];
    this.trees = [];
    this.poi = {};
    this.items = [];
    this.fixtures = [];
    this.breakables = [];
    this.sway = [];
    this.glints = [];
    this.strings = [];
    this.bare = []; // rectangles where nothing should sprout
  }
  add(o) {
    this.staticRoot.add(o);
    return o;
  }
  addDyn(o) {
    this.dyn.add(o);
    return o;
  }
  // Things that can hide the action get their own fadeable material.
  addOccluder(g) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
    const f = fuse(g, { ao: true, material: m });
    f.traverse((o) => {
      if (o.isMesh && o.material !== m) {
        o.material = o.material.clone();
        o.material.transparent = true;
      }
    });
    this.dyn.add(f);
    f.updateMatrixWorld(true);
    f.userData.box = new THREE.Box3().setFromObject(f);
    this.occluders.push(f);
    return f;
  }
  addCanopy(grp) {
    const f = fuse(grp);
    this.dyn.add(f);
    return f.userData.mesh;
  }
  breakable(g, cols, o = {}) {
    const f = o.fadeable ? this.addOccluder(g) : this.addDyn(fuse(g, { ao: o.ao }));
    this.breakables.push({ mesh: f, cols, ...o });
    return f;
  }
  item(type, x, y, z, owner = null, extra = {}) {
    this.items.push({ type, x, y, z, owner, ...extra });
  }
  fixture(type, params) {
    this.fixtures.push({ type, ...params });
  }
  occupied(x, z, pad = 0.3) {
    for (const [x0, x1, z0, z1] of this.bare) if (x > x0 && x < x1 && z > z0 && z < z1) return true;
    for (const c of this.world.query(x, z, pad)) if (this.world.contains(c, x, z, pad)) return true;
    return !!this.world.waterAt(x, z);
  }
  finish() {
    bakeStatic(this.staticRoot, this.root);
  }
}

export function buildTown(g, pal, rng) {
  const T = new TownBuilder(g, pal, rng);
  const W = T.world;
  const poi = T.poi;
  const snow = pal.snow;

  ground(T);
  road(T);
  shotengai(T);
  shrine(T);
  farm(T);
  onsen(T);
  grandma(T);
  busStop(T);
  park(T);
  paddies(T);
  hideout(T);
  southEast(T);
  border(T);

  // pebbles for throwing
  for (const [x, z] of [[-2, -10], [2.2, -31], [-12, -44], [30, -30], [-40, -12], [10, 15], [-20, 3.8], [36, -9], [20, -12], [-46, 25], [3.4, -14], [38, -33.5], [-34, -33]]) T.item('pebble', x, 0, z, null);

  // undergrowth
  const none = () => false;
  P.tufts(T, -58, -23, -58, -6, 95, (x, z) => x > -45 && x < -29 && z > -32 && z < -16);
  P.tufts(T, 17, 30, -60, -8, 60, none);
  P.tufts(T, 4, 33, 8, 40, 60, none);
  P.tufts(T, 35, 58, 8, 40, 70, none);
  P.tufts(T, -60, -8, 30, 42, 50, (x, z) => Math.hypot(x + 50.5, z - 34.5) < 3.6);
  P.tufts(T, -58, 58, 5, 7.4, 60, none);
  P.tufts(T, -58, -47, 6, 28, 22, none);
  if (!snow) {
    for (const [x, z, r, n] of [[-55, -14, 1.6, 9], [-26, -21, 1.6, 9], [-47.5, -44, 2, 8], [19.8, -16, 1.4, 8], [25.5, -53, 2, 9], [6, 21, 1.8, 10], [28, 21, 1.8, 10], [20, 28.5, 1.8, 9], [41, 20, 2.4, 12], [54, 17, 2, 9], [38, 31, 2, 9], [-6, 13, 1.6, 9], [-54, 13, 2, 9], [-52, 24, 1.6, 7], [34, -6, 1, 6], [-33, 5.7, 1, 6]]) P.flowers(T, x, z, r, n);
  }
  void poi;
  void W;
  T.finish();
  return T;
}

// ============================================================================ ground
function ground(T) {
  const { pal, rng } = T;
  const geo = new THREE.PlaneGeometry(260, 230);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: pal.grass }));
  m.receiveShadow = true;
  m.position.set(0, 0, -9);
  T.root.add(m);
  T.ground = m;
  // mown and unmown: a few big quiet shapes rather than noise
  const isl = [
    [-50, -52, 12, 6, 1], [-32, -53, 9, 5, 0], [-55, -20, 5, 11, 1], [-26, -26, 4, 10, 0], [-19, -40, 5, 14, 1], [-18.5, -15, 3.6, 8, 0],
    [22, -56, 9, 5, 1], [23, -40, 5, 8, 0], [19, -23, 3.6, 11, 1], [40, -31.5, 14, 2.2, 0], [58, -20, 4, 12, 1],
    [11, 28, 7, 7, 0], [25.5, 31, 6, 6, 1], [10, 10.8, 5, 2, 1], [27, 18, 5, 3, 0],
    [44, 14, 9, 5, 1], [53, 30, 6, 9, 0], [40, 36, 7, 5, 1], [-3, 15, 6, 9, 0], [-4, 34, 8, 7, 1], [-24, 37, 14, 5, 0], [-54, 14, 4, 9, 1], [-53, 39, 8, 5, 0],
  ];
  isl.forEach(([x, z, rx, rz, d], i) => P.island(T, x, z, rx, rz, d ? pal.grassDark : pal.grassLight, 0.004 + (i % 5) * 0.0006, 0.16, 10));
  void rng;
}

// ============================================================================ main road
function road(T) {
  const { world: W, poi } = T;
  P.patch(T, -110, 110, -3, 3, C.road, 0.012);
  // old repairs, a manhole or two
  for (const [x, z, w, d] of [[-31, -1.4, 3.4, 1.6], [24, 1.2, 2.6, 2.2], [-12, 1.9, 4.2, 1.1], [43, -1.7, 3, 1.4], [-52, 0.9, 2.4, 2.4]]) P.patch(T, x, x + w, z, z + d, C.roadDark, 0.016);
  for (const [x, z] of [[-18, -1.5], [8.6, 1.4], [34, -1.2], [-44, 1.5]]) {
    P.island(T, x, z, 0.42, 0.42, '#767978', 0.02, 0, 14);
    P.island(T, x, z, 0.33, 0.33, '#83878a', 0.024, 0, 14);
  }
  for (let x = -108; x < 110; x += 4) if (Math.abs(x + 1) > 5) P.patch(T, x, x + 1.9, -0.07, 0.07, C.roadLine, 0.026);
  for (const z of [-2.8, 2.7]) P.patch(T, -110, 110, z, z + 0.1, C.roadLine, 0.026);
  for (let x = -3.1; x <= 2.7; x += 0.92) P.patch(T, x, x + 0.5, -2.4, 2.4, C.roadLine, 0.03); // zebra crossing
  for (const x of [-4.4, 4.2]) P.patch(T, x, x + 0.26, x < 0 ? -2.6 : 0.2, x < 0 ? -0.2 : 2.6, C.roadLine, 0.03);
  for (const s of [-1, 1]) {
    const a = s < 0 ? -4.7 : 3.12;
    P.patch(T, -110, 110, a, a + 1.58, C.pavingDark, 0.03);
    P.paving(T, -62, 62, a + 0.03, a + 1.55, 1.05, 0.76, [C.paving, C.paving, '#dbd2bd', '#d0c6b0'], 0.034, 0.035);
    T.add(box(220, 0.1, 0.16, C.kerb, { y: 0.02, z: s * 3.06, r: 0.03, shadow: false }));
  }
  T.bare.push([-110, 110, -4.8, 4.8]);
  poi.busStop = [15, 3.6];
  poi.roadWest = [-70, 1.5];
  poi.roadEast = [70, 1.5];
  const polesX = [-52, -36, -20, 20, 36, 52];
  for (const x of polesX) P.powerPole(T, x, -5.1);
  P.wires(T, polesX.slice(0, 3).map((x) => [x, -5.1]), 6.35);
  P.wires(T, polesX.slice(3).map((x) => [x, -5.1]), 6.35);
  for (const x of [-44, -28, 28, 44]) P.lampPost(T, x, 4.4);
  // traffic mirror on the corner
  for (const [x, z, ry] of [[-22.6, -5.5, 0.5], [23.2, 5.4, Math.PI - 0.5]]) {
    const m = group({ x, z, ry });
    m.add(cyl(0.045, 0.05, 2.5, '#df9a52', { y: 1.25 }));
    m.add(cyl(0.4, 0.4, 0.07, '#df9a52', { y: 2.55, z: 0.06, rx: Math.PI / 2 }));
    m.add(cyl(0.33, 0.33, 0.08, '#c4dade', { y: 2.55, z: 0.07, rx: Math.PI / 2 }));
    const col = W.addCircle({ x, z, r: 0.1, top: 2.9, climb: 'pole', tag: 'mirror' });
    T.breakable(m, [col], { tag: 'mirror', tough: 4.5, h: 2.6, colors: ['#df9a52', '#c4dade'], snd: 'smashGlass', points: 70, label: 'Seven years\' bad luck!', ao: true });
  }
}

// ============================================================================ shopping street
function shotengai(T) {
  const { world: W, poi, pal } = T;
  P.patch(T, -4.5, 4.5, -36.6, -4.7, C.pavingDark, 0.018);
  P.paving(T, -4.5, -0.42, -36.6, -4.7, 1.36, 0.9, [C.paving, '#dcd2bc', '#cfc4ad', '#d3cab6'], 0.026);
  P.paving(T, 0.42, 4.5, -36.6, -4.7, 1.36, 0.9, [C.paving, '#dcd2bc', '#cfc4ad', '#d3cab6'], 0.026);
  P.paving(T, -0.38, 0.38, -36.6, -4.7, 0.76, 1.8, ['#b9b09c', '#b1a894'], 0.026);
  for (const [x0, x1, z0, z1] of [[-9.1, -4.5, -31.2, -9.6], [4.5, 9.1, -31.6, -6.8]]) {
    P.patch(T, x0, x1, z0, z1, '#cbbfa6', 0.02, 0);
    T.bare.push([x0, x1, z0, z1]);
  }
  T.bare.push([-4.6, 4.6, -37, -4.6], [-17, -9, -32, -9.5], [9, 17, -32, -9.5]);

  // entrance arch
  {
    const a = group({ x: 0, z: -5.75 });
    for (const s of [-1, 1]) {
      a.add(cyl(0.13, 0.16, 4.1, '#7d9a93', { x: s * 4.35, y: 2.05 }));
      a.add(box(0.5, 0.36, 0.5, C.stone, { x: s * 4.35, y: 0.18 }));
      a.add(sphere(0.2, '#f6edcf', { x: s * 4.35, y: 4.42 }));
    }
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const u = -1 + (i / 14) * 2;
      pts.push([u * 4.6, 3.75 + (1 - u * u) * 0.75]);
    }
    a.add(slab(pts.concat(pts.map(([x, y]) => [x * 0.985, y + 0.2]).reverse()), 0.22, '#7d9a93', { bevel: 0.03 }));
    a.add(P.signMesh('もみじ商店街', { w: 3.5, y: 4.5, z: 0.12, bg: '#f4ecd6', fg: '#b2543f', frame: '#7d9a93' }));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) a.add(blob(0.17 - i * 0.03, pal.maple[i], { x: s * (2.35 + i * 0.3), y: 4.55 - i * 0.12, z: 0.12, detail: 1, seed: i + 1, sz: 0.6 }));
    T.addOccluder(a);
    for (const s of [-1, 1]) W.addCircle({ x: s * 4.35, z: -5.75, r: 0.2, top: 4.1, climb: 'pole', tag: 'arch', perch: { x: s * 3.9, y: 4.3, z: -5.75 } });
  }

  // ---- fishmonger (west)
  P.house(T, {
    x: -12.5, z: -26.5, w: 7, d: 9, h: 3.1, roofH: 1.5, axis: 'z', wall: C.wallBlue, tag: 'fishshop',
    windows: [{ x: 0.2, y: 1.95, z: 4.53, w: 1.5, h: 0.85, lattice: false }],
    extra: (gg) => {
      // open shop front: dark interior, tiled counter
      gg.add(box(0.06, 2.1, 6.4, '#6f7f86', { x: 3.5, y: 1.4 }));
      for (let i = 0; i < 4; i++) gg.add(box(0.1, 2.2, 0.12, C.woodDark, { x: 3.53, y: 1.4, z: -3.2 + i * 2.13 }));
      for (let r = 0; r < 2; r++) {
        gg.add(box(0.3, 0.05, 6.2, C.woodPale, { x: 3.62, y: 1.25 + r * 0.6 }));
        for (let i = 0; i < 9; i++) gg.add(i % 3 === 1 ? cyl(0.1, 0.09, 0.2, ['#c9604d', '#e2bf5c', '#6d93a8'][(i + r) % 3], { x: 3.64, y: 1.38 + r * 0.6, z: -2.8 + i * 0.7 }) : box(0.18, 0.16, 0.26, ['#f3ead4', '#d9ccac', '#9fb6bc'][(i + r) % 3], { x: 3.64, y: 1.36 + r * 0.6, z: -2.8 + i * 0.7 }));
      }
      gg.add(P.signMesh('魚屋 うおまさ', { w: 3.6, x: 3.72, y: 3.42, ry: Math.PI / 2, bg: '#4f7391', fg: '#f7f0de' }));
      gg.add(P.signMesh('鮮魚', { vertical: true, w: 0.55, x: -2.4, y: 1.95, z: 4.6, bg: '#4f7391', fg: '#f7f0de' }));
      gg.add(P.acUnit(2.5, 1.0, 4.7));
      // the big fish on the gable
      const f = group({ x: 0, y: 3.95, z: 4.62 });
      f.add(sphere(0.56, '#7ea0b3', { sx: 1.55, sz: 0.28, sy: 0.75 }));
      f.add(sphere(0.5, '#dfe7e4', { sx: 1.45, sz: 0.3, sy: 0.5, y: -0.12 }));
      f.add(slab([[0, 0], [0.5, 0.36], [0.38, 0], [0.5, -0.36]], 0.1, '#6b8ea2', { x: 0.72, bevel: 0.03 }));
      f.add(sphere(0.07, '#ffffff', { x: -0.5, y: 0.1, z: 0.14, sz: 0.5 }));
      f.add(sphere(0.035, '#45403f', { x: -0.52, y: 0.1, z: 0.18, sz: 0.5 }));
      gg.add(f);
    },
  });
  P.awning(T, -7.15, -26.5, 4.3, 8.4, '#6b91ad', { tag: 'fishawning', owner: 'fishmonger' });
  P.noren(T, -8.75, 2.2, -26.5, Math.PI / 2, '魚', '#4f7391', 3);
  P.stall(T, -5.4, -26.5, 1.9, 7.0, 0.86, { ice: true, tag: 'fishstall', owner: 'fishmonger', wood: '#d9cdb4', lament: 'My beautiful fish stall' });
  poi.fishmonger = [-7.6, -26.5];
  poi.fishShout = [-2.6, -26];
  poi.fishBreak = [-8.0, -21.4];
  T.item('fish', -5.4, 0.98, -28.9, 'fishmonger');
  T.item('fish', -5.3, 0.98, -27.8, 'fishmonger');
  T.item('fish', -5.5, 0.98, -26.6, 'fishmonger');
  T.item('fish', -5.3, 0.98, -25.5, 'fishmonger');
  T.item('octopus', -5.4, 0.98, -24.1, 'fishmonger');
  P.crate(T, -9.9, -21.4, { w: 0.9, h: 0.55, d: 0.7, color: '#dfe6e2', owner: 'fishmonger' });
  P.crate(T, -10.9, -21.3, { w: 0.8, h: 0.5, d: 0.65, color: '#cfdcdc', owner: 'fishmonger' });
  P.barrel(T, -8.6, -31.7, '#7e93a0', true);
  P.pot(T, -13.4, -21.6, 'fern');
  P.pot(T, -14.4, -21.5, 'flower', 0.9);
  P.sandwichBoard(T, -3.6, -22.4, 0.35, '本日\nいわし\n¥100', '#4b6272');

  // ---- dango shop
  P.house(T, {
    x: -12.5, z: -14.5, w: 7, d: 9, h: 3.1, roofH: 1.5, axis: 'z', wall: C.wallWarm, tag: 'dangoshop',
    windows: [{ x: 1.5, y: 1.85, z: 4.53, w: 1.7, h: 1.0, lit: true, box: true }],
    extra: (gg) => {
      gg.add(box(0.06, 2.1, 6.2, '#8a6a55', { x: 3.5, y: 1.4 }));
      for (let i = 0; i < 4; i++) gg.add(box(0.1, 2.2, 0.12, C.woodDark, { x: 3.53, y: 1.4, z: -3.1 + i * 2.07 }));
      gg.add(box(0.3, 0.05, 6.0, C.woodPale, { x: 3.62, y: 1.5 }));
      for (let i = 0; i < 8; i++) gg.add(revolve([[0, 0], [0.08, 0], [0.12, 0.1], [0.07, 0.2], [0.08, 0.22], [0, 0.22]], ['#c9896a', '#8fa3a8', '#d9c29b'][i % 3], { x: 3.64, y: 1.53, z: -2.6 + i * 0.75, seg: 12 }));
      gg.add(P.signMesh('甘味処 だんご', { w: 3.6, x: 3.72, y: 3.42, ry: Math.PI / 2, bg: '#f3e7cd', fg: '#a94f3d' }));
      gg.add(P.signMesh('だんご', { vertical: true, w: 0.6, x: -0.9, y: 1.95, z: 4.6, bg: '#b75a46', fg: '#fbf3e0' }));
      gg.add(P.slidingDoor({ x: -2.3, z: 4.55, w: 1.5 }));
      // a skewer the size of a canoe
      const s = group({ x: 0, y: 3.98, z: 4.68, rz: 0.5 });
      s.add(cyl(0.05, 0.05, 2.3, C.woodPale, { rz: Math.PI / 2 }));
      s.add(sphere(0.32, '#efb7bd', { x: -0.55 }));
      s.add(sphere(0.32, '#fbf3e2', { x: 0.05 }));
      s.add(sphere(0.32, '#a9c78a', { x: 0.65 }));
      gg.add(s);
    },
  });
  P.awning(T, -7.15, -14.5, 4.3, 8.4, '#c97262', { tag: 'dangoawning', owner: 'dango' });
  P.noren(T, -8.75, 2.2, -14.5, Math.PI / 2, '団子', '#b75a46', 3);
  P.stall(T, -5.6, -14.6, 1.5, 5.4, 0.92, {
    tag: 'dangostall', owner: 'dango', wood: '#c29a72', lament: 'Thirty years I had that counter',
    extra: (sg, h) => {
      sg.add(box(1.3, 0.03, 5.2, '#c97262', { y: h + 0.012 }));
      sg.add(box(1.0, 0.03, 5.22, '#f5ecd8', { y: h + 0.02 }));
      sg.add(revolve([[0, 0], [0.13, 0], [0.18, 0.14], [0.13, 0.27], [0.14, 0.3], [0, 0.32]], '#8fa3a8', { x: -0.3, y: h, z: 2.2, seg: 14 }));
      for (let i = 0; i < 3; i++) sg.add(cyl(0.07, 0.055, 0.09, '#f3ead4', { x: 0.15 + (i % 2) * 0.16, y: h + 0.06, z: 1.9 + i * 0.17 }));
    },
  });
  T.fixture('grill', { x: -7.9, z: -17.9 });
  poi.dango = [-7.6, -14.8];
  poi.dangoGrill = [-7.9, -16.9];
  poi.dangoBench = [-3.0, -9.0];
  poi.chatFish = [-3.0, -20.9];
  poi.chatDango = [-3.0, -19.5];
  T.item('dango', -5.5, 0.97, -16.8, 'dango');
  T.item('dango', -5.5, 0.97, -16.3, 'dango');
  T.item('dango', -5.5, 0.97, -15.8, 'dango');
  T.item('goldCat', -5.6, 0.97, -13.7, 'dango');
  T.item('uchiwa', -6.0, 0.97, -15.0, 'dango');
  P.bench(T, -6.2, -8.4, 0, '#c97262', 2.4, { owner: 'dango', cloth: '#d98a7a' });
  {
    const pg = group({ x: -7.9, z: -8.3 });
    pg.add(cyl(0.035, 0.035, 2.75, C.woodDark, { y: 1.37 }));
    pg.add(revolve([[0, 0], [1.42, -0.42], [1.45, -0.46], [1.38, -0.47], [0, -0.06]].reverse(), '#c97262', { y: 2.75, seg: 24, crease: 0.4 }));
    pg.add(torus(0.8, 0.02, '#f5ecd8', { y: 2.53, rx: Math.PI / 2 }));
    pg.add(sphere(0.06, C.woodDark, { y: 2.78 }));
    pg.add(cyl(0.2, 0.24, 0.16, C.stone, { y: 0.08 }));
    const c = W.addCircle({ x: -7.9, z: -8.3, r: 0.14, top: 2.4, opaque: false, tag: 'parasol' });
    T.breakable(pg, [c], { tag: 'parasol', tough: 4, h: 2.6, colors: ['#c97262', '#f5ecd8', C.woodDark], owner: 'dango', hurt: 7, lament: 'The good parasol', points: 50, label: 'Rain check!', ao: true, fadeable: true });
  }
  P.pot(T, -9.7, -9.4, 'ball', 1.1);
  P.pot(T, -15.3, -9.4, 'flower', 1.1);
  P.crate(T, -13.6, -9.1, { fill: { c: ['#efb7bd', '#fbf3e2', '#a9c78a'], r: 0.09 }, owner: 'dango' });

  // ---- ramen shop (east)
  P.house(T, {
    x: 12.5, z: -26.5, w: 7, d: 9, h: 3.1, roofH: 1.5, axis: 'z', wall: C.wall, tag: 'ramen', roof: pal.roof2,
    windows: [{ x: -1.6, y: 1.85, z: 4.53, w: 1.5, h: 0.95, lit: true }],
    extra: (gg) => {
      gg.add(P.slidingDoor({ x: 1.4, z: 4.55, w: 1.7 }));
      gg.add(box(0.06, 2.0, 5.6, '#6b5147', { x: -3.5, y: 1.35 }));
      gg.add(box(0.5, 0.08, 5.6, C.woodPale, { x: -3.72, y: 1.02 }));
      for (let i = 0; i < 4; i++) gg.add(revolve([[0, 0], [0.06, 0], [0.15, 0.1], [0.14, 0.11], [0, 0.07]], i % 2 ? '#c9604d' : '#f3ead4', { x: -3.74, y: 1.06, z: -2 + i * 1.3, seg: 14 }));
      gg.add(P.signMesh('中華そば 楽', { w: 3.6, x: -3.72, y: 3.42, ry: -Math.PI / 2, bg: '#c46652', fg: '#fbf3e0' }));
      gg.add(P.signMesh('ラーメン', { vertical: true, w: 0.55, x: -3.1, y: 1.9, z: 4.6, bg: '#c46652', fg: '#fbf3e0' }));
      gg.add(P.acUnit(2.95, 2.45, 4.72));
      // roof bowl
      const b = group({ x: 0, y: 3.62, z: 4.75 });
      b.add(revolve([[0, 0], [0.28, 0], [0.26, 0.09], [0.62, 0.42], [0.68, 0.56], [0.62, 0.56], [0, 0.44]], '#f3ead4', { seg: 22 }));
      b.add(torus(0.655, 0.035, '#c46652', { y: 0.5, rx: Math.PI / 2 }));
      b.add(cyl(0.6, 0.6, 0.03, '#d9a86a', { y: 0.5 }));
      for (let i = 0; i < 7; i++) b.add(torus(0.12 + (i % 3) * 0.08, 0.024, '#f2dda6', { x: Math.cos(i) * 0.2, y: 0.54, z: Math.sin(i * 2) * 0.2, rx: Math.PI / 2 + 0.2 }));
      b.add(sphere(0.13, '#fbf6ea', { x: 0.22, y: 0.56, z: 0.22, sy: 0.7 }));
      b.add(cyl(0.12, 0.12, 0.04, '#f6d7d4', { x: -0.24, y: 0.56, z: 0.2, rx: 0.3 }));
      for (const s of [-1, 1]) b.add(cyl(0.022, 0.03, 1.3, '#a9674f', { x: 0.24 + s * 0.06, y: 0.95, z: -0.05, rz: -0.6, rx: 0.1 }));
      gg.add(b);
    },
  });
  P.awning(T, 7.95, -26.5, 1.9, 8.2, '#c97262', { dir: -1, y: 2.8, drop: 0.45, tag: 'ramenawning' });
  P.noren(T, 8.8, 2.05, -26.5, -Math.PI / 2, 'らーめん', '#b75a46', 2.8);
  for (let i = 0; i < 4; i++) {
    const zz = -28.5 + i * 1.3;
    const st = group({ x: 7.75, z: zz });
    st.add(cyl(0.21, 0.21, 0.09, '#c46652', { y: 0.56, bevel: 0.03 }));
    st.add(cyl(0.035, 0.035, 0.5, '#a9aeb0', { y: 0.27 }));
    st.add(cyl(0.17, 0.19, 0.04, '#8a9092', { y: 0.03 }));
    const c = W.addCircle({ x: 7.75, z: zz, r: 0.22, top: 0.6, walk: true, tag: 'stool' });
    T.breakable(st, [c], { tag: 'stool', tough: 3.8, h: 0.6, colors: ['#c46652', '#a9aeb0'], points: 25, label: 'Stool\'s out!', ao: true });
  }
  P.beerCrates(T, 9.6, -21.4, 3);
  P.beerCrates(T, 10.3, -21.35, 2, '#b75a46');
  P.clutter(T, 15.2, -21.3, 'gas');
  P.sandwichBoard(T, 6.0, -22.2, -0.3, '味噌\n醤油\n塩', '#4e5f58');
  P.pot(T, 12.4, -21.5, 'fern');

  // ---- koban (police box)
  P.house(T, {
    x: 11, z: -13, w: 5, d: 6, h: 2.9, roofH: 0.85, axis: 'x', wall: '#e9e6dc', tag: 'koban', skirtC: '#7e929b', skirt: 0.8, roof: '#74838b', over: 0.6,
    windows: [{ x: 1.2, y: 1.75, z: 3.03, w: 1.3, h: 0.9, lattice: false }],
    extra: (gg) => {
      gg.add(P.slidingDoor({ x: -1.1, z: 3.04, w: 1.4, color: '#7e929b' }));
      gg.add(box(0.06, 2.0, 1.3, '#8fa9b4', { x: -2.53, y: 1.35 }));
      gg.add(box(0.09, 0.05, 1.4, '#7e929b', { x: -2.54, y: 2.38 }));
      gg.add(P.signMesh('交番 KOBAN', { w: 2.2, x: 0, y: 2.62, z: 3.12, bg: '#f4f1e6', fg: '#46617a', frame: '#7e929b' }));
      gg.add(P.signMesh('交番', { w: 1.5, x: -2.62, y: 2.72, ry: -Math.PI / 2, bg: '#f4f1e6', fg: '#46617a', frame: '#7e929b' }));
      gg.add(sphere(0.17, '#d4604f', { x: -2.1, y: 2.42, z: 3.16 }));
      gg.add(cyl(0.05, 0.07, 0.1, '#7e929b', { x: -2.1, y: 2.6, z: 3.16 }));
    },
  });
  poi.officer = [7.2, -13];
  // wanted board: they have been busy
  {
    const b = group({ x: 14.6, z: -9.2 });
    for (const s of [-1, 1]) b.add(box(0.08, 1.7, 0.08, C.woodDark, { x: s * 0.72, y: 0.85 }));
    b.add(box(1.5, 0.95, 0.06, '#b9a37d', { y: 1.15 }));
    b.add(prism(1.75, 0.18, 0.4, pal.roof, { y: 1.68 }));
    for (const [x, c, y] of [[-0.42, '#f7f0de', 0], [0.06, '#f3e3b6', 0.05], [0.48, '#f7f0de', -0.04]]) {
      b.add(box(0.36, 0.5, 0.015, c, { x, y: 1.15 + y, z: 0.04, rz: x * 0.1 }));
      b.add(sphere(0.085, '#8a6a54', { x, y: 1.17 + y, z: 0.05, sz: 0.1 }));
      for (const e of [-1, 1]) b.add(sphere(0.035, '#8a6a54', { x: x + e * 0.08, y: 1.23 + y, z: 0.05, sz: 0.2 }));
      b.add(box(0.24, 0.035, 0.012, '#b2543f', { x, y: 1.0 + y, z: 0.05, r: 0 }));
    }
    const c = W.addBoxC(14.6, -9.2, 1.5, 0.16, 1.8, { opaque: false, tag: 'noticeboard' });
    T.breakable(b, [c], { tag: 'noticeboard', tough: 4.2, h: 1.6, colors: ['#b9a37d', '#f7f0de', C.woodDark], owner: 'officer', hurt: 8, lament: 'The evidence. All of it.', points: 60, label: 'Destroying evidence!', ao: true });
  }
  P.bicycle(T, 7.5, -8.8, 0.25);
  P.postbox(T, 5.3, -8.6, -0.6);
  P.pot(T, 9.2, -9.3, 'ball');

  for (const z of [-32.6, -20.4, -11.2]) P.lampPost(T, 3.95, z, { bloom: true });
  for (const z of [-32.6, -20.4, -11]) P.lampPost(T, -3.95, z, { bloom: true });
  for (const z of [-30, -24.6, -17.4, -12.2]) {
    const line = [];
    for (let i = 0; i <= 10; i++) {
      const u = -1 + i / 5;
      line.push(new THREE.Vector3(u * 5.1, 3.05 + u * u * 0.4, z));
    }
    // each string fades as a set when it's hanging between you and the action
    const wm = new THREE.LineBasicMaterial({ color: '#6b6760', transparent: true });
    const fm = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide });
    T.root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(line).getPoints(30)), wm));
    for (const x of z === -12.2 ? [0] : [-2.55, 2.55]) T.item('lantern', x, 2.66 + (x / 5.1) ** 2 * 0.4, z, null, { state: 'hanging' });
    const flags = group();
    for (let i = -4; i <= 4; i++) {
      if (z === -12.2 ? i === 0 : Math.abs(i) === 3) continue;
      const x = i * 0.95;
      flags.add(slab([[-0.13, 0], [0.13, 0], [0, -0.26]], 0.012, [pal.maple[0], '#efe0b8', '#8fb0b5', '#d9a08e'][(i + 8) % 4], { x, y: 3.04 + (x / 5.1) ** 2 * 0.4, z, bevel: 0 }));
    }
    T.addDyn(fuse(flags, { material: fm }));
    T.strings.push({ z, mats: [wm, fm], k: 1 });
  }
  // planters you can hide in
  for (const [x, z] of [[3.75, -25.2], [-3.75, -31], [3.75, -15.6], [-3.75, -11.4]]) {
    if (z === -11.4) continue;
    const pl = group({ x, z });
    pl.add(box(1.5, 0.42, 1.5, '#b08a66', { y: 0.21 }));
    pl.add(box(1.56, 0.08, 1.56, '#9a7354', { y: 0.42 }));
    T.add(pl);
    P.bush(T, x, z, 0.82);
  }
  T.fixture('vending', { x: 6.75, z: -20.1, ry: -Math.PI / 2, theme: 'red' });
  T.fixture('vending', { x: 6.75, z: -19.0, ry: -Math.PI / 2, theme: 'blue' });
  T.fixture('trash', { x: 6.6, z: -17.9 });
  T.fixture('trash', { x: -4.9, z: -20.7 });
  P.bench(T, 6.0, -33.2, 0, C.woodLight, 2.4, { back: true });
  P.clutter(T, -5.8, -33.6, 'umbrellas');
  T.fixture('drain', { x: 2.6, z: -17.6, name: 'Shopping Street', key: 'shotengai' });
  T.fixture('cat', { x: 6.6, z: -33.15, y: 0.47 });
  // someone's kei parking space, permanently coned off
  for (const [x, z] of [[10.5, -6.7], [13.6, -6.7]]) cone_(T, x, z);
  poi.tourA = [1.9, -34.4];
  poi.tourB = [5.4, -43.2];
  poi.tourC = [-3.3, -14.4];
  poi.shopA = [-3.2, -27.4];
  poi.shopB = [-3.4, -16.2];
  poi.shopC = [5.3, -19.6];
  W.addZone('shotengai', 0, -21, 15, 'Shotengai Shopping Street');

  // back lots
  for (const [x, z, k] of [[18, -31, 'sakura'], [18.6, -17.6, 'maple'], [17.6, -9.2, 'green']]) P.tree(T, x, z, k, 0.9);
  P.bush(T, 19.6, -25, 1.0);
  P.clutter(T, 17.2, -23.5, 'sacks');
}

function cone_(T, x, z) {
  const g = group({ x, z });
  g.add(box(0.36, 0.04, 0.36, '#d9774f', { y: 0.02 }));
  g.add(cone(0.14, 0.52, '#df8258', { y: 0.29 }));
  g.add(cyl(0.075, 0.095, 0.1, '#f7f0de', { y: 0.3 }));
  const c = T.world.addCircle({ x, z, r: 0.16, top: 0.5, opaque: false, nav: false, tag: 'cone' });
  T.breakable(g, [c], { tag: 'cone', tough: 3, h: 0.5, colors: ['#df8258', '#f7f0de'], snd: 'boing', points: 15, label: 'Strike!', ao: true });
}

// ============================================================================ shrine
function shrine(T) {
  const { world: W, poi, pal, rng } = T;
  const snow = pal.snow;
  P.patch(T, -15.6, 15.6, -61.5, -37.2, snow ? '#e2e8ea' : C.gravel, 0.012, 0.25);
  T.bare.push([-15.8, 15.8, -61.5, -37]);
  // raked gravel either side of the approach
  if (!snow) {
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const x = s * (4.9 + i * 0.42);
      P.trail(T, [[x, -40.2], [x + s * 0.25, -43], [x - s * 0.1, -46], [x + s * 0.12, -49]], 0.09, C.gravelDark, 0.017);
    }
  }
  P.patch(T, -1.75, 1.75, -51, -36.5, C.stoneDark, 0.02);
  P.paving(T, -1.65, 1.65, -51, -36.6, 1.1, 0.92, [C.stoneLight, C.stone, '#c0bcb1'], 0.03, 0.05);
  P.torii(T, 0, -37, 0, 1);
  poi.torii = [0, -35.5];

  // platform + hall
  W.addBox({ minX: -7, maxX: 7, minZ: -61, maxZ: -51.4, top: 0.5, walk: true, climb: 'wall', opaque: false, nav: false, tag: 'hallplat' });
  T.add(box(14, 0.2, 9.6, C.stone, { y: 0.1, z: -56.2 }));
  T.add(box(13.8, 0.3, 9.4, C.woodDark, { y: 0.3, z: -56.2 }));
  for (let i = 0; i < 28; i++) T.add(box(0.46, 0.06, 9.7, i % 2 ? C.wood : P.shade(C.wood, 1.05), { x: -6.75 + i * 0.5, y: 0.49, z: -56.2, r: 0.01 }));
  T.add(box(4, 0.25, 0.6, C.woodLight, { y: 0.125, z: -51.15 }));
  W.addBox({ minX: -2, maxX: 2, minZ: -51.4, maxZ: -50.85, top: 0.25, walk: true, opaque: false, nav: false, tag: 'steps' });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) T.add(box(0.13, 0.85, 0.13, C.torii, { x: s * (2.5 + i * 1.08), y: 0.92, z: -51.55 }));
    T.add(box(4.6, 0.1, 0.14, C.torii, { x: s * 4.7, y: 1.3, z: -51.55 }));
    T.add(box(4.6, 0.07, 0.1, C.torii, { x: s * 4.7, y: 0.95, z: -51.55 }));
    T.add(sphere(0.12, C.gold, { x: s * 2.5, y: 1.44, z: -51.55, sy: 1.3 }));
  }
  {
    const hall = group({ x: 0, z: -56.6 });
    const hw = 11;
    const hd = 6.4;
    hall.add(box(hw, 3.4, hd, '#f1e8d6', { y: 0.5 + 1.7, r: 0.02 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) hall.add(cyl(0.2, 0.2, 3.4, C.torii, { x: (sx * hw) / 2, y: 2.2, z: (sz * hd) / 2 }));
    for (let i = -2; i <= 2; i++) hall.add(cyl(0.16, 0.16, 3.4, C.torii, { x: i * 2.2, y: 2.2, z: hd / 2 + 0.08 }));
    hall.add(box(hw + 0.3, 0.26, 0.24, C.torii, { y: 3.72, z: hd / 2 + 0.08 }));
    hall.add(box(hw + 0.2, 0.18, 0.2, C.torii, { y: 0.66, z: hd / 2 + 0.05 }));
    for (let i = -2; i < 2; i++) {
      const x = i * 2.2 + 1.1;
      hall.add(box(1.84, 2.7, 0.06, '#7a5a48', { x, y: 2.1, z: hd / 2 + 0.02 }));
      for (let a = 0; a < 2; a++) {
        const xx = x - 0.46 + a * 0.92;
        hall.add(box(0.82, 1.5, 0.07, '#f3ead2', { x: xx, y: 2.5, z: hd / 2 + 0.03, r: 0 }));
        for (let k = 1; k < 5; k++) hall.add(box(0.03, 1.5, 0.09, '#7a5a48', { x: xx - 0.41 + k * 0.164, y: 2.5, z: hd / 2 + 0.035, r: 0 }));
        for (let k = 1; k < 5; k++) hall.add(box(0.82, 0.03, 0.09, '#7a5a48', { x: xx, y: 1.75 + k * 0.3, z: hd / 2 + 0.035, r: 0 }));
      }
    }
    // brackets under the eaves
    for (let i = -5; i <= 5; i++) hall.add(box(0.2, 0.2, 0.7, C.torii, { x: i * 1.06, y: 3.9, z: hd / 2 + 0.35 }));
    // big sweeping roof: two pitches so it flares
    const roofC = pal.roof;
    for (const s of [-1, 1]) {
      const a1 = 0.72;
      const up = group({ y: 6.75, rx: s * a1 });
      up.add(box(hw + 2.2, 0.18, 2.9, roofC, { z: s * 1.4, r: 0.06 }));
      for (let i = 0; i <= 26; i++) up.add(box(0.15, 0.1, 2.92, P.shade(roofC, 1.1), { x: -hw / 2 - 1.05 + (i / 26) * (hw + 2.1), y: 0.1, z: s * 1.4, r: 0.045 }));
      hall.add(up);
      const y2 = 6.75 - Math.sin(a1) * 2.8;
      const z2 = Math.cos(a1) * 2.8;
      const a2 = 0.36;
      const lo = group({ y: y2, z: s * z2, rx: s * a2 });
      lo.add(box(hw + 2.9, 0.18, 2.75, roofC, { z: s * 1.25, r: 0.06 }));
      for (let i = 0; i <= 28; i++) lo.add(box(0.15, 0.1, 2.78, P.shade(roofC, 1.1), { x: -hw / 2 - 1.4 + (i / 28) * (hw + 2.8), y: 0.1, z: s * 1.25, r: 0.045 }));
      lo.add(box(hw + 2.8, 0.1, 2.6, C.torii, { y: -0.12, z: s * 1.22, r: 0 }));
      hall.add(lo);
    }
    for (const s of [-1, 1]) {
      hall.add(slab([[-2.6, 4.2], [2.6, 4.2], [0, 6.7]], 0.2, '#f1e8d6', { x: s * (hw / 2 - 0.1), ry: Math.PI / 2 }));
      for (const k of [-1, 1]) hall.add(box(0.13, 1.5, 0.13, C.gold, { x: s * (hw / 2 + 1.05), y: 7.35, z: k * 0.32, rx: k * 0.55 }));
    }
    hall.add(box(hw + 2.3, 0.34, 0.5, P.shade(roofC, 0.84), { y: 6.85, r: 0.1 }));
    for (let i = -2; i <= 2; i++) hall.add(cyl(0.17, 0.17, 0.9, C.torii, { x: i * 2.2, y: 7.12, rx: Math.PI / 2 }));
    // shimenawa rope with paper zigzags
    for (let i = 0; i < 9; i++) {
      const u = -1 + i / 4;
      hall.add(sphere(0.27 - Math.abs(u) * 0.1, '#e4d6a8', { x: u * 2.3, y: 3.28 + u * u * 0.24, z: hd / 2 + 0.42, sx: 1.35, rz: 0.35 }));
    }
    for (let i = 0; i < 4; i++) hall.add(slab([[0, 0], [0.2, 0], [0.1, -0.2], [0.26, -0.2], [0.12, -0.55], [0.13, -0.28], [-0.03, -0.28]], 0.02, '#ffffff', { x: -1.75 + i * 1.12, y: 3.12, z: hd / 2 + 0.52, bevel: 0 }));
    for (const s of [-1, 1]) {
      hall.add(cyl(0.2, 0.2, 0.62, '#c96a55', { x: s * 3.3, y: 3.05, z: hd / 2 + 0.55, seg: 16, bevel: 0.07 }));
      hall.add(cyl(0.13, 0.13, 0.72, '#45403f', { x: s * 3.3, y: 3.05, z: hd / 2 + 0.55 }));
    }
    T.addOccluder(hall);
    W.addBox({
      minX: -hw / 2, maxX: hw / 2, minZ: -56.6 - hd / 2, maxZ: -56.6 + hd / 2, top: 6.9, walk: true, climb: 'wall', opaque: true,
      roof: { axis: 'x', c: -56.6, half: hd / 2, eave: 4.6, ridge: 6.9 }, tag: 'hall',
    });
  }
  poi.offering = [1.35, -52.3];
  poi.bell = [0, -51.3];
  T.fixture('offering', { x: 0, z: -52.95, y: 0.5 });
  T.fixture('bell', { x: 0, z: -52.0, y: 0.5 });

  // chozuya: wash your hands (or your radish)
  {
    const cg = group({ x: -6.5, z: -40.5 });
    cg.add(box(2.9, 0.1, 2.0, C.stoneLight, { y: 0.05 }));
    cg.add(box(1.8, 0.75, 0.95, C.stone, { y: 0.4, r: 0.09 }));
    cg.add(box(1.5, 0.06, 0.65, C.water, { y: 0.76, r: 0 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cg.add(box(0.13, 2.3, 0.13, C.wood, { x: sx * 1.15, y: 1.15, z: sz * 0.72 }));
    cg.add(box(2.5, 0.12, 0.12, C.wood, { y: 2.2, z: 0.72 }));
    cg.add(box(2.5, 0.12, 0.12, C.wood, { y: 2.2, z: -0.72 }));
    cg.add(P.roofMesh(2.4, 1.5, 2.3, 0.65, 0.45, pal.roof, C.woodLight, 'x', snow));
    for (let i = 0; i < 3; i++) {
      cg.add(cyl(0.02, 0.02, 0.5, C.woodPale, { x: -0.45 + i * 0.45, y: 0.84, z: 0.28, rx: Math.PI / 2 - 0.1 }));
      cg.add(cyl(0.065, 0.055, 0.09, C.woodPale, { x: -0.45 + i * 0.45, y: 0.86, z: 0.02 }));
    }
    T.addOccluder(cg);
    W.addBoxC(-6.5, -40.5, 1.8, 0.95, 0.78, { opaque: false, tag: 'chozuya' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) W.addCircle({ x: -6.5 + sx * 1.15, z: -40.5 + sz * 0.72, r: 0.09, top: 2.2, nav: false, tag: 'post' });
    poi.chozuya = [-6.5, -39.2];
  }
  for (const [x, z] of [[-3.1, -42.2], [3.1, -42.2], [-3.1, -47.4], [3.1, -47.4]]) P.stoneLantern(T, x, z);
  P.komainu(T, -3.5, -39.1, 0.25, true);
  P.komainu(T, 3.5, -39.1, -0.25, false);
  T.fixture('omikuji', { x: -9, z: -45 });
  {
    const eg = group({ x: 9, z: -45 });
    for (const s of [-1, 1]) eg.add(box(0.12, 1.75, 0.12, C.wood, { x: s * 1.15, y: 0.87 }));
    for (const y of [0.78, 1.25, 1.62]) eg.add(box(2.4, 0.06, 0.07, C.wood, { y }));
    eg.add(P.roofMesh(2.3, 0.5, 1.7, 0.3, 0.25, pal.roof, null, 'x', snow));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
      if (r === 0 && (i === 1 || i === 4)) continue;
      eg.add(slab([[-0.14, -0.1], [0.14, -0.1], [0.14, 0.07], [0, 0.14], [-0.14, 0.07]], 0.025, i % 2 ? '#dcbf92' : '#d3b384', { x: -0.92 + i * 0.37, y: 1.46 - r * 0.47, z: 0.06, rz: rng.range(-0.12, 0.12), bevel: 0.006 }));
      eg.add(sphere(0.035, ['#c9604d', '#8fb0b5'][i % 2], { x: -0.92 + i * 0.37, y: 1.46 - r * 0.47, z: 0.08, sz: 0.2 }));
    }
    T.add(eg);
    W.addBoxC(9, -45, 2.4, 0.25, 1.7, { opaque: false, tag: 'emarack' });
    T.item('ema', 8.45, 1.32, -44.9, 'priest', { state: 'hanging' });
    T.item('ema', 9.56, 1.32, -44.9, 'priest', { state: 'hanging' });
  }
  T.fixture('leafpile', { x: -9.5, z: -53, key: 'A' });
  T.fixture('leafpile', { x: 9, z: -40.5, key: 'B' });
  poi.leafA = [-9.5, -51.6];
  poi.leafB = [7.7, -41.1];
  T.fixture('taiko', { x: 11, z: -53 });
  poi.taiko = [11, -51.8];
  P.clutter(T, 13.6, -53.6, 'sakebarrels');
  T.item('hanabi', 12.4, 0, -51.6, 'priest');
  // fresh sand, chickens would love it
  P.tree(T, -12.5, -48, 'cedar', 1.15, { tag: 'sacredtree' });
  P.tree(T, 12.8, -46.6, 'ginkgo', 1.05);
  T.item('hive', 11.7, 2.35, -46.0, null, { state: 'hanging' });
  P.tree(T, -13.3, -58.5, 'maple', 1.0);
  P.tree(T, 13.4, -58.8, 'maple', 1.0);
  P.tree(T, -13, -39.3, 'sakura', 0.88);
  P.bench(T, -10.5, -41.5, 0, C.woodLight, 2.6, { owner: 'priest' });
  poi.priestBench = [-10.5, -40.6];
  poi.priest = [0, -48.5];
  poi.omikuji = [-9, -44.0];
  P.hedge(T, -16, -61, -15.2, -48.2);
  P.hedge(T, -16, -44.3, -15.2, -37.2);
  P.hedge(T, 15.2, -61, 16, -48.2);
  P.hedge(T, 15.2, -44.3, 16, -37.2);
  P.hedge(T, -15.2, -37.6, -4.6, -36.8);
  P.hedge(T, 4.6, -37.6, 15.2, -36.8);
  P.bush(T, -14.0, -52.3, 1.0);
  P.bush(T, 14.1, -49.6, 0.9);
  P.bush(T, 7, -38.9, 0.8);
  T.fixture('birds', { x: 1.5, z: -44.6, n: 7 });
  // the little fox shrine on the west path: a tunnel of small gates
  for (let i = 0; i < 5; i++) P.torii(T, -17 - i * 1.15, -46.2, Math.PI / 2, 0.5);
  P.trail(T, [[-15.4, -46.2], [-19, -46.2], [-22, -46.6], [-25, -47.8], [-31, -47.6]], 1.5, C.path, 0.014);
  P.trail(T, [[15.4, -46.2], [18.5, -45.6], [22, -43.6], [25.5, -40.6], [28.8, -37.6], [33, -33.6], [36.3, -33.4], [36.3, -35.2]], 1.6, C.path, 0.014);
  P.trail(T, [[-0.4, -36.8], [0, -36.4]], 3, C.stoneDark, 0.016);
  W.addZone('shrine', 0, -49, 15, 'Momiji Shrine');
}

// ============================================================================ farm (NW)
function farm(T) {
  const { world: W, poi, pal, rng } = T;
  const snow = pal.snow;
  P.shape(T, [[-57, -43], [-40, -46], [-24, -44], [-22.8, -28], [-23, -8], [-40, -6.4], [-57, -7.6], [-58.5, -25]], pal.field, 0.0075, { tension: 0.3 });
  P.patch(T, -44.2, -29.8, -31.2, -16.9, C.soilDark, 0.016, 0.22);
  T.bare.push([-44.6, -29.4, -31.6, -16.6]);
  for (let z = -30; z <= -18; z += 2) {
    const m = box(13.4, 0.26, 0.86, C.soil, { x: -37, y: 0.02, z, r: 0.12 });
    m.castShadow = false;
    T.add(m);
  }
  // rows of leafy things
  const leaf = snow ? '#a8bba4' : '#8db06a';
  for (const z of [-30, -26, -22, -18]) {
    for (let x = -43; x <= -31; x += 0.92) {
      const k = rng.range(0.8, 1.15);
      if (z === -26 || z === -18) {
        for (let i = 0; i < 4; i++) T.add(cone(0.05 * k, 0.36 * k, i % 2 ? leaf : P.shade(leaf, 1.1), { x: x + (i - 1.5) * 0.06, y: 0.28 * k, z, rz: (1.5 - i) * 0.35, rx: (i % 2 ? 1 : -1) * 0.25, seg: 5 }));
      } else T.add(blob(0.2 * k, z === -30 ? P.shade(leaf, 0.92) : leaf, { x, y: 0.2, z, sy: 0.75, detail: 1, seed: (x | 0) & 7 }));
    }
  }
  if (!snow) {
    // bean poles
    for (let i = 0; i < 5; i++) {
      const x = -32.6 + (i % 2) * 0.1;
      const z = -34.8 + i * 0.75 - 0.4;
      const tp = group({ x, z });
      for (const s of [-1, 1]) tp.add(cyl(0.018, 0.018, 1.75, C.bamboo, { x: s * 0.25, y: 0.84, rz: s * 0.29 }));
      for (let k = 0; k < 5; k++) tp.add(blob(0.13, k % 2 ? leaf : P.shade(leaf, 0.9), { x: Math.sin(k * 2) * 0.16, y: 0.25 + k * 0.29, detail: 1, seed: k + 1 }));
      T.add(tp);
    }
    T.add(cyl(0.02, 0.02, 3.4, C.bamboo, { x: -32.6, y: 1.62, z: -33.7, rx: Math.PI / 2 }));
  }
  // farmhouse: deep thatch
  {
    const x = -51;
    const z = -39;
    const thatch = snow ? '#eef2f4' : '#c0a479';
    P.house(T, {
      x, z, w: 9, d: 7, h: 2.6, roofH: 2.7, axis: 'x', wall: '#e7dcc5', tag: 'farmhouse', roof: thatch, over: 0.9,
      windows: [{ x: -2.8, y: 1.6, z: 3.53, w: 1.4 }, { x: 3.1, y: 1.6, z: 3.53, w: 1.2, h: 0.8 }],
      extra: (gg) => {
        gg.add(P.slidingDoor({ x: 0.3, z: 3.55, w: 1.9 }));
        // persimmons drying under the eaves
        for (let i = 0; i < 7; i++) {
          gg.add(cyl(0.008, 0.008, 0.9, '#d9c29b', { x: -4 + i * 0.32, y: 2.0, z: 4.0, shadow: false }));
          for (let k = 0; k < 4; k++) gg.add(sphere(0.075, k % 2 ? '#dc8a52' : '#cf7a45', { x: -4 + i * 0.32, y: 2.3 - k * 0.22, z: 4.0, sy: 1.1 }));
        }
        gg.add(cyl(0.02, 0.02, 2.4, C.bamboo, { x: -3.05, y: 2.44, z: 4.0, rz: Math.PI / 2 }));
        for (let i = -3; i <= 3; i++) gg.add(box(0.12, 0.5, 1.3, C.woodDark, { x: i * 1.3, y: 5.38, rx: 0, r: 0.04 }));
      },
    });
  }
  T.add(box(9, 0.1, 1.2, C.woodLight, { x: -51, y: 0.4, z: -34.9 }));
  for (let i = 0; i < 6; i++) T.add(box(0.12, 0.4, 0.12, C.woodDark, { x: -55.2 + i * 1.68, y: 0.2, z: -34.45 }));
  W.addBoxC(-51, -34.9, 9, 1.2, 0.45, { walk: true, opaque: false, nav: false, tag: 'engawa' });
  T.add(blob(0.42, C.stone, { x: -50.6, y: 0.02, z: -33.8, sy: 0.35, sx: 1.4, detail: 2 }));
  P.pot(T, -46.8, -34.2, 'flower', 1);
  P.clutter(T, -46.5, -36, 'firewood', Math.PI / 2);
  P.clutter(T, -46.4, -37.4, 'firewood', Math.PI / 2);
  for (let i = 0; i < 6; i++) T.item('daikon', -41 + (i % 3) * 4, 0.06, i < 3 ? -28 : -24, 'farmer', { state: 'planted' });
  for (let i = 0; i < 3; i++) T.item('cabbage', -41 + i * 4, 0.1, -20, 'farmer');
  T.item('wateringCan', -45.6, 0, -31.8, 'farmer');
  poi.canHome = [-45.6, -30.9];
  poi.waterRow0 = [-42.5, -29.0];
  poi.waterRow1 = [-31.8, -29.0];
  poi.waterRow2 = [-31.8, -23.0];
  poi.waterRow3 = [-42.5, -23.0];
  T.fixture('scarecrow', { x: -28.6, z: -24 });
  T.item('strawHat', -28.6, 1.83, -24, 'farmer', { state: 'hanging' });
  poi.scarecrow = [-28.6, -22.6];
  P.tree(T, -49, -27, 'persimmon', 1.1);
  T.fixture('fruittree', { x: -49, z: -27 });
  T.fixture('well', { x: -49, z: -18.2 });
  poi.well = [-49, -16.9];
  T.item('bucket', -47.4, 0, -17.2, 'farmer');
  P.bench(T, -52, -12, 0, C.woodLight, 3, { owner: 'farmer' });
  T.item('teaCup', -51.2, 0.47, -12, 'farmer');
  T.item('onigiri', -52.8, 0.47, -12, 'farmer');
  poi.farmerBench = [-52, -11.1];
  poi.farmer = [-46, -21];
  T.item('wheelbarrow', -27, 0, -12.5, 'farmer');
  P.house(T, {
    x: -28, z: -40, w: 5, d: 4, h: 2.3, roofH: 1.1, axis: 'x', wall: '#b9936c', tag: 'shed', skirt: 0, over: 0.5,
    extra: (gg) => {
      for (let i = 0; i < 14; i++) gg.add(box(0.03, 2.0, 0.03, '#9a7758', { x: -2.4 + i * 0.37, y: 1.3, z: 2.02, r: 0 }));
      gg.add(box(1.7, 1.75, 0.08, '#8a6a4f', { x: 0.7, y: 1.18, z: 2.04 }));
      gg.add(box(1.9, 0.09, 0.09, '#6d4f3e', { x: 0.7, y: 1.18, z: 2.09, rz: 0.75 }));
      // tools leaning by the door
      for (let i = 0; i < 3; i++) gg.add(cyl(0.022, 0.022, 1.75, C.woodPale, { x: -1.9 + i * 0.28, y: 0.9, z: 2.24, rx: -0.13 }));
      gg.add(box(0.26, 0.24, 0.03, '#8b9498', { x: -1.9, y: 0.16, z: 2.36 }));
      gg.add(box(0.34, 0.05, 0.05, '#8b9498', { x: -1.62, y: 0.08, z: 2.36 }));
      gg.add(box(0.22, 0.2, 0.03, '#8b9498', { x: -1.34, y: 0.14, z: 2.36 }));
    },
  });
  // hay: bales, and something to crash through
  for (const [x, z, s] of [[-24.9, -36.6, 1], [-25.6, -34.8, 0.85]]) {
    const hg = group({ x, z, ry: rng.range(-0.5, 0.5) });
    hg.add(cyl(0.72 * s, 0.72 * s, 1.15 * s, '#d9bd7c', { y: 0.72 * s, rx: Math.PI / 2, bevel: 0.1 }));
    for (const r of [0.2, 0.42]) hg.add(torus(r * s, 0.025, '#c4a565', { y: 0.72 * s, z: 0.58 * s }));
    const c = W.addCircle({ x, z, r: 0.75 * s, top: 1.4 * s, walk: true, climb: 'wall', opaque: false, tag: 'hay' });
    T.breakable(hg, [c], { tag: 'hay', tough: 5, h: 1.3, colors: ['#d9bd7c', '#c4a565', '#e6d09a'], snd: 'smashLeaf', leafy: true, owner: 'farmer', hurt: 9, lament: 'Hay. Everywhere.', points: 60, label: 'Hey! Hay!', ao: true });
  }
  P.crate(T, -46.2, -23.6, { fill: { c: ['#f3efe2', '#e9e4d2', '#8db06a'], r: 0.1, sx: 1.4 }, owner: 'farmer' });
  P.crate(T, -46.2, -24.5, { fill: { c: ['#cf7a45', '#dc8a52'], r: 0.09 }, owner: 'farmer' });
  P.clutter(T, -31, -41, 'sacks');
  P.barrel(T, -46.8, -14.6, C.wood, true);
  P.tree(T, -56, -22, 'green', 1.0);
  P.tree(T, -24.5, -44.5, 'maple', 1.0);
  P.tree(T, -40, -44.5, 'green', 1.05);
  P.tree(T, -57, -10, 'sakura', 0.9);
  P.tree(T, -36.2, -12.4, 'green', 1.0);
  T.item('hive', -37.4, 2.3, -11.9, null, { state: 'hanging' });
  P.bush(T, -44.8, -13.2, 0.95);
  P.bush(T, -33.2, -14.7, 0.95);
  P.bush(T, -54.6, -29.8, 1.0);
  P.bush(T, -24, -18, 1.05);
  P.fence(T, -44.9, -29.4, -44.9, -25.2, { h: 0.85, owner: 'farmer' });
  P.fence(T, -29.4, -14.9, -23.4, -14.9, { h: 0.85, owner: 'farmer' });
  P.trail(T, [[-38, -4.7], [-38.2, -8], [-39.6, -11], [-44, -14.8], [-46, -20], [-46.6, -27], [-48, -32.8]], 1.5, C.path, 0.011);
  P.trail(T, [[-46, -20], [-49, -16.6], [-51.8, -11]], 1.0, C.path, 0.0125);
  P.trail(T, [[-39.4, -10.8], [-33, -10.2], [-28.4, -13], [-27.8, -22], [-28.4, -32], [-28, -37.6]], 1.1, C.path, 0.0125);
  P.trail(T, [[-31, -47.6], [-36, -44.6], [-43, -38.5], [-47, -33.4]], 1.1, C.path, 0.0125);
  T.fixture('drain', { x: -31.5, z: -8.0, name: 'Farm', key: 'farm' });
  W.addZone('farm', -40, -26, 18, "Farmer Tanaka's Field");
  P.hedge(T, -22.4, -45, -21.6, -30);
  P.hedge(T, -22.4, -26, -21.6, -7.5);
  for (const [x, z, k] of [[-19, -41.6, 'green'], [-18.6, -34, 'maple'], [-19, -11.6, 'green'], [-18.8, -24, 'sakura']]) P.tree(T, x, z, k, 0.92 + rng.range(0, 0.16));
}

// ============================================================================ onsen (NE)
function onsen(T) {
  const { world: W, poi, pal, rng } = T;
  const snow = pal.snow;
  P.patch(T, 30, 54, -49, -35, '#c9c2b1', 0.014);
  P.paving(T, 30.2, 53.8, -48.8, -35.2, 1.5, 1.2, ['#cfc8b8', '#c6bfae', '#d5cebf', '#c9c2b1'], 0.02, 0.05);
  T.bare.push([30, 54, -49.4, -34.8], [43, 58, -60, -49]);
  // cedar deck from the bathhouse door
  for (let i = 0; i < 9; i++) T.add(box(3.4, 0.09, 0.34, i % 2 ? C.woodLight : P.shade(C.woodLight, 0.95), { x: 45.5, y: 0.03, z: -50.2 + i * 0.36, shadow: false }));
  P.house(T, {
    x: 50.5, z: -55, w: 13, d: 9, h: 3.1, roofH: 2.4, axis: 'x', wall: C.wall, tag: 'bathhouse',
    windows: [{ x: -1.2, y: 1.95, z: 4.53, w: 1.5, lit: true }, { x: 1.6, y: 1.95, z: 4.53, w: 1.5, lit: true }, { x: 4.6, y: 1.95, z: 4.53, w: 1.5 }],
    extra: (gg) => {
      gg.add(P.slidingDoor({ x: -5, z: 4.55, w: 2 }));
      gg.add(P.signMesh('♨ もみじの湯', { w: 2.8, x: -5, y: 3.05, z: 4.85, bg: '#f3e7cd', fg: '#8a4f3d' }));
      gg.add(box(1.1, 3.0, 1.1, '#b7a28c', { x: 4.4, y: 4.7, z: -2 }));
      gg.add(box(1.3, 0.2, 1.3, '#8f7d6c', { x: 4.4, y: 6.2, z: -2 }));
      gg.add(P.roofMesh(2.4, 1.0, 2.35, 0.45, 0.35, pal.roof, null, 'x', snow, true).translateX(-5).translateZ(4.9));
    },
  });
  P.noren(T, 45.5, 1.95, -50.3, 0, 'ゆ', '#5a7f96', 1.9);
  const F = { h: 2.2, bamboo: true, tag: 'onsenfence', owner: 'grandpa' };
  P.fence(T, 30, -49, 30, -35, F);
  P.fence(T, 30, -35, 35, -35, F);
  P.fence(T, 37.6, -35, 54, -35, F);
  P.fence(T, 54, -49, 54, -43, F);
  P.fence(T, 54, -41.8, 54, -35, F);
  squeezeGap(T, 54, -42.4, 'z');
  P.fence(T, 30, -49, 43.4, -49, F);
  P.fence(T, 47.6, -49, 54, -49, F);
  // gate
  {
    const gt = group({ x: 36.3, z: -35 });
    for (const s of [-1, 1]) gt.add(box(0.2, 2.75, 0.2, C.woodDark, { x: s * 1.4, y: 1.37 }));
    gt.add(P.roofMesh(2.8, 0.9, 2.7, 0.4, 0.3, pal.roof, null, 'x', snow));
    gt.add(P.signMesh('露天風呂', { w: 1.5, y: 2.45, z: 0.12, bg: '#f3e7cd', fg: '#6d4f3e' }));
    T.addOccluder(gt);
    for (const s of [-1, 1]) W.addCircle({ x: 36.3 + s * 1.4, z: -35, r: 0.13, top: 2.7, climb: 'pole', tag: 'gatepost' });
  }
  const pool = W.addWater({ kind: 'circle', x: 41, z: -42, rx: 6, rz: 4.3, type: 'onsen', walkable: true, name: 'hot spring' });
  P.waterMesh(T, pool, C.onsen, { rim: '#a9a294', glints: 12 });
  for (let i = 0; i < 27; i++) {
    const a = (i / 27) * Math.PI * 2 + rng.range(-0.04, 0.04);
    P.rock(T, 41 + Math.cos(a) * 6.35, -42 + Math.sin(a) * 4.65, rng.range(0.48, 0.76), 0, i % 3 ? '#a39f94' : '#b5b1a5');
    if (i % 5 === 0) P.rock(T, 41 + Math.cos(a) * 6.95, -42 + Math.sin(a) * 5.2, rng.range(0.28, 0.4), 0, '#aaa69b');
  }
  // spout: hot water trickles over the rocks
  {
    const sp = group({ x: 46.8, z: -45.4 });
    sp.add(blob(0.9, '#a39f94', { y: 0.4, sy: 0.9, seed: 2, detail: 2, flat: 0.25 }));
    sp.add(blob(0.62, '#b5b1a5', { x: 0.5, y: 0.5, z: -0.5, sy: 1.1, seed: 4, detail: 2, flat: 0.25 }));
    sp.add(cyl(0.085, 0.085, 1.5, C.bamboo, { x: -0.5, y: 1.05, z: 0.35, rz: 1.3, ry: -0.6 }));
    T.add(sp);
    W.addCircle({ x: 46.8, z: -45.4, r: 0.8, top: 1.1, opaque: false, tag: 'spout' });
  }
  T.fixture('steam', { x: 41, z: -42, rx: 5, rz: 3.5 });
  poi.bath = [42.5, -43];
  poi.onsenBench = [32.5, -37.5];
  poi.onsenStretch = [35.5, -46.9];
  P.bench(T, 32.5, -36.3, 0, C.woodLight, 3, { owner: 'grandpa' });
  T.item('towel', 31.7, 0.47, -36.3, 'grandpa');
  T.item('coffeeMilk', 33.4, 0.47, -36.3, 'grandpa');
  T.item('sakeBottle', 38.4, 0.05, -41.2, 'grandpa', { state: 'float' });
  T.item('sakeCup', 39.1, 0.05, -40.6, 'grandpa', { state: 'float' });
  T.item('duck', 40.6, 0.05, -39.4, 'grandpa', { state: 'float' });
  T.item('bucket', 51.8, 0, -37.4, 'grandpa', { variant: 'yellow' });
  // washing corner: stools, taps, mirrors
  {
    const w = group({ x: 50.8, z: -36.05 });
    w.add(box(4.6, 1.1, 0.24, '#b8cbc9', { y: 0.55 }));
    w.add(box(4.7, 0.09, 0.32, C.woodPale, { y: 1.12 }));
    for (let i = 0; i < 3; i++) {
      w.add(box(0.6, 0.5, 0.04, '#dfecec', { x: -1.5 + i * 1.5, y: 0.75, z: 0.13 }));
      w.add(cyl(0.03, 0.03, 0.16, '#a9aeb0', { x: -1.5 + i * 1.5, y: 0.4, z: 0.2, rx: Math.PI / 2 }));
      w.add(sphere(0.04, i % 2 ? '#c9604d' : '#6d93a8', { x: -1.42 + i * 1.5, y: 0.44, z: 0.16 }));
    }
    T.add(w);
    W.addBoxC(50.8, -36.05, 4.6, 0.24, 1.15, { walk: true, opaque: false, tag: 'washwall' });
    for (let i = 0; i < 3; i++) {
      const x = 49.3 + i * 1.5;
      const st = group({ x, z: -37.0 });
      st.add(box(0.36, 0.06, 0.28, '#e2cf96', { y: 0.27 }));
      for (const s of [-1, 1]) st.add(box(0.05, 0.25, 0.26, '#d8c184', { x: s * 0.14, y: 0.12 }));
      const c = W.addCircle({ x, z: -37.0, r: 0.17, top: 0.28, walk: true, nav: false, tag: 'stool' });
      T.breakable(st, [c], { tag: 'bathstool', tough: 3.6, h: 0.3, colors: ['#e2cf96', '#d8c184'], points: 20, label: 'Clonk!', ao: true });
    }
  }
  // shelves with baskets
  {
    const s = group({ x: 31, z: -47.9 });
    s.add(box(1.6, 1.3, 0.5, C.woodPale, { x: 0.5, y: 0.65 }));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) {
      s.add(box(0.68, 0.5, 0.08, C.wood, { x: 0.13 + i * 0.75, y: 0.36 + r * 0.6, z: 0.24, r: 0 }));
      s.add(box(0.54, 0.24, 0.36, '#c9a877', { x: 0.13 + i * 0.75, y: 0.27 + r * 0.6, z: 0.14 }));
      s.add(blob(0.16, ['#f7f0de', '#a9c3c6', '#dba79b', '#f7f0de'][r * 2 + i], { x: 0.13 + i * 0.75, y: 0.42 + r * 0.6, z: 0.16, sy: 0.5, detail: 1 }));
    }
    const c = W.addBoxC(31.5, -47.9, 1.6, 0.5, 1.3, { walk: true, opaque: false, tag: 'shelf' });
    T.breakable(s, [c], { tag: 'shelf', tough: 4.6, h: 1.2, colors: [C.woodPale, '#c9a877', '#f7f0de'], owner: 'grandpa', hurt: 10, lament: 'My clothes were in there', points: 70, label: 'Lost & found!', ao: true });
  }
  P.stoneLantern(T, 34, -46.6, 0.95);
  P.pot(T, 30.9, -37.9, 'fern', 1.2);
  P.tree(T, 27.3, -36.4, 'maple', 1.0);
  P.tree(T, 57, -38, 'green', 1.0);
  P.tree(T, 22, -52, 'pine', 1.15);
  P.tree(T, 27, -57.6, 'green', 1.05);
  P.tree(T, 36, -53.4, 'maple', 1.0);
  P.tree(T, 51.2, -46.8, 'pine', 0.9);
  P.bush(T, 27.6, -46.5, 1.05);
  P.bush(T, 56.2, -32.5, 1.0);
  P.bush(T, 40.2, -33.2, 0.9);
  T.fixture('drain', { x: 33.0, z: -32.6, name: 'Hot Spring', key: 'onsen' });
  W.addZone('onsen', 42, -45, 13, 'Hot Spring (Onsen)');
  for (const [x, z, k] of [[19, -58, 'green'], [19.4, -50, 'maple'], [20.6, -38.6, 'pine'], [19.2, -41.8, 'green'], [25.2, -49.4, 'maple'], [24.4, -33.6, 'green']]) P.tree(T, x, z, k, 0.9 + rng.range(0, 0.25));
}

// ============================================================================ grandma's house (E)
function grandma(T) {
  const { world: W, poi, pal, rng } = T;
  const snow = pal.snow;
  P.shape(T, [[23, -30.4], [40, -30.9], [57, -30.4], [58.4, -19], [57.4, -8], [40, -7.7], [23, -8.2], [22.6, -19]], snow ? pal.grass : pal.meadow, 0.0075, { tension: 0.25 });
  // raked garden between the veranda and the pond
  P.shape(T, [[33.6, -17.4], [52.6, -17.4], [53.2, -15.4], [50, -14.8], [46, -15.6], [41.4, -14.9], [38.4, -13.2], [36.2, -14.4], [33.2, -15.2]], snow ? '#e4eaed' : C.gravel, 0.012, { tension: 0.4 });
  T.bare.push([33.6, 53, -28.4, -15]);
  if (!snow) for (let i = 0; i < 4; i++) P.trail(T, [[34.6, -17.1 + i * 0.42], [38, -16.8 + i * 0.42], [42, -17.0 + i * 0.42], [46, -16.9 + i * 0.36], [50.5, -17.0 + i * 0.4]], 0.07, C.gravelDark, 0.0165);
  P.house(T, {
    x: 43, z: -23.5, w: 18, d: 9, h: 3.0, roofH: 2.4, axis: 'x', wall: C.wall, tag: 'grandmahouse', over: 1.0, skirt: 0,
    windows: [{ x: -6, y: 1.9, z: -4.53, ry: Math.PI }, { x: 5, y: 1.9, z: -4.53, ry: Math.PI }, { x: 9.03, y: 1.8, z: 0, ry: Math.PI / 2, w: 1.5 }, { x: -9.03, y: 1.8, z: 1, ry: -Math.PI / 2, w: 1.5 }],
    extra: (gg) => {
      for (let i = 0; i <= 4; i++) gg.add(box(0.17, 2.7, 0.17, C.woodDark, { x: -8.45 + i * 4.0, y: 1.65, z: 4.55 }));
      gg.add(box(17.6, 0.2, 0.17, C.woodDark, { y: 2.88, z: 4.55 }));
      for (let i = 0; i <= 5; i++) gg.add(box(0.13, 2.4, 0.13, C.wood, { x: -8.8 + i * 3.52, y: 1.75, z: 5.75 }));
      gg.add(box(17.8, 0.14, 0.14, C.wood, { y: 2.86, z: 5.75 }));
      gg.add(box(18.4, 0.1, 1.9, pal.roof, { y: 3.02, z: 5.35, rx: 0.16 }));
      for (let i = 0; i <= 38; i++) gg.add(box(0.13, 0.08, 1.92, P.shade(pal.roof, snow ? 1 : 1.1), { x: -9.1 + i * 0.479, y: 3.09, z: 5.35, rx: 0.16, r: 0.035 }));
      gg.add(P.acUnit(-9.25, 0.75, -2, -Math.PI / 2));
    },
  });
  // engawa veranda
  for (let i = 0; i < 6; i++) T.add(box(18, 0.09, 0.22, i % 2 ? C.woodLight : P.shade(C.woodLight, 0.96), { x: 43, y: 0.45, z: -18.88 + i * 0.235, r: 0.02 }));
  for (let i = 0; i < 10; i++) T.add(box(0.12, 0.42, 0.12, C.woodDark, { x: 34.3 + i * 1.95, y: 0.21, z: -17.75 }));
  T.add(box(17.6, 0.36, 0.05, '#6b5748', { x: 43, y: 0.2, z: -18.6 }));
  W.addBox({ minX: 34, maxX: 52, minZ: -19, maxZ: -17.6, top: 0.5, walk: true, opaque: false, nav: false, tag: 'engawa' });
  for (let i = 0; i < 4; i++) T.fixture('shoji', { x: 36.5 + i * 4, z: -18.94, i });
  T.fixture('windchime', { x: 46.5, z: -17.85, y: 2.72 });
  for (const [x, c] of [[43.9, '#b0655a'], [44.7, '#6d8f94']]) T.add(box(0.56, 0.1, 0.5, c, { x, y: 0.55, z: -18.2, r: 0.05 }));
  T.add(blob(0.62, C.stone, { x: 40, y: 0.04, z: -17.1, sy: 0.34, sx: 1.3, sz: 0.7, detail: 2, flat: 0.3 }));
  poi.grandma = [41.5, -16.7];
  poi.laundry = [29.5, -22.9];
  poi.futon = [28, -11.7];
  poi.bonsai = [51.5, -13.2];
  poi.koi = [45.5, -8.3];
  poi.grandmaSweep = [47, -16.4];
  // laundry line
  for (const x of [26.2, 32.8]) {
    T.add(cyl(0.055, 0.065, 1.95, C.wood, { x, y: 0.97, z: -24 }));
    T.add(box(0.07, 0.07, 0.9, C.wood, { x, y: 1.85, z: -24 }));
    W.addCircle({ x, z: -24, r: 0.1, top: 1.95, climb: 'pole', tag: 'laundrypole', perch: { x, y: 2.0, z: -24 } });
  }
  T.add(cyl(0.028, 0.028, 6.8, C.bamboo, { x: 29.5, y: 1.82, z: -24, rz: Math.PI / 2 }));
  T.item('shirt', 27.8, 1.38, -24, 'grandma', { state: 'hanging', variant: 0 });
  T.item('shirt', 29.6, 1.38, -24, 'grandma', { state: 'hanging', variant: 1 });
  T.item('sock', 31.4, 1.5, -24, 'grandma', { state: 'hanging' });
  P.clutter(T, 33.2, -21.4, 'broomset');
  {
    const b = group({ x: 26.8, z: -22.3 });
    b.add(revolve([[0, 0], [0.24, 0], [0.32, 0.3], [0.34, 0.31], [0.3, 0.32], [0.22, 0.06], [0, 0.06]], '#d9bb8c', { seg: 18 }));
    b.add(blob(0.24, '#f7f0de', { y: 0.24, sy: 0.6, detail: 1 }));
    b.add(blob(0.15, '#a9c3c6', { x: 0.1, y: 0.33, z: 0.06, sy: 0.6, detail: 1 }));
    const c = W.addCircle({ x: 26.8, z: -22.3, r: 0.32, top: 0.35, opaque: false, nav: false, tag: 'basket' });
    T.breakable(b, [c], { tag: 'basket', tough: 3.6, h: 0.3, colors: ['#d9bb8c', '#f7f0de', '#a9c3c6'], owner: 'grandma', hurt: 7, lament: 'The clean washing', points: 30, label: 'Spin cycle!', ao: true });
  }
  for (const x of [26.4, 29.6]) {
    T.add(cyl(0.045, 0.045, 1.3, C.bamboo, { x, y: 0.65, z: -13.25, rx: 0.14 }));
    T.add(cyl(0.045, 0.045, 1.3, C.bamboo, { x, y: 0.65, z: -12.75, rx: -0.14 }));
    W.addCircle({ x, z: -13, r: 0.12, top: 1.2, opaque: false, tag: 'futonpole' });
  }
  T.add(cyl(0.045, 0.045, 3.5, C.bamboo, { x: 28, y: 1.3, z: -13, rz: Math.PI / 2 }));
  T.item('futon', 28, 1.0, -13, 'grandma', { state: 'hanging' });
  // koi pond
  const pond = W.addWater({ kind: 'circle', x: 45.5, z: -11.5, rx: 3.6, rz: 2.6, type: 'pond', name: 'koi pond' });
  P.waterMesh(T, pond, C.water, { rim: '#9aa07f' });
  for (let i = 0; i < 21; i++) {
    const a = (i / 21) * Math.PI * 2;
    P.rock(T, 45.5 + Math.cos(a) * 3.92, -11.5 + Math.sin(a) * 2.92, rng.range(0.3, 0.5), 0, i % 3 ? C.stone : C.stoneLight);
  }
  if (!snow) for (const [x, z, r] of [[43.6, -12.6, 0.3], [43.95, -12.2, 0.22], [47.3, -10.4, 0.28], [47.0, -10.9, 0.2]]) {
    T.add(cyl(r, r, 0.02, '#93b375', { x, y: 0.066, z, shadow: false, bevel: 0 }));
    if (r > 0.27) T.add(sphere(0.09, '#efc4cb', { x, y: 0.12, z, sy: 0.8 }));
  }
  T.fixture('koi', { x: 45.5, z: -11.5, rx: 3.0, rz: 2.0, n: 6 });
  // shishi-odoshi, tock
  T.fixture('shishi', { x: 49.8, z: -11.6 });
  P.stoneLantern(T, 41.0, -12.6, 0.85);
  P.stones(T, [[31.6, -7.0], [31.9, -8.3], [32.6, -9.5], [33.5, -10.6], [34.5, -11.6], [35.5, -12.6], [36.6, -13.6], [37.7, -14.5], [38.8, -15.4], [39.8, -16.2]], 0.44);
  T.item('tanuki', 37.6, 0, -12.6, 'grandma');
  {
    const b = group({ x: 51.5, z: -14.5 });
    b.add(box(1.2, 0.07, 0.75, C.wood, { y: 0.77 }));
    b.add(box(1.0, 0.05, 0.6, C.wood, { y: 0.3 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(box(0.08, 0.76, 0.08, C.woodDark, { x: sx * 0.5, y: 0.38, z: sz * 0.28 }));
    b.add(revolve([[0, 0], [0.1, 0], [0.14, 0.14], [0, 0.15]], '#8fa3a8', { x: -0.25, y: 0.33, seg: 12 }));
    b.add(revolve([[0, 0], [0.09, 0], [0.12, 0.12], [0, 0.13]], '#c08664', { x: 0.2, y: 0.33, seg: 12 }));
    const c = W.addBoxC(51.5, -14.5, 1.2, 0.75, 0.8, { walk: true, opaque: false, tag: 'stand' });
    T.breakable(b, [c], { tag: 'bonsaistand', tough: 4.4, h: 0.8, colors: [C.wood, C.woodDark, '#8fa3a8'], owner: 'grandma', hurt: 12, lament: 'The bonsai stand', points: 60, label: 'Bon-sigh!', ao: true });
  }
  T.item('bonsai', 51.4, 0.81, -14.5, 'grandma');
  T.item('teapot', 41.3, 0.51, -18.3, 'grandma');
  T.item('senbei', 42.4, 0.51, -18.4, 'grandma');
  T.item('senbei', 42.9, 0.51, -18.1, 'grandma');
  T.item('geta', 39.8, 0.18, -17.0, 'grandma');
  T.item('geta', 40.15, 0.18, -17.05, 'grandma');
  // her own little vegetable patch
  P.patch(T, 24.2, 29.4, -18.6, -15.4, C.soil, 0.013, 0.12);
  T.bare.push([24, 29.6, -18.8, -15.2]);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
    if (snow) continue;
    const x = 24.8 + i * 0.8;
    const z = -18 + r * 1.0;
    T.add(blob(0.15, r === 1 ? '#a3c083' : '#8db06a', { x, y: 0.12, z, sy: 0.8, detail: 1, seed: i + 1 }));
    if (r === 0) T.add(sphere(0.07, '#c9604d', { x: x + 0.1, y: 0.16, z: z + 0.1 }));
  }
  P.fence(T, 22.4, -30, 22.4, -17, { h: 1.25, owner: 'grandma' });
  P.fence(T, 22.4, -13.8, 22.4, -8, { h: 1.25, owner: 'grandma' });
  P.gardenWall(T, 22.4, -7.6, 30, -7.6);
  P.gardenWall(T, 33.4, -7.6, 58, -7.6);
  {
    const gt = group({ x: 31.7, z: -7.6 });
    for (const s of [-1, 1]) gt.add(box(0.2, 2.3, 0.2, C.woodDark, { x: s * 1.55, y: 1.15 }));
    gt.add(P.roofMesh(3.0, 0.95, 2.25, 0.42, 0.3, pal.roof, null, 'x', snow));
    T.addOccluder(gt);
    for (const s of [-1, 1]) W.addCircle({ x: 31.7 + s * 1.55, z: -7.6, r: 0.13, top: 2.3, climb: 'pole', tag: 'gatepost' });
  }
  P.tree(T, 55.6, -26, 'maple', 1.05);
  P.tree(T, 24.8, -28.0, 'pine', 0.95);
  P.tree(T, 56.2, -15.6, 'sakura', 0.95);
  P.tree(T, 35.4, -9.9, 'pine', 0.72);
  P.bush(T, 24.2, -20.6, 0.95);
  P.bush(T, 33.2, -12.9, 0.85);
  P.bush(T, 54.0, -10.2, 1.0);
  P.bush(T, 40.4, -9.4, 0.8, snow ? undefined : '#9fbf83');
  P.bush(T, 50.2, -8.7, 0.72, snow ? undefined : '#c7939d');
  P.pot(T, 53.0, -18.3, 'flower', 1.1);
  P.pot(T, 53.7, -18.6, 'ball', 1.0);
  P.pot(T, 33.2, -18.6, 'fern', 1.1);
  P.pot(T, 52.8, -17.3, 'fern', 0.85);
  P.bicycle(T, 34.6, -6.3, Math.PI / 2 + 0.1, '#c08a80');
  T.fixture('drain', { x: 24.2, z: -9.6, name: "Grandma's Garden", key: 'grandma' });
  poi.tourD = [41.0, -10.6];
  W.addZone('grandma', 40, -18, 15, "Grandma Hanako's House");
}

// ============================================================================ bus stop (S)
function busStop(T) {
  const { world: W, poi } = T;
  P.patch(T, 9.6, 20.6, 4.6, 7.2, C.paving, 0.024);
  P.paving(T, 9.6, 20.6, 4.65, 7.2, 1.05, 0.85, ['#d9cfb9', C.paving, '#cfc5af'], 0.03, 0.04);
  T.bare.push([9.4, 20.8, 4.6, 7.4]);
  P.bench(T, 14.5, 5.8, Math.PI, '#8fa9b4', 3, { back: true });
  {
    const sg = group({ x: 17.4, z: 4.9 });
    sg.add(cyl(0.2, 0.25, 0.14, C.stone, { y: 0.07 }));
    sg.add(cyl(0.04, 0.04, 2.2, '#e8e2d2', { y: 1.15 }));
    sg.add(cyl(0.34, 0.34, 0.06, '#c96a55', { y: 2.32, rx: Math.PI / 2 }));
    sg.add(cyl(0.27, 0.27, 0.07, '#f7f0de', { y: 2.32, rx: Math.PI / 2 }));
    sg.add(box(0.32, 0.17, 0.08, '#5f8f89', { y: 2.33 }));
    sg.add(box(0.5, 0.66, 0.05, '#f7f0de', { y: 1.5 }));
    for (let i = 0; i < 5; i++) sg.add(box(0.38, 0.025, 0.055, '#9aa5a5', { y: 1.72 - i * 0.1, r: 0 }));
    const c = W.addCircle({ x: 17.4, z: 4.9, r: 0.12, top: 2.4, climb: 'pole', tag: 'busstopsign', perch: { x: 17.4, y: 2.68, z: 4.9 } });
    T.breakable(sg, [c], { tag: 'busstopsign', tough: 4.6, h: 2.2, colors: ['#f7f0de', '#c96a55'], snd: 'smashMetal', points: 70, label: 'Service suspended!', ao: true });
    const sh = group({ x: 14.5, z: 6.35 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sh.add(box(0.1, 2.4, 0.1, '#7d9a93', { x: sx * 2.0, y: 1.2, z: sz * 0.62 }));
    sh.add(box(4.6, 0.09, 1.9, '#7d9a93', { y: 2.46, rx: 0.08 }));
    for (let i = 0; i < 9; i++) sh.add(box(0.42, 0.05, 1.92, i % 2 ? '#a9c3bd' : '#9ab7b0', { x: -2.0 + i * 0.5, y: 2.52, rx: 0.08 }));
    T.addOccluder(sh);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) W.addCircle({ x: 14.5 + sx * 2.0, z: 6.35 + sz * 0.62, r: 0.08, top: 2.4, climb: sz < 0 ? 'pole' : null, tag: 'shelterpost' });
  }
  T.fixture('vending', { x: 19.4, z: 6.3, ry: Math.PI, theme: 'blue' });
  T.fixture('trash', { x: 11.3, z: 5.9 });
  poi.salaryBench = [14.3, 4.95];
  poi.salaryStop = [15.8, 4.2];
  poi.salaryVend = [19.4, 5.1];
  poi.salaryPhone = [11.2, 4.3];
  poi.shopD = [9.6, 4.2];
  T.item('briefcase', 15.6, 0.47, 5.8, 'salary');
  T.item('newspaper', 13.5, 0.47, 5.8, 'salary');
  T.item('umbrella', 16.2, 0.0, 6.2, 'salary');
  P.pot(T, 10.2, 6.6, 'flower', 1.2);
  W.addZone('busstop', 15, 5, 6, 'Bus Stop');
}

// ============================================================================ park (S)
function park(T) {
  const { world: W, poi, pal, rng } = T;
  const snow = pal.snow;
  P.shape(T, [[4.5, 8], [18, 7.6], [32.5, 8], [34, 20], [33, 35.6], [18, 37], [5, 35.8], [3.6, 21]], snow ? '#e9eff1' : pal.meadow, 0.0075, { tension: 0.3 });
  P.trail(T, [[4.6, 14.4], [10, 14.8], [18, 14.4], [26, 13.4], [27.2, 11]], 1.6, C.path, 0.0115);
  P.trail(T, [[17.9, 7.3], [18.1, 14], [17.4, 21], [18.3, 29], [17.6, 36]], 1.5, C.path, 0.0125);
  P.trail(T, [[17.6, 24.6], [12, 25.6], [8, 24.4], [7, 18], [8.2, 14.9]], 1.0, C.path, 0.0118);
  P.house(T, {
    x: 28.5, z: 11, w: 4, d: 4, h: 2.7, roofH: 0.7, axis: 'z', wall: '#dfe6e2', tag: 'toilet', skirtC: '#8fa9a6', skirt: 0.9, over: 0.45,
    windows: [{ x: 0, y: 2.0, z: 2.03, w: 1.2, h: 0.4, lattice: false }],
    extra: (gg) => {
      gg.add(box(0.06, 1.95, 1.1, '#6d8f94', { x: -2.03, y: 1.25 }));
      gg.add(P.signMesh('お手洗い', { w: 1.5, x: -2.12, y: 2.5, ry: -Math.PI / 2, bg: '#f7f0de', fg: '#4f7391', frame: '#8fa9a6' }));
      gg.add(P.signMesh('WC', { w: 1.1, x: 0, y: 1.35, z: 2.09, bg: '#f7f0de', fg: '#4f7391', frame: '#8fa9a6' }));
    },
  });
  T.fixture('toilet', { x: 26.1, z: 11 });
  // octopus slide, as is traditional
  {
    const s = group({ x: 11, z: 20.6 });
    const red = '#d27664';
    s.add(blob(1.15, red, { y: 2.25, sy: 0.95, amp: 0.05, detail: 2 }));
    s.add(cyl(0.72, 0.95, 1.7, red, { y: 0.85, bevel: 0.1 }));
    for (const e of [-1, 1]) {
      s.add(sphere(0.25, '#ffffff', { x: e * 0.42, y: 2.5, z: 0.88, sz: 0.6 }));
      s.add(sphere(0.12, '#45403f', { x: e * 0.42, y: 2.48, z: 1.02, sz: 0.5 }));
    }
    s.add(torus(0.17, 0.07, P.shade(red, 0.86), { y: 2.05, z: 1.08 }));
    const leg = (pts, w) => {
      const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, 16, w, 9), box(1, 1, 1, red).material);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      s.add(sphere(w, red, { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1], z: pts[pts.length - 1][2] }));
    };
    leg([[0.7, 1.2, 0.5], [1.7, 0.95, 0.9], [2.1, 0.3, 1.5], [2.7, 0.25, 1.9]], 0.27);
    leg([[-0.7, 1.2, 0.5], [-1.7, 0.95, 0.8], [-2.2, 0.3, 1.3], [-2.8, 0.3, 1.1]], 0.27);
    leg([[0.7, 1.1, -0.4], [1.6, 0.8, -0.8], [2.2, 0.25, -1.1]], 0.27);
    leg([[-0.7, 1.1, -0.4], [-1.6, 0.8, -0.9], [-2.1, 0.25, -1.4]], 0.27);
    // the slide itself is the front tentacle
    const sl = group({ y: 0.98, z: 2.35, rx: 0.5 });
    sl.add(box(0.95, 0.09, 3.3, '#efc9a0', { r: 0.03 }));
    for (const k of [-1, 1]) sl.add(cyl(0.12, 0.12, 3.3, red, { x: k * 0.52, y: 0.08, rx: Math.PI / 2 }));
    s.add(sl);
    s.add(box(0.95, 0.1, 0.7, '#efc9a0', { y: 0.16, z: 4.0 }));
    for (let i = 0; i < 5; i++) s.add(box(0.85, 0.07, 0.09, '#6d93a8', { y: 0.3 + i * 0.32, z: -1.0 + i * 0.03 }));
    T.add(s);
    W.addCircle({ x: 11, z: 20.6, r: 0.98, top: 2.9, walk: true, climb: 'ladder', opaque: false, tag: 'slide' });
    W.addBoxC(11, 23.1, 1.25, 2.9, 0.9, { opaque: false, tag: 'slidebed', walk: true });
  }
  // sandbox
  P.patch(T, 20.4, 23.6, 20.4, 23.6, '#e6d8ae', 0.02);
  T.bare.push([20.2, 23.8, 20.2, 23.8]);
  for (const [x, z, w, d] of [[22, 20.35, 3.5, 0.22], [22, 23.65, 3.5, 0.22], [20.35, 22, 0.22, 3.5], [23.65, 22, 0.22, 3.5]]) T.add(box(w, 0.24, d, C.woodLight, { x, y: 0.1, z }));
  T.add(blob(0.5, '#eadfb9', { x: 21.4, y: 0.02, z: 21.6, sy: 0.6, detail: 2 }));
  T.add(cyl(0.1, 0.13, 0.2, '#c9604d', { x: 22.6, y: 0.12, z: 22.7 }));
  T.add(cyl(0.02, 0.02, 0.3, '#e2bf5c', { x: 22.2, y: 0.1, z: 22.9, rz: 1.2 }));
  // swings
  {
    const s = group({ x: 26.8, z: 28.2 });
    for (const x of [-1.9, 1.9]) for (const k of [-1, 1]) s.add(cyl(0.05, 0.05, 2.5, '#7d9a93', { x, y: 1.2, z: k * 0.5, rx: -k * 0.4 }));
    s.add(cyl(0.05, 0.05, 4.0, '#7d9a93', { y: 2.34, rz: Math.PI / 2 }));
    T.add(s);
    for (const x of [25.9, 27.7]) {
      const sw = group({ x, y: 2.32, z: 28.2 });
      const inr = group();
      for (const k of [-1, 1]) inr.add(cyl(0.012, 0.012, 1.85, '#a9aeb0', { x: k * 0.24, y: -0.92 }));
      inr.add(box(0.56, 0.05, 0.24, '#c96a55', { y: -1.85 }));
      const f = fuse(inr);
      sw.add(f);
      T.addDyn(sw);
      T.sway.push({ m: f, ph: x, amp: 0.13, base: 0 });
    }
    for (const x of [24.9, 28.7]) W.addCircle({ x, z: 28.2, r: 0.35, top: 2.2, climb: 'pole', opaque: false, tag: 'swing' });
  }
  // spring rider: a panda, obviously
  {
    const s = group({ x: 21.8, z: 26.6, ry: 0.6 });
    s.add(cyl(0.12, 0.12, 0.35, '#8a9092', { y: 0.17 }));
    for (let i = 0; i < 3; i++) s.add(torus(0.13, 0.022, '#a9aeb0', { y: 0.08 + i * 0.1, rx: Math.PI / 2 }));
    s.add(sphere(0.32, '#f7f3ea', { y: 0.62, sz: 1.35 }));
    s.add(sphere(0.24, '#f7f3ea', { y: 0.95, z: 0.38 }));
    for (const k of [-1, 1]) {
      s.add(sphere(0.085, '#45403f', { x: k * 0.17, y: 1.13, z: 0.34 }));
      s.add(sphere(0.065, '#45403f', { x: k * 0.1, y: 0.97, z: 0.57, sz: 0.5 }));
      s.add(cyl(0.025, 0.025, 0.2, '#c96a55', { x: k * 0.3, y: 0.95, z: 0.3, rz: Math.PI / 2 }));
    }
    const c = W.addCircle({ x: 21.8, z: 26.6, r: 0.32, top: 0.9, walk: true, opaque: false, tag: 'rider' });
    T.breakable(s, [c], { tag: 'rider', tough: 4.6, h: 0.9, colors: ['#f7f3ea', '#45403f'], snd: 'boing', points: 60, label: 'Panda down!', ao: true });
  }
  {
    const fg = group({ x: 7.5, z: 11 });
    fg.add(revolve([[0, 0], [0.3, 0], [0.22, 0.12], [0.18, 0.7], [0.4, 0.86], [0.4, 0.98], [0.33, 0.98], [0.3, 0.92], [0, 0.92]], C.stoneLight, { seg: 18 }));
    fg.add(cyl(0.3, 0.3, 0.03, C.water, { y: 0.95 }));
    fg.add(cyl(0.025, 0.025, 0.16, '#a9aeb0', { y: 1.03 }));
    T.add(fg);
    W.addCircle({ x: 7.5, z: 11, r: 0.35, top: 1.0, tag: 'fountain' });
    W.addWater({ kind: 'circle', x: 7.5, z: 11, r: 0.45, type: 'fountain', name: 'fountain', tiny: true, walkable: true });
    poi.fountain = [7.5, 12.0];
  }
  T.item('ball', 19.6, 0, 18.2, null);
  P.bench(T, 13.4, 13.0, 0, C.woodLight, 2.4, { back: true });
  P.bench(T, 22.4, 12.4, 0, C.woodLight, 2.4, { back: true });
  P.lampPost(T, 15.8, 16.2);
  P.lampPost(T, 20, 30);
  for (const [x, z] of [[6, 28], [31, 23.6], [14.4, 31.5], [23, 33.4]]) P.tree(T, x, z, 'sakura', 1.0);
  P.bush(T, 5.6, 17.4, 1.0);
  P.bush(T, 31.4, 17.6, 1.0);
  P.bush(T, 10.4, 34, 1.0);
  P.bush(T, 14.2, 27.2, 0.9);
  T.fixture('trash', { x: 15.9, z: 13.0 });
  T.fixture('birds', { x: 12.4, z: 16.6, n: 6 });
  T.fixture('drain', { x: 9.0, z: 9.0, name: 'Park', key: 'park' });
  void rng;
  W.addZone('park', 18, 21, 14, 'Momiji Park');

  // jizo by the road
  {
    const jg = group({ x: -8, z: 6.3 });
    jg.add(box(4.2, 0.14, 1.7, C.stoneLight, { y: 0.05, z: -0.1 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) jg.add(box(0.1, 1.75, 0.1, C.wood, { x: sx * 1.7, y: 0.9, z: -0.1 + sz * 0.55 }));
    jg.add(P.roofMesh(3.5, 1.1, 1.75, 0.45, 0.3, pal.roof, C.woodLight, 'x', snow).translateZ(-0.1));
    for (const s of [-1, 1]) {
      jg.add(revolve([[0, 0], [0.07, 0], [0.09, 0.1], [0.05, 0.2], [0, 0.2]], '#8fa3a8', { x: s * 1.45, y: 0.12, z: 0.35, seg: 10 }));
      for (let i = 0; i < 3; i++) jg.add(sphere(0.05, ['#efc4cb', '#f4e6a8', '#ffffff'][i], { x: s * 1.45 + (i - 1) * 0.06, y: 0.42 + (i % 2) * 0.05, z: 0.35 }));
    }
    T.addOccluder(jg);
    for (const sx of [-1, 1]) W.addCircle({ x: -8 + sx * 1.7, z: 6.2, r: 0.1, top: 1.7, climb: 'pole', tag: 'jizopost' });
    for (let i = 0; i < 3; i++) {
      P.jizo(T, -9 + i, 6.2, 0);
      T.fixture('hatstand', { x: -9 + i, z: 6.2, y: 1.06, i });
    }
    poi.jizo = [-8, 5.2];
    T.bare.push([-10.4, -5.6, 4.6, 7.4]);
  }
}

// ============================================================================ rice paddies (SW)
function paddies(T) {
  const { world: W, pal, rng } = T;
  const snow = pal.snow;
  P.shape(T, [[-45.6, 7], [-28, 6.6], [-10.6, 7], [-10.2, 18], [-10.6, 30], [-28, 30.6], [-45.6, 30], [-46, 18]], snow ? '#dfe5e8' : '#b9ae83', 0.0075, { tension: 0.15 });
  T.bare.push([-46, -10, 6.8, 30.4]);
  const list = [[-44, -31, 8.5, 17], [-29, -12, 8.5, 17], [-44, -31, 19, 28.5], [-29, -12, 19, 28.5]];
  const spots = [];
  for (const [x0, x1, z0, z1] of list) {
    const w = W.addWater({ kind: 'box', minX: x0, maxX: x1, minZ: z0, maxZ: z1, type: 'paddy', name: 'rice paddy' });
    P.waterMesh(T, w, snow ? '#c9dadf' : '#a5c4bd', { rim: C.mud, glints: 9 });
    for (let x = x0 + 0.7; x < x1 - 0.4; x += 0.95) for (let z = z0 + 0.7; z < z1 - 0.4; z += 0.78) spots.push([x + rng.range(-0.06, 0.06), z + rng.range(-0.05, 0.05), rng.range(0.85, 1.15), rng.range(0, 6)]);
  }
  if (!snow) {
    const ripe = pal.id === 'autumn';
    const blade = ripe ? '#d8b965' : pal.id === 'spring' ? '#a2c67a' : '#86b062';
    const tg = group();
    // hundreds of these, so each one is a handful of triangles
    const stalk = new THREE.ConeGeometry(0.035, 0.52, 4, 1, true);
    const ear = new THREE.OctahedronGeometry(0.052, 1);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.28;
      const s = new THREE.Mesh(stalk, mat(k % 2 ? blade : P.shade(blade, 1.1)));
      s.position.set(Math.cos(a) * 0.05, 0.24, Math.sin(a) * 0.05);
      s.rotation.set(Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36);
      tg.add(s);
      if (!ripe) continue;
      const e = new THREE.Mesh(ear, mat('#e6cd86'));
      e.position.set(Math.cos(a) * 0.17, 0.44, Math.sin(a) * 0.17);
      e.scale.y = 1.6;
      e.rotation.z = -Math.cos(a) * 1.2;
      tg.add(e);
    }
    const src = fuse(tg).userData.mesh.geometry;
    const inst = new THREE.InstancedMesh(src, vcMat(), spots.length);
    const d = new THREE.Object3D();
    spots.forEach(([x, z, s, r], i) => {
      d.position.set(x, 0.02, z);
      d.rotation.y = r;
      d.scale.setScalar(s);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.receiveShadow = true;
    inst.castShadow = true;
    inst.computeBoundingSphere();
    T.addDyn(inst);
  }
  // plank over the ditch, sluice gates, an egret who owns the place
  for (const [x, z, ry] of [[-30, 12, 0], [-30, 24, 0]]) for (let i = 0; i < 5; i++) T.add(box(1.7, 0.07, 0.3, i % 2 ? C.woodLight : C.wood, { x, y: 0.05, z: z - 0.7 + i * 0.34, ry, shadow: false }));
  for (const [x, z] of [[-30, 17.9], [-37, 18.0], [-20, 18.0]]) {
    const s = group({ x, z });
    for (const k of [-1, 1]) s.add(box(0.12, 0.75, 0.12, C.woodDark, { x: k * 0.36, y: 0.37 }));
    s.add(box(0.62, 0.45, 0.07, C.wood, { y: 0.3 }));
    s.add(torus(0.13, 0.02, '#c96a55', { y: 0.72 }));
    T.add(s);
    W.addBoxC(x, z, 0.85, 0.15, 0.7, { opaque: false, nav: false, tag: 'sluice' });
  }
  T.fixture('egret', { x: -22, z: 13 });
  P.tree(T, -7.6, 20.5, 'green', 1.0);
  P.tree(T, -7.6, 31, 'maple', 1.0);
  P.bush(T, -13.4, 6.4, 0.8);
  P.bush(T, -30, 31.6, 1.0);
  P.clutter(T, -46.4, 18, 'sacks');
  W.addZone('paddies', -28, 18, 16, 'Rice Paddies');
}

// ============================================================================ bamboo grove & hideout
function hideout(T) {
  const { world: W, poi, pal, rng } = T;
  const snow = pal.snow;
  P.shape(T, [[-60, 28], [-52, 26.8], [-43.4, 28], [-42.6, 36], [-44, 44], [-60, 45]], snow ? '#e0e6e9' : '#aab582', 0.0078, { tension: 0.3 });
  P.trail(T, [[-48, 4.6], [-48.4, 12], [-47.6, 20], [-48.2, 28], [-50, 32]], 1.4, C.path, 0.0115);
  poi.hideout = [-50.5, 34.5];
  T.fixture('stash', { x: -50.5, z: 34.5, r: 2.4 });
  T.fixture('drain', { x: -46.2, z: 30.2, name: 'Hideout', key: 'hideout' });
  for (let i = 0; i < 100; i++) {
    const x = rng.range(-59.5, -42);
    const z = rng.range(26, 43.5);
    if (x > -55.2 && z > 29.2) continue; // clearing, open to the camera
    if (x > -50 && x < -46 && z < 34) continue;
    const h = rng.range(5, 7.6);
    const c = rng.chance(0.5) ? C.bamboo : C.bambooDark;
    const bg = group({ x, z, rz: rng.range(-0.05, 0.05), rx: rng.range(-0.05, 0.05) });
    bg.add(cyl(0.07, 0.085, h, c, { y: h / 2 }));
    for (let k = 1; k < 6; k++) bg.add(torus(0.085, 0.012, P.shade(c, 1.14), { y: (h / 6) * k, rx: Math.PI / 2 }));
    for (let k = 0; k < 3; k++) bg.add(blob(rng.range(0.4, 0.62), snow ? '#e6ecee' : k % 2 ? '#a3bf7c' : '#94b26e', { x: rng.range(-0.4, 0.4), y: h - k * 0.55, z: rng.range(-0.4, 0.4), sy: 0.55, detail: 1, seed: k + 1 }));
    T.add(bg);
    W.addCircle({ x, z, r: 0.12, top: h, opaque: false, nav: true, tag: 'bamboo' });
  }
  P.tree(T, -55.2, 39.2, 'green', 1.3, { tag: 'bigtree' });
  P.bush(T, -44, 37, 1.0);
  P.bush(T, -56, 30.6, 0.95);
  P.stones(T, [[-49.4, 30.6], [-49.9, 31.5]], 0.32);
  W.addZone('hideout', -50.5, 34.5, 7, 'Your Secret Hideout');
}

// ============================================================================ SE: honour-system veg stand
function southEast(T) {
  const { world: W, pal, rng } = T;
  const snow = pal.snow;
  P.shape(T, [[36, 7.8], [50, 7.5], [58, 8.4], [59, 24], [57, 39.6], [45, 41], [36, 39], [34.8, 22]], snow ? '#e7edf0' : pal.grassLight, 0.0076, { tension: 0.3 });
  {
    const sg = group({ x: 40, z: 8.5 });
    sg.add(box(2.6, 0.08, 1.0, C.woodPale, { y: 0.88 }));
    for (let i = 0; i < 4; i++) sg.add(box(2.4, 0.16, 0.05, i % 2 ? C.woodLight : P.shade(C.woodLight, 0.95), { y: 0.14 + i * 0.2, z: 0.42 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) sg.add(box(0.1, sz > 0 ? 2.25 : 2.0, 0.1, C.wood, { x: sx * 1.2, y: sz > 0 ? 1.12 : 1.0, z: sz * 0.45 }));
    sg.add(box(3.0, 0.08, 1.7, pal.roof, { y: 2.2, rx: 0.16, z: 0.05 }));
    for (let i = 0; i <= 9; i++) sg.add(box(0.12, 0.07, 1.72, P.shade(pal.roof, 1.1), { x: -1.42 + i * 0.316, y: 2.26, rx: 0.16, z: 0.05 }));
    sg.add(P.signMesh('無人販売 100円', { w: 1.8, y: 1.98, z: 0.55, bg: '#f7f0de', fg: '#6b8a52' }));
    const col = W.addBoxC(40, 8.5, 2.4, 0.95, 0.92, { walk: true, opaque: false, tag: 'vegstand' });
    T.breakable(sg, [col], { tag: 'vegstand', tough: 4.8, h: 2, colors: [C.woodLight, C.woodPale, pal.roof], points: 120, label: 'Honesty box!', ao: true, big: true });
    T.item('cucumber', 39.2, 0.93, 8.4, null);
    T.item('cucumber', 39.7, 0.93, 8.5, null);
    T.item('persimmon', 40.3, 0.93, 8.4, null);
    T.item('daikon', 39.4, 0.93, 8.7, null);
    T.fixture('coinbox', { x: 41, z: 8.5, y: 0.92 });
    P.crate(T, 42.1, 8.6, { fill: { c: ['#cf7a45', '#dc8a52'], r: 0.1 } });
    P.crate(T, 37.9, 8.6, { fill: { c: ['#8db06a', '#a3c083'], r: 0.12 } });
  }
  P.trail(T, [[40, 4.6], [40.2, 7.2]], 2.4, C.path, 0.011);
  P.trail(T, [[38, 9.8], [38.6, 14], [42, 19], [43.6, 25], [42.4, 32], [44, 39]], 1.2, C.path, 0.011);
  for (const [x, z, k] of [[46, 13.4, 'persimmon'], [52, 21.4, 'persimmon'], [40.2, 27, 'maple'], [55, 33.4, 'green'], [37.4, 35.6, 'sakura'], [49.4, 37.6, 'green'], [56.4, 10.6, 'maple']]) P.tree(T, x, z, k, 0.92 + rng.range(0, 0.2));
  P.bush(T, 45.8, 19, 1.0);
  P.bush(T, 36.4, 24, 1.0);
  P.bush(T, 53.4, 27.6, 0.9);
  const sp = W.addWater({ kind: 'circle', x: 48, z: 29.4, rx: 3.2, rz: 2.4, type: 'pond', name: 'pond' });
  P.waterMesh(T, sp, C.water, { rim: '#9aa07f' });
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    P.rock(T, 48 + Math.cos(a) * 3.5, 29.4 + Math.sin(a) * 2.7, rng.range(0.3, 0.48));
  }
  T.fixture('frogs', { x: 48, z: 29.4, rx: 2.4, rz: 1.7 });
  W.addZone('stand', 42, 14, 9, 'Veggie Stand');
  for (const [x, z, k] of [[-3.8, 9.4, 'sakura'], [2.2, 10.4, 'green'], [-56, 8, 'maple'], [-56, 18, 'sakura'], [33.6, 5.9, 'green'], [57, 6, 'maple'], [-36, 5.9, 'sakura']]) P.tree(T, x, z, k, 0.9);
}

function border(T) {
  const { pal, rng } = T;
  const list = [];
  for (let x = -66; x <= 66; x += 4.6) {
    list.push([x + rng.range(-1, 1), -64.4 + rng.range(-0.8, 0.8)]);
    list.push([x + 2 + rng.range(-1, 1), -69 + rng.range(-1, 1)]);
    if (Math.abs(x) > 6) list.push([x + rng.range(-1, 1), 47.4 + rng.range(-1, 1)]);
  }
  for (let z = -60; z <= 44; z += 4.6) {
    if (Math.abs(z) < 6.5) continue;
    list.push([-63.6 + rng.range(-1, 1), z]);
    list.push([63.6 + rng.range(-1, 1), z]);
  }
  for (const [x, z] of list) P.farTree(T, x, z, rng.pick(['green', 'green', 'green', 'maple', 'cedar', 'cedar']), rng.range(1.0, 1.4));
  // folded paper hills
  for (const [x, z, r, c, h] of [[-44, -104, 34, pal.green[1], 0.62], [18, -112, 44, pal.green[0], 0.6], [74, -92, 32, pal.green[2], 0.62], [-92, -66, 30, pal.green[2], 0.55], [100, -30, 32, pal.green[1], 0.5], [-100, 24, 30, pal.green[1], 0.5]]) {
    const m = blob(r, pal.snow ? '#e7edf0' : P.mix(c, pal.fog, 0.35), { x, y: -r * 0.12, z, sy: h, amp: 0.1, seed: Math.abs(x) & 7, detail: 3 });
    m.castShadow = false;
    m.userData.noAO = true;
    T.add(m);
  }
}

// A gap under a fence that only the raccoon can squeeze through.
function squeezeGap(T, x, z, axis) {
  const g = group({ x, z });
  const L = 1.2;
  for (let i = 0; i < 7; i++) g.add(cyl(0.075, 0.075, 1.55 + (i % 3) * 0.04, i % 2 ? C.bamboo : C.bambooDark, { x: axis === 'z' ? 0 : -L / 2 + 0.09 + i * 0.17, y: 1.42, z: axis === 'z' ? -L / 2 + 0.09 + i * 0.17 : 0 }));
  g.add(box(axis === 'z' ? 0.2 : 0.95, 0.5, axis === 'z' ? 0.95 : 0.2, '#5c5148', { y: 0.25, r: 0.1 }));
  T.add(g);
  const c = T.world.addBoxC(x, z, axis === 'z' ? 0.26 : L, axis === 'z' ? L : 0.26, 2.2, { walk: true, climb: 'wall', opaque: true, tag: 'squeeze' });
  c.squeeze = true;
  return c;
}
