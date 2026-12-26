import * as THREE from 'three';

const T = new THREE.Vector3();
const X = new THREE.Vector3();
const F = new THREE.Vector3();
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();
const tmpC = new THREE.Color();

// A skin of rings swept along a curve and rebuilt every frame. Bodies, limbs, skirts and tails are lofts,
// so they bend and stretch as one continuous surface instead of as jointed blocks.
export class Loft {
  constructor(rings, segs, material, arc = null) {
    this.R = rings;
    this.S = segs;
    this.arc = arc; // [from, to] in radians for open strips (aprons), null = closed
    const cols = arc ? segs + 1 : segs + 1;
    this.cols = cols;
    const n = rings * cols;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.nor = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3).fill(1);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const idx = [];
    for (let r = 0; r < rings - 1; r++) {
      for (let s = 0; s < cols - 1; s++) {
        const a = r * cols + s;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.c = Array.from({ length: rings }, () => new THREE.Vector3());
    this.ax = Array.from({ length: rings }, () => new THREE.Vector3(1, 0, 0));
    this.rx = new Float32Array(rings).fill(0.1);
    this.rz = new Float32Array(rings).fill(0.1);
    this.sin = [];
    this.cos = [];
    for (let s = 0; s < cols; s++) {
      const th = arc ? arc[0] + ((arc[1] - arc[0]) * s) / segs : (s / segs) * Math.PI * 2;
      this.sin.push(Math.sin(th));
      this.cos.push(Math.cos(th));
    }
    this.sq = 1; // <1 squarer cross-section
  }

  // fn(ring, sinTheta(x), cosTheta(z)) -> css colour
  paint(fn) {
    const { cols, R, col } = this;
    for (let r = 0; r < R; r++) {
      for (let s = 0; s < cols; s++) {
        tmpC.set(fn(r, this.sin[s], this.cos[s]));
        const k = (r * cols + s) * 3;
        col[k] = tmpC.r;
        col[k + 1] = tmpC.g;
        col[k + 2] = tmpC.b;
      }
    }
    this.geo.attributes.color.needsUpdate = true;
  }

  commit() {
    const { R, cols, pos, nor, c, ax, rx, rz } = this;
    for (let r = 0; r < R; r++) {
      const lo = Math.max(0, r - 1);
      const hi = Math.min(R - 1, r + 1);
      T.subVectors(c[hi], c[lo]);
      const ds = T.length();
      if (ds > 1e-6) T.divideScalar(ds);
      else T.set(0, 1, 0);
      X.copy(ax[r]).addScaledVector(T, -ax[r].dot(T));
      if (X.lengthSq() < 1e-6) X.set(1, 0, 0);
      X.normalize();
      F.crossVectors(X, T);
      const drx = rx[hi] - rx[lo];
      const drz = rz[hi] - rz[lo];
      const a = Math.max(rx[r], 1e-4);
      const b = Math.max(rz[r], 1e-4);
      for (let s = 0; s < cols; s++) {
        let sn = this.sin[s];
        let cs = this.cos[s];
        const k = (r * cols + s) * 3;
        let px = sn;
        let pz = cs;
        if (this.sq !== 1) {
          px = Math.sign(sn) * Math.pow(Math.abs(sn), this.sq);
          pz = Math.sign(cs) * Math.pow(Math.abs(cs), this.sq);
        }
        pos[k] = c[r].x + X.x * px * a + F.x * pz * b;
        pos[k + 1] = c[r].y + X.y * px * a + F.y * pz * b;
        pos[k + 2] = c[r].z + X.z * px * a + F.z * pz * b;
        // ellipse normal tilted by how fast the radius changes along the curve
        let ex = sn / a;
        let ez = cs / b;
        const l = Math.hypot(ex, ez) || 1;
        ex /= l;
        ez /= l;
        const dr = drx * sn * sn + drz * cs * cs;
        let nx = (X.x * ex + F.x * ez) * ds - T.x * dr;
        let ny = (X.y * ex + F.y * ez) * ds - T.y * dr;
        let nz = (X.z * ex + F.z * ez) * ds - T.z * dr;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nor[k] = nx / nl;
        nor[k + 1] = ny / nl;
        nor[k + 2] = nz / nl;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

// ---- a two-bone limb with rounded ends and a soft bend -------------------------------------
const CAP = 3;
export const LIMB_RINGS = CAP + 11 + CAP;
const U = [0, 0.3, 0.6, 0.76]; // straight part of each bone

export function makeLimb(material, segs = 10) {
  return new Loft(LIMB_RINGS, segs, material);
}

const P = new THREE.Vector3();
export function poseLimb(l, p0, p1, p2, r0, r1, r2, side, tip = r2) {
  const c = l.c;
  let i = CAP;
  const put = (v, r) => {
    c[i].copy(v);
    l.rx[i] = l.rz[i] = r;
    l.ax[i].copy(side);
    i++;
  };
  for (const u of U) put(P.lerpVectors(p0, p1, u), r0 + (r1 - r0) * u);
  A.lerpVectors(p0, p1, 0.76);
  B.lerpVectors(p1, p2, 0.24);
  for (const t of [0.25, 0.5, 0.75]) {
    const k = 1 - t;
    P.set(0, 0, 0).addScaledVector(A, k * k).addScaledVector(p1, 2 * k * t).addScaledVector(B, t * t);
    put(P, r1 * 1.0 + (t > 0.5 ? (r2 - r1) * 0.1 : 0));
  }
  // forearm / shin tapers to the wrist, then opens into a hand or foot
  put(P.lerpVectors(p1, p2, 0.24), r1 + (r2 - r1) * 0.3);
  put(P.lerpVectors(p1, p2, 0.5), r1 + (r2 - r1) * 0.7);
  put(P.lerpVectors(p1, p2, 0.8), r2);
  put(p2, tip);
  // hemispherical caps
  C.subVectors(p0, p1).normalize();
  const end = i;
  for (let k = 0; k < CAP; k++) {
    const a = ((CAP - k) / CAP) * (Math.PI / 2);
    c[k].copy(p0).addScaledVector(C, Math.sin(a) * r0);
    l.rx[k] = l.rz[k] = Math.max(0.0005, Math.cos(a) * r0);
    l.ax[k].copy(side);
  }
  C.subVectors(p2, p1).normalize();
  for (let k = 0; k < CAP; k++) {
    const a = ((k + 1) / CAP) * (Math.PI / 2);
    c[end + k].copy(p2).addScaledVector(C, Math.sin(a) * tip);
    l.rx[end + k] = l.rz[end + k] = Math.max(0.0005, Math.cos(a) * tip);
    l.ax[end + k].copy(side);
  }
  l.commit();
}

// Two-bone IK: returns the middle joint. `hint` is the direction the joint should point.
const D = new THREE.Vector3();
const H = new THREE.Vector3();
export function solveIK(root, tip, l1, l2, hint, outMid) {
  D.subVectors(tip, root);
  let d = D.length();
  const max = (l1 + l2) * 0.999;
  if (d > max) {
    tip.copy(root).addScaledVector(D, max / d);
    D.subVectors(tip, root);
    d = max;
  }
  const min = Math.abs(l1 - l2) + 0.01;
  if (d < min) d = min;
  D.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  H.copy(hint).addScaledVector(D, -hint.dot(D));
  if (H.lengthSq() < 1e-6) H.set(0, 0, 1).addScaledVector(D, -D.z);
  H.normalize();
  outMid.copy(root).addScaledVector(D, a).addScaledVector(H, h);
  return outMid;
}
