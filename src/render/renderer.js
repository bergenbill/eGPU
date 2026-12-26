import * as THREE from 'three';
import './materials.js';
import { clamp, damp, dampAngle, lerp } from '../core/math.js';

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  return renderer;
}

// Sun, sky light and fog. Low-contrast, cool shade, soft warm light: a picture-book afternoon.
export class Lighting {
  constructor(scene) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight('#ffffff', '#99aa77', 1.75);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4e0', 1.75);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.ext = 21;
    const s = this.ext;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 110 });
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.4;
    scene.add(this.sun);
    scene.add(this.sun.target);
    scene.fog = new THREE.Fog('#e0e8e0', 34, 84);
    this.pal = null;
    this._c = new THREE.Color();
    this._d = new THREE.Vector3();
    this._x = new THREE.Vector3();
    this._y = new THREE.Vector3();
  }

  setExtent(s) {
    if (Math.abs(s - this.ext) < 0.5) return;
    this.ext = s;
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  setPalette(pal) {
    this.pal = pal;
    this.scene.background = new THREE.Color(pal.sky);
    this.scene.fog.color.set(pal.fog);
    this.hemi.color.set(pal.hemiSky);
    this.hemi.groundColor.set(pal.hemiGround);
    this.sun.color.set(pal.sun);
  }

  // hour: 6..20
  update(focus, hour, tension = 0) {
    const pal = this.pal;
    const t = clamp((hour - 6) / 14, 0, 1);
    const ang = lerp(-0.95, 0.95, t);
    const dir = this._d.set(Math.sin(ang) * 0.75, 0.62 + Math.sin(t * Math.PI) * 0.45, 0.5).normalize();
    // snap to shadow texels so edges don't crawl while the camera moves
    const texel = (this.ext * 2) / 2048;
    const x = this._x.set(dir.z, 0, -dir.x).normalize();
    const y = this._y.crossVectors(dir, x);
    const a = Math.round((focus.x * x.x + focus.z * x.z) / texel) * texel;
    const b = Math.round((focus.x * y.x + focus.z * y.z) / texel) * texel;
    const c = focus.x * dir.x + focus.z * dir.z;
    const T = this.sun.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(dir, c);
    this.sun.position.copy(T).addScaledVector(dir, 48);
    const eve = clamp((hour - 16) / 3.2, 0, 1);
    const morn = clamp((8 - hour) / 2, 0, 1);
    const warm = Math.max(eve, morn * 0.6);
    this.sun.color.copy(this._c.set(pal.sun).lerp(new THREE.Color('#ffb98a'), warm * 0.75));
    this.sun.intensity = (pal.sunI ?? 1.75) - eve * 0.5 - tension * 0.12;
    this.hemi.intensity = (pal.hemiI ?? 1.75) - eve * 0.35 - tension * 0.14;
    this.scene.background.copy(this._c.set(pal.sky).lerp(new THREE.Color('#eab596'), eve * 0.55));
    this.scene.fog.color.copy(this._c.set(pal.fog).lerp(new THREE.Color('#ecc2a4'), eve * 0.5));
  }
}

// Low, close follow camera. It breathes with what you're doing: leans in while you creep up on somebody,
// pulls back when half the town is after you, sits high and wide behind a stolen bus.
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3();
    this.yaw = 0;
    this.yawTarget = 0;
    this.user = 1; // player's own zoom preference
    this.zoom = 12.5;
    this.pitch = 0.62;
    this.pitchT = 0.62;
    this.mood = { sneak: 0, chase: 0, drive: 0, tension: 0 };
    this.shake = 0;
    this.lookAhead = new THREE.Vector3();
    this.occluders = [];
    this.ray = new THREE.Raycaster();
    this.orbit = false;
    this.orbitT = 0;
    this.focusOn = null; // brief look at something interesting
    this.focusT = 0;
    this._v = new THREE.Vector3();
  }

  snap(p) {
    this.target.copy(p);
    this.lookAhead.set(0, 0, 0);
    this._apply();
  }

  rotate(delta) {
    this.yawTarget += delta;
  }

  peek(pos, t = 1.6) {
    this.focusOn = pos;
    this.focusT = t;
  }

  setMood(sneak, chase, drive, tension, dt) {
    const m = this.mood;
    m.sneak = damp(m.sneak, sneak, 1.6, dt);
    m.chase = damp(m.chase, chase, 1.6, dt);
    m.drive = damp(m.drive, drive, 2.2, dt);
    m.tension = damp(m.tension, tension, 2.5, dt);
  }

  update(dt, focus, vel, input) {
    if (input) {
      if (input.wheel) this.user = clamp(this.user + input.wheel * 0.0022, 0.62, 2.1);
      if (input.wasPressed('BracketLeft', 'Comma')) this.yawTarget += Math.PI / 4;
      if (input.wasPressed('BracketRight', 'Period')) this.yawTarget -= Math.PI / 4;
    }
    if (this.orbit) {
      this.orbitT += dt;
      this.yawTarget = Math.sin(this.orbitT * 0.07) * 0.17; // a gentle sway that keeps the gate and shrine in the picture
    }
    this.yaw = dampAngle(this.yaw, this.yawTarget, 6, dt);
    const m = this.mood;
    const high = clamp(focus.y / 5, 0, 1);
    if (!this.orbit) {
      const base = 12.2 * (1 - m.sneak * 0.13 - m.tension * 0.1 + m.chase * 0.2 + m.drive * 1.1 + high * 0.28);
      this.zoom = damp(this.zoom, base * this.user, 2.6, dt);
      this.pitchT = 0.6 - m.tension * 0.05 + high * 0.1 + m.drive * 0.08;
    }
    this.pitch = damp(this.pitch, this.pitchT, 2, dt);
    if (vel) {
      const k = 0.34 + m.drive * 0.28;
      this.lookAhead.x = damp(this.lookAhead.x, vel.x * k, 2.2, dt);
      this.lookAhead.z = damp(this.lookAhead.z, vel.z * k, 2.2, dt);
    }
    const goal = this._v.copy(focus).add(this.lookAhead);
    if (this.focusT > 0 && this.focusOn) {
      this.focusT -= dt;
      goal.lerp(this.focusOn, 0.4);
    }
    goal.y = focus.y * 0.78;
    this.target.x = damp(this.target.x, goal.x, 5.5, dt);
    this.target.y = damp(this.target.y, goal.y, 4, dt);
    this.target.z = damp(this.target.z, goal.z, 5.5, dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this._apply();
  }

  _apply() {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const d = this.zoom;
    const cam = this.camera;
    const t = this.target;
    cam.position.set(t.x + Math.sin(this.yaw) * cp * d, t.y + sp * d + 0.5, t.z + Math.cos(this.yaw) * cp * d);
    if (this.shake > 0) {
      const s = this.shake * this.shake * 0.3;
      const now = performance.now() * 0.001;
      cam.position.x += Math.sin(now * 71) * s;
      cam.position.y += Math.sin(now * 83 + 1) * s;
      cam.position.z += Math.sin(now * 67 + 2) * s;
    }
    cam.lookAt(t.x, t.y + 0.75, t.z);
  }

  // Buildings between the camera and the action go see-through.
  updateOccluders(points, dt) {
    const cam = this.camera.position;
    const now = new Set();
    this.occT = this.occT || new Map();
    // one sight line per frame, remembered for a moment: cheap, and it doesn't flicker
    this.occI = ((this.occI || 0) + 1) % points.length;
    for (const [o, t] of this.occT) {
      if (t - dt <= 0) this.occT.delete(o);
      else {
        this.occT.set(o, t - dt);
        now.add(o);
      }
    }
    for (const p of [points[this.occI], points[0]]) {
      const dir = this._v.copy(p).sub(cam);
      const dist = dir.length();
      this.ray.set(cam, dir.normalize());
      this.ray.far = dist - 0.4;
      for (const o of this.occluders) {
        if (now.has(o) || !o.userData.box || !this.ray.ray.intersectsBox(o.userData.box)) continue;
        if (this.ray.intersectObject(o, true).length) {
          now.add(o);
          this.occT.set(o, 0.22);
        }
      }
    }
    for (const o of this.occluders) {
      const want = now.has(o) ? 0.2 : 1;
      let cur = o.userData.fade ?? 1;
      if (Math.abs(cur - want) < 0.005) continue;
      cur = damp(cur, want, 9, dt);
      if (Math.abs(cur - want) < 0.02) cur = want;
      o.userData.fade = cur;
      o.traverse((m) => {
        if (!m.isMesh) return;
        m.material.opacity = cur;
        m.material.depthWrite = cur > 0.6;
      });
    }
  }

  forward() {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }
  right() {
    return { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
  }
}
