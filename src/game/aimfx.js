import * as THREE from 'three';
import { damp } from '../core/math.js';

const MAX = 26;

// The throwing guide: a string of soft dots that lands exactly where the thing will,
// and a ring that closes around whoever is about to have a bad time.
export class AimFx {
  constructor(g) {
    this.g = g;
    const mat = new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.95, depthTest: false, fog: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 10, 8), mat, MAX);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 20;
    this.dots.visible = false;
    g.scene.add(this.dots);
    const ringMat = () => new THREE.MeshBasicMaterial({ color: '#fffaf0', transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.37, 36), ringMat());
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 19;
    this.ring.visible = false;
    g.scene.add(this.ring);
    // little halo under whatever E would touch
    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), ringMat());
    this.halo.rotation.x = -Math.PI / 2;
    this.halo.material.opacity = 0;
    this.halo.material.depthTest = true;
    this.halo.renderOrder = 18;
    g.scene.add(this.halo);
    this.o = new THREE.Object3D();
    this.k = 0;
    this.lock = 0;
    this.last = null;
  }

  update(dt) {
    const g = this.g;
    const p = g.player;
    const arc = p.aiming && p.held ? p.throwArc() : null;
    this.k = damp(this.k, arc ? 1 : 0, 16, dt);
    if (arc) {
      this.dots.visible = true;
      this.ring.visible = true;
      const pts = arc.pts;
      const n = pts.length - 1;
      const o = this.o;
      const shift = (g.time * 1.6) % 1;
      for (let i = 0; i < MAX; i++) {
        const f = Math.min(1, ((i + shift) / MAX) * 1);
        const a = f * n;
        const j = Math.min(n - 1, Math.floor(a));
        if (n > 0) o.position.lerpVectors(pts[Math.max(0, j)], pts[Math.min(n, j + 1)], a - j);
        const s = Math.sin(Math.min(1, f * 1.06) * Math.PI) ** 0.4 * (0.62 + 0.5 * f) * this.k;
        o.scale.setScalar(Math.max(0.001, s));
        o.updateMatrix();
        this.dots.setMatrixAt(i, o.matrix);
      }
      this.dots.instanceMatrix.needsUpdate = true;
      const hot = !!arc.npc;
      const col = !arc.ok ? '#c9b8a4' : hot ? '#ffb25e' : '#fffaf0';
      this.dots.material.color.set(col);
      this.ring.material.color.set(col);
      this.lock = damp(this.lock, hot ? 1 : 0, 12, dt);
      const at = hot ? arc.npc.pos : arc.end;
      this.ring.position.set(at.x, at.y + 0.05, at.z);
      this.ring.scale.setScalar((1 + this.lock * 0.75 + Math.sin(g.time * 9) * 0.05 * (1 + this.lock)) * this.k);
      if (hot && arc.npc !== this.last) g.audio.sfx('lock', null, 0.4);
      this.last = arc.npc;
    } else {
      this.dots.visible = false;
      this.ring.visible = false;
      this.last = null;
    }
    const fi = p.focusInfo;
    let r = 0;
    if (fi && fi.target && !p.aiming && fi.target.pos && ['item', 'fixture', 'use'].includes(fi.kind)) {
      const t = fi.target;
      if (t.type !== 'bus') {
        r = t.r ? t.r + 0.14 : 0.62;
        const gy = g.world.groundAt(t.pos.x, t.pos.z, (t.pos.y || 0) + 0.2, 0.3);
        this.halo.position.set(t.pos.x, Math.min(gy, t.pos.y || 0) + 0.045, t.pos.z);
      }
    }
    this.halo.material.opacity = damp(this.halo.material.opacity, r ? 0.85 : 0, 14, dt);
    if (r) this.halo.scale.setScalar(damp(this.halo.scale.x, r + Math.sin(g.time * 5) * 0.02, 16, dt));
    this.halo.visible = this.halo.material.opacity > 0.02;
  }
}
