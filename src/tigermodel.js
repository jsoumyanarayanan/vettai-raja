// Realistic tiger: sculpted skinned anatomy, procedural Bengal stripe atlas, shell-texture fur,
// and a quadruped gait engine (walk / trot / rotary gallop, stalk crouch, roar, drowsy, lying).
import * as THREE from 'three';
import { makeSkeleton, tube, blob, merge, rot } from './rig.js';
import { mulberry32, clamp } from './util.js';

// ---------- Stripe atlas (u = around the limb, 0 = top/spine; v = along the limb) ----------
// Atlas rows (v): body 0–0.52, front legs 0.52–0.64, hind legs 0.64–0.78, tail 0.78–0.9, jaw 0.9–0.96, white 0.97+.
const AT = { body: [0, 0.52], front: [0.52, 0.64], hind: [0.64, 0.78], tail: [0.78, 0.9], jaw: [0.9, 0.96] };
function atlas() {
  const W = 1024, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = mulberry32(37);
  const noise = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
  // Body base: rufous spine → orange flanks → cream → white belly (u = 0.5 is belly).
  for (let x = 0; x < W; x++) {
    const d = Math.abs(x / W - 0.5);                     // 0 at belly, 0.5 at spine
    const col = d < 0.1 ? [244, 238, 226] : d < 0.17 ? lerp3([244, 238, 226], [236, 170, 92], (d - 0.1) / 0.07) : lerp3([228, 132, 44], [196, 96, 28], (d - 0.17) / 0.33);
    g.fillStyle = `rgb(${col.map(Math.round)})`; g.fillRect(x, 0, 1, AT.body[1] * H);
  }
  // Face (last ~22% of body v): white cheeks, muzzle and eyebrow spots.
  const fv0 = 0.43 * H, fv1 = AT.body[1] * H;
  const grad = g.createLinearGradient(0, fv0, 0, fv1); grad.addColorStop(0, 'rgba(244,238,226,0)'); grad.addColorStop(1, 'rgba(244,238,226,0.95)');
  g.fillStyle = grad; g.fillRect(W * 0.28, fv0, W * 0.44, fv1 - fv0);
  for (const ux of [0.16, 0.84]) { g.fillStyle = 'rgba(248,244,236,0.95)'; g.beginPath(); g.ellipse(ux * W, 0.468 * H, 22, 14, 0, 0, 7); g.fill(); }
  // Body stripes: tapered, wavy, sometimes forked, running from the spine down each flank.
  const stripe = (v, len, w, side, rr) => {
    g.fillStyle = 'rgba(22,14,10,0.95)';
    const steps = 22, pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = side > 0 ? t * len : 1 - t * len;
      const vv = v + Math.sin(t * 5 + rr * 9) * 0.006 + (noise(t * 7, rr * 13) - 0.5) * 0.004 + t * t * 0.01 * (rr > 0.5 ? 1 : -1);
      const ww = w * (1 - t * 0.85) * (0.7 + noise(t * 3, rr) * 0.6);
      pts.push([u * W, vv * H, ww * H]);
    }
    g.beginPath(); pts.forEach(([x, y, ww], i) => i ? g.lineTo(x, y - ww) : g.moveTo(x, y - ww));
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1] + pts[i][2]); g.closePath(); g.fill();
    if (rr > 0.55) { // fork
      const k = 8 + Math.floor(rr * 6), [x, y, ww] = pts[k];
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + side * 30, y + ww * 3, x + side * 70, y + ww * 5 + 6); g.lineWidth = ww * 1.2; g.strokeStyle = 'rgba(22,14,10,0.9)'; g.stroke();
    }
  };
  for (let v = 0.03; v < 0.405; v += 0.011 + r() * 0.01) for (const side of [1, -1]) {
    if (r() < 0.12) continue;
    stripe(v + (r() - 0.5) * 0.004, 0.26 + r() * 0.14, 0.004 + r() * 0.005, side, r());
  }
  // Face: thin forehead marks at the crown, a few cheek stripes, white cheeks, chin and eyebrow spots.
  g.fillStyle = 'rgba(22,14,10,0.85)';
  for (let i = 0; i < 7; i++) { const du = (i - 3) * 0.018; const x = ((du + 1) % 1) * W; g.fillRect(x - 2, 0.445 * H + Math.abs(i - 3) * 6, 4, 14 - Math.abs(i - 3) * 2); }
  for (const side of [1, -1]) for (let i = 0; i < 3; i++) stripe(0.452 + i * 0.01, 0.12, 0.0022, side, r());
  g.fillStyle = 'rgba(246,242,234,0.96)';
  g.beginPath(); g.ellipse(0.5 * W, 0.49 * H, 0.2 * W, 0.04 * H, 0, 0, 7); g.fill();        // chin and lower cheeks
  for (const ux of [0.3, 0.7]) { g.beginPath(); g.ellipse(ux * W, 0.462 * H, 0.07 * W, 0.016 * H, 0, 0, 7); g.fill(); } // cheek ruffs
  // Legs: orange outside, pale inside, broken horizontal bars.
  const legBand = ([a, b]) => {
    for (let x = 0; x < W; x++) { const inner = Math.abs(x / W - 0.25) < 0.1 || Math.abs(x / W - 0.75) < 0.1 ? 0.45 : 0; g.fillStyle = `rgb(${lerp3([222, 128, 44], [240, 222, 196], inner).map(Math.round)})`; g.fillRect(x, a * H, 1, (b - a) * H); }
    g.fillStyle = 'rgb(214,118,40)'; g.fillRect(0, a * H, W, (b - a) * 0.28 * H);
    for (let v = a + (b - a) * 0.2; v < b - 0.02; v += 0.007 + r() * 0.006) { g.fillStyle = 'rgba(22,14,10,0.9)'; const u0 = r() * 0.4, len = 0.1 + r() * 0.25; g.fillRect(u0 * W, v * H, len * W, 3 + r() * 4); g.fillRect((u0 + 0.5) * W, v * H, len * W * 0.8, 3 + r() * 3); }
    const pg = g.createLinearGradient(0, (b - 0.025) * H, 0, b * H); pg.addColorStop(0, 'rgba(240,222,196,0)'); pg.addColorStop(1, 'rgba(240,222,196,1)'); g.fillStyle = pg; g.fillRect(0, (b - 0.025) * H, W, 0.025 * H);
  };
  legBand(AT.front); legBand(AT.hind);
  // Tail: orange with rings, black tip.
  g.fillStyle = 'rgb(214,118,40)'; g.fillRect(0, AT.tail[0] * H, W, (AT.tail[1] - AT.tail[0]) * H);
  for (let v = AT.tail[0] + 0.012; v < AT.tail[1]; v += 0.011) { g.fillStyle = '#160e0a'; g.fillRect(0, v * H, W, 5 + (v - AT.tail[0]) * 60); }
  g.fillStyle = '#160e0a'; g.fillRect(0, (AT.tail[1] - 0.018) * H, W, 0.018 * H);
  g.fillStyle = 'rgb(242,236,224)'; g.fillRect(0, AT.jaw[0] * H, W, (AT.jaw[1] - AT.jaw[0]) * H);
  g.fillStyle = '#fff'; g.fillRect(0, 0.965 * H, W, 0.035 * H);
  // Fur grain.
  const img = g.getImageData(0, 0, W, 0.96 * H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (noise(i * 0.37, i * 0.11) - 0.5) * 26; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping;
  return t;
}
function lerp3(a, b, t) { t = clamp(t, 0, 1); return a.map((x, i) => x + (b[i] - x) * t); }

// Fur: each shell pushes the skinned surface out along its normal and keeps only "strands".
function furMaterial(map, shell, len) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, metalness: 0, transparent: shell > 0, depthWrite: shell === 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uShell = { value: shell }; sh.uniforms.uLen = { value: len };
    sh.vertexShader = 'uniform float uShell; uniform float uLen;\n' + sh.vertexShader.replace('#include <skinning_vertex>',
      '#include <skinning_vertex>\n transformed += normalize(objectNormal) * uShell * uLen; transformed.y -= uShell * uShell * uLen * 0.35;');
    sh.fragmentShader = 'uniform float uShell;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      if (uShell > 0.0) {
        vec2 cell = floor(vMapUv * vec2(1400.0, 1400.0));
        float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        if (h < uShell * 0.95 + 0.04 || vMapUv.y > 0.965) discard;
      }
      diffuseColor.rgb *= mix(0.55, 1.05, uShell);`);
  };
  m.customProgramCacheKey = () => 'fur' + shell.toFixed(3);
  return m;
}

let ATLAS = null;
export function makeRealTiger(quality) {
  ATLAS ||= atlas();
  const sk = makeSkeleton({
    root: [null, [0, 0.78, -0.55]], spine1: ['root', [0, 0.79, -0.15]], spine2: ['spine1', [0, 0.82, 0.3]],
    neck: ['spine2', [0, 0.87, 0.62]], head: ['neck', [0, 0.93, 0.84]], jaw: ['head', [0, 0.85, 0.94]],
    tail1: ['root', [0, 0.82, -0.82]], tail2: ['tail1', [0, 0.74, -1.06]], tail3: ['tail2', [0, 0.6, -1.3]], tail4: ['tail3', [0, 0.47, -1.52]], tail5: ['tail4', [0, 0.42, -1.76]],
    ...leg('L', 1), ...leg('R', -1),
  });
  function leg(s, x) {
    return {
      ['scap' + s]: ['spine2', [x * 0.17, 0.86, 0.4]], ['hum' + s]: ['scap' + s, [x * 0.18, 0.64, 0.47]], ['rad' + s]: ['hum' + s, [x * 0.17, 0.4, 0.42]], ['fpaw' + s]: ['rad' + s, [x * 0.17, 0.09, 0.44]],
      ['fem' + s]: ['root', [x * 0.17, 0.78, -0.55]], ['tib' + s]: ['fem' + s, [x * 0.18, 0.45, -0.42]], ['meta' + s]: ['tib' + s, [x * 0.17, 0.22, -0.66]], ['hpaw' + s]: ['meta' + s, [x * 0.17, 0.08, -0.62]],
    };
  }
  const W = 0xffffff, P = [];
  // Body from tail root to nose. f = belly sag (below), back = topline lift.
  const body = [
    [-0.9, 0.81, 0.1, 0.1, 0, [['root', 1]]], [-0.8, 0.8, 0.2, 0.22, 0, [['root', 1]]], [-0.64, 0.78, 0.26, 0.28, 0.02, [['root', 1]]],
    [-0.42, 0.76, 0.245, 0.28, 0.06, [['root', 0.5], ['spine1', 0.5]]], [-0.16, 0.755, 0.23, 0.27, 0.16, [['spine1', 1]]],
    [0.1, 0.775, 0.245, 0.31, 0.13, [['spine1', 0.4], ['spine2', 0.6]]], [0.32, 0.8, 0.27, 0.34, 0.08, [['spine2', 1]]],
    [0.5, 0.845, 0.245, 0.3, 0.02, [['spine2', 0.8], ['neck', 0.2]]], [0.64, 0.885, 0.175, 0.185, 0, [['spine2', 0.3], ['neck', 0.7]]],
    [0.74, 0.915, 0.16, 0.165, 0, [['neck', 0.5], ['head', 0.5]]], [0.82, 0.94, 0.175, 0.16, 0, [['head', 1]]],
    [0.92, 0.94, 0.152, 0.142, 0, [['head', 1]]], [1.0, 0.915, 0.112, 0.105, 0.12, [['head', 1]]], [1.07, 0.895, 0.085, 0.078, 0.05, [['head', 1]]],
    [1.12, 0.885, 0.058, 0.052, 0, [['head', 1]]], [1.145, 0.88, 0.02, 0.02, 0, [['head', 1]]],
  ].map(([z, y, rx, ry, f, w]) => ({ p: [0, y, z], rx, ry, f, back: z > 0.8 ? 0.08 : 0, w, c: W }));
  P.push(tube(sk, body, { seg: 26, sub: 3, v0: AT.body[0], v1: AT.body[1] }));
  // Lower jaw.
  P.push(tube(sk, [
    { p: [0, 0.86, 0.9], rx: 0.09, ry: 0.05, w: [['jaw', 1]], c: W }, { p: [0, 0.845, 1.0], rx: 0.075, ry: 0.04, w: [['jaw', 1]], c: W },
    { p: [0, 0.84, 1.08], rx: 0.05, ry: 0.03, w: [['jaw', 1]], c: W }, { p: [0, 0.84, 1.11], rx: 0.02, ry: 0.015, w: [['jaw', 1]], c: W },
  ], { seg: 14, v0: AT.jaw[0], v1: AT.jaw[1] }));
  const V = [0, 0, 1];
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    P.push(tube(sk, [
      { p: [x * 0.12, 0.86, 0.42], rx: 0.09, ry: 0.11, w: [['spine2', 0.5], ['scap' + s, 0.5]], c: W },
      { p: [x * 0.18, 0.66, 0.47], rx: 0.1, ry: 0.12, w: [['hum' + s, 1]], c: W },
      { p: [x * 0.175, 0.42, 0.42], rx: 0.072, ry: 0.088, w: [['hum' + s, 0.5], ['rad' + s, 0.5]], c: W },
      { p: [x * 0.17, 0.24, 0.43], rx: 0.062, ry: 0.07, w: [['rad' + s, 1]], c: W },
      { p: [x * 0.17, 0.11, 0.44], rx: 0.058, ry: 0.06, w: [['rad' + s, 0.5], ['fpaw' + s, 0.5]], c: W },
    ], { seg: 14, up: V, capStart: false, capEnd: false, v0: AT.front[0], v1: AT.front[1] }));
    P.push(tube(sk, [
      { p: [x * 0.17, 0.065, 0.38], rx: 0.07, ry: 0.05, w: [['fpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.058, 0.47], rx: 0.09, ry: 0.06, w: [['fpaw' + s, 1]], c: W },
      { p: [x * 0.17, 0.045, 0.55], rx: 0.07, ry: 0.04, w: [['fpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.04, 0.58], rx: 0.02, ry: 0.02, w: [['fpaw' + s, 1]], c: W },
    ], { seg: 12, v0: AT.front[1] - 0.004, v1: AT.front[1] - 0.002 }));
    P.push(tube(sk, [
      { p: [x * 0.11, 0.8, -0.56], rx: 0.12, ry: 0.17, w: [['root', 0.5], ['fem' + s, 0.5]], c: W },
      { p: [x * 0.175, 0.62, -0.48], rx: 0.12, ry: 0.17, w: [['fem' + s, 1]], c: W },
      { p: [x * 0.18, 0.45, -0.42], rx: 0.075, ry: 0.09, w: [['fem' + s, 0.5], ['tib' + s, 0.5]], c: W },
      { p: [x * 0.175, 0.32, -0.55], rx: 0.06, ry: 0.07, w: [['tib' + s, 1]], c: W },
      { p: [x * 0.17, 0.22, -0.66], rx: 0.05, ry: 0.06, w: [['tib' + s, 0.5], ['meta' + s, 0.5]], c: W },
      { p: [x * 0.17, 0.1, -0.625], rx: 0.046, ry: 0.05, w: [['meta' + s, 0.6], ['hpaw' + s, 0.4]], c: W },
    ], { seg: 14, up: V, capStart: false, capEnd: false, v0: AT.hind[0], v1: AT.hind[1] }));
    P.push(tube(sk, [
      { p: [x * 0.17, 0.06, -0.68], rx: 0.06, ry: 0.045, w: [['hpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.052, -0.6], rx: 0.078, ry: 0.055, w: [['hpaw' + s, 1]], c: W },
      { p: [x * 0.17, 0.042, -0.52], rx: 0.06, ry: 0.036, w: [['hpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.04, -0.5], rx: 0.02, ry: 0.02, w: [['hpaw' + s, 1]], c: W },
    ], { seg: 12, v0: AT.hind[1] - 0.004, v1: AT.hind[1] - 0.002 }));
    // Ears: black backs, white spot ("false eyes"), pale inner.
    P.push(blob(sk, 'head', [x * 0.105, 1.06, 0.8], [0.05, 0.05, 0.018], 0x1a120d, { seg: 10 }));
    P.push(blob(sk, 'head', [x * 0.105, 1.06, 0.79], [0.022, 0.02, 0.012], 0xf2ece0, { seg: 8 }));
    P.push(blob(sk, 'head', [x * 0.1, 1.055, 0.815], [0.035, 0.035, 0.01], 0xe8d6c0, { seg: 8 }));
    // Eyes: amber iris, black pupil, dark rim.
    P.push(blob(sk, 'head', [x * 0.08, 0.99, 1.0], [0.032, 0.024, 0.02], 0x120b07, { seg: 10 }));
    P.push(blob(sk, 'head', [x * 0.081, 0.991, 1.014], [0.025, 0.019, 0.012], 0xe0a81e, { seg: 10 }));
    P.push(blob(sk, 'head', [x * 0.082, 0.991, 1.025], [0.007, 0.013, 0.005], 0x050302, { seg: 8 }));
  }
  P.push(blob(sk, 'head', [0, 0.905, 1.135], [0.034, 0.022, 0.016], 0xa45a52, { seg: 10 })); // nose leather
  P.push(blob(sk, 'head', [0, 0.87, 1.11], [0.07, 0.035, 0.03], 0xf6f2ea, { seg: 10 }));     // white whisker pads
  const tailRings = [[0, 0.82, -0.82, 0.075], [0, 0.74, -1.06, 0.06], [0, 0.6, -1.3, 0.052], [0, 0.47, -1.52, 0.046], [0, 0.42, -1.76, 0.042], [0, 0.42, -1.86, 0.03], [0, 0.42, -1.9, 0.01]];
  const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail5', 'tail5'];
  P.push(tube(sk, tailRings.map(([x, y, z, rr], i) => ({ p: [x, y, z], rx: rr, ry: rr, w: [[tb[i], 1]], c: W })), { seg: 10, capStart: false, v0: AT.tail[0], v1: AT.tail[1] }));

  const geo = merge(P);
  const root = new THREE.Group();
  const base = new THREE.SkinnedMesh(geo, furMaterial(ATLAS, 0, 0)); base.add(sk.root);
  const skel = new THREE.Skeleton(sk.list); base.bind(skel); base.castShadow = true; base.frustumCulled = false; root.add(base);
  const shells = quality?.low ? 5 : 10, furLen = 0.028;
  for (let i = 1; i <= shells; i++) {
    const s = new THREE.SkinnedMesh(geo, furMaterial(ATLAS, i / shells, furLen)); s.bind(skel, base.bindMatrix); s.frustumCulled = false; s.renderOrder = 1 + i; root.add(s);
  }
  // Whiskers.
  const wp = [];
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 0.86 + i * 0.008, z = 1.1; wp.push(x * 0.05, y, z, x * (0.2 + i * 0.01), y + (i - 2.5) * 0.02, z - 0.06); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  const whiskers = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0xf4f0e8, transparent: true, opacity: 0.8 }));
  whiskers.position.sub(sk.bones.head.userData.rest); sk.bones.head.add(whiskers);
  root.scale.setScalar(1.22);

  // ---------- Gait engine ----------
  const B = sk.bones;
  const GAITS = {
    walk: { off: { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 }, duty: 0.65, amp: 0.38, hz: 0.38 },
    trot: { off: { LF: 0, RH: 0, RF: 0.5, LH: 0.5 }, duty: 0.5, amp: 0.55, hz: 0.27 },
    gallop: { off: { LH: 0, RH: 0.1, LF: 0.48, RF: 0.58 }, duty: 0.38, amp: 0.85, hz: 0.155 },
  };
  let phase = 0, t = 0, lie = 0, crouch = 0, jaw = 0, blinkT = 2;
  root.userData.animate = (dt, speed, state, opts = {}) => {
    t += dt;
    const k = Math.min(1, dt * 10);
    const gait = speed < 4.5 ? GAITS.walk : speed < 10 ? GAITS.trot : GAITS.gallop;
    const moving = speed > 0.25;
    phase = (phase + dt * (moving ? 0.4 + speed * gait.hz : 0)) % 1;
    const lying = state === 'captured' || (state === 'drowsy' && opts.drowsyT > 8);
    lie += ((lying ? 1 : 0) - lie) * Math.min(1, dt * 2);
    crouch += ((state === 'stalk' ? 1 : 0) - crouch) * Math.min(1, dt * 4);
    const gal = gait === GAITS.gallop && moving ? 1 : 0;
    // Legs.
    for (const s of ['L', 'R']) for (const fr of ['F', 'H']) {
      const p = (phase + gait.off[s + fr]) % 1, sw = p >= gait.duty, q = sw ? (p - gait.duty) / (1 - gait.duty) : p / gait.duty;
      const A = moving ? gait.amp : 0;
      const a = sw ? -A + 2 * A * (0.5 - 0.5 * Math.cos(Math.PI * q)) : A * (1 - 2 * q);   // + = leg forward
      const lift = sw ? Math.sin(Math.PI * q) : 0;
      const hurt = opts.limp && s === 'L' && fr === 'F' ? 0.45 : 1; // injured left foreleg: short, careful steps
      if (fr === 'F') {
        rot(B['hum' + s], -a * 0.8 * hurt + crouch * 0.35 - lie * 1.3, 0, 0, k);
        rot(B['rad' + s], lift * (0.6 + gal * 0.6) - crouch * 0.5 + lie * 0.2, 0, 0, k);
        rot(B['fpaw' + s], lift * 0.9 + crouch * 0.15 + lie * 1.1, 0, 0, k);
      } else {
        rot(B['fem' + s], -a * 0.75 - crouch * 0.4 - lie * 1.1, 0, 0, k);
        rot(B['tib' + s], -lift * (0.5 + gal * 0.5) + crouch * 0.7 + lie * 1.9, 0, 0, k);
        rot(B['meta' + s], lift * 0.6 - crouch * 0.35 - lie * 0.9, 0, 0, k);
      }
    }
    // Spine: gallop flexion/extension, walk lateral sway, breathing.
    const cyc = Math.sin(phase * Math.PI * 2), breath = Math.sin(t * (lying ? 1.2 : 2.2)) * (lying ? 0.03 : 0.012);
    rot(B.root, gal * cyc * 0.1, moving && !gal ? cyc * 0.06 : 0, lie * 1.25, k);
    rot(B.spine1, -gal * cyc * 0.14 + breath, moving && !gal ? -cyc * 0.05 : 0, 0, k);
    rot(B.spine2, gal * cyc * 0.08 - breath, 0, 0, k);
    const limpDip = opts.limp && moving ? Math.max(0, Math.sin((phase + GAITS.walk.off.LF) * Math.PI * 2)) * 0.035 : 0;
    B.root.position.y = 0.78 - limpDip - crouch * 0.17 - lie * 0.42 + (moving ? Math.abs(Math.cos(phase * Math.PI * 2)) * (0.02 + gal * 0.07) : 0);
    // Head and neck: stabilised, low when stalking, looks at the player, drooping when drowsy.
    const drowsy = state === 'drowsy' && !lying;
    rot(B.neck, (opts.drink ? 0.9 : 0) + crouch * 0.35 + (drowsy ? 0.45 + Math.sin(t * 2) * 0.15 : 0) - (opts.roar ? 0.35 : 0) + lie * 0.25, (opts.lookYaw || 0) * 0.5, 0, k);
    rot(B.head, (moving ? -cyc * 0.05 * (1 + gal) : 0) + (drowsy ? 0.2 : 0) + lie * 0.3, (opts.lookYaw || 0) * 0.4, lie * -0.6, k);
    jaw += ((opts.roar ? 0.7 : state === 'charge' ? 0.45 : gal ? 0.15 + Math.max(0, cyc) * 0.1 : 0.02) - jaw) * Math.min(1, dt * 12);
    rot(B.jaw, jaw, 0, 0, 1);
    // Tail: lagging wave; high in gallop, low twitching tip when stalking, limp when lying.
    const tails = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'];
    tails.forEach((n, i) => {
      const lag = Math.sin(t * (moving ? 3 : 1.4) - i * 0.7) * (0.08 + i * 0.04) * (1 - lie * 0.8);
      const lift = i === 0 ? (gal ? -0.5 : -0.1) + crouch * 0.25 + lie * 0.3 : (crouch && i === 4 ? Math.sin(t * 9) * 0.5 : 0.04 * i);
      rot(B[n], lift, lag, 0, k);
    });
    // Blink (eyes are on the head bone; a quick scale squash reads as a blink).
    if ((blinkT -= dt) < 0) blinkT = lying ? 0.2 : 2 + Math.random() * 4;
  };
  root.userData.bones = B;
  return root;
}
