import * as THREE from 'three';

// ---------------------------------------------------------------------------------------------
// The look: smooth forms, flat colour. Light falls in two soft-edged tones (lit / shade) rather than
// a gradient, so shapes read like cut paper with volume. We patch three's Lambert model globally so
// every material in the game (static town, characters, particles) shares exactly the same light.
// ---------------------------------------------------------------------------------------------
const chunk = THREE.ShaderChunk;
chunk.lights_lambert_pars_fragment = chunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  `float rawNL = dot( geometryNormal, directLight.direction );
	float dotNL = mix( smoothstep( -0.04, 0.30, rawNL ), saturate( rawNL ), 0.16 );`,
);

const cache = new Map();

export function mat(color, opts = {}) {
  const key = [color, opts.transparent ? 't' + opts.opacity : '', opts.emissive || '', opts.side || 0, opts.map ? opts.map.uuid : '', opts.depthWrite === false ? 'nd' : ''].join('|');
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color, ...opts });
    m.userData.key = key;
    cache.set(key, m);
  }
  return m;
}

export function uniqueMat(color, opts = {}) {
  return new THREE.MeshLambertMaterial({ color, ...opts });
}

// One shared vertex-coloured material does nearly all the drawing.
let vc = null;
export function vcMat() {
  if (!vc) vc = new THREE.MeshLambertMaterial({ vertexColors: true });
  return vc;
}
let vcFade = null;
export function vcFadeMat() {
  if (!vcFade) vcFade = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false });
  return vcFade;
}
let vcDouble = null;
export function vcDoubleMat() {
  if (!vcDouble) vcDouble = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return vcDouble;
}
