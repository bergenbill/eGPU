import * as THREE from 'three';
import { box, cyl, sphere, cone, prism, group, blob, torus, revolve, slab, fuse, groundShape } from '../render/geom.js';
import { mat, vcMat } from '../render/materials.js';
import { COMMON as C } from './palette.js';
import * as TX from '../render/textures.js';

// The building kit. Each builder takes the TownBuilder `T` and registers colliders (and, for anything a
// bus might reasonably go through, a breakable).

const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
export { shade, mix };

// ============================================================================ green things
export function tree(T, x, z, kind = 'green', s = 1, opts = {}) {
  const pal = T.pal;
  const rng = T.rng;
  const ry = rng.range(0, Math.PI * 2);
  const g = group({ x, z, ry });
  const canopy = group({ x, z, ry });
  const trunkH = (kind === 'cedar' ? 3.2 : kind === 'pine' ? 2.3 : 2.35) * s;
  const bark = kind === 'sakura' ? C.trunkDark : C.trunk;
  // flared, slightly leaning trunk
  const lean = rng.range(-0.05, 0.05);
  g.add(revolve([[0, 0], [0.44 * s, 0], [0.31 * s, 0.16 * s], [0.235 * s, 0.5 * s], [0.2 * s, trunkH * 0.65], [0.17 * s, trunkH + 0.5 * s], [0, trunkH + 0.5 * s]], bark, { seg: 12, crease: 0.5, rz: lean }));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.28 + rng.range(0, 1);
    g.add(sphere(0.17 * s, bark, { x: Math.cos(a) * 0.33 * s, y: 0.02, z: Math.sin(a) * 0.33 * s, sy: 0.55, sx: 1.4 }));
  }
  let top = trunkH + 2.2 * s;
  let cy = trunkH + 1.0 * s;
  let cr = 1.95 * s;
  const cols = kind === 'sakura' ? pal.sakura : kind === 'maple' ? pal.maple : kind === 'ginkgo' ? pal.ginkgo : kind === 'persimmon' ? (pal.snow ? pal.green : ['#a9b06c', '#9aa45f', '#bab87a']) : pal.green;
  if (kind === 'pine') {
    // niwaki: cloud-pruned pads on a wandering trunk
    g.add(cyl(0.1 * s, 0.15 * s, 1.5 * s, bark, { y: trunkH + 0.55 * s, rz: 0.45, x: 0.3 * s }));
    g.add(cyl(0.08 * s, 0.12 * s, 1.2 * s, bark, { y: trunkH + 0.5 * s, rz: -0.7, x: -0.35 * s }));
    const pads = [[0.05, 0.15, 0, 1.25], [1.0, 0.95, 0.25, 0.95], [-0.95, 1.05, -0.2, 0.9], [0.25, 1.75, 0.05, 0.85]];
    pads.forEach(([px, py, pz, r], i) => {
      canopy.add(blob(r * s, pal.pine, { x: px * s, y: trunkH + py * s, z: pz * s, sy: 0.38, amp: 0.1, seed: i + 1, detail: 2 }));
      canopy.add(blob(r * s * 0.8, pal.snow ? '#f2f5f7' : shade(pal.pine, 1.13), { x: px * s, y: trunkH + py * s + 0.16 * s, z: pz * s, sy: 0.32, amp: 0.1, seed: i + 2, detail: 2 }));
    });
    top = trunkH + 2.0 * s;
  } else if (kind === 'cedar') {
    const cc = pal.snow ? '#7c9682' : '#6f8f67';
    for (let i = 0; i < 4; i++) {
      canopy.add(revolve([[0, -0.1], [(1.75 - i * 0.36) * s, 0], [(1.62 - i * 0.34) * s, 0.24 * s], [(0.85 - i * 0.18) * s, 1.05 * s], [0.1 * s, 1.75 * s], [0, 1.8 * s]], i % 2 ? cc : shade(cc, 1.07), { y: trunkH - 0.5 * s + i * 1.08 * s, seg: 14, crease: 0.4 }));
      if (pal.snow) canopy.add(cone((1.2 - i * 0.25) * s, 0.9 * s, '#f2f5f7', { y: trunkH + 0.75 * s + i * 1.08 * s }));
    }
    g.add(torus(0.36 * s, 0.075, '#e6dbb4', { y: 1.45 * s, rx: Math.PI / 2 })); // shimenawa
    for (let i = 0; i < 4; i++) g.add(slab([[0, 0], [0.09, 0], [0.04, -0.13], [0.13, -0.13], [0.05, -0.32], [0.06, -0.17], [-0.03, -0.17]], 0.015, '#ffffff', { x: Math.sin(i * 1.57) * 0.42 * s, z: Math.cos(i * 1.57) * 0.42 * s, y: 1.4 * s, ry: i * 1.57, bevel: 0 }));
    top = trunkH + 4.5 * s;
    cy = trunkH + 1.6 * s;
    cr = 2.2 * s;
  } else {
    // a few big scoops of foliage, lit scoops on top
    const base = cols[1];
    const light = cols[2] || cols[0];
    canopy.add(blob(1.42 * s, cols[0], { y: trunkH + 0.95 * s, amp: 0.13, seed: 1 + (T.trees.length % 6), sy: 0.92 }));
    const n = 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const r = rng.range(0.85, 1.02) * s;
      canopy.add(blob(rng.range(0.82, 1.05) * s, i % 2 ? base : cols[0], { x: Math.cos(a) * r, y: trunkH + rng.range(0.25, 0.75) * s, z: Math.sin(a) * r, amp: 0.14, seed: i + 2, sy: 0.88, detail: 2 }));
    }
    canopy.add(blob(0.95 * s, light, { x: 0.15 * s, y: trunkH + 1.75 * s, z: 0.1 * s, amp: 0.13, seed: 7, sy: 0.8, detail: 2 }));
    if (kind === 'persimmon' && !pal.snow) {
      for (let i = 0; i < 13; i++) {
        const a = rng.range(0, Math.PI * 2);
        const e = rng.range(-0.2, 0.7);
        canopy.add(sphere(0.12, '#e8925a', { x: Math.cos(a) * 1.72 * s * Math.cos(e), y: trunkH + 0.7 * s + Math.sin(e) * 1.5 * s, z: Math.sin(a) * 1.72 * s * Math.cos(e), sy: 0.88 }));
      }
    }
  }
  T.add(g);
  const cm = T.addCanopy(canopy);
  const climbable = opts.climb !== false;
  const c = T.world.addCircle({ x, z, r: 0.3 * s, top, climb: climbable ? 'tree' : null, opaque: false, tag: opts.tag || 'tree:' + kind, perch: climbable ? { x, y: trunkH + 0.4 * s, z } : null });
  c.treeKind = kind;
  const t = { x, z, s, kind, c, trunkH, canopy: cm, cy, cr, shake: 0, colors: cols };
  T.trees.push(t);
  return t;
}

// Far-off woodland: cheap, static, never climbed.
export function farTree(T, x, z, kind, s) {
  const pal = T.pal;
  const rng = T.rng;
  const g = group({ x, z, ry: rng.range(0, 6) });
  g.add(cyl(0.22 * s, 0.32 * s, 2.4 * s, C.trunk, { y: 1.2 * s, seg: 8 }));
  if (kind === 'cedar') {
    const cc = pal.snow ? '#a9bcb1' : '#7c9a70';
    for (let i = 0; i < 3; i++) g.add(cone((1.9 - i * 0.45) * s, 2.3 * s, i % 2 ? cc : shade(cc, 1.06), { y: 2.6 * s + i * 1.25 * s }));
  } else {
    const cols = kind === 'maple' ? pal.maple : pal.green;
    g.add(blob(2.05 * s, cols[0], { y: 3.5 * s, amp: 0.13, seed: 1 + rng.int(0, 5), detail: 2 }));
    g.add(blob(1.45 * s, cols[1], { x: 1.25 * s, y: 2.9 * s, amp: 0.13, seed: 3, detail: 2 }));
    g.add(blob(1.2 * s, cols[2], { x: -0.6 * s, y: 4.5 * s, z: 0.4 * s, amp: 0.13, seed: 5, detail: 2 }));
  }
  T.add(g);
}

export function bush(T, x, z, s = 1, color) {
  const pal = T.pal;
  const cols = color ? [color, shade(color, 0.93), shade(color, 1.07)] : pal.green;
  const g = group();
  g.add(blob(0.86 * s, cols[0], { y: 0.5 * s, sy: 0.82, seed: 1 + Math.abs(Math.round(x * 3)) % 6, amp: 0.13 }));
  g.add(blob(0.62 * s, cols[1], { x: 0.62 * s, y: 0.36 * s, z: 0.18 * s, sy: 0.85, seed: 2, amp: 0.13, detail: 2 }));
  g.add(blob(0.58 * s, cols[1], { x: -0.58 * s, y: 0.34 * s, z: -0.2 * s, sy: 0.85, seed: 3, amp: 0.13, detail: 2 }));
  g.add(blob(0.5 * s, cols[2], { x: -0.08 * s, y: 0.92 * s, z: 0.12 * s, sy: 0.75, seed: 4, amp: 0.13, detail: 2 }));
  g.position.set(x, 0, z);
  const f = fuse(g, { ao: true });
  T.addDyn(f);
  const h = T.world.addHide(x, z, 1.12 * s, 'bush');
  h.mesh = f;
  return h;
}

export function hedge(T, x0, z0, x1, z1, h = 1.0) {
  const pal = T.pal;
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = alongX ? x1 - x0 : z1 - z0;
  const n = Math.max(1, Math.round(len / 2.6));
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const cx = alongX ? x0 + len * (a + b) * 0.5 : (x0 + x1) / 2;
    const cz = alongX ? (z0 + z1) / 2 : z0 + len * (a + b) * 0.5;
    const L = len / n;
    const g = group({ x: cx, z: cz });
    const w = alongX ? L + 0.06 : 0.86;
    const d = alongX ? 0.86 : L + 0.06;
    const hh = h + T.rng.range(-0.05, 0.05);
    g.add(box(w, hh, d, pal.hedge, { y: hh / 2, r: 0.16 }));
    g.add(box(w - 0.12, 0.2, d - 0.12, pal.snow ? '#f3f6f7' : shade(pal.hedge, 1.09), { y: hh + 0.0, r: 0.09 }));
    for (let k = 0; k < 3; k++) g.add(blob(T.rng.range(0.2, 0.3), pal.hedge, { x: T.rng.range(-w / 2 + 0.2, w / 2 - 0.2), y: T.rng.range(0.3, hh - 0.1), z: (alongX ? 0.38 : T.rng.range(-d / 2 + 0.2, d / 2 - 0.2)), seed: k + 1, detail: 1, sz: 0.7 }));
    const col = T.world.addBoxC(cx, cz, alongX ? L : 0.8, alongX ? 0.8 : L, h, { opaque: false, tag: 'hedge' });
    T.breakable(g, [col], { tag: 'hedge', tough: 6.5, h, colors: pal.green, snd: 'smashLeaf', leafy: true, points: 25, label: 'Topiary!', ao: true });
  }
}

export function tufts(T, x0, x1, z0, z1, n, avoid) {
  const pal = T.pal;
  for (let i = 0; i < n; i++) {
    const x = T.rng.range(x0, x1);
    const z = T.rng.range(z0, z1);
    if (T.world.waterAt(x, z) || (avoid && avoid(x, z)) || T.occupied(x, z, 0.5)) continue;
    const g = group({ x, z, ry: T.rng.range(0, 6) });
    const c = T.rng.chance(0.5) ? pal.tuft : shade(pal.tuft, 1.08);
    const k = T.rng.range(0.7, 1.15);
    for (let j = 0; j < 3; j++) g.add(cone(0.05 * k, 0.3 * k, c, { x: (j - 1) * 0.06, y: 0.13 * k, rz: (1 - j) * 0.35, rx: j === 1 ? -0.1 : 0.1, seg: 5, shadow: false }));
    T.add(g);
  }
}
export function flowers(T, cx, cz, r, n, color) {
  const pal = T.pal;
  for (let i = 0; i < n; i++) {
    const a = T.rng.range(0, 6.28);
    const q = Math.sqrt(T.rng.range(0, 1)) * r;
    const x = cx + Math.cos(a) * q;
    const z = cz + Math.sin(a) * q;
    if (T.occupied(x, z, 0.25)) continue;
    const c = color || T.rng.pick(pal.flowers);
    const h = T.rng.range(0.16, 0.3);
    const g = group({ x, z });
    g.add(cyl(0.012, 0.012, h, pal.tuft, { y: h / 2, seg: 5, shadow: false }));
    g.add(sphere(0.055, c, { y: h, sy: 0.55, shadow: false }));
    g.add(sphere(0.022, '#eebd45', { y: h + 0.03, shadow: false }));
    T.add(g);
  }
}

export function rock(T, x, z, s = 1, y = 0, color) {
  const m = blob(s, color || C.stone, { x, y: y + s * 0.22, z, sy: 0.62, amp: 0.12, seed: 1 + Math.abs(Math.round((x + z) * 5)) % 7, detail: 2, flat: 0.25, ry: T.rng.range(0, 6) });
  T.add(m);
  if (T.pal.snow && s > 0.4) T.add(blob(s * 0.8, '#f3f6f7', { x, y: y + s * 0.55, z, sy: 0.35, detail: 2, seed: 3 }));
  return m;
}

export function pot(T, x, z, kind = 'fern', s = 1, y = 0) {
  const g = group({ x, y, z });
  const pc = T.rng.pick(['#c08664', '#8fa3a8', '#b9a98c', '#a8705a']);
  g.add(revolve([[0, 0], [0.13, 0], [0.19, 0.26], [0.205, 0.26], [0.205, 0.31], [0.16, 0.31], [0.15, 0.27], [0, 0.27]].map(([a, b]) => [a * s, b * s]), pc, { seg: 14 }));
  const green = T.pal.snow ? '#a9bcab' : T.rng.pick(T.pal.green);
  if (kind === 'fern') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28;
      g.add(cone(0.05 * s, 0.42 * s, green, { x: Math.cos(a) * 0.1 * s, y: 0.42 * s, z: Math.sin(a) * 0.1 * s, rz: -Math.cos(a) * 0.6, rx: Math.sin(a) * 0.6, seg: 5 }));
    }
  } else if (kind === 'ball') g.add(blob(0.24 * s, green, { y: 0.48 * s, detail: 2, amp: 0.08 }));
  else {
    g.add(blob(0.2 * s, green, { y: 0.4 * s, detail: 2, sy: 0.8 }));
    for (let i = 0; i < 5; i++) g.add(sphere(0.045 * s, T.pal.flowers[i % T.pal.flowers.length], { x: Math.cos(i * 1.26) * 0.13 * s, y: 0.53 * s, z: Math.sin(i * 1.26) * 0.13 * s }));
  }
  if (y > 0) {
    T.add(g);
    return;
  }
  const col = T.world.addCircle({ x, z, r: 0.2 * s, top: 0.42 * s, opaque: false, tag: 'pot' });
  T.breakable(g, [col], { tag: 'pot', tough: 4.2, h: 0.5, colors: [pc, pc, green, '#8f7357'], snd: 'smashPot', points: 25, label: 'Repotted!', ao: true });
}

// ============================================================================ buildings
export function house(T, o) {
  const pal = T.pal;
  const { x, z, w, d } = o;
  const h = o.h ?? 2.8;
  const roofH = o.roofH ?? 1.8;
  const axis = o.axis || 'x';
  const over = o.over ?? 0.75;
  const wall = o.wall || C.wall;
  const roofC = pal.snow ? pal.roof : o.roof || pal.roof;
  const g = group({ x, z });
  const base = 0.3;
  g.add(box(w + 0.18, base, d + 0.18, C.stone, { y: base / 2, r: 0.05 }));
  g.add(box(w, h - base, d, wall, { y: base + (h - base) / 2, r: 0.03 }));
  // charred-cedar skirting boards
  const skirt = o.skirt ?? 0.95;
  const sc = o.skirtC || C.woodDark;
  if (skirt) {
    for (const s of [-1, 1]) {
      g.add(box(w + 0.05, skirt, 0.05, sc, { y: base + skirt / 2, z: (s * d) / 2, r: 0.015 }));
      g.add(box(0.05, skirt, d + 0.05, sc, { x: (s * w) / 2, y: base + skirt / 2, r: 0.015 }));
    }
    const nx = Math.round(w / 0.62);
    for (let i = 1; i < nx; i++) for (const s of [-1, 1]) g.add(box(0.035, skirt, 0.03, shade(sc, 1.14), { x: -w / 2 + (i * w) / nx, y: base + skirt / 2, z: s * (d / 2 + 0.03), r: 0 }));
    const nz = Math.round(d / 0.62);
    for (let i = 1; i < nz; i++) for (const s of [-1, 1]) g.add(box(0.03, skirt, 0.035, shade(sc, 1.14), { x: s * (w / 2 + 0.03), y: base + skirt / 2, z: -d / 2 + (i * d) / nz, r: 0 }));
  }
  const post = C.woodDark;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.2, h - base, 0.2, post, { x: (sx * w) / 2, y: base + (h - base) / 2, z: (sz * d) / 2, r: 0.03 }));
  for (const s of [-1, 1]) {
    g.add(box(w + 0.14, 0.17, 0.12, post, { y: h - 0.09, z: (s * d) / 2, r: 0.03 }));
    g.add(box(0.12, 0.17, d + 0.14, post, { x: (s * w) / 2, y: h - 0.09, r: 0.03 }));
  }
  g.add(roofMesh(axis === 'x' ? w : d, axis === 'x' ? d : w, h, roofH, over, roofC, wall, axis, pal.snow));
  for (const wd of o.windows || []) g.add(windowMesh(wd));
  if (o.extra) o.extra(g);
  T.addOccluder(g);
  const col = T.world.addBox({
    minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, top: h + roofH, walk: true, climb: o.climb === false ? null : 'wall', opaque: true,
    roof: { axis, c: axis === 'x' ? z : x, half: (axis === 'x' ? d : w) / 2, eave: h, ridge: h + roofH }, tag: o.tag || 'house',
  });
  return { g, col };
}

// Kawara roof: thick eaves, rolled tile ribs, a proud ridge with end caps.
export function roofMesh(len, span, h, roofH, over, color, wall, axis = 'x', snow = false, ribs = true) {
  const g = group({ ry: axis === 'x' ? 0 : Math.PI / 2 });
  const L = len + over * 2;
  const half = span / 2;
  const a = Math.atan2(roofH, half);
  const slopeL = (half + over) / Math.cos(a);
  const T = 0.17;
  // gable ends
  if (wall) g.add(prism(len - 0.02, roofH, span, wall, { y: h - 0.01 }));
  for (const s of [-1, 1]) {
    const side = group({ y: h + roofH, rx: s * a });
    const mid = s * (slopeL / 2);
    side.add(box(L, T, slopeL, color, { y: -T / 2 + 0.06, z: mid, r: 0.05 }));
    side.add(box(L - 0.1, 0.09, slopeL - 0.15, C.woodDark, { y: -T + 0.03, z: mid - s * 0.05, r: 0 }));
    const c2 = shade(color, snow ? 1.02 : 1.1);
    if (ribs) {
      const n = Math.max(4, Math.round(L / 0.46));
      for (let i = 0; i <= n; i++) side.add(box(0.13, 0.1, slopeL + 0.03, c2, { x: -L / 2 + 0.07 + (i / n) * (L - 0.14), y: 0.075, z: mid, r: 0.045 }));
      for (let i = 0; i <= n; i++) side.add(cyl(0.075, 0.075, 0.05, shade(color, 0.9), { x: -L / 2 + 0.07 + (i / n) * (L - 0.14), y: 0.07, z: s * (slopeL + 0.02), rx: Math.PI / 2, seg: 8, bevel: 0 }));
    }
    g.add(side);
  }
  const rc = snow ? '#eef2f4' : shade(color, 0.84);
  g.add(box(L + 0.1, 0.24, 0.34, rc, { y: h + roofH + 0.1, r: 0.08 }));
  g.add(box(L + 0.14, 0.12, 0.22, shade(rc, 1.12), { y: h + roofH + 0.25, r: 0.05 }));
  for (const s of [-1, 1]) g.add(box(0.14, 0.42, 0.42, shade(rc, 0.94), { x: s * (L / 2 + 0.03), y: h + roofH + 0.14, r: 0.06 }));
  return g;
}

export function windowMesh({ x = 0, y = 1.6, z = 0, ry = 0, w = 1.2, h = 0.9, lit = false, lattice = true, box: flowerBox = false }) {
  const g = group({ x, y, z, ry });
  g.add(box(w, h, 0.04, lit ? '#f5e6b8' : '#c4d6d8', { r: 0 }));
  g.add(box(w * 0.42, h * 0.9, 0.045, lit ? '#f9eec9' : '#d3e1e1', { x: -w * 0.24, r: 0 }));
  const F = C.woodDark;
  for (const s of [-1, 1]) {
    g.add(box(w + 0.16, 0.08, 0.11, F, { y: (s * h) / 2 }));
    g.add(box(0.08, h + 0.08, 0.11, F, { x: (s * w) / 2 }));
  }
  g.add(box(0.05, h, 0.08, F, { r: 0.01 }));
  if (lattice) for (let i = 1; i < 6; i++) if (i !== 3) g.add(box(0.028, h, 0.07, F, { x: -w / 2 + (i * w) / 6, r: 0 }));
  g.add(box(w + 0.3, 0.06, 0.26, F, { y: h / 2 + 0.14, z: 0.1, rx: 0.25 }));
  if (flowerBox) {
    g.add(box(w, 0.18, 0.22, C.wood, { y: -h / 2 - 0.1, z: 0.14 }));
    for (let i = 0; i < 6; i++) g.add(sphere(0.09, i % 2 ? '#e2a0a0' : '#93b375', { x: -w / 2 + 0.12 + i * ((w - 0.2) / 5), y: -h / 2 + 0.03, z: 0.15 }));
  }
  return g;
}

export function slidingDoor({ x = 0, z = 0, ry = 0, w = 1.7, h = 1.95, y = 0.3, color = C.wood }) {
  const g = group({ x, y, z, ry });
  g.add(box(w + 0.2, 0.1, 0.14, C.woodDark, { y: h }));
  g.add(box(w + 0.2, 0.07, 0.2, C.woodDark, { y: 0.02 }));
  for (const s of [-1, 1]) {
    g.add(box(w / 2, h - 0.06, 0.05, color, { x: (s * w) / 4, y: h / 2, z: s * 0.015 }));
    g.add(box(w / 2 - 0.16, h * 0.55, 0.055, '#e8ead9', { x: (s * w) / 4, y: h * 0.63, z: s * 0.018, r: 0 }));
    for (let i = 1; i < 4; i++) g.add(box(0.028, h * 0.55, 0.075, color, { x: (s * w) / 4 - (w / 2 - 0.16) / 2 + (i * (w / 2 - 0.16)) / 4, y: h * 0.63, z: s * 0.018, r: 0 }));
    g.add(box(w / 2 - 0.16, 0.028, 0.075, color, { x: (s * w) / 4, y: h * 0.63, z: s * 0.018, r: 0 }));
  }
  g.add(box(0.045, 0.13, 0.08, C.woodDark, { x: 0.07, y: h * 0.45 }));
  return g;
}

export function acUnit(x, y, z, ry = 0) {
  const g = group({ x, y, z, ry });
  g.add(box(0.72, 0.52, 0.3, '#dcdcd2', { r: 0.05 }));
  g.add(cyl(0.19, 0.19, 0.02, '#8f9696', { x: -0.1, z: 0.15, rx: Math.PI / 2 }));
  for (let i = 0; i < 3; i++) g.add(box(0.38, 0.015, 0.02, '#dcdcd2', { x: -0.1, y: (i - 1) * 0.1, z: 0.165, r: 0 }));
  g.add(box(0.05, 0.12, 0.32, C.metalDark, { x: -0.28, y: -0.3 }));
  g.add(box(0.05, 0.12, 0.32, C.metalDark, { x: 0.28, y: -0.3 }));
  return g;
}

// Split shop curtain: each panel is its own cloth, so they can swing.
export function noren(T, x, y, z, ry, text, color, w = 2.2) {
  const tex = TX.norenTex(text, color);
  const n = 3;
  const root = group({ x, y, z, ry });
  const pw = w / n;
  for (let i = 0; i < n; i++) {
    const geo = new THREE.PlaneGeometry(pw - 0.05, 0.95, 1, 1);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / n);
    geo.translate(0, -0.475, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
    m.position.set(-w / 2 + pw * (i + 0.5), 0.5, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    T.sway.push({ m, ph: i * 0.9 + x, amp: 0.07, base: 0 });
  }
  T.addDyn(root);
  T.add(cyl(0.03, 0.03, w + 0.3, C.woodDark, { x, y: y + 0.52, z, ry, rz: Math.PI / 2 }));
  return root;
}

export function signMesh(text, opts = {}) {
  const w = opts.vertical ? opts.w || 0.5 : opts.w || 2;
  const h = opts.vertical ? w * 4 : w / 4;
  const g = group({ x: opts.x, y: opts.y, z: opts.z, ry: opts.ry });
  g.add(box(w + 0.14, h + 0.14, 0.09, opts.frame || C.woodDark, { r: 0.03 }));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: TX.signTex(text, opts.bg, opts.fg, opts.vertical) }));
  m.position.z = 0.048;
  m.receiveShadow = true;
  g.add(m);
  return g;
}
export function signBoard(T, x, y, z, ry, text, opts = {}) {
  return T.add(signMesh(text, { ...opts, x, y, z, ry }));
}

// Scalloped, striped cloth awning on poles. Drive through the poles and the lot comes down.
export function awning(T, x, z, w, d, color, o = {}) {
  const dir = o.dir ?? 1; // +1 slopes down to +x
  const g = group({ x, z });
  const y0 = o.y ?? 2.95;
  const drop = o.drop ?? 0.55;
  const n = Math.round(d / 0.55);
  const len = Math.hypot(w, drop);
  const cloth = group({ y: y0 - drop / 2, rz: -dir * Math.atan2(drop, w) });
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? color : C.white;
    cloth.add(box(len, 0.045, d / n + 0.004, c, { z: -d / 2 + (i + 0.5) * (d / n), r: 0 }));
    const f = group({ x: (dir * len) / 2, z: -d / 2 + (i + 0.5) * (d / n), rz: dir * Math.atan2(drop, w) });
    f.add(box(0.035, 0.16, d / n + 0.004, c, { y: -0.08, r: 0 }));
    f.add(cyl(d / n / 2, d / n / 2, 0.035, c, { y: -0.16, rz: Math.PI / 2, seg: 14, bevel: 0 }));
    cloth.add(f);
  }
  g.add(cloth);
  const px = (dir * w) / 2 - dir * 0.18;
  const cols = [];
  for (const s of [-1, 1]) {
    g.add(cyl(0.05, 0.055, y0 - drop, C.woodPale, { x: px, y: (y0 - drop) / 2, z: s * (d / 2 - 0.2) }));
    g.add(box(w, 0.06, 0.06, C.woodPale, { y: y0 - drop / 2 - 0.05, z: s * (d / 2 - 0.2), rz: -dir * Math.atan2(drop, w) }));
    cols.push(T.world.addCircle({ x: x + px, z: z + s * (d / 2 - 0.2), r: 0.09, top: y0 - drop, climb: 'pole', tag: 'awningpost' }));
  }
  g.add(cyl(0.035, 0.035, d - 0.2, C.woodPale, { x: px, y: y0 - drop - 0.03, rx: Math.PI / 2 }));
  T.breakable(g, cols, { tag: o.tag || 'awning', tough: 5, h: 2.6, colors: [color, C.white, C.woodPale], big: true, owner: o.owner, hurt: 14, lament: 'The awning is in the road', points: 90, label: 'Timber!', fadeable: true });
}

export function stall(T, x, z, w, d, h, o = {}) {
  const g = group({ x, z });
  const face = o.wood || C.woodLight;
  g.add(box(w, 0.09, d, shade(face, 1.08), { y: h - 0.045, r: 0.025 }));
  // slatted crate front
  const rows = Math.floor((h - 0.2) / 0.17);
  for (let i = 0; i < rows; i++) {
    g.add(box(w - 0.1, 0.135, 0.05, i % 2 ? face : shade(face, 0.95), { y: 0.15 + i * 0.17, z: d / 2 - 0.07 }));
    g.add(box(w - 0.1, 0.135, 0.05, i % 2 ? face : shade(face, 0.95), { y: 0.15 + i * 0.17, z: -d / 2 + 0.07 }));
    g.add(box(0.05, 0.135, d - 0.1, i % 2 ? shade(face, 0.95) : face, { x: w / 2 - 0.07, y: 0.15 + i * 0.17 }));
  }
  g.add(box(w - 0.16, h - 0.15, d - 0.16, shade(face, 0.7), { y: (h - 0.1) / 2, r: 0 }));
  const nl = Math.max(2, Math.round(d / 2));
  for (let i = 0; i <= nl; i++) for (const s of [-1, 1]) g.add(box(0.1, h - 0.04, 0.1, C.woodDark, { x: s * (w / 2 - 0.05), y: h / 2 - 0.02, z: -d / 2 + 0.05 + (i * (d - 0.1)) / nl }));
  if (o.ice) {
    g.add(box(w - 0.2, 0.12, d - 0.2, '#8fa8b0', { y: h + 0.01 }));
    g.add(box(w - 0.32, 0.1, d - 0.32, '#e3f0f2', { y: h + 0.045 }));
    for (let i = 0; i < 26; i++) g.add(blob(T.rng.range(0.07, 0.13), i % 3 ? '#eef7f8' : '#d3e7ec', { x: T.rng.range(-w / 2 + 0.24, w / 2 - 0.24), y: h + 0.08, z: T.rng.range(-d / 2 + 0.24, d / 2 - 0.24), detail: 1, flat: 0.6 }));
  }
  if (o.extra) o.extra(g, h);
  const col = T.world.addBoxC(x, z, w, d, h + (o.ice ? 0.1 : 0), { walk: true, opaque: false, tag: o.tag || 'stall' });
  T.breakable(g, [col], { tag: o.tag || 'stall', tough: o.tough ?? 5, h, colors: [face, shade(face, 0.9), C.woodDark].concat(o.ice ? ['#e3f0f2', '#e3f0f2'] : []), big: true, owner: o.owner, hurt: 26, lament: o.lament || 'The stall. The whole stall.', points: 160, label: 'DEMOLISHED!', ao: true });
}

export function crate(T, x, z, o = {}) {
  const w = o.w || 0.7;
  const h = o.h || 0.55;
  const d = o.d || 0.55;
  const c = o.color || C.woodLight;
  const g = group({ x, y: o.y || 0, z, ry: o.ry || 0 });
  g.add(box(w - 0.06, h - 0.06, d - 0.06, shade(c, 0.72), { y: h / 2, r: 0 }));
  for (let i = 0; i < 3; i++) {
    const y = 0.09 + (i * (h - 0.18)) / 2;
    for (const s of [-1, 1]) {
      g.add(box(w, 0.13, 0.04, c, { y, z: (s * d) / 2 }));
      g.add(box(0.04, 0.13, d, shade(c, 0.95), { x: (s * w) / 2, y }));
    }
  }
  const fill = o.fill;
  if (fill) for (let i = 0; i < 9; i++) g.add(sphere(fill.r || 0.1, fill.c[i % fill.c.length], { x: (-1 + (i % 3)) * w * 0.26 + T.rng.range(-0.02, 0.02), y: h - 0.03 + (i % 2) * 0.03, z: (-1 + Math.floor(i / 3)) * d * 0.26, sy: fill.sy || 1, sx: fill.sx || 1 }));
  else g.add(box(w - 0.1, 0.03, d - 0.1, shade(c, 0.85), { y: h - 0.05, r: 0 }));
  if (o.y) {
    T.add(g);
    return;
  }
  const col = T.world.addBoxC(x, z, w, d, h, { walk: true, opaque: false, tag: 'crate' });
  T.breakable(g, [col], { tag: 'crate', tough: 3.9, h, colors: [c, shade(c, 0.85), ...(fill ? fill.c : [])], owner: o.owner, hurt: 8, lament: 'A crate, in pieces', points: 45, label: 'Crunch!', ao: true, fill: fill && fill.item });
}

export function beerCrates(T, x, z, n = 2, color = '#d9a94c', owner) {
  const g = group({ x, z, ry: T.rng.range(-0.15, 0.15) });
  for (let k = 0; k < n; k++) {
    g.add(box(0.5, 0.34, 0.38, k % 2 ? shade(color, 0.93) : color, { y: 0.17 + k * 0.35, x: T.rng.range(-0.03, 0.03) }));
    for (const s of [-1, 1]) g.add(box(0.16, 0.07, 0.4, shade(color, 0.6), { x: s * 0.12, y: 0.24 + k * 0.35, r: 0.02 }));
  }
  for (let i = 0; i < 6; i++) g.add(cyl(0.018, 0.045, 0.2, i % 2 ? '#7a8a5c' : '#8a6a4a', { x: -0.16 + (i % 3) * 0.16, y: n * 0.35 + 0.05, z: i < 3 ? -0.09 : 0.09, seg: 8 }));
  const col = T.world.addBoxC(x, z, 0.52, 0.42, n * 0.35, { walk: true, opaque: false, tag: 'crate' });
  T.breakable(g, [col], { tag: 'crate', tough: 3.9, h: n * 0.35, colors: [color, '#7a8a5c', '#8a6a4a'], snd: 'smashGlass', owner, hurt: 8, lament: 'All the bottles. All of them.', points: 60, label: 'Bottled up!', ao: true });
}

export function barrel(T, x, z, color = C.wood, water) {
  const g = group({ x, z });
  g.add(revolve([[0, 0], [0.3, 0], [0.36, 0.38], [0.31, 0.76], [0.28, 0.76], [0.28, 0.66], [0, 0.66]], color, { seg: 18, crease: 0.6 }));
  for (const y of [0.12, 0.64]) g.add(torus(y < 0.3 ? 0.325 : 0.33, 0.018, C.metalDark, { y, rx: Math.PI / 2 }));
  g.add(cyl(0.28, 0.28, 0.02, water ? C.water : shade(color, 0.8), { y: 0.68, bevel: 0 }));
  const col = T.world.addCircle({ x, z, r: 0.35, top: 0.76, walk: true, opaque: false, tag: 'barrel' });
  T.breakable(g, [col], { tag: 'barrel', tough: 4.4, h: 0.8, colors: [color, shade(color, 0.85)], points: 45, label: 'Barrel roll!', ao: true });
}

export function bench(T, x, z, ry = 0, color = C.woodLight, len = 3, o = {}) {
  const g = group({ x, z, ry });
  for (let i = 0; i < 3; i++) g.add(box(len, 0.06, 0.17, i === 1 ? shade(color, 1.05) : color, { y: 0.44, z: -0.19 + i * 0.19, r: 0.02 }));
  for (const s of [-1, 1]) {
    g.add(box(0.09, 0.42, 0.09, C.woodDark, { x: s * (len / 2 - 0.25), y: 0.21, z: -0.2 }));
    g.add(box(0.09, 0.42, 0.09, C.woodDark, { x: s * (len / 2 - 0.25), y: 0.21, z: 0.2 }));
    g.add(box(0.07, 0.07, 0.5, C.woodDark, { x: s * (len / 2 - 0.25), y: 0.36 }));
  }
  if (o.back) {
    for (const s of [-1, 1]) g.add(box(0.07, 0.55, 0.07, C.woodDark, { x: s * (len / 2 - 0.25), y: 0.7, z: -0.27, rx: -0.12 }));
    for (let i = 0; i < 2; i++) g.add(box(len, 0.13, 0.04, color, { y: 0.68 + i * 0.18, z: -0.3 - i * 0.02 }));
  }
  if (o.cloth) g.add(box(len * 0.72, 0.03, 0.62, o.cloth, { y: 0.485 }));
  const alongX = Math.abs(Math.sin(ry)) < 0.5;
  const col = T.world.addBoxC(x, z, alongX ? len : 0.6, alongX ? 0.6 : len, 0.47, { walk: true, opaque: false, tag: 'bench' });
  T.breakable(g, [col], { tag: 'bench', tough: 5.5, h: 0.5, colors: [color, C.woodDark], owner: o.owner, hurt: 8, lament: 'Nowhere left to sit', points: 60, label: 'Benched!', ao: true });
  return g;
}

export function fence(T, x0, z0, x1, z1, o = {}) {
  const h = o.h || 1.2;
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / (o.bamboo ? 2.4 : 2.0)));
  const L = len / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const cx = x0 + (x1 - x0) * t;
    const cz = z0 + (z1 - z0) * t;
    const g = group({ x: cx, z: cz, ry: alongX ? 0 : Math.PI / 2 });
    let colors;
    if (o.bamboo) {
      colors = [C.bamboo, C.bambooDark, '#b9c98c'];
      const k = Math.round(L / 0.17);
      for (let j = 0; j < k; j++) {
        const bh = h - 0.06 + ((j * 7) % 3) * 0.045;
        g.add(cyl(0.075, 0.078, bh, colors[(j * 5 + i) % 3], { x: -L / 2 + (j + 0.5) * (L / k), y: bh / 2, z: 0, seg: 7, bevel: 0.01 }));
      }
      for (const y of [0.28, 0.8]) {
        g.add(cyl(0.05, 0.05, L, C.woodPale, { y: h * y, z: 0.1, rz: Math.PI / 2, seg: 8 }));
        for (const s of [-0.3, 0.3]) g.add(box(0.05, 0.13, 0.13, '#5c5148', { x: s * L, y: h * y, z: 0.08 }));
      }
      g.add(cyl(0.12, 0.12, h + 0.12, C.wood, { x: -L / 2, y: (h + 0.12) / 2, seg: 10 }));
    } else {
      const c = o.color || C.woodLight;
      colors = [c, shade(c, 0.9)];
      for (const y of [0.32, 0.76]) g.add(box(L, 0.09, 0.05, shade(c, 0.94), { y: h * y }));
      const k = Math.round(L / 0.24);
      for (let j = 0; j < k; j++) {
        const bh = h * (0.93 + ((j * 5) % 4) * 0.02);
        g.add(slab([[-0.075, 0.04], [0.075, 0.04], [0.075, bh - 0.06], [0, bh], [-0.075, bh - 0.06]], 0.04, (j * 3 + i) % 4 ? c : shade(c, 1.06), { x: -L / 2 + (j + 0.5) * (L / k), z: 0.04, bevel: 0.008 }));
      }
      g.add(box(0.12, h + 0.08, 0.12, C.wood, { x: -L / 2, y: (h + 0.08) / 2 }));
    }
    const col = T.world.addBoxC(cx, cz, alongX ? L : 0.24, alongX ? 0.24 : L, h, { walk: true, climb: 'wall', opaque: h > 1.6, tag: o.tag || 'fence' });
    T.breakable(g, [col], { tag: o.tag || 'fence', tough: o.bamboo ? 5.5 : 4.1, h, colors, owner: o.owner, hurt: 9, lament: 'There used to be a fence there', points: 40, label: 'Shortcut!', ao: true, big: o.bamboo });
  }
}

// Plastered garden wall with a tiled cap. Not even the bus gets through one of these.
export function gardenWall(T, x0, z0, x1, z1, h = 1.25) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = group({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, ry: alongX ? 0 : Math.PI / 2 });
  g.add(box(len, 0.28, 0.42, C.stone, { y: 0.14 }));
  g.add(box(len, h - 0.28, 0.3, C.wall, { y: 0.28 + (h - 0.28) / 2 }));
  const rc = T.pal.roof;
  g.add(prism(len + 0.1, 0.2, 0.62, rc, { y: h }));
  const n = Math.round(len / 0.34);
  for (let i = 0; i <= n; i++) g.add(box(0.1, 0.07, 0.64, shade(rc, 1.1), { x: -len / 2 + (i * len) / n, y: h + 0.07, r: 0.03 }));
  g.add(box(len + 0.14, 0.09, 0.14, shade(rc, 0.86), { y: h + 0.2 }));
  T.add(g);
  T.world.addBoxC((x0 + x1) / 2, (z0 + z1) / 2, alongX ? len : 0.34, alongX ? 0.34 : len, h + 0.2, { walk: true, climb: 'wall', opaque: false, tag: 'gardenwall' });
}

// ============================================================================ shrine
export function torii(T, x, z, ry = 0, s = 1) {
  const g = group({ x, z, ry });
  const red = C.torii;
  const H = 4.3 * s;
  const W = 2.3 * s;
  for (const sx of [-1, 1]) {
    g.add(cyl(0.2 * s, 0.26 * s, H, red, { x: sx * W, y: H / 2, rz: sx * 0.025, seg: 16 }));
    g.add(revolve([[0, 0], [0.4, 0], [0.38, 0.22], [0.3, 0.34], [0, 0.34]].map(([a, b]) => [a * s, b * s]), C.black, { x: sx * (W + 0.05), seg: 18 }));
  }
  g.add(box(W * 2 + 1.0, 0.26 * s, 0.24 * s, red, { y: H - 0.72 * s, r: 0.05 }));
  // sweeping lintel
  const pts = [];
  const LW = W + 1.15;
  for (let i = 0; i <= 12; i++) {
    const u = -1 + (i / 12) * 2;
    pts.push([u * LW, H + 0.0 + Math.pow(Math.abs(u), 2.4) * 0.28]);
  }
  const topPts = pts.map(([a, b]) => [a * 1.03, b + 0.3 * s]).reverse();
  g.add(slab(pts.concat(topPts), 0.44 * s, red, { bevel: 0.04 }));
  const cap = pts.map(([a, b]) => [a * 1.05, b + 0.3 * s]);
  g.add(slab(cap.concat(cap.map(([a, b]) => [a * 1.02, b + 0.17 * s]).reverse()), 0.6 * s, C.black, { bevel: 0.04 }));
  g.add(box(0.34, 0.62 * s, 0.14, C.black, { y: H - 0.32 * s, z: 0.05 }));
  g.add(box(0.24, 0.5 * s, 0.16, C.gold, { y: H - 0.32 * s, z: 0.06 }));
  T.add(g);
  for (const sx of [-1, 1]) {
    const px = x + sx * W * Math.cos(ry);
    const pz = z - sx * W * Math.sin(ry);
    T.world.addCircle({ x: px, z: pz, r: 0.32 * s, top: H + 0.5, climb: 'pole', tag: 'torii', perch: { x: px, y: H + 0.52 * s, z: pz } });
  }
}

export function stoneLantern(T, x, z, s = 1) {
  const g = group({ x, z });
  const st = C.stone;
  g.add(revolve([[0, 0], [0.42, 0], [0.4, 0.14], [0.27, 0.24], [0.16, 0.34], [0.14, 0.85], [0.2, 0.98], [0.36, 1.06], [0.36, 1.16], [0, 1.16]].map(([a, b]) => [a * s, b * s]), st, { seg: 12, crease: 0.6 }));
  g.add(box(0.44 * s, 0.4 * s, 0.44 * s, C.stoneDark, { y: 1.35 * s, r: 0.03 }));
  for (const r of [0, 1]) g.add(box(0.24 * s, 0.24 * s, 0.46 * s, '#f7e7b4', { y: 1.35 * s, ry: (r * Math.PI) / 2, r: 0.02 }));
  g.add(revolve([[0, 0], [0.56, 0.02], [0.6, 0.1], [0.34, 0.24], [0.12, 0.42], [0, 0.42]].map(([a, b]) => [a * s, b * s]), T.pal.snow ? '#eef2f4' : C.stoneLight, { y: 1.53 * s, seg: 12, crease: 0.5 }));
  g.add(sphere(0.1 * s, st, { y: 2.0 * s, sy: 1.2 }));
  g.add(blob(0.2 * s, T.pal.snow ? '#eef2f4' : '#9cb07a', { x: 0.2 * s, y: 0.14 * s, z: 0.2 * s, sy: 0.4, detail: 1 }));
  const col = T.world.addCircle({ x, z, r: 0.38 * s, top: 1.9 * s, opaque: false, tag: 'lantern' });
  T.breakable(g, [col], { tag: 'stonelantern', tough: 7.5, h: 1.8 * s, colors: [st, C.stoneDark, C.stoneLight], snd: 'smashStone', owner: 'priest', hurt: 12, lament: 'A 300-year-old lantern', points: 90, label: '300 years old!', ao: true, big: true });
}

export function komainu(T, x, z, ry, open) {
  const g = group({ x, z, ry });
  g.add(box(1.05, 0.22, 1.05, C.stoneDark, { y: 0.11 }));
  g.add(box(0.86, 0.72, 0.86, C.stone, { y: 0.56, r: 0.05 }));
  g.add(box(1.0, 0.13, 1.0, C.stoneLight, { y: 0.98 }));
  const s = '#c2beb3';
  g.add(blob(0.33, s, { y: 1.34, z: -0.12, sy: 1.15, amp: 0.05, detail: 2 }));
  g.add(sphere(0.25, s, { y: 1.5, z: 0.08, sy: 1.1 }));
  for (const k of [-1, 1]) {
    g.add(cyl(0.075, 0.09, 0.5, s, { x: k * 0.17, y: 1.26, z: 0.26 }));
    g.add(sphere(0.1, s, { x: k * 0.17, y: 1.08, z: 0.32, sy: 0.6 }));
    g.add(cone(0.08, 0.15, s, { x: k * 0.17, y: 2.03, z: 0.02, rz: -k * 0.3 }));
  }
  g.add(sphere(0.26, s, { y: 1.8, z: 0.14 }));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28;
    g.add(sphere(0.105, shade(s, 0.9), { x: Math.cos(a) * 0.25, y: 1.79 + Math.sin(a) * 0.25, z: 0.0 }));
  }
  g.add(box(0.24, 0.15, 0.17, s, { y: 1.74, z: 0.37, r: 0.05 }));
  g.add(box(0.18, open ? 0.08 : 0.025, 0.14, '#7d6a62', { y: 1.69, z: 0.39, r: 0.01 }));
  g.add(sphere(0.035, '#7d776c', { y: 1.81, z: 0.46 }));
  g.add(sphere(0.12, s, { y: 1.5, z: -0.45, sy: 1.5 }));
  T.add(g);
  T.world.addBoxC(x, z, 1.0, 1.0, 1.05, { walk: true, climb: 'wall', opaque: false, tag: 'komainu' });
}

export function jizo(T, x, z, ry = 0, s = 1) {
  const g = group({ x, z, ry });
  const st = '#bdb9ae';
  g.add(revolve([[0, 0], [0.34, 0], [0.34, 0.1], [0.27, 0.16], [0, 0.16]], C.stoneDark, { seg: 14 }));
  g.add(revolve([[0, 0.14], [0.21, 0.14], [0.23, 0.36], [0.19, 0.62], [0.08, 0.72], [0, 0.72]].map(([a, b]) => [a * s, b * s]), st, { seg: 16, crease: 0.4 }));
  g.add(sphere(0.185 * s, shade(st, 1.05), { y: 0.88 * s, sy: 1.06 }));
  g.add(sphere(0.022, st, { y: 0.88 * s, z: 0.185 * s }));
  for (const k of [-1, 1]) g.add(box(0.05, 0.012, 0.02, '#8a857a', { x: k * 0.06, y: 0.9 * s, z: 0.172 * s, r: 0 }));
  g.add(revolve([[0, 0.02], [0.29, -0.02], [0.24, 0.1], [0.12, 0.19], [0, 0.2]].map(([a, b]) => [a * s, b * s]), C.red, { y: 0.54 * s, seg: 16, crease: 0.3 }));
  T.add(g);
  T.world.addCircle({ x, z, r: 0.28, top: 0.75, opaque: false, tag: 'jizo' });
}

// ============================================================================ street
export function lampPost(T, x, z, o = {}) {
  const g = group({ x, z });
  const c = '#5f6b6b';
  g.add(revolve([[0, 0], [0.15, 0], [0.15, 0.12], [0.08, 0.3], [0.055, 0.42], [0.05, 3.05], [0, 3.05]], c, { seg: 12, crease: 0.55 }));
  g.add(revolve([[0, 0], [0.09, 0], [0.15, 0.36], [0, 0.36]], '#f6edcf', { y: 3.04, seg: 12, crease: 0.5 }));
  g.add(revolve([[0, 0.12], [0.07, 0.1], [0.23, 0.0], [0.22, -0.03], [0, -0.03]].reverse(), c, { y: 3.42, seg: 12, crease: 0.5 }));
  g.add(sphere(0.04, c, { y: 3.55 }));
  if (o.bloom) {
    for (const s of [-1, 1]) {
      g.add(cyl(0.015, 0.015, 0.5, c, { x: s * 0.25, y: 2.6, rz: Math.PI / 2 }));
      g.add(blob(0.2, T.pal.maple[0], { x: s * 0.42, y: 2.46, detail: 1, seed: 2, sy: 0.8 }));
      g.add(blob(0.13, T.pal.maple[1], { x: s * 0.52, y: 2.35, detail: 1, seed: 3 }));
    }
  }
  const col = T.world.addCircle({ x, z, r: 0.12, top: 3.6, climb: 'pole', tag: 'lamppost', perch: { x, y: 3.62, z } });
  T.breakable(g, [col], { tag: 'lamppost', tough: 6.5, h: 3.4, colors: [c, '#f6edcf'], snd: 'smashMetal', points: 70, label: 'Lights out!', ao: true });
}

export function powerPole(T, x, z) {
  const g = group({ x, z });
  g.add(cyl(0.12, 0.17, 7, '#aba79d', { y: 3.5, seg: 12 }));
  for (let i = 0; i < 3; i++) g.add(box(0.36, 0.09, 0.36, i % 2 ? '#e4cf7c' : '#6f6a62', { y: 0.55 + i * 0.1 }));
  g.add(box(1.8, 0.1, 0.1, '#7f7a70', { y: 6.3 }));
  g.add(box(1.3, 0.1, 0.1, '#7f7a70', { y: 5.75 }));
  for (const k of [-0.8, -0.45, 0.45, 0.8]) g.add(cyl(0.035, 0.045, 0.14, '#e3e0d6', { x: k, y: 6.41, seg: 8 }));
  g.add(cyl(0.2, 0.2, 0.62, '#9aa0a0', { x: 0.34, y: 5.0 }));
  g.add(cyl(0.21, 0.21, 0.05, '#868c8c', { x: 0.34, y: 5.25 }));
  for (let i = 0; i < 5; i++) g.add(cyl(0.015, 0.015, 0.3, '#7f7a70', { x: i % 2 ? 0.15 : -0.15, y: 2.2 + i * 0.45, rz: Math.PI / 2, seg: 5 }));
  T.addOccluder(g);
  T.world.addCircle({ x, z, r: 0.18, top: 6.6, climb: 'pole', tag: 'pole', perch: { x, y: 6.45, z } });
}

// Telephone wires: a single inked line each, however close the camera gets.
export function wires(T, pts, y) {
  const m = new THREE.LineBasicMaterial({ color: '#6b6760', transparent: true, opacity: 0.6 });
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector3(pts[i][0], y - k * 0.24, pts[i][1] + (k - 1) * 0.35);
      const b = new THREE.Vector3(pts[i + 1][0], y - k * 0.24, pts[i + 1][1] + (k - 1) * 0.35);
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.9;
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(18)), m);
      T.root.add(l);
    }
  }
}

export function postbox(T, x, z, ry = 0) {
  const g = group({ x, z, ry });
  g.add(revolve([[0, 0], [0.24, 0], [0.24, 0.12], [0.2, 0.15], [0.2, 0.95], [0.25, 0.98], [0.25, 1.06], [0.15, 1.2], [0, 1.22]], C.red, { seg: 18 }));
  g.add(box(0.2, 0.035, 0.06, '#5a3a34', { y: 0.86, z: 0.18 }));
  g.add(box(0.16, 0.24, 0.02, C.white, { y: 0.52, z: 0.195, r: 0.01 }));
  g.add(sphere(0.035, C.red, { y: 1.23 }));
  const col = T.world.addCircle({ x, z, r: 0.25, top: 1.2, walk: true, opaque: false, tag: 'postbox' });
  T.breakable(g, [col], { tag: 'postbox', tough: 6, h: 1.1, colors: [C.red, '#f7f3ea', '#f7f3ea', '#efe5cd'], snd: 'smashMetal', points: 80, label: 'You\'ve got mail!', ao: true });
}

export function sandwichBoard(T, x, z, ry, text, color = '#4e5f58') {
  const g = group({ x, z, ry });
  for (const s of [-1, 1]) {
    g.add(box(0.55, 0.85, 0.035, C.wood, { y: 0.42, z: s * 0.13, rx: -s * 0.2 }));
    g.add(box(0.45, 0.62, 0.04, color, { y: 0.47, z: s * 0.135, rx: -s * 0.2, r: 0 }));
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.58), new THREE.MeshLambertMaterial({ map: TX.boardTex(text, color) }));
  m.position.set(0, 0.475, 0.16);
  m.rotation.x = -0.2;
  g.add(m);
  const col = T.world.addCircle({ x, z, r: 0.26, top: 0.8, opaque: false, tag: 'board' });
  T.breakable(g, [col], { tag: 'board', tough: 3.5, h: 0.8, colors: [C.wood, color], points: 35, label: 'Specials are off!', ao: true });
}

export function bicycle(T, x, z, ry = 0.3, color = '#7fa3a0') {
  const g = group({ x, z, ry });
  for (const s of [-1, 1]) {
    g.add(torus(0.32, 0.028, '#4b4746', { y: 0.34, z: s * 0.52, ry: Math.PI / 2 }));
    g.add(torus(0.3, 0.012, '#c9ced0', { y: 0.34, z: s * 0.52, ry: Math.PI / 2 }));
    for (let i = 0; i < 4; i++) g.add(box(0.008, 0.6, 0.012, '#c9ced0', { y: 0.34, z: s * 0.52, rx: (i * Math.PI) / 4, r: 0 }));
    g.add(torus(0.36, 0.022, color, { y: 0.35, z: s * 0.52, ry: Math.PI / 2, arc: 2.2, rz: 0 }));
  }
  const tube = (y0, z0, y1, z1, r = 0.024) => {
    const L = Math.hypot(y1 - y0, z1 - z0);
    g.add(cyl(r, r, L, color, { y: (y0 + y1) / 2, z: (z0 + z1) / 2, rx: Math.atan2(z1 - z0, y1 - y0), seg: 8 }));
  };
  tube(0.34, -0.52, 0.4, -0.02);
  tube(0.4, -0.02, 0.82, -0.2);
  tube(0.4, -0.02, 0.78, 0.36);
  tube(0.34, 0.52, 0.98, 0.32);
  tube(0.34, -0.52, 0.74, -0.18, 0.018);
  g.add(box(0.15, 0.07, 0.26, '#6d4f3e', { y: 0.88, z: -0.22, r: 0.03 }));
  g.add(cyl(0.017, 0.017, 0.5, '#c9ced0', { y: 1.0, z: 0.3, rz: Math.PI / 2 }));
  for (const s of [-1, 1]) g.add(cyl(0.026, 0.026, 0.12, '#6d4f3e', { x: s * 0.25, y: 1.0, z: 0.26, rx: Math.PI / 2 }));
  g.add(box(0.34, 0.22, 0.25, C.woodPale, { y: 0.86, z: 0.58, r: 0.03 }));
  g.add(box(0.28, 0.03, 0.19, shade(C.woodPale, 0.7), { y: 0.965, z: 0.58, r: 0 }));
  const alongX = Math.abs(Math.sin(ry)) > 0.7;
  const col = T.world.addBoxC(x, z, alongX ? 1.4 : 0.4, alongX ? 0.4 : 1.4, 0.8, { opaque: false, tag: 'bike' });
  T.breakable(g, [col], { tag: 'bike', tough: 4.3, h: 0.9, colors: [color, '#4b4746', '#c9ced0'], snd: 'smashMetal', points: 80, label: 'Folding bike!', ao: true });
}

export function vendingMesh(theme = 'red') {
  const g = group();
  const body = theme === 'red' ? '#c9604d' : '#6d93a8';
  g.add(box(0.98, 1.85, 0.78, body, { y: 0.97, r: 0.05 }));
  g.add(box(1.02, 0.08, 0.82, shade(body, 0.8), { y: 0.05 }));
  g.add(box(0.82, 0.78, 0.04, '#eef2ef', { y: 1.38, z: 0.385, r: 0.02 }));
  const cans = ['#c9604d', '#e2bf5c', '#6d93a8', '#93b375', '#e6b1ad', '#8a6a4f', '#f7f3ea'];
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 5; i++) {
      g.add(cyl(0.05, 0.05, 0.2, cans[(r * 3 + i * 2) % 7], { x: -0.3 + i * 0.15, y: 1.56 - r * 0.33, z: 0.39, seg: 10 }));
      g.add(box(0.07, 0.03, 0.02, '#c9604d', { x: -0.3 + i * 0.15, y: 1.42 - r * 0.33, z: 0.41, r: 0 }));
    }
    g.add(box(0.78, 0.025, 0.09, '#c9ced0', { y: 1.445 - r * 0.33, z: 0.39, r: 0 }));
  }
  g.add(box(0.62, 0.24, 0.03, '#4b4746', { x: -0.05, y: 0.42, z: 0.39, r: 0.02 }));
  g.add(box(0.13, 0.26, 0.03, '#c9ced0', { x: 0.34, y: 0.8, z: 0.39, r: 0.01 }));
  g.add(box(0.06, 0.012, 0.02, '#4b4746', { x: 0.34, y: 0.86, z: 0.41, r: 0 }));
  return fuse(g, { ao: true });
}

// Little stacks of life: things people leave outside their homes.
export function clutter(T, x, z, kind, ry = 0) {
  const g = group({ x, z, ry });
  let r = 0.3;
  let h = 0.5;
  let colors = [C.wood, C.woodLight];
  if (kind === 'broomset') {
    g.add(box(0.5, 0.5, 0.35, '#8fa3a8', { y: 0.25 }));
    g.add(cyl(0.015, 0.015, 1.2, C.woodPale, { x: -0.12, y: 0.65, z: 0.24, rx: 0.12 }));
    g.add(cone(0.1, 0.3, '#c49f74', { x: -0.12, y: 0.14, z: 0.31, sz: 0.5 }));
    colors = ['#8fa3a8', C.woodPale];
  } else if (kind === 'gas') {
    for (const s of [-1, 1]) {
      g.add(revolve([[0, 0], [0.16, 0], [0.17, 0.04], [0.17, 0.75], [0.1, 0.88], [0.05, 0.9], [0.05, 0.98], [0, 0.98]], '#a9b5b2', { x: s * 0.2, seg: 14 }));
    }
    h = 0.95;
    colors = ['#a9b5b2'];
    r = 0.36;
  } else if (kind === 'firewood') {
    for (let i = 0; i < 12; i++) {
      const row = Math.floor(i / 4);
      g.add(cyl(0.1, 0.1, 0.6, i % 3 ? C.trunk : '#93705a', { x: -0.33 + (i % 4) * 0.21 + (row % 2) * 0.1, y: 0.1 + row * 0.18, rx: Math.PI / 2, seg: 8, bevel: 0 }));
      g.add(cyl(0.085, 0.085, 0.61, C.woodPale, { x: -0.33 + (i % 4) * 0.21 + (row % 2) * 0.1, y: 0.1 + row * 0.18, rx: Math.PI / 2, seg: 8, bevel: 0 }));
    }
    r = 0.45;
    colors = [C.trunk, C.woodPale];
  } else if (kind === 'umbrellas') {
    g.add(cyl(0.16, 0.14, 0.4, '#8fa3a8', { y: 0.2 }));
    ['#c9604d', '#6d93a8', '#e2bf5c'].forEach((c, i) => g.add(cone(0.045, 0.7, c, { x: (i - 1) * 0.07, y: 0.55, z: (i % 2) * 0.05, rz: (1 - i) * 0.12, rx: Math.PI })));
    r = 0.18;
  } else if (kind === 'sacks') {
    for (const [a, b, c] of [[-0.18, 0.14, 0], [0.2, 0.14, 0.05], [0, 0.4, 0.02]]) g.add(blob(0.25, c ? '#d9ccac' : '#cbbd9b', { x: a, y: b, z: c, sy: 0.62, amp: 0.05, detail: 2 }));
    colors = ['#d9ccac', '#cbbd9b'];
    r = 0.4;
  } else if (kind === 'sakebarrels') {
    for (const [a, b] of [[-0.36, 0.3], [0.36, 0.3], [0, 0.9]]) {
      g.add(cyl(0.33, 0.33, 0.56, '#efe3c6', { x: a, y: b, rx: 0, seg: 16 }));
      for (const k of [-0.2, 0.2]) g.add(torus(0.33, 0.02, '#c49f74', { x: a, y: b + k, rx: Math.PI / 2 }));
      g.add(sphere(0.14, C.red, { x: a, y: b, z: 0.26, sz: 0.5 }));
    }
    r = 0.6;
    h = 1.15;
    colors = ['#efe3c6', C.red];
  }
  const col = T.world.addCircle({ x, z, r, top: h, opaque: false, tag: 'clutter' });
  T.breakable(g, [col], { tag: kind, tough: 4, h, colors, points: 40, label: 'Crash!', ao: true });
}

// ============================================================================ ground art
export function patch(T, x0, x1, z0, z1, color, lift = 0.01, wob = 0) {
  if (!wob) {
    const m = groundShape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], color, lift, { sharp: true });
    T.add(m);
    return m;
  }
  // hand-cut edges
  const pts = [];
  const side = (ax, az, bx, bz) => {
    const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 3));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([ax + (bx - ax) * t + T.rng.range(-wob, wob), az + (bz - az) * t + T.rng.range(-wob, wob)]);
    }
  };
  side(x0, z0, x1, z0);
  side(x1, z0, x1, z1);
  side(x1, z1, x0, z1);
  side(x0, z1, x0, z0);
  const m = groundShape(pts, color, lift, { tension: 0.35, div: 4 });
  T.add(m);
  return m;
}
export function shape(T, pts, color, lift = 0.01, o) {
  const m = groundShape(pts, color, lift, o);
  T.add(m);
  return m;
}
export function island(T, cx, cz, rx, rz, color, lift = 0.01, wob = 0.12, n = 11) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + T.rng.range(-wob, wob);
    pts.push([cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]);
  }
  return shape(T, pts, color, lift);
}
export function trail(T, pts, width, color, lift = 0.02) {
  // a trodden path along a polyline
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const n = pts.length * 5;
  const a = [];
  const b = [];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n);
    const t = curve.getTangent(i / n);
    const w = (width / 2) * (1 + Math.sin(i * 1.7) * 0.07 + T.rng.range(-0.05, 0.05));
    a.push([p.x - t.z * w, p.z + t.x * w]);
    b.push([p.x + t.z * w, p.z - t.x * w]);
  }
  return shape(T, a.concat(b.reverse()), color, lift, { sharp: true });
}
export function paving(T, x0, x1, z0, z1, w, d, colors, lift = 0.02, gap = 0.04) {
  let row = 0;
  for (let z = z0; z < z1 - 0.05; z += d) {
    const off = (row++ % 2) * w * 0.5;
    for (let x = x0 - off; x < x1 - 0.05; x += w) {
      const a = Math.max(x0, x) + gap / 2;
      const b = Math.min(x1, x + w) - gap / 2;
      if (b - a < 0.12) continue;
      const g = new THREE.PlaneGeometry(b - a, Math.min(d, z1 - z) - gap);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, mat(T.rng.pick(colors)));
      m.position.set((a + b) / 2, lift, z + Math.min(d, z1 - z) / 2);
      m.castShadow = false;
      m.receiveShadow = true;
      m.userData.noAO = true;
      m.userData.ground = true;
      T.add(m);
    }
  }
}
export function stones(T, pts, r = 0.4, color = C.stoneLight) {
  for (const [x, z] of pts) {
    const m = blob(r * T.rng.range(0.85, 1.15), color, { x, y: 0.0, z, sy: 0.16, amp: 0.1, detail: 2, seed: T.rng.int(1, 6), ry: T.rng.range(0, 6) });
    m.castShadow = false;
    T.add(m);
  }
}

export function waterMesh(T, s, color, o = {}) {
  const pts = [];
  const N = 40;
  const box2 = s.kind === 'box';
  const ring = (k) => {
    const out = [];
    if (box2) {
      const x0 = s.minX - k, x1 = s.maxX + k, z0 = s.minZ - k, z1 = s.maxZ + k;
      return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    }
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      out.push([s.x + Math.cos(a) * ((s.rx || s.r) + k), s.z + Math.sin(a) * ((s.rz || s.r) + k)]);
    }
    return out;
  };
  void pts;
  shape(T, ring(0.14), o.rim || C.mud, 0.034, { sharp: true });
  const surf = groundShape(ring(0), color, 0.05, { sharp: true });
  surf.material = new THREE.MeshLambertMaterial({ color });
  surf.userData.noBatch = true;
  T.addDyn(surf);
  // paler shallows and slow glints
  const cx = box2 ? (s.minX + s.maxX) / 2 : s.x;
  const cz = box2 ? (s.minZ + s.maxZ) / 2 : s.z;
  const rx = box2 ? (s.maxX - s.minX) / 2 : s.rx || s.r;
  const rz = box2 ? (s.maxZ - s.minZ) / 2 : s.rz || s.r;
  const light = '#' + new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.3).getHexString();
  if (!s.tiny) {
    for (let i = 0; i < (o.glints ?? 7); i++) {
      const w = T.rng.range(0.4, 1.1);
      const m = groundShape([[-w, 0], [-w * 0.4, 0.05], [w * 0.5, 0.04], [w, 0], [w * 0.4, -0.05], [-w * 0.5, -0.04]], light, 0.056);
      m.material = mat(light);
      m.position.set(cx + T.rng.range(-0.72, 0.72) * rx, 0.056, cz + T.rng.range(-0.72, 0.72) * rz);
      m.userData.noBatch = true;
      T.addDyn(m);
      T.glints.push({ m, x: m.position.x, ph: T.rng.range(0, 6) });
    }
  }
  return surf;
}

export { prism, slab, vcMat, cone, torus };
