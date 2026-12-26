import * as THREE from 'three';
import { box, cyl, sphere, blob, cone, torus, revolve, group, fuse, slab } from '../render/geom.js';

// Heads, hats and shoes. Faces keep to the simple language of a picture book: a good nose, ears, hair as one
// solid shape, eyebrows, and a mouth you only notice when somebody is yelling.

export function buildHead(L, material) {
  const g = group();
  const s = group();
  const skin = L.skin;
  const darker = shade(skin, 0.93);
  s.add(sphere(0.148, skin, { sx: 0.93, sy: 1.06, sz: 1.0, y: 0.012 }));
  s.add(sphere(0.118 * (L.chin || 1), skin, { y: -0.062, z: 0.018, sx: 0.96, sy: 0.82 }));
  // nose
  s.add(sphere(0.031 * (L.nose || 1), darker, { y: -0.012, z: 0.152, sx: 0.85, sy: 1.05, sz: 1.15 }));
  s.add(sphere(0.02 * (L.nose || 1), skin, { y: 0.02, z: 0.144, sy: 1.6 }));
  for (const k of [-1, 1]) {
    s.add(sphere(0.034, darker, { x: k * 0.142, y: -0.008, z: -0.006, sx: 0.5, sy: 1.15 }));
    if (L.cheeks) s.add(sphere(0.026, L.cheeks, { x: k * 0.075, y: -0.035, z: 0.118, sz: 0.35, sy: 0.7 }));
  }
  if (L.stubble) s.add(sphere(0.115, shade(skin, 0.86), { y: -0.068, z: 0.02, sy: 0.76 }));
  if (L.moustache) for (const k of [-1, 1]) s.add(sphere(0.034, L.moustache, { x: k * 0.026, y: -0.047, z: 0.135, sx: 1.15, sy: 0.55, sz: 0.6, rz: k * -0.35 }));
  if (!L.bald) {
    s.add(sphere(0.158, L.hair, { y: 0.036, z: -0.03, sy: 0.98, sx: 0.98 }));
    s.add(sphere(0.12, L.hair, { y: -0.035, z: -0.062, sy: 1.0 }));
    for (const k of [-1, 1]) s.add(sphere(0.036, L.hair, { x: k * 0.128, y: 0.014, z: 0.028, sx: 0.5, sy: 1.3 }));
  } else {
    // a horseshoe of hair round the back
    for (const k of [-1, 1]) s.add(blob(0.05, L.fringe || L.hair, { x: k * 0.122, y: -0.012, z: -0.04, sx: 0.65, sy: 0.95, sz: 1.2, seed: 2 }));
    s.add(blob(0.075, L.fringe || L.hair, { y: -0.025, z: -0.11, sx: 1.35, sy: 0.62, sz: 0.65, seed: 3 }));
    s.add(sphere(0.02, '#fbf3e6', { x: -0.045, y: 0.145, z: 0.045, sy: 0.35, sx: 1.4 })); // shine
  }
  if (L.bun) {
    s.add(sphere(0.062, L.hair, { y: 0.15, z: -0.105 }));
    s.add(cyl(0.007, 0.007, 0.2, '#b9564a', { y: 0.155, z: -0.105, rz: 1.25 }));
  }
  g.add(fuse(s, { material }));
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshLambertMaterial({ color: '#6b2f2b' }));
  mouth.position.set(0, -0.078, 0.122);
  mouth.scale.set(0.034, 0.006, 0.02);
  mouth.visible = false;
  g.add(mouth);
  const browMat = new THREE.MeshLambertMaterial({ color: L.brows || L.hair });
  const browGeo = new THREE.CapsuleGeometry(0.0075, 0.036, 3, 6);
  browGeo.rotateZ(Math.PI / 2);
  const browY = 0.052;
  const brow = (k) => {
    const b = new THREE.Mesh(browGeo, browMat);
    b.position.set(k * 0.05, browY, 0.136);
    b.rotation.order = 'YXZ';
    b.rotation.y = k * 0.35;
    g.add(b);
    return b;
  };
  const hat = group({ y: 0.09 });
  g.add(hat);
  return { group: g, mouth, browL: brow(1), browR: brow(-1), browY, hat };
}

export function shade(hex, k) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return '#' + c.getHexString();
}

export function buildShoe(L, material) {
  const g = group();
  const s = group();
  const c = L.shoe;
  s.add(sphere(0.062, c, { y: -0.03, z: 0.058, sx: 0.92, sy: 0.72, sz: 1.35 }));
  s.add(sphere(0.055, c, { y: -0.028, z: -0.022, sx: 0.88, sy: 0.85, sz: 0.95 }));
  s.add(box(0.108, 0.022, 0.225, shade(c, 0.8), { y: -0.064, z: 0.028, r: 0.01 }));
  if (L.boots) s.add(cyl(L.tallBoots ? 0.082 : 0.074, 0.06, L.tallBoots ? 0.28 : 0.17, c, { y: L.tallBoots ? 0.1 : 0.05, z: -0.012, seg: 14 }));
  g.add(fuse(s, { material }));
  return g;
}

export function dressChest(L, chestG, material) {
  const s = group();
  let any = false;
  if (L.suit || (L.tie && !L.suit)) {
    any = true;
    if (L.suit) {
      s.add(slab([[-0.05, 0.02], [0.05, 0.02], [0, -0.23]], 0.02, '#f3efe6', { z: 0.128, y: -0.03, rx: -0.13, bevel: 0.004 }));
      for (const k of [-1, 1]) s.add(slab([[k * 0.02, 0.01], [k * 0.085, 0.0], [k * 0.075, -0.09], [k * 0.006, -0.25]], 0.022, shade(L.shirt, 0.86), { z: 0.132, y: -0.03, rx: -0.13, bevel: 0.004 }));
    } else {
      for (const k of [-1, 1]) s.add(box(0.075, 0.03, 0.035, shade(L.shirt, 1.08), { x: k * 0.036, y: -0.03, z: 0.098, rz: k * -0.45, rx: -0.3 }));
    }
    s.add(slab([[-0.017, 0], [0.017, 0], [0.028, -0.2], [0, -0.235], [-0.028, -0.2]], 0.018, L.tie, { z: 0.146, y: -0.045, rx: -0.14, bevel: 0.004 }));
    s.add(sphere(0.02, L.tie, { y: -0.042, z: 0.135 }));
  }
  if (L.neckTowel) {
    any = true;
    s.add(torus(0.088, 0.028, L.neckTowel, { y: 0.0, z: 0.004, rx: Math.PI / 2 - 0.2 }));
    for (const k of [-1, 1]) s.add(box(0.06, 0.2, 0.025, L.neckTowel, { x: k * 0.062, y: -0.11, z: 0.132, rz: k * 0.08, rx: -0.12 }));
  }
  if (L.robe && !L.apron) {
    any = true;
    // crossed collar
    for (const k of [-1, 1]) s.add(box(0.034, 0.25, 0.02, k > 0 ? '#fbf8f0' : shade(L.shirt, 0.92), { x: k * 0.034, y: -0.1, z: 0.128 + (k > 0 ? 0.004 : 0), rz: k * -0.42, rx: -0.15 }));
  }
  if (L.badge) {
    any = true;
    s.add(sphere(0.022, '#e5c268', { x: 0.1, y: -0.12, z: 0.135, sz: 0.4 }));
    s.add(box(0.1, 0.025, 0.05, shade(L.shirt, 0.75), { x: 0.16, y: -0.02, z: 0 }));
    s.add(box(0.1, 0.025, 0.05, shade(L.shirt, 0.75), { x: -0.16, y: -0.02, z: 0 }));
  }
  if (any) chestG.add(fuse(s, { material }));
}

// Everything that can sit on a head, whether its rightful owner's or a monkey's. Origin = where it rests.
export function buildHatMesh(kind) {
  const g = group();
  switch (kind) {
    case 'kasa':
      g.add(revolve([[0.3, -0.035], [0.31, -0.022], [0.17, 0.075], [0.05, 0.135], [0, 0.145]], '#dcc07f', { seg: 22 }));
      g.add(revolve([[0.0, 0.07], [0.29, -0.036], [0.3, -0.035]], '#b89a5f', { seg: 22 }));
      g.add(torus(0.17, 0.007, '#b9564a', { y: 0.076, rx: Math.PI / 2 }));
      break;
    case 'eboshi':
      g.add(revolve([[0.0, -0.01], [0.122, 0.0], [0.118, 0.12], [0.1, 0.24], [0.05, 0.29], [0, 0.295]], '#3c3838', { seg: 16, z: -0.02, rx: -0.14 }));
      g.add(torus(0.123, 0.01, '#5a5350', { y: 0.01, z: -0.02, rx: Math.PI / 2 }));
      break;
    case 'hachimaki':
      g.add(torus(0.146, 0.022, '#f2ede1', { y: -0.028, z: -0.01, rx: Math.PI / 2 + 0.12 }));
      g.add(sphere(0.034, '#cf6050', { y: -0.018, z: 0.134, sz: 0.4 }));
      for (const k of [-1, 1]) g.add(box(0.035, 0.12, 0.014, '#f2ede1', { x: k * 0.026, y: -0.075, z: -0.165, rz: k * 0.35, rx: 0.3 }));
      g.add(sphere(0.026, '#f2ede1', { y: -0.018, z: -0.165 }));
      break;
    case 'kerchief':
      g.add(sphere(0.168, '#c9665c', { y: -0.05, z: -0.03, sy: 0.86, sx: 0.98 }));
      g.add(cone(0.075, 0.13, '#b9564a', { y: -0.09, z: -0.2, rx: -2.2 }));
      for (const [x, y, z] of [[0.05, 0.07, 0.07], [-0.07, 0.05, 0.05], [0, 0.09, -0.04], [0.1, 0.0, -0.01], [-0.1, 0.01, -0.06]]) g.add(sphere(0.013, '#f3e6d2', { x, y: y - 0.0, z, sy: 0.6 }));
      break;
    case 'towelHat':
      g.add(box(0.24, 0.045, 0.17, '#f4f0e6', { y: 0.082, r: 0.02 }));
      g.add(box(0.23, 0.04, 0.16, '#ebe5d6', { y: 0.114, z: 0.004, r: 0.018 }));
      g.add(box(0.242, 0.046, 0.025, '#7fa3bf', { y: 0.082, z: 0.05, r: 0.01 }));
      break;
    case 'wig':
      g.add(sphere(0.158, '#38322f', { y: -0.03, z: -0.02, sy: 0.88 }));
      g.add(sphere(0.12, '#38322f', { y: -0.09, z: -0.07 }));
      g.add(blob(0.085, '#423b37', { x: 0.035, y: 0.07, z: 0.085, sx: 1.5, sy: 0.55, sz: 0.8, seed: 4 }));
      g.add(blob(0.05, '#423b37', { x: -0.08, y: 0.045, z: 0.09, sx: 1.1, sy: 0.6, seed: 5 }));
      break;
    case 'policeCap':
      g.add(revolve([[0, 0.0], [0.146, 0.0], [0.146, 0.045], [0.178, 0.085], [0.168, 0.115], [0, 0.128]], '#46536c', { z: -0.01 }));
      g.add(cyl(0.148, 0.148, 0.03, '#2f3950', { y: 0.016, z: -0.01 }));
      g.add(sphere(0.1, '#2c2a2d', { y: 0.0, z: 0.115, sx: 1.15, sy: 0.14, sz: 0.75, rx: 0.2 }));
      g.add(sphere(0.022, '#e5c268', { y: 0.066, z: 0.158, sz: 0.5 }));
      break;
    case 'driverCap':
      g.add(revolve([[0, 0.0], [0.144, 0.0], [0.144, 0.04], [0.17, 0.07], [0.16, 0.098], [0, 0.11]], '#6d8a74', { z: -0.01 }));
      g.add(cyl(0.147, 0.147, 0.026, '#e9e2cf', { y: 0.016, z: -0.01 }));
      g.add(sphere(0.095, '#33302f', { y: 0.0, z: 0.112, sx: 1.15, sy: 0.14, sz: 0.75, rx: 0.2 }));
      break;
    case 'glasses':
      for (const k of [-1, 1]) {
        g.add(torus(0.038, 0.006, '#6b5a4a', { x: k * 0.05, y: -0.092, z: 0.158 }));
        g.add(box(0.006, 0.006, 0.15, '#6b5a4a', { x: k * 0.118, y: -0.085, z: 0.075, ry: k * 0.32 }));
      }
      g.add(box(0.026, 0.006, 0.006, '#6b5a4a', { y: -0.088, z: 0.162 }));
      break;
    case 'sunhat':
      g.add(revolve([[0, 0.12], [0.1, 0.115], [0.135, 0.08], [0.146, 0.0], [0.25, -0.03], [0.255, -0.022], [0.15, 0.012]].reverse(), '#e8dcc2', { seg: 20, crease: 0.4 }));
      g.add(cyl(0.148, 0.15, 0.03, '#8fb377', { y: 0.016 }));
      break;
    case 'sunbonnet':
      g.add(sphere(0.166, '#f0e4d0', { y: -0.035, z: -0.035, sy: 0.9 }));
      g.add(torus(0.17, 0.02, '#d9a8a4', { y: 0.0, z: 0.0, rx: Math.PI / 2 - 0.35 }));
      break;
    case 'crown':
      g.add(cyl(0.12, 0.115, 0.06, '#e9bf4c', { y: 0.05 }));
      for (let i = 0; i < 6; i++) g.add(cone(0.026, 0.075, '#e9bf4c', { x: Math.cos((i / 6) * 6.283) * 0.1, y: 0.11, z: Math.sin((i / 6) * 6.283) * 0.1 }));
      g.add(sphere(0.02, '#c9584a', { y: 0.055, z: 0.118 }));
      break;
    case 'kitsune':
      g.add(sphere(0.1, '#f7f2e6', { x: 0.1, y: 0.02, z: 0.06, sx: 0.5, sy: 1.1, ry: 0.6 }));
      g.add(cone(0.035, 0.09, '#f7f2e6', { x: 0.08, y: 0.13, z: 0.09 }));
      g.add(cone(0.035, 0.09, '#f7f2e6', { x: 0.13, y: 0.13, z: 0.02 }));
      g.add(sphere(0.02, '#c9584a', { x: 0.15, y: 0.0, z: 0.1 }));
      break;
    case 'sakura':
      for (let i = 0; i < 5; i++) g.add(sphere(0.026, '#f2bccb', { x: 0.09 + Math.cos(i * 1.257) * 0.03, y: 0.07 + Math.sin(i * 1.257) * 0.03, z: 0.05, sz: 0.5 }));
      g.add(sphere(0.014, '#ecc860', { x: 0.09, y: 0.07, z: 0.064 }));
      break;
    default:
      break;
  }
  return g;
}
