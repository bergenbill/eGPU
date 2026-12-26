// Little head-and-shoulders portraits of everybody, rendered from the real characters at start-up.
import * as THREE from 'three';
import { HumanRig } from '../rig/human.js';
import { AnimalRig } from '../rig/animal.js';
import { NPC_DEFS } from '../actors/npcDefs.js';
import { ITEM_DEFS } from '../world/itemDefs.js';
import { LOOKS } from '../rig/looks.js';
import { fuse } from '../render/geom.js';

const S = 200;
export function makePortraits(renderer) {
  const out = {};
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#c8c0a0', 1.9));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.8);
  sun.position.set(-2, 3, 4);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 30);
  const size = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(S, S, false);
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const shoot = (id, obj, y, dist, bg, look = 0) => {
    scene.background = new THREE.Color(bg);
    scene.add(obj);
    cam.position.set(Math.sin(0.35 + look) * dist, y + 0.08 * dist, Math.cos(0.35 + look) * dist);
    cam.lookAt(0, y, 0);
    renderer.render(scene, cam);
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(renderer.domElement, 0, 0, S, S);
    try {
      out[id] = cv.toDataURL('image/png');
    } catch (e) {
      out[id] = '';
    }
    scene.remove(obj);
  };
  const env = { ground: () => 0, resolve() {}, slippery: false, water: false };
  const bgs = ['#dbe2c4', '#e9d6bd', '#cfdfe0', '#ecd0c6', '#d9e3d8', '#e7dcc0', '#cfd8dc', '#d3d9e4', '#e6d9e0', '#e6e0c8', '#d8e0d0'];
  NPC_DEFS.forEach((d, i) => {
    try {
      const rig = new HumanRig(d.look);
      const hat = LOOKS[d.look].hat;
      if (hat && ITEM_DEFS[hat]) {
        const m = ITEM_DEFS[hat].build({});
        const f = m.isMesh || m.userData.mesh ? m : fuse(m);
        rig.face.hat.add(f);
      }
      for (let k = 0; k < 20; k++) rig.update(0.03, { vx: 0, vz: 0, yaw: 0, act: null, actT: 1, look: 0, env });
      rig.root.updateMatrixWorld(true);
      shoot(d.id, rig.root, rig.J.head.y * rig.s + 0.02, 2.35, bgs[i % bgs.length]);
    } catch (e) {
      console.warn('portrait', d.id, e);
    }
  });
  for (const id of ['monkey', 'raccoon']) {
    try {
      const rig = new AnimalRig(id);
      for (let k = 0; k < 20; k++) rig.update(0.03, { mode: 'move', vx: 0, vz: 0, vy: 0, yaw: 0, grounded: true, ground: () => 0 });
      rig.root.updateMatrixWorld(true);
      shoot(id, rig.root, id === 'monkey' ? 0.5 : 0.42, 2.9, id === 'monkey' ? '#ecd9bf' : '#cfd9d2');
    } catch (e) {
      console.warn('portrait', id, e);
    }
  }
  renderer.setPixelRatio(pr);
  renderer.setSize(size.x, size.y, false);
  return out;
}
