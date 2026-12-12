// Procedural low-poly models. Everything is built from primitives so the game ships as one file.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts }));
  return matCache.get(key);
}
const geoCache = new Map();
function box(w, h, d) { const k = `b${w},${h},${d}`; if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d)); return geoCache.get(k); }
function cyl(rt, rb, h, s = 8) { const k = `c${rt},${rb},${h},${s}`; if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, s)); return geoCache.get(k); }
function sph(r, s = 6) { const k = `s${r},${s}`; if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(r, s, Math.max(3, s - 2))); return geoCache.get(k); }

function part(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true;
  parent?.add(m); return m;
}

// --- Tiger -------------------------------------------------------------
let stripeTex = null;
function tigerTexture() {
  if (stripeTex) return stripeTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e8862a'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#f6e7cf'; g.fillRect(0, 48, 128, 16);
  g.fillStyle = '#1b130d';
  for (let i = 0; i < 14; i++) {
    const x = 6 + i * 9 + Math.sin(i * 7) * 2;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 5, 20, x - 1, 40 + (i % 3) * 4); g.lineTo(x + 3, 40); g.quadraticCurveTo(x + 8, 18, x + 4, 0); g.fill();
  }
  stripeTex = new THREE.CanvasTexture(c); stripeTex.colorSpace = THREE.SRGBColorSpace; stripeTex.magFilter = THREE.NearestFilter;
  return stripeTex;
}
export function makeTiger() {
  const root = new THREE.Group();
  const fur = new THREE.MeshLambertMaterial({ map: tigerTexture(), flatShading: true });
  const orange = mat(0xe8862a), white = mat(0xf6e7cf), black = mat(0x1b130d), pink = mat(0xd07a7a);
  const body = part(box(0.9, 0.85, 2.2), fur, 0, 1.05, 0, root);
  const chest = part(box(0.95, 0.95, 0.6), fur, 0, 1.08, 0.95, root);
  const head = new THREE.Group(); head.position.set(0, 1.45, 1.4); root.add(head);
  part(box(0.8, 0.7, 0.7), orange, 0, 0, 0, head);
  part(box(0.5, 0.35, 0.35), white, 0, -0.15, 0.45, head);           // muzzle
  part(box(0.16, 0.1, 0.06), pink, 0, -0.02, 0.63, head);            // nose
  part(box(0.2, 0.2, 0.1), black, -0.27, 0.4, -0.1, head);           // ears
  part(box(0.2, 0.2, 0.1), black, 0.27, 0.4, -0.1, head);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xc8f24a });
  part(box(0.1, 0.07, 0.05), eyeM, -0.18, 0.12, 0.36, head);
  part(box(0.1, 0.07, 0.05), eyeM, 0.18, 0.12, 0.36, head);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) part(box(0.06, 0.25, 0.04), black, s * 0.39, 0.12 - i * 0.2, 0.1 + i * 0.1, head);
  const legs = [];
  for (const [x, z] of [[-0.32, 0.8], [0.32, 0.8], [-0.32, -0.8], [0.32, -0.8]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.9, z); root.add(pivot);
    part(box(0.26, 0.9, 0.3), fur, 0, -0.45, 0, pivot);
    part(box(0.3, 0.12, 0.38), white, 0, -0.88, 0.05, pivot);
    legs.push(pivot);
  }
  const tail = new THREE.Group(); tail.position.set(0, 1.35, -1.1); root.add(tail);
  const t1 = part(box(0.12, 0.12, 1.1), fur, 0, 0, -0.55, tail); t1.rotation.x = -0.35;
  part(box(0.14, 0.14, 0.25), black, 0, 0.42, -1.08, tail);
  root.userData = { legs, tail, head, body };
  root.scale.setScalar(1.15);
  return root;
}
export function animateQuadruped(m, t, speed, state) {
  const { legs, tail, head } = m.userData;
  const f = Math.min(speed, 14) * 0.9 + 1;
  const amp = Math.min(0.9, speed * 0.09);
  legs[0].rotation.x = Math.sin(t * f) * amp; legs[3].rotation.x = Math.sin(t * f) * amp;
  legs[1].rotation.x = Math.sin(t * f + Math.PI) * amp; legs[2].rotation.x = Math.sin(t * f + Math.PI) * amp;
  tail.rotation.y = Math.sin(t * 2.2) * 0.4; tail.rotation.x = state === 'charge' ? -0.5 : 0;
  head.rotation.x = state === 'drowsy' ? 0.5 : state === 'stalk' ? 0.25 : 0;
  m.position.y = state === 'stalk' ? -0.25 : state === 'drowsy' ? -0.15 : 0;
}

// --- People ------------------------------------------------------------
const skin = [0x8d5a3b, 0x6e4329, 0xa86f4a, 0x5c3a24];
const shirts = [0xffffff, 0x2c6fbb, 0xc0392b, 0x16a085, 0xf1c40f, 0x8e44ad, 0xe67e22, 0x34495e];
export function makePerson(role = 'civ', seed = Math.random()) {
  const root = new THREE.Group();
  const pick = (a, o = 0) => a[Math.floor(((seed * 9301 + o * 49297) % 1) * a.length)];
  const sk = mat(pick(skin)), hair = mat(0x111111);
  let top = mat(pick(shirts, 1)), bottom = mat(pick([0xffffff, 0x1f3a5f, 0x3b3b3b, 0x7a5c3a], 2));
  if (role === 'ranger') { top = mat(0x6b7a3a); bottom = mat(0x5a6630); }
  if (role === 'police') { top = mat(0xc9a86a); bottom = mat(0xc9a86a); }
  if (role === 'reporter') { top = mat(0xd8d8d8); bottom = mat(0x222244); }
  if (role === 'pilgrim') { top = mat(0x111111); bottom = mat(0x111111); }
  if (role === 'crpf') { top = mat(0x4b5320); bottom = mat(0x4b5320); }
  const lungi = (role === 'civ' && seed > 0.55) || role === 'pilgrim';
  const legs = [];
  for (const x of [-0.13, 0.13]) {
    const p = new THREE.Group(); p.position.set(x, 0.9, 0); root.add(p);
    part(box(0.2, 0.9, 0.22), lungi ? mat(role === 'pilgrim' ? 0x111111 : 0xf5f5f0) : bottom, 0, -0.45, 0, p);
    part(box(0.2, 0.08, 0.3), mat(0x2b1d12), 0, -0.88, 0.04, p);
    legs.push(p);
  }
  if (lungi) part(box(0.5, 0.6, 0.32), mat(role === 'pilgrim' ? 0x111111 : 0xf5f5f0), 0, 0.62, 0, root);
  part(box(0.5, 0.65, 0.3), top, 0, 1.25, 0, root);
  const arms = [];
  for (const x of [-0.32, 0.32]) {
    const p = new THREE.Group(); p.position.set(x, 1.52, 0); root.add(p);
    part(box(0.14, 0.62, 0.16), top, 0, -0.28, 0, p);
    part(box(0.12, 0.12, 0.12), sk, 0, -0.62, 0, p);
    arms.push(p);
  }
  const head = part(box(0.32, 0.36, 0.32), sk, 0, 1.78, 0, root);
  part(box(0.34, 0.12, 0.34), hair, 0, 0.17, -0.01, head);
  if (role === 'ranger' || role === 'police') part(cyl(0.22, 0.22, 0.1, 8), role === 'ranger' ? mat(0x4b5a26) : mat(0xc9a86a), 0, 0.25, 0, head);
  if (role === 'crpf') { part(box(0.36, 0.1, 0.36), mat(0x2a2a3a), 0.02, 0.22, 0, head); part(box(0.54, 0.5, 0.34), mat(0x2f3a1e), 0, 1.25, 0, root); } // beret + vest
  if (role === 'ranger') { // dart rifle
    const gun = part(box(0.08, 0.1, 0.9), mat(0x222222), 0.05, -0.6, 0.35, arms[1]);
    root.userData.gun = gun;
  }
  if (role === 'reporter') part(box(0.12, 0.25, 0.12), mat(0x111111), 0, -0.7, 0.1, arms[1]); // mic
  root.userData = { ...root.userData, legs, arms, head };
  return root;
}
export function animatePerson(m, t, speed, aiming = false) {
  const { legs, arms } = m.userData;
  const a = Math.min(0.9, speed * 0.12), f = 4 + speed * 0.9;
  legs[0].rotation.x = Math.sin(t * f) * a; legs[1].rotation.x = -Math.sin(t * f) * a;
  arms[0].rotation.x = -Math.sin(t * f) * a * 0.8;
  arms[1].rotation.x = aiming ? -1.45 : Math.sin(t * f) * a * 0.8;
}

// --- Vehicles ----------------------------------------------------------
function wheel(parent, x, y, z, r = 0.35, w = 0.25) {
  const wm = part(cyl(r, r, w, 10), mat(0x161616), x, y, z, parent); wm.rotation.z = Math.PI / 2; return wm;
}
export const VEHICLES = {
  // speeds in m/s, handling = steer rate, hp = durability
  auto: { name: 'Auto', top: 21, accel: 9, handling: 2.4, hp: 60, mass: 1, seats: 'Auto anna-va call pannu' },
  bike: { name: 'Splendor', top: 31, accel: 14, handling: 3.0, hp: 35, mass: 0.6 },
  jeep: { name: 'Forest Jeep', top: 33, accel: 12, handling: 2.0, hp: 140, mass: 1.6 },
  car: { name: 'Taxi', top: 31, accel: 11, handling: 2.1, hp: 90, mass: 1.3 },
  bus: { name: 'City Bus', top: 19, accel: 5, handling: 1.1, hp: 300, mass: 4 },
  bigbus: { name: 'Mofussil Bus', top: 21, accel: 5, handling: 1.0, hp: 300, mass: 4 },
  police: { name: 'Police Car', top: 33, accel: 11, handling: 2.1, hp: 100, mass: 1.3 },
  vet: { name: 'Vet Unit Van', top: 27, accel: 9, handling: 1.9, hp: 110, mass: 1.4 },
  crpf: { name: 'CRPF Truck', top: 23, accel: 7, handling: 1.4, hp: 220, mass: 3 },
};
export function makeVehicle(kind, color) {
  const g = new THREE.Group(); const wheels = [];
  if (kind === 'auto') {
    const y = mat(0xf2c200), blk = mat(0x161616), grn = mat(0x1d7a3a);
    part(box(1.4, 0.5, 2.4), y, 0, 0.55, 0, g);
    part(box(1.4, 0.9, 1.4), y, 0, 1.25, -0.4, g);
    part(box(1.5, 0.12, 2.3), blk, 0, 2.05, -0.1, g);       // canvas top
    part(box(1.45, 0.75, 0.08), mat(0x99ccee, { transparent: true, opacity: 0.6 }), 0, 1.55, 0.85, g);
    part(box(0.12, 0.8, 0.12), blk, -0.65, 1.6, 0.85, g); part(box(0.12, 0.8, 0.12), blk, 0.65, 1.6, 0.85, g);
    part(box(1.42, 0.12, 0.6), grn, 0, 0.85, -1.0, g);
    wheels.push(wheel(g, 0, 0.32, 1.05, 0.32), wheel(g, -0.65, 0.32, -0.85, 0.32), wheel(g, 0.65, 0.32, -0.85, 0.32));
  } else if (kind === 'bike') {
    const c = mat(color ?? 0x1a1a8c);
    part(box(0.25, 0.35, 1.5), c, 0, 0.75, 0, g);
    part(box(0.35, 0.2, 0.7), mat(0x111111), 0, 1.0, -0.2, g);
    part(box(0.7, 0.06, 0.06), mat(0x888888), 0, 1.15, 0.65, g);
    wheels.push(wheel(g, 0, 0.35, 0.7, 0.35, 0.12), wheel(g, 0, 0.35, -0.7, 0.35, 0.12));
  } else if (kind === 'jeep') {
    const c = mat(0x3f5a2a), blk = mat(0x1a1a1a);
    part(box(1.9, 0.8, 3.8), c, 0, 0.9, 0, g);
    for (const [x, z] of [[-0.9, 0.4], [0.9, 0.4], [-0.9, -1.6], [0.9, -1.6]]) part(box(0.07, 0.92, 0.07), blk, x, 1.76, z, g); // open forest-jeep cab
    for (const x of [-0.42, 0.42]) part(box(0.5, 0.65, 0.1), mat(0x2b2b2b), x, 1.6, -0.6, g);
    part(box(1.8, 0.5, 0.1), mat(0x2b2b2b), 0, 1.4, -1.55, g);
    part(cyl(0.17, 0.17, 0.035, 12), blk, -0.42, 1.58, 0.12, g).rotation.x = 1.1; // steering wheel
    part(box(1.8, 0.6, 0.08), mat(0x99ccee, { transparent: true, opacity: 0.5 }), 0, 1.7, 0.42, g);
    part(box(1.95, 0.08, 2.1), blk, 0, 2.22, -0.6, g);
    part(box(0.5, 0.25, 0.2), mat(0xff2222, { emissive: 0x550000 }), -0.4, 2.35, -0.2, g); // beacon
    part(box(0.5, 0.25, 0.2), mat(0x2255ff, { emissive: 0x000055 }), 0.4, 2.35, -0.2, g);
    for (const [x, z] of [[-0.9, 1.2], [0.9, 1.2], [-0.9, -1.2], [0.9, -1.2]]) wheels.push(wheel(g, x, 0.45, z, 0.45, 0.35));
    part(cyl(0.45, 0.45, 0.3, 10), blk, 0, 1.0, -2.0, g).rotation.x = Math.PI / 2; // spare
  } else if (kind === 'police' || kind === 'vet') {
    const body = mat(0xf4f4f4), stripe = mat(kind === 'police' ? 0x1d3f8a : 0x1f7a45);
    part(box(1.8, 0.75, 4.3), body, 0, 0.8, 0, g);
    part(box(1.7, 0.6, 2.2), body, 0, 1.45, -0.3, g);
    part(box(1.72, 0.45, 2.22), mat(0x223344), 0, 1.45, -0.3, g).scale.set(1.01, 0.8, 0.9);
    part(box(1.84, 0.18, 4.32), stripe, 0, 0.85, 0, g);
    part(box(0.45, 0.18, 0.3), mat(0xff2222, { emissive: 0x660000 }), -0.3, 1.85, -0.3, g); part(box(0.45, 0.18, 0.3), mat(0x2255ff, { emissive: 0x000066 }), 0.3, 1.85, -0.3, g);
    for (const [x, z] of [[-0.88, 1.4], [0.88, 1.4], [-0.88, -1.4], [0.88, -1.4]]) wheels.push(wheel(g, x, 0.38, z, 0.38));
  } else if (kind === 'crpf') {
    const olive = mat(0x4b5320), canvas = mat(0x5f6a3a);
    part(box(2.2, 1.6, 2.0), olive, 0, 1.4, 2.4, g);                    // cab
    part(box(2.0, 0.6, 1.6), mat(0x223344), 0, 1.75, 2.5, g).scale.set(1.12, 0.6, 0.9);
    part(box(2.3, 0.5, 4.6), olive, 0, 0.95, -0.9, g);                   // bed
    part(box(2.3, 1.6, 4.6), canvas, 0, 2.0, -0.9, g);                   // canvas cover
    for (const [x, z] of [[-1, 2.3], [1, 2.3], [-1, -1.6], [1, -1.6], [-1, -2.6], [1, -2.6]]) wheels.push(wheel(g, x, 0.5, z, 0.5, 0.35));
  } else if (kind === 'car') {
    const c = mat(color ?? 0xf5f5f5);
    part(box(1.75, 0.6, 4.0), c, 0, 0.7, 0, g);
    part(box(1.6, 0.55, 2.0), c, 0, 1.25, -0.2, g);
    part(box(1.62, 0.45, 2.02), mat(0x223344), 0, 1.25, -0.2, g).scale.set(1.01, 0.8, 0.9);
    for (const [x, z] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) wheels.push(wheel(g, x, 0.35, z));
  } else { // bus
    const isMTC = kind === 'bus';
    const c = mat(isMTC ? 0x2a6ebd : 0xd23b2a), stripe = mat(0xf2f2f2);
    part(box(2.5, 2.6, 10), c, 0, 1.75, 0, g);
    part(box(2.52, 0.6, 9.6), mat(0x223344), 0, 2.3, 0, g);
    part(box(2.54, 0.15, 10), stripe, 0, 1.4, 0, g);
    part(box(2.3, 0.8, 0.1), mat(0x111111), 0, 2.7, 5.0, g); // destination board
    for (const z of [3.3, -3.3]) for (const x of [-1.2, 1.2]) wheels.push(wheel(g, x, 0.55, z, 0.55, 0.4));
  }
  g.userData.wheels = wheels;
  g.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  return g;
}

// Merge a group's meshes into one vertex-coloured mesh: one draw call per vehicle/person.
const bakedMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const geos = [];
  group.traverse(o => {
    if (!o.isMesh || o.material.transparent || o.material.map) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const c = o.material.color, n = g.attributes.position.count, arr = new Float32Array(n * 3);
    const e = o.material.emissive; const boost = e && (e.r + e.g + e.b) > 0 ? 1.4 : 1;
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r * boost; arr[i * 3 + 1] = c.g * boost; arr[i * 3 + 2] = c.b * boost; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    geos.push(g);
  });
  const m = new THREE.Mesh(mergeGeometries(geos), bakedMat);
  m.castShadow = true;
  return m;
}
const personBakeCache = [];
// Cheap crowd person: 8 pre-baked variants reused (geometry shared).
export function makePersonLite(seed) {
  const i = Math.floor(seed * 8);
  if (!personBakeCache[i]) personBakeCache[i] = bake(makePerson(i === 7 ? 'pilgrim' : 'civ', (i + 0.5) / 8 + 0.013)).geometry; // variant 7: Sabarimala season pilgrim in black
  const m = new THREE.Mesh(personBakeCache[i], bakedMat); m.castShadow = false; return m;
}
const vehBakeCache = new Map();
export function makeVehicleBaked(kind, color) {
  const k = kind + (color ?? '');
  if (!vehBakeCache.has(k)) vehBakeCache.set(k, bake(makeVehicle(kind, color)).geometry);
  return new THREE.Mesh(vehBakeCache.get(k), bakedMat);
}

// --- Scenery -----------------------------------------------------------
// Kumki elephant with its mahout.
export function makeElephant() {
  const g = new THREE.Group(), grey = mat(0x6f6a66), dark = mat(0x5a5551);
  const body = part(sph(1, 10), grey, 0, 2.1, 0, g); body.scale.set(1.25, 1.15, 1.9);
  for (const [x, z] of [[-0.75, 1.1], [0.75, 1.1], [-0.75, -1.1], [0.75, -1.1]]) part(cyl(0.38, 0.42, 1.8, 8), dark, x, 0.9, z, g);
  const head = part(sph(0.85, 10), grey, 0, 2.7, 2.0, g); head.scale.set(1, 1.05, 0.95);
  for (const s of [-1, 1]) { const ear = part(sph(0.8, 8), dark, s * 0.95, 2.75, 1.7, g); ear.scale.set(0.12, 1, 0.9); }
  let y = 2.3, z = 2.75;
  for (let i = 0; i < 6; i++) { const r = 0.3 - i * 0.035; const seg = part(cyl(r, r - 0.03, 0.45, 8), grey, 0, y, z, g); seg.rotation.x = 0.15 + i * 0.12; y -= 0.38; z += 0.08; }
  for (const s of [-1, 1]) { const t = part(cyl(0.06, 0.09, 0.8, 6), mat(0xf3eee2), s * 0.32, 2.15, 2.55, g); t.rotation.x = 1.2; }
  part(box(1.6, 0.12, 1.4), mat(0xa0302a), 0, 3.25, 0.2, g);                       // saddle cloth
  const rope = part(box(2.6, 0.08, 0.08), mat(0x7a5a2a), 0, 2.4, 0.9, g); void rope;
  const mahout = makePerson('civ', 0.62); mahout.position.set(0, 3.3, 0.9); mahout.scale.setScalar(0.95); g.add(mahout);
  return g;
}
export function makeGoat(color = 0xf2efe8) {
  const g = new THREE.Group(), c = mat(color);
  part(box(0.35, 0.3, 0.7), c, 0, 0.55, 0, g);
  for (const [x, z] of [[-0.12, 0.25], [0.12, 0.25], [-0.12, -0.25], [0.12, -0.25]]) part(box(0.07, 0.4, 0.07), c, x, 0.2, z, g);
  part(box(0.2, 0.22, 0.3), c, 0, 0.78, 0.42, g); part(box(0.04, 0.15, 0.04), mat(0x4a4038), -0.06, 0.95, 0.38, g); part(box(0.04, 0.15, 0.04), mat(0x4a4038), 0.06, 0.95, 0.38, g);
  return g;
}
export function makeDog() {
  const g = new THREE.Group(), c = mat(0x2b2118), tan = mat(0xb07a3e);
  part(box(0.28, 0.3, 0.75), c, 0, 0.55, 0, g);
  for (const [x, z] of [[-0.1, 0.28], [0.1, 0.28], [-0.1, -0.28], [0.1, -0.28]]) part(box(0.07, 0.42, 0.07), tan, x, 0.21, z, g);
  part(box(0.22, 0.24, 0.32), c, 0, 0.78, 0.45, g); part(box(0.14, 0.12, 0.18), tan, 0, 0.72, 0.65, g);
  part(box(0.06, 0.14, 0.04), c, -0.07, 0.95, 0.4, g); part(box(0.06, 0.14, 0.04), c, 0.07, 0.95, 0.4, g);
  const tail = part(box(0.05, 0.05, 0.35), c, 0, 0.7, -0.5, g); tail.rotation.x = -0.6;
  return g;
}

export function makeTree(kind, rnd) {
  const g = new THREE.Group();
  if (kind === 'palm') {
    const h = 6 + rnd * 4;
    const trunk = part(cyl(0.18, 0.28, h, 6), mat(0x7a5a3a), 0, h / 2, 0, g); trunk.rotation.z = (rnd - 0.5) * 0.2;
    for (let i = 0; i < 7; i++) {
      const leaf = part(box(0.5, 0.08, 3), mat(0x3d8b37), 0, h, 0, g);
      leaf.rotation.y = (i / 7) * Math.PI * 2; leaf.rotation.x = 0.5; leaf.translateZ(1.3);
    }
  } else if (kind === 'scrub') {
    part(sph(1 + rnd, 5), mat(0x4c6b2a), 0, 0.7, 0, g).scale.y = 0.7;
  } else {
    const h = 2.5 + rnd * 2;
    part(cyl(0.25, 0.4, h, 6), mat(0x5b4630), 0, h / 2, 0, g);
    const c = part(sph(2.2 + rnd * 1.5, 6), mat(kind === 'neem' ? 0x2f6b2a : 0x3f7d31), 0, h + 1.2, 0, g);
    c.scale.y = 0.75;
  }
  return g;
}

export function makeLabelSprite(text, color = '#fff', bg = 'rgba(0,0,0,0.55)', scale = 1) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  g.font = 'bold 40px system-ui, sans-serif';
  const w = g.measureText(text).width + 40; c.width = w; c.height = 64;
  g.font = 'bold 40px system-ui, sans-serif'; g.fillStyle = bg; g.beginPath(); if (g.roundRect) g.roundRect(0, 0, w, 64, 14); else g.rect(0, 0, w, 64); g.fill();
  g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 20, 34);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set((w / 64) * 3 * scale, 3 * scale, 1); s.renderOrder = 10;
  return s;
}
