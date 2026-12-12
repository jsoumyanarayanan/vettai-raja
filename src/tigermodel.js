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
    const col = d < 0.1 ? [242, 236, 222] : d < 0.18 ? lerp3([242, 236, 222], [230, 168, 96], (d - 0.1) / 0.08) : d < 0.4 ? lerp3([222, 120, 34], [196, 92, 22], (d - 0.18) / 0.22) : lerp3([196, 92, 22], [142, 58, 16], (d - 0.4) / 0.1); // cream belly → orange flanks → rusty spine
    g.fillStyle = `rgb(${col.map(Math.round)})`; g.fillRect(x, 0, 1, AT.body[1] * H);
  }
  // Face (last ~22% of body v): white cheeks, muzzle and eyebrow spots.
  const fv0 = 0.43 * H, fv1 = AT.body[1] * H;
  const grad = g.createLinearGradient(0, fv0, 0, fv1); grad.addColorStop(0, 'rgba(244,238,226,0)'); grad.addColorStop(1, 'rgba(244,238,226,0.95)');
  g.fillStyle = grad; g.fillRect(W * 0.28, fv0, W * 0.44, fv1 - fv0);
  for (const ux of [0.16, 0.84]) { g.fillStyle = 'rgba(248,244,236,0.95)'; g.beginPath(); g.ellipse(ux * W, 0.468 * H, 22, 14, 0, 0, 7); g.fill(); }
  // Body stripes: tapered, wavy, sometimes forked, running from the spine down each flank.
  const stripe = (v, len, w, side, rr) => {
    g.fillStyle = 'rgba(12,8,6,0.97)';
    const steps = 26, pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = side > 0 ? t * len : 1 - t * len;
      const vv = v + Math.sin(t * 5 + rr * 9) * 0.006 + (noise(t * 7, rr * 13) - 0.5) * 0.004 + t * t * 0.01 * (rr > 0.5 ? 1 : -1);
      const ww = w * (1 - t * 0.9) * (0.45 + noise(t * 5, rr) * 0.9) * (noise(t * 11, rr * 3) < 0.12 ? 0.15 : 1); // irregular, sometimes broken
      pts.push([u * W, vv * H, ww * H]);
    }
    g.beginPath(); pts.forEach(([x, y, ww], i) => i ? g.lineTo(x, y - ww) : g.moveTo(x, y - ww));
    for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0], pts[i][1] + pts[i][2]); g.closePath(); g.fill();
    if (rr < 0.35) { // double loop: a second thin stripe beside the first, joined at the spine
      g.beginPath(); pts.slice(0, 14).forEach(([x, y, ww], i) => { const yy = y + ww * 2.6 + 3; i ? g.lineTo(x, yy) : g.moveTo(x, yy); }); g.lineWidth = 2.2; g.strokeStyle = 'rgba(12,8,6,0.9)'; g.stroke();
    }
    if (rr > 0.55) { // fork
      const k = 8 + Math.floor(rr * 6), [x, y, ww] = pts[k];
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + side * 30, y + ww * 3, x + side * 70, y + ww * 5 + 6); g.lineWidth = ww * 1.2; g.strokeStyle = 'rgba(22,14,10,0.9)'; g.stroke();
    }
  };
  for (let v = 0.03; v < 0.405; v += 0.008 + r() * 0.008) for (const side of [1, -1]) {
    if (r() < 0.1) continue;
    stripe(v + (r() - 0.5) * 0.004, 0.22 + r() * 0.2, 0.0028 + r() * 0.0042, side, r());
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
    const pg = g.createLinearGradient(0, (b - 0.02) * H, 0, b * H); pg.addColorStop(0, 'rgba(226,190,140,0)'); pg.addColorStop(1, 'rgba(226,190,140,0.55)'); g.fillStyle = pg; g.fillRect(0, (b - 0.025) * H, W, 0.025 * H);
  };
  legBand(AT.front); legBand(AT.hind);
  // Tail: orange with rings, black tip.
  g.fillStyle = 'rgb(214,118,40)'; g.fillRect(0, AT.tail[0] * H, W, (AT.tail[1] - AT.tail[0]) * H);
  for (let v = AT.tail[0] + 0.012; v < AT.tail[1]; v += 0.011) { g.fillStyle = '#160e0a'; g.fillRect(0, v * H, W, 5 + (v - AT.tail[0]) * 60); }
  g.fillStyle = '#160e0a'; g.fillRect(0, (AT.tail[1] - 0.018) * H, W, 0.018 * H);
  g.fillStyle = 'rgb(242,236,224)'; g.fillRect(0, AT.jaw[0] * H, W, (AT.jaw[1] - AT.jaw[0]) * H);
  g.fillStyle = '#fff'; g.fillRect(0, 0.965 * H, W, 0.035 * H);
  // Fur grain (soft, so the coat reads as fur rather than noise).
  const img = g.getImageData(0, 0, W, 0.96 * H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (noise(i * 0.37, i * 0.11) - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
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
    sh.fragmentShader = 'uniform float uShell;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);
      gl_FragColor.rgb += rim * vec3(0.32, 0.2, 0.1) * (0.6 + uShell);`).replace('#include <map_fragment>', `#include <map_fragment>
      if (uShell > 0.0) {
        vec2 cell = floor(vMapUv * vec2(1400.0, 1400.0));
        float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        if (h < uShell * 0.9 + 0.08 || vMapUv.y > 0.965) discard;
      }
      diffuseColor.rgb *= mix(0.72, 1.06, uShell);`);
  };
  m.customProgramCacheKey = () => 'fur' + shell.toFixed(3);
  return m;
}

let ATLAS = null;
export function makeRealTiger(quality) {
  ATLAS ||= atlas();
  const sk = makeSkeleton({
    root: [null, [0, 0.78, -0.55]], spine1: ['root', [0, 0.79, -0.15]], spine2: ['spine1', [0, 0.82, 0.3]],
    neck: ['spine2', [0, 0.85, 0.62]], head: ['neck', [0, 0.85, 0.85]], jaw: ['head', [0, 0.775, 0.95]],
    earL: ['head', [0.1, 0.95, 0.79]], earR: ['head', [-0.1, 0.95, 0.79]],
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
    [-0.42, 0.765, 0.25, 0.29, 0.07, [['root', 0.5], ['spine1', 0.5]]], [-0.16, 0.76, 0.235, 0.29, 0.17, [['spine1', 1]]],
    [0.1, 0.79, 0.255, 0.335, 0.15, [['spine1', 0.4], ['spine2', 0.6]]], [0.32, 0.83, 0.29, 0.38, 0.1, [['spine2', 1]]],
    [0.46, 0.87, 0.255, 0.33, 0.04, [['spine2', 0.85], ['neck', 0.15]]], [0.6, 0.85, 0.185, 0.205, 0, [['spine2', 0.3], ['neck', 0.7]]],
    [0.71, 0.845, 0.17, 0.175, 0, [['neck', 0.5], ['head', 0.5]]], [0.8, 0.862, 0.165, 0.152, 0, [['head', 1]]],
    [0.9, 0.86, 0.148, 0.136, 0, [['head', 1]]], [0.98, 0.835, 0.118, 0.1, 0.1, [['head', 1]]], [1.05, 0.815, 0.094, 0.08, 0.05, [['head', 1]]],
    [1.1, 0.806, 0.066, 0.056, 0, [['head', 1]]], [1.125, 0.8, 0.022, 0.022, 0, [['head', 1]]],
  ].map(([z, y, rx, ry, f, w]) => ({ p: [0, y, z], rx, ry, f, back: z > 0.78 ? 0.07 : z > 0.4 && z < 0.55 ? 0.03 : 0, w, c: W })); // forehead + shoulder-blade hump
  P.push(tube(sk, body, { seg: 26, sub: 3, v0: AT.body[0], v1: AT.body[1] }));
  // Lower jaw.
  P.push(tube(sk, [
    { p: [0, 0.78, 0.9], rx: 0.095, ry: 0.05, w: [['jaw', 1]], c: W }, { p: [0, 0.765, 1.0], rx: 0.08, ry: 0.04, w: [['jaw', 1]], c: W },
    { p: [0, 0.76, 1.07], rx: 0.055, ry: 0.03, w: [['jaw', 1]], c: W }, { p: [0, 0.76, 1.1], rx: 0.022, ry: 0.015, w: [['jaw', 1]], c: W },
  ], { seg: 14, v0: AT.jaw[0], v1: AT.jaw[1] }));
  const V = [0, 0, 1];
  for (const [s, x] of [['L', 1], ['R', -1]]) {
    P.push(tube(sk, [
      { p: [x * 0.12, 0.86, 0.42], rx: 0.09, ry: 0.11, w: [['spine2', 0.5], ['scap' + s, 0.5]], c: W },
      { p: [x * 0.18, 0.66, 0.47], rx: 0.115, ry: 0.14, w: [['hum' + s, 1]], c: W },
      { p: [x * 0.175, 0.42, 0.42], rx: 0.088, ry: 0.1, w: [['hum' + s, 0.5], ['rad' + s, 0.5]], c: W },
      { p: [x * 0.17, 0.24, 0.43], rx: 0.078, ry: 0.084, w: [['rad' + s, 1]], c: W },
      { p: [x * 0.17, 0.11, 0.44], rx: 0.07, ry: 0.07, w: [['rad' + s, 0.5], ['fpaw' + s, 0.5]], c: W },
    ], { seg: 14, up: V, capStart: false, capEnd: false, v0: AT.front[0], v1: AT.front[1] }));
    P.push(tube(sk, [
      { p: [x * 0.17, 0.07, 0.38], rx: 0.085, ry: 0.06, w: [['fpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.06, 0.48], rx: 0.094, ry: 0.06, w: [['fpaw' + s, 1]], c: W },
      { p: [x * 0.17, 0.048, 0.56], rx: 0.085, ry: 0.045, w: [['fpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.04, 0.6], rx: 0.024, ry: 0.02, w: [['fpaw' + s, 1]], c: W },
    ], { seg: 12, v0: AT.front[1] - 0.016, v1: AT.front[1] - 0.006 })); // tawny toes
    P.push(tube(sk, [
      { p: [x * 0.11, 0.8, -0.56], rx: 0.12, ry: 0.17, w: [['root', 0.5], ['fem' + s, 0.5]], c: W },
      { p: [x * 0.175, 0.62, -0.48], rx: 0.13, ry: 0.19, w: [['fem' + s, 1]], c: W },
      { p: [x * 0.18, 0.45, -0.42], rx: 0.075, ry: 0.09, w: [['fem' + s, 0.5], ['tib' + s, 0.5]], c: W },
      { p: [x * 0.175, 0.32, -0.55], rx: 0.06, ry: 0.07, w: [['tib' + s, 1]], c: W },
      { p: [x * 0.17, 0.22, -0.66], rx: 0.05, ry: 0.06, w: [['tib' + s, 0.5], ['meta' + s, 0.5]], c: W },
      { p: [x * 0.17, 0.1, -0.625], rx: 0.046, ry: 0.05, w: [['meta' + s, 0.6], ['hpaw' + s, 0.4]], c: W },
    ], { seg: 14, up: V, capStart: false, capEnd: false, v0: AT.hind[0], v1: AT.hind[1] }));
    P.push(tube(sk, [
      { p: [x * 0.17, 0.06, -0.68], rx: 0.06, ry: 0.045, w: [['hpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.052, -0.6], rx: 0.078, ry: 0.055, w: [['hpaw' + s, 1]], c: W },
      { p: [x * 0.17, 0.042, -0.52], rx: 0.06, ry: 0.036, w: [['hpaw' + s, 1]], c: W }, { p: [x * 0.17, 0.04, -0.5], rx: 0.02, ry: 0.02, w: [['hpaw' + s, 1]], c: W },
    ], { seg: 12, v0: AT.hind[1] - 0.016, v1: AT.hind[1] - 0.006 }));
    // Ears: black backs, white spot ("false eyes"), pale inner.
    const ear = 'ear' + s;
    P.push(blob(sk, ear, [x * 0.1, 0.975, 0.79], [0.046, 0.046, 0.016], 0x1a120d, { seg: 10 }));
    P.push(blob(sk, ear, [x * 0.1, 0.975, 0.78], [0.02, 0.019, 0.011], 0xf2ece0, { seg: 8 }));
    P.push(blob(sk, ear, [x * 0.096, 0.97, 0.803], [0.032, 0.032, 0.009], 0xe8d6c0, { seg: 8 }));
    // Eyes: deep-set amber iris, black pupil, dark rim, white brow spot.
    P.push(blob(sk, 'head', [x * 0.078, 0.9, 1.0], [0.032, 0.022, 0.02], 0x120b07, { seg: 10 }));
    P.push(blob(sk, 'head', [x * 0.079, 0.901, 1.013], [0.024, 0.016, 0.012], 0xd99a1a, { seg: 10 }));
    P.push(blob(sk, 'head', [x * 0.08, 0.901, 1.024], [0.006, 0.012, 0.005], 0x050302, { seg: 8 }));
    P.push(blob(sk, 'head', [x * 0.07, 0.935, 0.99], [0.026, 0.012, 0.012], 0xf3eee4, { seg: 8 }));
    // Canines: upper on the head, lower on the jaw; seen when he snarls.
    P.push(blob(sk, 'head', [x * 0.034, 0.765, 1.07], [0.009, 0.03, 0.009], 0xf3eadb, { seg: 6 }));
    P.push(blob(sk, 'jaw', [x * 0.03, 0.78, 1.06], [0.008, 0.022, 0.008], 0xf3eadb, { seg: 6 }));
  }
  P.push(blob(sk, 'head', [0, 0.818, 1.12], [0.036, 0.022, 0.016], 0x9e5a50, { seg: 10 })); // nose leather
  P.push(blob(sk, 'head', [0, 0.785, 1.095], [0.075, 0.035, 0.03], 0xf6f2ea, { seg: 10 }));   // white whisker pads
  P.push(blob(sk, 'jaw', [0, 0.785, 1.0], [0.065, 0.014, 0.08], 0x4a1416, { seg: 10 }));        // mouth and tongue
  const tailRings = [[0, 0.82, -0.82, 0.075], [0, 0.74, -1.06, 0.06], [0, 0.6, -1.3, 0.052], [0, 0.47, -1.52, 0.046], [0, 0.42, -1.76, 0.042], [0, 0.42, -1.86, 0.03], [0, 0.42, -1.9, 0.01]];
  const tb = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail5', 'tail5'];
  P.push(tube(sk, tailRings.map(([x, y, z, rr], i) => ({ p: [x, y, z], rx: rr, ry: rr, w: [[tb[i], 1]], c: W })), { seg: 10, capStart: false, v0: AT.tail[0], v1: AT.tail[1] }));

  const geo = merge(P);
  const root = new THREE.Group();
  const base = new THREE.SkinnedMesh(geo, furMaterial(ATLAS, 0, 0)); base.add(sk.root);
  const skel = new THREE.Skeleton(sk.list); base.bind(skel); base.castShadow = true; base.frustumCulled = false; root.add(base);
  const shells = quality?.low ? 5 : 8, furLen = 0.017; // short coat: a smooth silhouette, not a fuzzy halo
  for (let i = 1; i <= shells; i++) {
    const s = new THREE.SkinnedMesh(geo, furMaterial(ATLAS, i / shells, furLen)); s.bind(skel, base.bindMatrix); s.frustumCulled = false; s.renderOrder = 1 + i; root.add(s);
  }
  // Whiskers.
  const wp = [];
  for (const x of [-1, 1]) for (let i = 0; i < 6; i++) { const y = 0.775 + i * 0.008, z = 1.085; wp.push(x * 0.05, y, z, x * (0.2 + i * 0.01), y + (i - 2.5) * 0.02, z - 0.06); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  const whiskers = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0xf4f0e8, transparent: true, opacity: 0.8 }));
  whiskers.position.sub(sk.bones.head.userData.rest); sk.bones.head.add(whiskers);
  root.scale.setScalar(1.3); // ~3 m nose to tail tip, like an adult male Bengal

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
    const agit = opts.agit || 0, snarl = state === 'warn' || opts.snarl, bunch = state === 'bunch', swipe = opts.swipe || 0;
    crouch += ((state === 'stalk' || bunch ? 1 : state === 'warn' ? 0.55 : 0) - crouch) * Math.min(1, dt * 5);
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
    rot(B.root, gal * cyc * 0.1 - swipe * 0.35, (moving && !gal ? cyc * 0.06 : 0) + (bunch ? Math.sin(t * 16) * 0.07 : 0), lie * 1.25, k); // pre-charge rump wiggle, rear-up for a swipe
    rot(B.spine1, -gal * cyc * 0.14 + breath, moving && !gal ? -cyc * 0.05 : 0, 0, k);
    rot(B.spine2, gal * cyc * 0.08 - breath, 0, 0, k);
    const limpDip = opts.limp && moving ? Math.max(0, Math.sin((phase + GAITS.walk.off.LF) * Math.PI * 2)) * 0.035 : 0;
    B.root.position.y = 0.78 - limpDip - crouch * 0.2 - lie * 0.42 + swipe * 0.12 + (moving ? Math.abs(Math.cos(phase * Math.PI * 2)) * (0.02 + gal * 0.07) : 0);
    if (swipe > 0) { rot(B.humL, -1.6 * swipe, 0, -0.3 * swipe, 1); rot(B.radL, 0.9 * swipe, 0, 0, 1); rot(B.fpawL, -0.6 * swipe, 0, 0, 1); } // the paw strike
    // Head and neck: stabilised, low when stalking, looks at the player, drooping when drowsy.
    const drowsy = state === 'drowsy' && !lying;
    rot(B.neck, (opts.drink ? 0.9 : 0) + crouch * 0.35 + agit * 0.22 - swipe * 0.5 + (drowsy ? 0.45 + Math.sin(t * 2) * 0.15 : 0) - (opts.roar ? 0.35 : 0) + lie * 0.25, (opts.lookYaw || 0) * 0.5, 0, k);
    rot(B.head, (moving ? -cyc * 0.05 * (1 + gal) : 0) + (drowsy ? 0.2 : 0) + lie * 0.3 - (snarl ? 0.18 : 0), (opts.lookYaw || 0) * 0.4, lie * -0.6, k);
    jaw += ((opts.roar ? 0.72 : snarl ? 0.34 + Math.sin(t * 22) * 0.04 : state === 'charge' ? 0.5 : gal ? 0.15 + Math.max(0, cyc) * 0.1 : 0.02) - jaw) * Math.min(1, dt * 12);
    // Ears pin back flat when he is agitated or snarling.
    const flat = Math.min(1, agit * 0.9 + (snarl || state === 'charge' ? 0.6 : 0));
    rot(B.earL, -flat * 1.1, 0, flat * 0.5, k); rot(B.earR, -flat * 1.1, 0, -flat * 0.5, k);
    rot(B.jaw, jaw, 0, 0, 1);
    // Tail: lagging wave; high in gallop, low twitching tip when stalking, limp when lying.
    const tails = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5'];
    tails.forEach((n, i) => {
      const lag = Math.sin(t * (moving ? 3 : 1.4) * (1 + agit * 2.6) - i * 0.7) * (0.08 + i * 0.04) * (1 + agit * 1.6) * (1 - lie * 0.8); // an angry tail lashes
      const lift = i === 0 ? (gal ? -0.5 : -0.1) + crouch * 0.25 + lie * 0.3 : (crouch && i === 4 ? Math.sin(t * 9) * 0.5 : 0.04 * i);
      rot(B[n], lift, lag, 0, k);
    });
    // Blink (eyes are on the head bone; a quick scale squash reads as a blink).
    if ((blinkT -= dt) < 0) blinkT = lying ? 0.2 : 2 + Math.random() * 4;
  };
  root.userData.bones = B;
  return root;
}
