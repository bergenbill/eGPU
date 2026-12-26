import * as THREE from 'three';
import { blobGeo } from '../render/geom.js';

// Evidence. Sticks to clothes and faces for the rest of the day.
export class Stain {
  constructor(rig, zone, color, size = 1) {
    const g = new THREE.Group();
    const m = new THREE.MeshLambertMaterial({ color });
    const seed = 1 + Math.floor(Math.random() * 5);
    const add = (x, y, z, r, flat) => {
      const b = new THREE.Mesh(blobGeo(seed, 0.3, 2), m);
      b.position.set(x, y, z);
      b.scale.set(r, r, flat);
      b.castShadow = false;
      g.add(b);
    };
    let parent;
    if (zone === 'hat') {
      parent = rig.headG;
      add(0, 0.17, 0, 0.09 * size, 0.09 * size);
      add(0, 0.25, 0, 0.055 * size, 0.055 * size);
      add(0.1, 0.09, 0.06, 0.03, 0.03);
    } else if (zone === 'head') {
      parent = rig.headG;
      add(0.01, 0.015, 0.142, 0.062 * size, 0.03);
      add(-0.055, 0.06, 0.12, 0.032 * size, 0.022);
      add(0.05, -0.055, 0.125, 0.028 * size, 0.022);
      add(0.02, -0.1, 0.12, 0.016 * size, 0.018);
    } else if (zone === 'back') {
      parent = rig.pelG;
      const z = -0.15 * (rig.look.wide || 1);
      add(0.03, 0.03, z, 0.085 * size, 0.035);
      add(-0.05, -0.02, z + 0.005, 0.05 * size, 0.03);
    } else {
      parent = zone === 'legs' ? rig.pelG : rig.chestG;
      const z = (zone === 'legs' ? 0.13 : 0.15) * (rig.look.wide || 1) + (rig.look.belly || 0) * 0.8;
      const y = zone === 'legs' ? -0.04 : -0.2;
      const x = (Math.random() - 0.5) * 0.12;
      add(x, y, z, 0.075 * size, 0.03);
      add(x + 0.06, y - 0.05, z - 0.006, 0.035 * size, 0.022);
      add(x - 0.05, y + 0.04, z - 0.004, 0.026 * size, 0.02);
    }
    parent.add(g);
    this.g = g;
    this.m = m;
  }
  remove() {
    if (this.g.parent) this.g.parent.remove(this.g);
    this.m.dispose();
  }
}
