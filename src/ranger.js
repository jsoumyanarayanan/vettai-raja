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
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.1), gm); pad.position.set(-0.03, -0.06, 0.05); pad.visible = false; sk.bones.handL.add(pad);
  const root = new THREE.Group(); root.add(mesh);
  const B = sk.bones;
  let phase = 0, t = 0, lookT = 0, look = 0;
  let crouch = 0, applied = [], drop = 0, rootX = 0, rootY = 0, swimP = 0;
  root.userData.gun = gun;
  // pose: a named body position layered over the walk cycle (stances, parkour, parachute, seats…); p = its progress 0..1.
  root.userData.animate = (dt, speed, aiming, knocked, sneak = false, pose = null, p = 0, o = {}) => {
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
    let dropT = 0, rxT = knocked ? -1.45 : 0, ryT = knocked ? 0.25 : 0;
    if (pose) [dropT, rxT, ryT] = posed(B, pose, p, o, Math.min(1, dt * (o.fast ? 24 : 12)), t, swimP += dt * 2.2) || [0, rxT, ryT];
    gun.visible = !['seat', 'ride', 'remote', 'board', 'swim'].includes(pose) || (pose === 'board' && p < 0.5) || pose === 'swim';
    pad.visible = pose === 'remote';
    drop += (dropT - drop) * Math.min(1, dt * 10); B.hips.position.y -= drop;
    // Recoil: the shot kicks the shoulders back, the muzzle climbs, then the left hand works the bolt.
    if (o.rec > 0) for (const [b, v] of [[B.chest, -0.16 * o.rec], [B.upperArmR, 0.3 * o.rec], [B.upperArmL, 0.22 * o.rec], [B.head, -0.06 * o.rec]]) { b.rotation.x += v; applied.push([b, v]); }
    // Sneak crouch: bent knees, lowered hips, forward lean.
    crouch += ((sneak && !pose ? 1 : 0) - crouch) * Math.min(1, dt * 8);
    if (crouch > 0.01) {
      B.hips.position.y -= 0.28 * crouch;
      const offs = [[B.spine, 0.45], [B.head, -0.3]];
      for (const side of ['L', 'R']) offs.push([B['thigh' + side], -0.7], [B['shin' + side], 1.0], [B['foot' + side], -0.3]);
      for (const [b, v] of offs) { b.rotation.x += v * crouch; applied.push([b, v * crouch]); }
    }
    const kr = Math.min(1, dt * (pose === 'knock' ? 9 : 7));
    rootX += (rxT - rootX) * kr; rootY += (ryT - rootY) * kr;
    mesh.rotation.x = rootX; mesh.position.y = rootY; // inner mesh, so the owner can still place root anywhere (seat, wall, sky, water)
  };
  return root;
}

// Body positions. Each sets target bone angles (smoothed by k); returns [hip drop, body pitch, body lift] or nothing.
// Conventions: limb x < 0 swings forward/up, shin x > 0 bends the knee, spine x > 0 leans forward, arm z > 0 lifts L out (R mirrored).
function posed(B, pose, p, o, k, t, sw) {
  const R = (b, x, y = 0, z = 0) => rot(B[b], x, y, z, k), S = Math.sin(Math.min(1, p) * Math.PI);
  const arms = (lx, lz, lf, rx, rz, rf) => { R('upperArmL', lx, 0, lz); R('foreArmL', lf); R('upperArmR', rx, 0, -rz); R('foreArmR', rf); R('handL', 0); R('handR', 0); };
  const legs = (lt, ls, rt, rs, spread = 0) => { R('thighL', lt, 0, spread); R('shinL', ls); R('thighR', rt, 0, -spread); R('shinR', rs); R('footL', -(lt + ls) * 0.3); R('footR', -(rt + rs) * 0.3); };
  const tuck = w => { legs(-2.1 * w, 2.3 * w, -2.1 * w, 2.3 * w); R('spine', 0.7 * w); R('chest', 0.3 * w); R('head', 0.5 * w); arms(-1.1 * w, 0.2, -1.3 * w, -1.1 * w, 0.2, -1.3 * w); };
  switch (pose) {
    case 'kneel': { // firing on the right knee, left elbow braced over the left knee
      legs(-1.45, 1.5, 0.15, 1.75); R('footR', 0.7); R('footL', -0.05); R('spine', 0.18); R('hips', 0, 0.35, 0);
      return [0.43, 0, 0];
    }
    case 'prone': { // flat on the ground, rifle along the line of sight, elbows planted
      R('neck', -0.55); R('head', -0.7, -0.05); R('chest', 0, 0.12); R('spine', 0); R('hips', 0, 0, 0);
      R('upperArmR', -2.45, 0.2, -0.25); R('foreArmR', -0.75); R('handR', 0.05);
      R('upperArmL', -2.35, -0.35, 0.05); R('foreArmL', -0.95); R('handL', 0);
      legs(0.02, 0.05, 0.02, 0.12, 0.14); R('footL', 0.6); R('footR', 0.6);
      return [0, 1.5, 0.2];
    }
    case 'reload': { // dip the rifle, left hand to the belt pouch, up to the breech, slap it home
      R('head', 0.35); R('handR', -0.3, 0, 1.0); R('foreArmR', -1.3, 0.6);
      if (p < 0.35) { R('upperArmL', 0.15, 0, 0.12); R('foreArmL', -1.0); }
      else if (p < 0.8) { R('upperArmL', -0.75, 0, -0.45); R('foreArmL', -1.7); }
      else { R('upperArmL', -0.95, 0, -0.55); R('foreArmL', -1.45); }
      return;
    }
    case 'cycle': { R('upperArmL', -1.0, 0, -0.65); R('foreArmL', -1.75); return; } // work the bolt after a shot
    case 'remote': { // drone pilot: controller at the chest, eyes on the screen
      arms(-0.55, -0.35, -1.45, -0.55, 0.35, -1.45); R('head', 0.45); R('neck', 0.2); R('spine', 0.08);
      return;
    }
    case 'place': { // crouch and set the bait down
      legs(-1.6, 2.2, -0.9, 2.3); R('spine', 0.7); R('head', -0.2);
      R('upperArmL', -0.9 * S - 0.3, 0, 0.1); R('foreArmL', -0.2); return [0.5 * S + 0.1, 0, 0];
    }
    case 'knock': { // thrown flat on the back, then roll up onto the feet
      if (p < 0.62) { legs(-0.5, 0.4, -0.2, 0.2); arms(-0.4, 1.0, -0.2, -0.4, 1.0, -0.2); R('head', 0.5); return [0, -1.45, 0.25]; }
      const u = (p - 0.62) / 0.38; legs(-1.6 * (1 - u), 2.0 * (1 - u), -1.0 * (1 - u), 2.2 * (1 - u)); R('spine', 0.6 * (1 - u));
      return [0.45 * (1 - u), -1.45 * (1 - u) * (1 - u), 0.25 * (1 - u)];
    }
    case 'swim': { // one-armed sidestroke, rifle held clear of the water, frog kick
      const c = Math.sin(sw), d = Math.cos(sw);
      R('spine', 0.45); R('neck', -0.25); R('head', -0.35);
      R('upperArmR', -2.7, 0, -0.15); R('foreArmR', -0.55); R('handR', 0.4);
      R('upperArmL', -1.6 - 0.9 * c, 0, 0.3 + 0.9 * Math.max(0, d)); R('foreArmL', -0.4 - 0.6 * Math.max(0, -c));
      legs(-0.6 - 0.5 * c, 0.6 + 0.9 * Math.max(0, c), -0.6 - 0.5 * c, 0.6 + 0.9 * Math.max(0, c), 0.25 + 0.25 * Math.max(0, -c));
      return;
    }
    case 'para': { // hands on the steering toggles, legs hanging; pull a toggle to turn, flare and bend the knees to land
      const st = o.steer || 0, land = o.land || 0, sway = Math.sin(t * 1.3) * 0.08;
      R('upperArmL', -2.75 + Math.max(0, -st) * 1.0 + land * 1.1, 0, 0.35); R('foreArmL', -0.4 - Math.max(0, -st) * 0.9 - land * 0.8);
      R('upperArmR', -2.75 + Math.max(0, st) * 1.0 + land * 1.1, 0, -0.35); R('foreArmR', -0.4 - Math.max(0, st) * 0.9 - land * 0.8);
      legs(-0.2 + sway - land * 0.7, 0.3 + land * 0.9, -0.2 - sway - land * 0.7, 0.35 + land * 0.9, 0.05 * (1 - land));
      R('spine', -0.05); R('head', -0.1);
      return;
    }
    case 'roll': { // parachute landing fall: knees, hip, roll over the shoulder, up again
      tuck(S); B.hips.rotation.x = p < 0.85 ? p / 0.85 * Math.PI * 2 : 0; return [0.55 * S, 0, 0];
    }
    case 'seat': case 'ride': { // driving: hands on the wheel (or bars), knees up, turning into the steer
      const st = o.steer || 0, bike = pose === 'ride';
      legs(-1.45, bike ? 1.2 : 1.5, -1.45, bike ? 1.2 : 1.5, bike ? 0.28 : 0.05);
      R('spine', bike ? 0.35 : 0.06); R('chest', 0, st * 0.15, 0); R('head', bike ? -0.3 : 0, st * 0.3, 0);
      R('upperArmL', bike ? -1.25 : -0.95, 0, -0.12 - st * 0.25); R('foreArmL', bike ? -0.25 : -0.7);
      R('upperArmR', bike ? -1.25 : -0.95, 0, 0.12 - st * 0.25); R('foreArmR', bike ? -0.25 : -0.7);
      return [bike ? 0.1 : 0, 0, 0];
    }
    case 'board': { // grab the frame, step up, swing in and sit (p 0 → 1); alighting plays it backwards
      if (p < 0.5) { const u = p / 0.5; legs(-0.2, 0.1, -1.3 * u, 1.5 * u); R('upperArmL', -2.4 * u, 0, 0.2); R('foreArmL', -0.4); R('spine', 0.2 * u); return; }
      const u = (p - 0.5) / 0.5; legs(-1.45 * u, 1.5 * u, -1.45, 1.5); R('spine', 0.06); arms(-0.95 * u, -0.12, -0.7 * u, -0.95 * u, 0.12, -0.7 * u);
      return;
    }
    case 'trick': return trick(B, R, legs, arms, tuck, p, o, S);
  }
}

function trick(B, R, legs, arms, tuck, p, o, S) {
  const n = o.name || '';
  if (o.kind === 'climb') {
    if (p < 0.42) { // hand over hand up the wall, boots walking the bricks
      const c = Math.sin(p / 0.42 * Math.PI * 4);
      arms(-2.9 + 0.5 * c, 0.15, -0.35 - 0.4 * Math.max(0, c), -2.9 - 0.5 * c, 0.15, -0.35 - 0.4 * Math.max(0, -c));
      legs(-1.2 - 0.5 * c, 1.5, -1.2 + 0.5 * c, 1.5); R('head', -0.4); return [0, 0, 0];
    }
    if (p < 0.68) { arms(-0.2, 0.5, -0.2, -0.2, 0.5, -0.2); legs(-1.7, 2.1, -1.7, 2.1); R('spine', 0.5); R('head', -0.2); return; } // mantle over the top
    const c = (p - 0.68) / 0.32;
    if (c < 0.55) { arms(-0.5, 1.2, -0.3, -0.5, 1.2, -0.3); legs(-0.5, 0.7, -0.4, 0.6); return; } // cat leap down, arms out for balance
    tuck(Math.sin((c - 0.55) / 0.45 * Math.PI)); return; // roll out of the landing
  }
  if (/FLIP|GAINER|SCREWDRIVER/.test(n) && !/VAULT$/.test(n) || n === 'FRONT FLIP VAULT') { tuck(S); return; }
  if (/KONG|MONKEY/.test(n)) { // dive: hands planted ahead, legs tucked through between the arms
    const reach = p < 0.5;
    arms(reach ? -2.2 : -1.2, 0.25, -0.15, reach ? -2.2 : -1.2, 0.25, -0.15);
    legs(reach ? 0.4 : -2.0, reach ? 0.6 : 2.1, reach ? 0.5 : -2.0, reach ? 0.5 : 2.1); R('head', -0.5);
    return;
  }
  if (n === 'DASH VAULT') { legs(-1.5, 0.15, -1.5, 0.15); arms(0.6, 0.3, -0.2, 0.6, 0.3, -0.2); R('spine', -0.25); return; } // feet first, hands push off behind
  if (n === 'JUMP') { legs(-1.0 * S, 1.3 * S, -0.4 * S, 0.9 * S); arms(-0.6 * S, 0.6 * S, -0.5, -0.6 * S, 0.6 * S, -0.5); return; }
  // Side vaults (speed, lazy, kash, reverse): one hand on the obstacle, legs swing over together, free arm out.
  legs(-1.35 * S, 0.15, -1.25 * S, 0.25); R('upperArmL', -0.5, 0, 0.5 * S); R('foreArmL', -0.1); R('upperArmR', -0.4, 0, -1.4 * S); R('foreArmR', -0.3);
  if (p > 0.85) legs(-0.7, 1.0, -0.6, 0.9); // soft landing
}
