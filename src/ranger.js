// Officer Vetri: smooth skinned human (~1.78 m) with procedural walk/run/aim/idle animation.
import * as THREE from 'three';
import { makeSkeleton, tube, blob, merge, skinned, rot } from './rig.js';
import { clamp } from './util.js';

const SKIN = 0x8a5536, SHIRT = 0x7d7f45, PANT = 0x4f5530, BELT = 0x3a2a1a, BOOT = 0x1d1a17, CAP = 0x5d6a33, HAIR = 0x141010;

export function makeRanger() {
  const S = {}, sk = makeSkeleton({
    hips: [null, [0, 0.95, 0]], spine: ['hips', [0, 1.08, 0]], chest: ['spine', [0, 1.28, 0]], neck: ['chest', [0, 1.5, 0]], head: ['neck', [0, 1.6, 0]],
    ...side('L', 1), ...side('R', -1),
  });
  function side(s, x) {
    return {
      ['shoulder' + s]: ['chest', [x * 0.09, 1.44, 0]], ['upperArm' + s]: ['shoulder' + s, [x * 0.19, 1.43, 0]], ['foreArm' + s]: ['upperArm' + s, [x * 0.2, 1.16, 0]], ['hand' + s]: ['foreArm' + s, [x * 0.21, 0.9, 0]],
      ['thigh' + s]: ['hips', [x * 0.095, 0.92, 0]], ['shin' + s]: ['thigh' + s, [x * 0.1, 0.51, 0.01]], ['foot' + s]: ['shin' + s, [x * 0.1, 0.09, 0]],
    };
  }
  const F = [0, 0, 1], parts = [];
  // Torso, belt and collar (ring "back" bulge points forward because up = +z).
  parts.push(tube(sk, [
    { p: [0, 0.84, 0], rx: 0.155, ry: 0.11, w: [['hips', 1]], c: PANT },
    { p: [0, 0.95, 0], rx: 0.165, ry: 0.115, w: [['hips', 1]], c: PANT },
    { p: [0, 1.0, 0], rx: 0.152, ry: 0.108, w: [['hips', 0.6], ['spine', 0.4]], c: BELT },
    { p: [0, 1.1, 0.005], rx: 0.145, ry: 0.1, w: [['spine', 1]], c: SHIRT },
    { p: [0, 1.22, 0.01], rx: 0.158, ry: 0.105, back: 0.12, w: [['spine', 0.5], ['chest', 0.5]], c: SHIRT },
    { p: [0, 1.34, 0.005], rx: 0.175, ry: 0.112, back: 0.1, w: [['chest', 1]], c: SHIRT },
    { p: [0, 1.43, -0.005], rx: 0.17, ry: 0.095, w: [['chest', 1]], c: SHIRT },
    { p: [0, 1.49, -0.005], rx: 0.075, ry: 0.065, w: [['chest', 0.6], ['neck', 0.4]], c: SHIRT },
  ], { seg: 20, up: F }));
  // Neck and head (egg-shaped skull, forward jaw).
  parts.push(tube(sk, [
    { p: [0, 1.47, 0], rx: 0.052, ry: 0.055, w: [['neck', 1]], c: SKIN },
    { p: [0, 1.56, 0.01], rx: 0.05, ry: 0.052, w: [['neck', 0.5], ['head', 0.5]], c: SKIN },
    { p: [0, 1.6, 0.025], rx: 0.065, ry: 0.07, back: 0.15, w: [['head', 1]], c: SKIN },
    { p: [0, 1.66, 0.02], rx: 0.078, ry: 0.088, back: 0.1, w: [['head', 1]], c: SKIN },
    { p: [0, 1.73, 0.005], rx: 0.084, ry: 0.098, w: [['head', 1]], c: SKIN },
    { p: [0, 1.79, 0], rx: 0.078, ry: 0.09, w: [['head', 1]], c: HAIR },
    { p: [0, 1.83, -0.005], rx: 0.05, ry: 0.058, w: [['head', 1]], c: HAIR },
    { p: [0, 1.85, -0.005], rx: 0.012, ry: 0.012, w: [['head', 1]], c: HAIR },
  ], { seg: 18, up: F, capStart: false }));
  // Face details: nose, ears, eyes, brows, the classic moustache.
  parts.push(blob(sk, 'head', [0, 1.665, 0.11], [0.016, 0.026, 0.02], SKIN, { seg: 8 }));
  for (const x of [-1, 1]) {
    parts.push(blob(sk, 'head', [x * 0.085, 1.69, 0.0], [0.012, 0.026, 0.018], SKIN, { seg: 6 }));
    parts.push(blob(sk, 'head', [x * 0.033, 1.7, 0.092], [0.013, 0.009, 0.006], 0xf2eee6, { seg: 6 }));
    parts.push(blob(sk, 'head', [x * 0.033, 1.7, 0.097], [0.006, 0.006, 0.004], 0x1a0f0a, { seg: 6 }));
    parts.push(blob(sk, 'head', [x * 0.035, 1.725, 0.094], [0.022, 0.005, 0.006], HAIR, { box: true }));
  }
  parts.push(blob(sk, 'head', [0, 1.638, 0.102], [0.034, 0.008, 0.008], HAIR, { seg: 8 }));
  // Cap with brim.
  parts.push(tube(sk, [
    { p: [0, 1.76, -0.005], rx: 0.092, ry: 0.104, w: [['head', 1]], c: CAP },
    { p: [0, 1.82, -0.008], rx: 0.088, ry: 0.098, w: [['head', 1]], c: CAP },
    { p: [0, 1.865, -0.008], rx: 0.06, ry: 0.07, w: [['head', 1]], c: CAP },
    { p: [0, 1.88, -0.008], rx: 0.01, ry: 0.01, w: [['head', 1]], c: CAP },
  ], { seg: 18, up: F, capStart: false }));
  parts.push(blob(sk, 'head', [0, 1.765, 0.11], [0.085, 0.006, 0.06], CAP, { seg: 12 }));
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    // Arm: short khaki sleeve, bare forearm, flat hand.
    parts.push(tube(sk, [
      { p: [x * 0.16, 1.45, 0], rx: 0.062, ry: 0.06, w: [['chest', 0.5], ['upperArm' + s, 0.5]], c: SHIRT },
      { p: [x * 0.195, 1.36, 0], rx: 0.058, ry: 0.056, w: [['upperArm' + s, 1]], c: SHIRT },
      { p: [x * 0.198, 1.26, 0], rx: 0.05, ry: 0.05, w: [['upperArm' + s, 1]], c: SHIRT },
      { p: [x * 0.2, 1.17, 0], rx: 0.043, ry: 0.044, w: [['upperArm' + s, 0.5], ['foreArm' + s, 0.5]], c: SKIN },
      { p: [x * 0.203, 1.06, 0.005], rx: 0.042, ry: 0.04, w: [['foreArm' + s, 1]], c: SKIN },
      { p: [x * 0.208, 0.93, 0.005], rx: 0.03, ry: 0.028, w: [['foreArm' + s, 0.7], ['hand' + s, 0.3]], c: SKIN },
      { p: [x * 0.21, 0.87, 0.008], rx: 0.02, ry: 0.045, w: [['hand' + s, 1]], c: SKIN },
      { p: [x * 0.21, 0.8, 0.01], rx: 0.018, ry: 0.042, w: [['hand' + s, 1]], c: SKIN },
      { p: [x * 0.21, 0.765, 0.012], rx: 0.012, ry: 0.025, w: [['hand' + s, 1]], c: SKIN },
    ], { seg: 12, up: F, capStart: false }));
    parts.push(blob(sk, 'hand' + s, [x * 0.205, 0.86, 0.045], [0.012, 0.03, 0.012], SKIN, { seg: 6 })); // thumb
    // Leg: trousers into boots, calf bulge, knee.
    parts.push(tube(sk, [
      { p: [x * 0.09, 0.96, 0], rx: 0.088, ry: 0.092, w: [['hips', 0.5], ['thigh' + s, 0.5]], c: PANT },
      { p: [x * 0.095, 0.8, 0.005], rx: 0.085, ry: 0.088, w: [['thigh' + s, 1]], c: PANT },
      { p: [x * 0.1, 0.64, 0.008], rx: 0.07, ry: 0.072, w: [['thigh' + s, 1]], c: PANT },
      { p: [x * 0.1, 0.52, 0.012], rx: 0.058, ry: 0.06, w: [['thigh' + s, 0.5], ['shin' + s, 0.5]], c: PANT },
      { p: [x * 0.1, 0.4, 0.004], rx: 0.058, ry: 0.06, f: 0.12, w: [['shin' + s, 1]], c: PANT },
      { p: [x * 0.1, 0.26, 0.004], rx: 0.048, ry: 0.05, w: [['shin' + s, 1]], c: BOOT },
      { p: [x * 0.1, 0.13, 0.004], rx: 0.05, ry: 0.055, w: [['shin' + s, 0.6], ['foot' + s, 0.4]], c: BOOT },
    ], { seg: 14, up: F, capStart: false }));
    parts.push(tube(sk, [
      { p: [x * 0.1, 0.06, -0.06], rx: 0.048, ry: 0.045, w: [['foot' + s, 1]], c: BOOT },
      { p: [x * 0.1, 0.05, 0.03], rx: 0.052, ry: 0.045, w: [['foot' + s, 1]], c: BOOT },
      { p: [x * 0.1, 0.04, 0.13], rx: 0.045, ry: 0.035, w: [['foot' + s, 1]], c: BOOT },
      { p: [x * 0.1, 0.035, 0.17], rx: 0.02, ry: 0.02, w: [['foot' + s, 1]], c: BOOT },
    ], { seg: 12, up: [0, 1, 0] }));
  }
  // Kit: backpack, radio, water bottle, shoulder patch.
  parts.push(blob(sk, 'chest', [0, 1.28, -0.16], [0.13, 0.17, 0.07], 0x3b4424, { box: true }));
  parts.push(blob(sk, 'hips', [-0.15, 1.0, 0.04], [0.025, 0.05, 0.02], 0x111111, { box: true }));
  parts.push(blob(sk, 'hips', [0.16, 0.97, -0.03], [0.03, 0.06, 0.03], 0x2d5a8a, { seg: 8 }));
  parts.push(blob(sk, 'upperArmL', [0.205, 1.38, 0.0], [0.045, 0.03, 0.04], 0xb33a2a, { seg: 6 }));
  const mesh = skinned(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), sk);
  // Dart rifle held in the right hand (points along the hand's -y, i.e. forward when aiming).
  const gun = new THREE.Group(), gm = new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.5, metalness: 0.4 }), wm = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 });
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), gm); barrel.position.set(0, -0.32, 0.03); gun.add(barrel);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.07), gm); body.position.set(0, -0.06, 0.03); gun.add(body);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.25, 0.08), wm); stock.position.set(0, 0.17, 0.0); gun.add(stock);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), gm); scope.position.set(0, -0.1, 0.085); gun.add(scope);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.012, 0.03, 6), new THREE.MeshBasicMaterial({ color: 0xff3366 })); tip.position.set(0, -0.63, 0.03); gun.add(tip);
  gun.traverse(o => { if (o.isMesh) o.castShadow = true; });
  gun.position.set(-0.21 + 0.21, -0.04, 0.01); sk.bones.handR.add(gun);
  const root = new THREE.Group(); root.add(mesh);
  const B = sk.bones;
  let phase = 0, t = 0, lookT = 0, look = 0;
  let crouch = 0, applied = [];
  root.userData.animate = (dt, speed, aiming, knocked, sneak = false) => {
    for (const [b, v] of applied) b.rotation.x -= v; applied = []; // undo last frame's crouch so smoothing sees clean poses
    t += dt;
    const k = Math.min(1, dt * 12), run = clamp((speed - 2) / 5, 0, 1), moving = speed > 0.15;
    phase += dt * Math.PI * 2 * (moving ? 0.85 + speed * 0.2 : 0);
    const s = Math.sin(phase), c = Math.cos(phase), amp = moving ? 0.42 + 0.45 * run : 0;
    // Legs: hip swing, knee bend during swing phase, ankle follows.
    for (const [side, off] of [['L', 0], ['R', Math.PI]]) {
      const ss = Math.sin(phase + off), cc = Math.cos(phase + off);
      rot(B['thigh' + side], -ss * amp - run * 0.15, 0, 0, k);
      rot(B['shin' + side], moving ? 0.08 + Math.max(0, -cc) * (0.5 + 1.0 * run) : 0.04, 0, 0, k);
      rot(B['foot' + side], moving ? ss * amp * 0.35 - Math.max(0, -cc) * 0.25 : 0, 0, 0, k);
    }
    // Pelvis bob and twist, spine lean and counter-twist, breathing.
    const breath = Math.sin(t * 1.6) * 0.015;
    B.hips.position.y = 0.95 - (moving ? Math.abs(Math.cos(phase)) * (0.02 + 0.04 * run) - 0.01 - 0.05 * run : 0);
    rot(B.hips, 0, moving ? -s * 0.12 : 0, moving ? s * 0.04 : Math.sin(t * 0.7) * 0.015, k);
    rot(B.spine, moving ? 0.05 + 0.22 * run : 0.02, 0, 0, k);
    // Idle glance around every few seconds.
    if ((lookT -= dt) < 0) { lookT = 2 + Math.random() * 3; look = (Math.random() - 0.5) * 1.1; }
    if (aiming) {
      rot(B.chest, -0.05, 0.25, 0, k); rot(B.neck, 0, -0.1, 0, k); rot(B.head, 0.05, -0.12, 0, k);
      rot(B.upperArmR, -1.5, 0.15, 0.05, k); rot(B.foreArmR, -0.15, 0, 0, k); rot(B.handR, 0, 0, 0, k);
      rot(B.upperArmL, -1.35, -0.45, -0.3, k); rot(B.foreArmL, -0.55, 0, 0, k); rot(B.handL, 0, 0, 0, k);
    } else {
      rot(B.chest, breath, moving ? s * 0.14 : 0, 0, k); rot(B.neck, 0, 0, 0, k);
      rot(B.head, moving ? -0.05 * run : 0, moving ? -s * 0.08 : look * 0.6, 0, Math.min(1, dt * 4));
      const armAmp = moving ? 0.35 + 0.45 * run : 0;
      rot(B.upperArmL, s * armAmp, 0, 0.1 + breath, k); rot(B.foreArmL, -(0.15 + 1.1 * run) - (moving ? Math.max(0, s) * 0.3 : 0), 0, 0, k);
      // Right arm carries the rifle across the chest.
      rot(B.upperArmR, -0.35 - s * armAmp * 0.4, 0, -0.18, k); rot(B.foreArmR, -1.15, 0.5, 0, k); rot(B.handR, -0.3, 0, 0.6, k);
    }
    // Sneak crouch: bent knees, lowered hips, forward lean.
    crouch += ((sneak ? 1 : 0) - crouch) * Math.min(1, dt * 8);
    if (crouch > 0.01) {
      B.hips.position.y -= 0.28 * crouch;
      const offs = [[B.spine, 0.45], [B.head, -0.3]];
      for (const side of ['L', 'R']) offs.push([B['thigh' + side], -0.7], [B['shin' + side], 1.0], [B['foot' + side], -0.3]);
      for (const [b, v] of offs) { b.rotation.x += v * crouch; applied.push([b, v * crouch]); }
    }
    root.rotation.x = knocked ? -1.45 : 0; root.position.y = knocked ? 0.25 : 0;
  };
  return root;
}
