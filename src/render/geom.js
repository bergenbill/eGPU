import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat, vcMat } from './materials.js';

// Smooth, softly bevelled building blocks. Nothing in this world has a razor edge.

const gcache = new Map();
const memo = (key, make) => {
  let g = gcache.get(key);
  if (!g) gcache.set(key, (g = make()));
  return g;
};
const q = (v) => Math.round(v * 200) / 200;

// Box with a one-step bevel and blended normals: reads as rounded, costs 44 triangles.
export function roundedBoxGeo(w, h, d, r) {
  const hx = w / 2;
  const hy = h / 2;
  const hz = d / 2;
  r = Math.min(r, hx * 0.98, hy * 0.98, hz * 0.98);
  const pos = [];
  const nor = [];
  const idx = [];
  const V = {}; // V[corner][axis] = vertex index
  let n = 0;
  for (let c = 0; c < 8; c++) {
    const sx = c & 1 ? 1 : -1;
    const sy = c & 2 ? 1 : -1;
    const sz = c & 4 ? 1 : -1;
    V[c] = [];
    for (let a = 0; a < 3; a++) {
      pos.push(sx * (a === 0 ? hx : hx - r), sy * (a === 1 ? hy : hy - r), sz * (a === 2 ? hz : hz - r));
      nor.push(a === 0 ? sx : 0, a === 1 ? sy : 0, a === 2 ? sz : 0);
      V[c][a] = n++;
    }
  }
  const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a, b, c) => {
    // wind outwards
    const pa = P(a);
    const nrm = P(b).sub(pa).cross(P(c).sub(pa));
    const mid = P(a).add(P(b)).add(P(c));
    if (nrm.dot(mid) < 0) idx.push(a, c, b);
    else idx.push(a, b, c);
  };
  const quad = (a, b, c, e) => {
    tri(a, b, c);
    tri(a, c, e);
  };
  const bit = [1, 2, 4];
  for (let a = 0; a < 3; a++) {
    const u = bit[(a + 1) % 3];
    const v = bit[(a + 2) % 3];
    for (const s of [0, bit[a]]) quad(V[s][a], V[s | u][a], V[s | u | v][a], V[s | v][a]);
    // the four edges running along axis a
    const b = (a + 1) % 3;
    const c = (a + 2) % 3;
    for (const eb of [0, bit[b]]) for (const ec of [0, bit[c]]) {
      const lo = eb | ec;
      const hi = lo | bit[a];
      quad(V[lo][b], V[hi][b], V[hi][c], V[lo][c]);
    }
  }
  for (let c = 0; c < 8; c++) tri(V[c][0], V[c][1], V[c][2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// Surface of revolution from a [radius, y] profile (bottom to top); creases stay crisp, curves stay smooth.
export function revolveGeo(profile, seg = 16, crease = 0.75) {
  const pos = [];
  const nor = [];
  const idx = [];
  const segN = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const dr = profile[i + 1][0] - profile[i][0];
    const dy = profile[i + 1][1] - profile[i][1];
    const l = Math.hypot(dr, dy) || 1;
    segN.push([dy / l, -dr / l]);
  }
  const ring = (r, y, nr, ny) => {
    const base = pos.length / 3;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
      nor.push(Math.sin(a) * nr, ny, Math.cos(a) * nr);
    }
    return base;
  };
  for (let i = 0; i < profile.length - 1; i++) {
    const n = segN[i];
    const blend = (other) => {
      if (!other || n[0] * other[0] + n[1] * other[1] < crease) return n;
      const x = n[0] + other[0];
      const y = n[1] + other[1];
      const l = Math.hypot(x, y) || 1;
      return [x / l, y / l];
    };
    const na = blend(segN[i - 1]);
    const nb = blend(segN[i + 1]);
    const a = ring(profile[i][0], profile[i][1], na[0], na[1]);
    const b = ring(profile[i + 1][0], profile[i + 1][1], nb[0], nb[1]);
    for (let s = 0; s < seg; s++) {
      if (profile[i][0] > 1e-5) idx.push(a + s, a + s + 1, b + s + 1);
      if (profile[i + 1][0] > 1e-5) idx.push(a + s, b + s + 1, b + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function cylGeo(rt, rb, h, seg, bevel) {
  const b = Math.min(bevel, h * 0.45, Math.max(rt, 0.001) * 0.6, Math.max(rb, 0.001) * 0.6);
  const p = [[0, -h / 2]];
  if (rb > 0.002) p.push([rb - b, -h / 2], [rb - b * 0.3, -h / 2 + b * 0.3], [rb, -h / 2 + b]);
  if (rt > 0.002) p.push([rt, h / 2 - b], [rt - b * 0.3, h / 2 - b * 0.3], [rt - b, h / 2]);
  p.push([0, h / 2]);
  return revolveGeo(p, seg, 0.6);
}

// Lumpy smooth volume used for foliage, rocks, dirt. Deterministic from its seed.
export function blobGeo(seed = 1, amp = 0.16, detail = 3, flat = 0) {
  return memo(`blob${seed}_${amp}_${detail}_${flat}`, () => {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    const s1 = seed * 12.9;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const n =
        Math.sin(v.x * 3.1 + s1) * Math.cos(v.y * 2.7 + s1 * 1.3) * 0.5 +
        Math.sin(v.y * 4.3 - s1 * 0.7) * Math.cos(v.z * 3.9 + s1 * 0.4) * 0.35 +
        Math.sin(v.z * 6.1 + s1 * 2.1) * Math.sin(v.x * 5.7) * 0.2;
      v.multiplyScalar(1 + n * amp);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    // weld-smooth normals: average by position
    const map = new Map();
    const key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const fn = [];
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1);
      c.fromBufferAttribute(p, i + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      fn.push(n);
      for (let k = 0; k < 3; k++) {
        const kk = key(i + k);
        if (!map.has(kk)) map.set(kk, new THREE.Vector3());
        map.get(kk).add(n);
      }
    }
    const nor = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const n = map.get(key(i)).clone().normalize().lerp(fn[Math.floor(i / 3)], flat).normalize();
      nor.set([n.x, n.y, n.z], i * 3);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return g;
  });
}

function place(m, o) {
  if (!o) return m;
  if (o.x !== undefined) m.position.x = o.x;
  if (o.y !== undefined) m.position.y = o.y;
  if (o.z !== undefined) m.position.z = o.z;
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  if (o.shadow === false) m.castShadow = false;
  if (o.order) m.rotation.order = o.order;
  return m;
}

function mk(geo, color, o) {
  const material = color && color.isMaterial ? color : mat(color, o && o.mat);
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function box(w, h, d, color, o = {}) {
  const min = Math.min(w, h, d);
  const r = o.r !== undefined ? o.r : min < 0.035 ? 0 : Math.min(0.045, min * 0.28);
  const geo =
    r > 0
      ? memo(`rb${q(w)}_${q(h)}_${q(d)}_${q(r)}`, () => roundedBoxGeo(w, h, d, r))
      : memo(`b${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`, () => new THREE.BoxGeometry(w, h, d));
  const m = mk(geo, color, o);
  return place(m, o);
}

export function cyl(rt, rb, h, color, o = {}) {
  const big = Math.max(rt, rb);
  const seg = o.seg && o.seg <= 5 && big > 0.12 ? o.seg : Math.max(o.seg || 0, big > 0.35 ? 22 : big > 0.12 ? 16 : 10);
  const bevel = o.bevel !== undefined ? o.bevel : Math.min(0.03, big * 0.25, h * 0.3);
  const geo = memo(`c${q(rt)}_${q(rb)}_${q(h)}_${seg}_${q(bevel)}`, () => cylGeo(rt, rb, h, seg, bevel));
  return place(mk(geo, color, o), o);
}

export function sphere(r, color, o = {}) {
  let geo;
  if (o.lo) geo = blobGeo(o.seed || 1, o.amp ?? 0.12, 3);
  else geo = memo('sph', () => new THREE.SphereGeometry(1, 20, 14));
  const m = mk(geo, color, o);
  m.scale.set(r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1));
  return place(m, o);
}

export function blob(r, color, o = {}) {
  const m = mk(blobGeo(o.seed || 1, o.amp ?? 0.16, o.detail ?? 3, o.flat ?? 0), color, o);
  m.scale.set(r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1));
  return place(m, o);
}

export function cone(r, h, color, o = {}) {
  const seg = o.seg && o.seg <= 5 ? o.seg : Math.max(o.seg || 0, r > 0.3 ? 22 : 14);
  const geo = memo(`k${q(r)}_${q(h)}_${seg}`, () => {
    const b = Math.min(0.03, r * 0.25, h * 0.2);
    return revolveGeo([[0, -h / 2], [r - b, -h / 2], [r, -h / 2 + b * 0.6], [r * 0.1, h / 2 - h * 0.05], [r * 0.05, h / 2 - h * 0.01], [0, h / 2]], seg, 0.6);
  });
  const m = mk(geo, color, o);
  m.scale.set(o.sx || 1, 1, o.sz || 1);
  return place(m, o);
}

// Any vase / lantern / stool shape.
export function revolve(profile, color, o = {}) {
  return place(mk(revolveGeo(profile, o.seg || 18, o.crease ?? 0.72), color, o), o);
}

export function torus(r, t, color, o = {}) {
  const geo = memo(`t${q(r)}_${q(t)}_${o.arc || 0}`, () => new THREE.TorusGeometry(r, t, 8, 24, o.arc || Math.PI * 2));
  return place(mk(geo, color, o), o);
}

export function group(o) {
  return place(new THREE.Group(), o);
}

// Extruded outline (XY) with thickness along Z, softly bevelled.
export function slab(points, depth, color, o = {}) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const bevel = o.bevel ?? 0.02;
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2 + bevel);
  return place(mk(g, color, o), o);
}

// Gable prism, ridge along X.
export function prism(w, h, d, color, o) {
  const geo = memo(`p${q(w)}_${q(h)}_${q(d)}`, () => {
    const s = new THREE.Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, h);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    return g;
  });
  return place(mk(geo, color, o), o);
}

// ------------------------------------------------------------------------------------ merging
const _c = new THREE.Color();
function toColored(mesh, matrix, ao) {
  const src = mesh.geometry;
  const g = src.index ? src.toNonIndexed() : src.clone();
  const hadColor = !!g.attributes.color;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
  g.applyMatrix4(matrix);
  const p = g.attributes.position;
  const cols = new Float32Array(p.count * 3);
  _c.copy(mesh.material.color);
  const useAO = ao && !mesh.userData.noAO;
  for (let i = 0; i < p.count; i++) {
    let r = _c.r;
    let gg = _c.g;
    let b = _c.b;
    if (hadColor) {
      r *= g.attributes.color.getX(i);
      gg *= g.attributes.color.getY(i);
      b *= g.attributes.color.getZ(i);
    }
    if (useAO) {
      // things sit in the world: a touch darker and cooler where they meet the ground
      const y = p.getY(i);
      const k = y < 0.9 ? 0.8 + 0.2 * Math.sqrt(Math.max(0, y) / 0.9) : 1;
      r *= k;
      gg *= k;
      b *= 0.35 + 0.65 * k;
    }
    cols[i * 3] = r;
    cols[i * 3 + 1] = gg;
    cols[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.morphAttributes = {};
  return g;
}

const special = (o) => o.userData.noBatch || o.material.transparent || o.material.map || Array.isArray(o.material) || (o.material.emissive && o.material.emissive.getHex() !== 0) || o.material.side !== THREE.FrontSide;

// Collapse a group of parts into one vertex-coloured mesh (in the group's local space).
export function fuse(root, { ao = false, material } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const geos = [];
  const keep = [];
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    m4.multiplyMatrices(inv, o.matrixWorld);
    if (special(o)) {
      const c = o.clone(false);
      m4.decompose(c.position, c.quaternion, c.scale);
      keep.push(c);
    } else geos.push(toColored(o, m4, ao));
  });
  const out = new THREE.Group();
  out.position.copy(root.position);
  out.quaternion.copy(root.quaternion);
  out.scale.copy(root.scale);
  if (geos.length) {
    const mesh = new THREE.Mesh(mergeGeometries(geos, false), material || vcMat());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
    out.userData.mesh = mesh;
  }
  for (const k of keep) out.add(k);
  for (const g of geos) g.dispose();
  return out;
}

// Bake the static town into a handful of vertex-coloured chunks.
export function bakeStatic(root, target, chunk = 34) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const keep = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (special(o)) {
      keep.push(o);
      return;
    }
    v.setFromMatrixPosition(o.matrixWorld);
    const ground = o.userData.ground ? 'g' : '';
    const key = `${ground}${Math.floor(v.x / chunk)}_${Math.floor(v.z / chunk)}_${o.castShadow ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, { cast: o.castShadow, geos: [] });
    buckets.get(key).geos.push(toColored(o, o.matrixWorld, true));
  });
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    for (const g of b.geos) g.dispose();
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, vcMat());
    m.castShadow = b.cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.userData.baked = true;
    target.add(m);
  }
  for (const o of keep) {
    const wm = o.matrixWorld.clone();
    if (o.parent) o.parent.remove(o);
    o.matrixAutoUpdate = false;
    o.matrix.copy(wm);
    target.add(o);
  }
}

// ------------------------------------------------------------------------------------ ground art
// Crisp hand-cut shapes laid on the ground. `lift` orders the layers.
export function groundShape(points, color, lift = 0.01, o = {}) {
  const shape = new THREE.Shape();
  const n = points.length;
  if (o.sharp) {
    shape.moveTo(points[0][0], -points[0][1]);
    for (let i = 1; i < n; i++) shape.lineTo(points[i][0], -points[i][1]);
  } else {
    // smooth closed curve through the points
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', o.tension ?? 0.5);
    const pts = curve.getPoints(n * (o.div || 5));
    shape.moveTo(pts[0].x, -pts[0].z);
    for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i].x, -pts[i].z);
  }
  const g = new THREE.ShapeGeometry(shape, 4);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat(color));
  m.position.y = lift;
  m.castShadow = false;
  m.receiveShadow = true;
  m.userData.noAO = true;
  m.userData.ground = true;
  return m;
}
