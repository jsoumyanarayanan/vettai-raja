// Builds the Vandalur map: ground, roads, rail, zoo, lake, town, forest, landmarks, colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAP } from './data.js';
import { mat, makeTree, makeLabelSprite, makeVehicle } from './models.js';
import { mulberry32 } from './util.js';

// Loop path tweaked so it skirts Otteri Lake instead of crossing it.
const loopRoad = MAP.roads.find(r => r.id === 'loop'); if (loopRoad) loopRoad.pts = [[70, 0], [150, -60], [200, -90], [340, -120], [460, -230], [540, -140], [520, 40], [400, 160], [250, 180], [130, 80], [70, 0]];

// ---------------- Colliders (uniform grid) ----------------
const CELL = 16;
const grid = new Map();
const key = (cx, cz) => cx * 100003 + cz;
function addCollider(c) {
  const [x0, x1, z0, z1] = c.type === 'box' ? [c.x0, c.x1, c.z0, c.z1] : [c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r];
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
    for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const k = key(cx, cz); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
    }
}
export function removeCollider(c) { for (const arr of grid.values()) { const i = arr.indexOf(c); if (i >= 0) arr.splice(i, 1); } }
export { addCollider };

// Push a circle (x,z,r) out of every collider; returns the corrected position.
let stamp = 0;
export function collide(x, z, r, out = { x: 0, z: 0, hit: false, nx: 0, nz: 0 }) {
  out.x = x; out.z = z; out.hit = false; out.nx = 0; out.nz = 0;
  const s = ++stamp; // dedupe colliders spanning several cells without allocating

  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const arr = grid.get(key(cx, cz)); if (!arr) continue;
      for (const c of arr) {
        if (c._s === s) continue; c._s = s;
        if (c.type === 'box') {
          const px = Math.max(c.x0, Math.min(out.x, c.x1)), pz = Math.max(c.z0, Math.min(out.z, c.z1));
          let dx = out.x - px, dz = out.z - pz; const d2 = dx * dx + dz * dz;
          if (d2 < r * r) {
            if (d2 < 1e-6) { // centre inside box: push out along the shallowest axis
              const l = out.x - c.x0, rr = c.x1 - out.x, t = out.z - c.z0, b = c.z1 - out.z, m = Math.min(l, rr, t, b);
              if (m === l) { out.x = c.x0 - r; out.nx = -1; } else if (m === rr) { out.x = c.x1 + r; out.nx = 1; }
              else if (m === t) { out.z = c.z0 - r; out.nz = -1; } else { out.z = c.z1 + r; out.nz = 1; }
            } else { const d = Math.sqrt(d2); dx /= d; dz /= d; out.x = px + dx * r; out.z = pz + dz * r; out.nx = dx; out.nz = dz; }
            out.hit = true;
          }
        } else {
          let dx = out.x - c.x, dz = out.z - c.z; const rr = r + c.r, d2 = dx * dx + dz * dz;
          if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); dx /= d; dz /= d; out.x = c.x + dx * rr; out.z = c.z + dz * rr; out.nx = dx; out.nz = dz; out.hit = true; }
        }
      }
    }
  const H = MAP.half - 2;
  if (Math.abs(out.x) > H || Math.abs(out.z) > H) { out.x = Math.max(-H, Math.min(H, out.x)); out.z = Math.max(-H, Math.min(H, out.z)); out.hit = true; }
  return out;
}

// ---------------- Geometry helpers ----------------
export function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  let t = l2 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t));
  const x = ax + dx * t, z = az + dz * t; return Math.hypot(px - x, pz - z);
}
export function distToPolyline(px, pz, pts) {
  let m = Infinity;
  for (let i = 0; i < pts.length - 1; i++) m = Math.min(m, distToSeg(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return m;
}
export function nearestRoad(px, pz) {
  let best = null, bd = Infinity;
  for (const r of MAP.roads) { const d = distToPolyline(px, pz, r.pts) - r.width / 2; if (d < bd) { bd = d; best = r; } }
  return { road: best, dist: bd };
}
export function onRoad(x, z) { return nearestRoad(x, z).dist < 0; }
function inPoly(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
export function inLake(x, z, pad = 0) {
  if (MAP.waterPolys) { // live map: every OSM water body blocks walking
    for (const p of MAP.waterPolys) { if (inPoly(x, z, p)) return pad >= 0 || distToPolyline(x, z, p) > -pad; if (pad > 0 && distToPolyline(x, z, p) < pad) return true; }
    return false;
  }
  const L = MAP.lake, dx = (x - L.x) / (L.rx + pad), dz = (z - L.z) / (L.rz + pad); return dx * dx + dz * dz < 1;
}
export function inZoo(x, z) { const Z = MAP.zoo; if (!(x > Z.x0 && x < Z.x1 && z > Z.z0 && z < Z.z1)) return false; return MAP.zooPoly ? inPoly(x, z, MAP.zooPoly) : true; }

// Lanes for traffic: left-hand traffic (India), so each lane is offset to the driver's left.
export function buildLanes() {
  const lanes = [];
  for (const r of MAP.roads) {
    if (!r.traffic) continue;
    for (const dir of [1, -1]) {
      const src = dir === 1 ? r.pts : [...r.pts].reverse();
      const off = r.width * (r.kind === 'highway' ? 0.3 : 0.25);
      const pts = src.map((p, i) => {
        const a = src[Math.max(0, i - 1)], b = src[Math.min(src.length - 1, i + 1)];
        let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
        return [p[0] + dz * off, p[1] - dx * off];
      });
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      lanes.push({ road: r, pts, cum, len: cum[cum.length - 1], weight: r.traffic * cum[cum.length - 1] });
    }
  }
  return lanes;
}
export function laneSample(lane, s, out = {}) {
  s = Math.max(0, Math.min(lane.len - 0.01, s));
  let i = 1; while (lane.cum[i] < s) i++;
  const a = lane.pts[i - 1], b = lane.pts[i], t = (s - lane.cum[i - 1]) / (lane.cum[i] - lane.cum[i - 1]);
  out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  return out;
}

// ---------------- Build ----------------
import { detailGround, buildScenery } from './scenery.js';
export const world = { cover: null, coverAt: null, landmarks: {}, minimapBase: null, trainPath: null, streetBulbs: null, lake: null, gateSign: null, enclosure: null, tigerWaypoints: [] };

function ribbon(pts, width, y) {
  const pos = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const nx = dz * width / 2, nz = -dx * width / 2;
    pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz);
    if (i > 0) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Ensure normals point up regardless of winding.
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
// Densify a polyline so ribbons and junction caps look smooth.
function densify(pts, step = 12) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i]; const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  return out;
}

export function buildWorld(scene, quality) {
  const rnd = mulberry32(20261209);
  const S = MAP.half * 2;

  // --- Ground texture (also the minimap base) ---
  const gc = document.createElement('canvas'); gc.width = gc.height = 1024;
  const g = gc.getContext('2d'); const px = v => (v + MAP.half) / S * 1024;
  g.fillStyle = '#9a8a62'; g.fillRect(0, 0, 1024, 1024);                       // dusty urban ground
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${90 + rnd() * 60},${80 + rnd() * 50},${50 + rnd() * 30},0.25)`; g.fillRect(rnd() * 1024, rnd() * 1024, 3, 3); }
  const Z = MAP.zoo;
  g.fillStyle = '#4f7a35'; g.fillRect(px(Z.x0), px(Z.z0), px(MAP.half) - px(Z.x0), px(Z.z1) - px(Z.z0));   // zoo + reserve forest east
  g.fillRect(px(Z.x1), px(-MAP.half), px(MAP.half) - px(Z.x1), 1024);
  g.fillStyle = '#6f8a45'; g.fillRect(px(200), px(330), px(700) - px(200), px(700) - px(330));             // scrub fields south
  g.fillRect(px(-700), px(-150), px(-350) - px(-700), px(250) - px(-150));
  for (let i = 0; i < 5000; i++) { // grass speckle only on the green zones
    const wx = rnd() * S - MAP.half, wz = rnd() * S - MAP.half;
    if (!(inZoo(wx, wz) || wx > Z.x1 || (wx > 200 && wz > 330))) continue;
    g.fillStyle = `rgba(${40 + rnd() * 40},${90 + rnd() * 50},30,0.35)`; g.fillRect(px(wx), px(wz), 4, 4);
  }
  g.fillStyle = '#7d6a4c'; g.fillRect(px(-330), px(370), px(-150) - px(-330), px(475) - px(370));           // KCBT apron
  if (MAP.live) { // repaint from real land use
    g.fillStyle = '#9a8a62'; g.fillRect(0, 0, 1024, 1024);
    const poly = (p, c) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(px(x), px(z)) : g.moveTo(px(x), px(z))); g.fill(); };
    for (const p of MAP.green || []) poly(p, '#5f8a3e');
    if (MAP.zooPoly) poly(MAP.zooPoly, '#4f7a35');
  }
  const tex = new THREE.CanvasTexture(gc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshLambertMaterial({ map: tex })); detailGround(ground.material);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // Outer skirt so the horizon is not a void.
  const skirt = new THREE.Mesh(new THREE.RingGeometry(S * 0.72, S * 3, 32), mat(0x6b7b45));
  skirt.rotation.x = -Math.PI / 2; skirt.position.y = -0.05; scene.add(skirt);

  // --- Roads ---
  const roadGeos = [], dashGeos = [], kerbGeos = [];
  for (const r of MAP.roads) {
    const d = densify(r.pts);
    roadGeos.push(ribbon(d, r.width, 0.04 + (r.kind === 'highway' ? 0.01 : 0)));
    if (r.kind !== 'path') kerbGeos.push(ribbon(d, r.width + 3, 0.03));
    if (r.kind === 'highway' || r.kind === 'arterial') {
      // dashed centre line (median on highways)
      for (let i = 0; i < d.length - 1; i += 2) dashGeos.push(ribbon([d[i], [(d[i][0] * 0.55 + d[i + 1][0] * 0.45), (d[i][1] * 0.55 + d[i + 1][1] * 0.45)]], r.kind === 'highway' ? 0.9 : 0.3, 0.07));
    }
  }
  scene.add(new THREE.Mesh(mergeGeometries(kerbGeos), mat(0xb8b0a0)));
  const roadMesh = new THREE.Mesh(mergeGeometries(roadGeos), new THREE.MeshLambertMaterial({ color: 0x3a3a3d }));
  roadMesh.receiveShadow = true; scene.add(roadMesh);
  scene.add(new THREE.Mesh(mergeGeometries(dashGeos), mat(0xf0e6c0)));

  g.lineCap = 'round'; g.lineJoin = 'round';
  // Minimap base gets its own copy with crisp roads.
  const mm = document.createElement('canvas'); mm.width = mm.height = 512; const m = mm.getContext('2d');
  m.drawImage(gc, 0, 0, 512, 512);
  const mp = v => (v + MAP.half) / S * 512;
  m.strokeStyle = '#555'; m.setLineDash([4, 3]); m.lineWidth = 2; m.beginPath(); MAP.rail.forEach((p, i) => i ? m.lineTo(mp(p[0]), mp(p[1])) : m.moveTo(mp(p[0]), mp(p[1]))); m.stroke(); m.setLineDash([]);
  for (const r of MAP.roads) {
    m.strokeStyle = r.kind === 'highway' ? '#f4f4f4' : r.kind === 'path' ? '#c9b98a' : '#dcdcdc'; m.lineWidth = Math.max(2, r.width / S * 512 * 1.6);
    m.beginPath(); r.pts.forEach((p, i) => i ? m.lineTo(mp(p[0]), mp(p[1])) : m.moveTo(mp(p[0]), mp(p[1]))); m.stroke();
  }
  m.fillStyle = '#3d8fd6'; // real water shapes on the live map, so the map and the world agree
  if (MAP.waterPolys) for (const p of MAP.waterPolys) { m.beginPath(); p.forEach(([x, z], i) => i ? m.lineTo(mp(x), mp(z)) : m.moveTo(mp(x), mp(z))); m.fill(); }
  else { m.beginPath(); m.ellipse(mp(MAP.lake.x), mp(MAP.lake.z), MAP.lake.rx / S * 512, MAP.lake.rz / S * 512, 0, 0, 7); m.fill(); }
  world.minimapBase = mm;

  // --- Rail line + station + train ---
  const rail = densify(MAP.rail, 10);
  scene.add(new THREE.Mesh(ribbon(rail, 6, 0.035), mat(0x6e6256)));
  const railGeos = [];
  for (const off of [-0.75, 0.75]) railGeos.push(ribbon(rail.map((p, i) => {
    const a = rail[Math.max(0, i - 1)], b = rail[Math.min(rail.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz); return [p[0] + dz / l * off, p[1] - dx / l * off];
  }), 0.15, 0.12));
  scene.add(new THREE.Mesh(mergeGeometries(railGeos), mat(0x9aa0a8)));
  world.trainPath = rail;
  // Station platform + building (east of tracks, west of GST).
  const stn = MAP.landmarks.find(l => l.id === 'station'), sx = stn.x + (MAP.live ? 8 : 28), sz = stn.z - (MAP.live ? 0 : 10);
  addBox(scene, sx, sz, 6, 1, 80, mat(0xbdb3a1));
  addBox(scene, sx, sz, 6, 0.2, 60, mat(0x8a3d2c), 4.5, true);   // canopy
  for (let z = sz - 25; z <= sz + 25; z += 10) addBox(scene, sx + 2, z, 0.3, 4.4, 0.3, mat(0x555555), 0, true);
  addBox(scene, sx - 38, sz + 5, 14, 6, 26, mat(0xe8d9a8)); addBox(scene, sx - 38, sz + 5, 15, 0.6, 27, mat(0x8a3d2c), 6);
  label(scene, 'VANDALUR  வண்டலூர்', sx, 6.2, sz, '#111', '#f7d52a', 0.9);

  // --- Zoo walls with the main gate gap ---
  const wallM = mat(0xc9b48a);
  const wall = (x0, z0, x1, z1) => {
    const w = Math.abs(x1 - x0) || 1, d = Math.abs(z1 - z0) || 1;
    addBox(scene, (x0 + x1) / 2, (z0 + z1) / 2, w, 2.6, d, wallM);
  };
  const gateL = MAP.landmarks.find(l => l.id === 'gate');
  if (MAP.zooPoly) { // live map: wall follows the real boundary, open at the gate
    const wm = new THREE.MeshLambertMaterial({ color: 0xc9b48a }), geos = [];
    const P = MAP.zooPoly;
    // Walls are laid in short pieces so the gate gap is cut exactly where the gate is (a 20 m passway),
    // not decided per (often 100 m+) boundary segment.
    const GAP = 10, piece = (ax, az, bx, bz) => {
      const L = Math.hypot(bx - ax, bz - az); if (L < 0.3) return;
      const g = new THREE.BoxGeometry(0.6, 2.6, L).toNonIndexed(); g.deleteAttribute('uv'); g.rotateY(Math.atan2(bx - ax, bz - az)); g.translate((ax + bx) / 2, 1.3, (az + bz) / 2); geos.push(g);
      for (let k = 0; k <= L; k += 1.5) addCollider({ type: 'circle', x: ax + (bx - ax) * k / L, z: az + (bz - az) * k / L, r: 0.5 });
    };
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      const n = Math.max(1, Math.ceil(L / 4)); let run = null;
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, open = Math.hypot(x - gateL.x, z - gateL.z) < GAP;
        if (!open && !run) run = [x, z];
        if ((open || k === n) && run) { piece(run[0], run[1], x, z); run = null; }
      }
    }
    if (geos.length) scene.add(new THREE.Mesh(mergeGeometries(geos), wm));
  } else { wall(Z.x0, Z.z0, Z.x0, -10); wall(Z.x0, 10, Z.x0, Z.z1); wall(Z.x0, Z.z0, Z.x1, Z.z0); wall(Z.x0, Z.z1, Z.x1, Z.z1); }
  // Gate arch with Tamil + English name, facing out toward GST Road.
  const zc = [(Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2], gYaw = Math.atan2(gateL.x - zc[0], gateL.z - zc[1]);
  const arch = new THREE.Group();
  for (const s of [-11, 11]) { const p = new THREE.Mesh(new THREE.BoxGeometry(2, 9, 2), mat(0xa0522d)); p.position.set(s, 4.5, 0); arch.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(24, 2.4, 2.5), mat(0x2e6b3a)); beam.position.y = 9.4; arch.add(beam);
  const sign = signPlane('அறிஞர் அண்ணா உயிரியல் பூங்கா', 'ARIGNAR ANNA ZOOLOGICAL PARK', 22, 2.2); sign.position.set(0, 9.4, 1.3); arch.add(sign);
  arch.position.set(gateL.x, 0, gateL.z); arch.rotation.y = gYaw; scene.add(arch);
  for (const s of [-11, 11]) addCollider({ type: 'circle', x: gateL.x + Math.cos(gYaw) * s, z: gateL.z - Math.sin(gYaw) * s, r: 1.2 }); // pillars sit outside the 20 m passway
  // Ticket counter just inside the gate.
  addBox(scene, gateL.x - Math.sin(gYaw) * 15 + Math.cos(gYaw) * 18, gateL.z - Math.cos(gYaw) * 15 - Math.sin(gYaw) * 18, 10, 3.5, 6, mat(0xd8c9a0));
  // Kumar's enclosure: moat ring + fence posts + den.
  const E = MAP.enclosure;
  const moat = new THREE.Mesh(new THREE.RingGeometry(E.r - 6, E.r, 24), mat(0x356f9e)); moat.rotation.x = -Math.PI / 2; moat.position.set(E.x, 0.06, E.z); scene.add(moat);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 14) { if (a > 2.9 && a < 3.4) continue; addBox(scene, E.x + Math.cos(a) * (E.r + 1.5), E.z + Math.sin(a) * (E.r + 1.5), 0.3, 4, 0.3, mat(0x444444), 0, false); }
  addBox(scene, E.x + 6, E.z - 6, 9, 3.5, 7, mat(0x8b7355));
  label(scene, 'TIGER ENCLOSURE', E.x, 6, E.z, '#fff', 'rgba(150,60,10,0.85)', 0.7);
  world.enclosure = E;

  // --- Otteri Lake ---
  const L = MAP.lake;
  const waterMat = new THREE.MeshLambertMaterial({ color: 0x3f7fb5, emissive: 0x0a2236 });
  let lake;
  if (MAP.waterPolys) { // live map: every real pond and lake, Otteri included
    const geos = MAP.waterPolys.filter(p => p.length > 3).map(p => { const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, 0.08, 0); return g; });
    lake = new THREE.Mesh(mergeGeometries(geos), waterMat); scene.add(lake);
  } else {
    lake = new THREE.Mesh(new THREE.CircleGeometry(1, 40), waterMat);
    lake.scale.set(L.rx, L.rz, 1); lake.rotation.x = -Math.PI / 2; lake.position.set(L.x, 0.08, L.z); scene.add(lake);
    const shore = new THREE.Mesh(new THREE.RingGeometry(1, 1.08, 40), mat(0x8c7a52)); shore.scale.set(L.rx, L.rz, 1); shore.rotation.x = -Math.PI / 2; shore.position.set(L.x, 0.07, L.z); scene.add(shore);
    addBox(scene, L.x + 20, L.z + 5, 8, 0.8, 6, mat(0x5c7a3a)); // birds island
  }
  world.lake = lake;

  // --- Landmarks ---
  // Selvam tea kadai (west side of GST, opposite the gate).
  const tk = MAP.landmarks.find(l => l.id === 'teakadai');
  addBox(scene, tk.x - 3, tk.z, 6, 3, 5, mat(0x2f7fa8)); addBox(scene, tk.x - 0.5, tk.z, 3, 0.15, 6, mat(0xd94a2b), 3.1, true);
  label(scene, 'SELVAM TEA STALL ☕', tk.x - 3, 4.6, tk.z, '#fff', 'rgba(200,40,30,0.9)', 0.6);
  addBox(scene, tk.x + 1.5, tk.z + 3.5, 2, 0.5, 0.6, mat(0x6b4a2b)); // bench
  // Amman kovil gopuram (stepped tower).
  const tp = MAP.landmarks.find(l => l.id === 'temple');
  for (let i = 0; i < 7; i++) addBox(scene, tp.x, tp.z, 10 - i * 1.2, 2.2, 7 - i * 0.8, mat([0xe8b04a, 0xd9443a, 0x3a8fd9, 0x46a35a][i % 4]), i * 2.2);
  addBox(scene, tp.x, tp.z + 12, 16, 3, 12, mat(0xf2e2c4));
  world.landmarks.temple = tp;
  // KCBT: huge roof on pillars, bus bays.
  const kc = MAP.landmarks.find(l => l.id === 'kcbt');
  const roof = new THREE.Mesh(new THREE.BoxGeometry(150, 1.2, 70), mat(0xe6e6e6)); roof.position.set(kc.x, 11, kc.z); roof.castShadow = true; scene.add(roof);
  for (let x = -70; x <= 70; x += 14) for (const z of [-33, 0, 33]) addBox(scene, kc.x + x, kc.z + z, 1.2, 11, 1.2, mat(0x9e9e9e));
  for (let x = -60; x <= 60; x += 20) addBox(scene, kc.x + x, kc.z + 10, 1.5, 0.3, 30, mat(0xd6c34a), 0, true);
  label(scene, 'KILAMBAKKAM BUS TERMINUS', kc.x, 14.5, kc.z, '#fff', 'rgba(20,70,150,0.9)', 1.3);
  world.parkedBuses = [];
  for (let i = 0; i < 6; i++) world.parkedBuses.push({ kind: i % 2 ? 'bus' : 'bigbus', x: kc.x - 55 + i * 22, z: kc.z + 18, yaw: 0 });
  // Crescent campus.
  const cr = MAP.landmarks.find(l => l.id === 'crescent');
  for (let i = 0; i < 5; i++) addBox(scene, cr.x - 40 + i * 22, cr.z + (i % 2) * 18, 16, 10 + (i % 3) * 4, 12, mat(0xe0d4c0));
  label(scene, 'COLLEGE CAMPUS', cr.x, 20, cr.z, '#fff', 'rgba(30,90,60,0.85)', 0.8);
  // Vandalur hill backdrop (north-east, impassable).
  if (!MAP.live) {
  const hill = new THREE.Mesh(new THREE.ConeGeometry(110, 55, 9), mat(0x5a7a3a)); hill.position.set(610, 0, -600); scene.add(hill);
  addCollider({ type: 'circle', x: 610, z: -600, r: 95 });
  // Highway signs.
  sign2(scene, 'Vandalur Zoo  ➜', 'உயிரியல் பூங்கா', 26, -60, Math.PI);
  sign2(scene, '⬅ Tambaram   Guduvanchery ➜', 'ஜி.எஸ்.டி. சாலை', -2, 200, 0);
  sign2(scene, 'ORR ⬅   Kelambakkam ➜', 'வண்டலூர் சந்திப்பு', 30, -370, Math.PI);
  // Junction flyover pillars (ORR over GST).
  for (let i = -3; i <= 3; i++) addBox(scene, 15 + i * 14, -405 - i * 4, 2, 7, 2, mat(0xaaa49a));
  const deck = new THREE.Mesh(new THREE.BoxGeometry(100, 1, 14), mat(0xb5afa5)); deck.position.set(15, 7.5, -405); deck.rotation.y = Math.atan2(-4, 14) * -1; scene.add(deck);
  }

  // --- Town buildings (instanced) ---
  const roadsAvoid = (x, z, pad) => {
    for (const r of MAP.roads) if (distToPolyline(x, z, r.pts) < r.width / 2 + pad) return true;
    return distToPolyline(x, z, MAP.rail) < 9 + pad;
  };
  const special = [[kc.x, kc.z, 95], [tp.x, tp.z, 22], [cr.x, cr.z, 60], [-85, -385, 24], [tk.x, tk.z, 10], [610, -600, 120]];
  const bldg = [];
  const zones = [
    [-700, -90, -700, 700, 26, 0.6], [25, 700, -700, -445, 24, 0.75], [25, 68, 60, 300, 18, 0.55], [10, 700, 320, 700, 30, 0.4], [-40, 60, -700, -420, 20, 0.7],
  ];
  if (MAP.buildings) { // live map: real footprints; heights from OSM levels or a seeded guess
    for (const b of MAP.buildings) {
      if (b.pts.length < 4) continue;
      const xs = b.pts.map(p => p[0]), zs = b.pts.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      bldg.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: b.h || (1 + Math.floor(rnd() * rnd() * 4)) * 3.3 + 0.5, poly: b.pts });
    }
    // OSM maps only a fraction of Vandalur's houses: infill street-facing buildings along real roads.
    const SG = 32, segGrid = new Map(), sk = (x, z) => Math.floor(x / SG) * 100003 + Math.floor(z / SG);
    const segs = [];
    for (const r of MAP.roads) for (let i = 0; i < r.pts.length - 1; i++) segs.push([...r.pts[i], ...r.pts[i + 1], r.width / 2]);
    if (MAP.rail) for (let i = 0; i < MAP.rail.length - 1; i++) segs.push([...MAP.rail[i], ...MAP.rail[i + 1], 6]);
    for (const s of segs) {
      const [ax, az, bx, bz] = s;
      for (let x = Math.min(ax, bx) - SG; x <= Math.max(ax, bx) + SG; x += SG) for (let z = Math.min(az, bz) - SG; z <= Math.max(az, bz) + SG; z += SG) {
        const k = sk(x, z); if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push(s);
      }
    }
    const nearRoad = (x, z, pad) => (segGrid.get(sk(x, z)) || []).some(([ax, az, bx, bz, hw]) => distToSeg(x, z, ax, az, bx, bz) < hw + pad);
    const osmBoxes = bldg.slice();
    for (const r of MAP.roads) {
      if (r.kind === 'path' || bldg.length > 3600) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 12) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L, yaw = Math.atan2(ux, uz);
        for (let t = 7; t < L - 7; t += 11 + rnd() * 5) for (const s of [1, -1]) { // packed rooftops, as on the satellite view
          if (rnd() > (r.kind === 'local' ? 0.92 : 0.8)) continue;
          const w = 8 + rnd() * 6, d = 8 + rnd() * 6, off = r.width / 2 + 3 + d / 2;
          const x = ax + ux * t + uz * s * off, z = az + uz * t - ux * s * off;
          if (Math.abs(x) > MAP.half - 20 || Math.abs(z) > MAP.half - 20) continue;
          if (inZoo(x, z) || inLake(x, z, 6) || nearRoad(x, z, Math.max(w, d) / 2 - 1)) continue;
          if (special.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr)) continue;
          if (osmBoxes.some(b => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.z - z) < (b.d + d) / 2)) continue;
          if (bldg.some(b => !b.poly && Math.hypot(b.x - x, b.z - z) < (Math.max(w, d) + Math.max(b.w, b.d)) * 0.5)) continue;
          bldg.push({ x, z, w, d, yaw, h: (1 + Math.floor(rnd() * rnd() * 4)) * 3.3 + 0.5 });
        }
      }
    }
  } else for (const [x0, x1, z0, z1, step, p] of zones)
    for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) {
      if (rnd() > p) continue;
      const bx = x + (rnd() - 0.5) * step * 0.3, bz = z + (rnd() - 0.5) * step * 0.3;
      const w = 7 + rnd() * (step - 11), d = 7 + rnd() * (step - 11);
      if (inZoo(bx, bz) || roadsAvoid(bx, bz, Math.max(w, d) / 2 + 2)) continue;
      if (special.some(([sx, sz, sr]) => Math.hypot(bx - sx, bz - sz) < sr)) continue;
      if (x0 === -700 && bx < -350 && bz > -150 && bz < 250) continue;   // open fields
      const floors = 1 + Math.floor(rnd() * rnd() * 4);
      bldg.push({ x: bx, z: bz, w, d, h: floors * 3.3 + 0.5 });
    }
  const palette = [0xf2e6c9, 0xf5c6c0, 0xbfe0f0, 0xc8ecd0, 0xf6e08a, 0xe9d0f0, 0xffffff, 0xf0b77a, 0xd7e8a0];
  const bInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), bldg.length);
  const shopInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), bldg.length);
  const tankInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 8), mat(0x161616), bldg.length);
  const winGeo = new THREE.BoxGeometry(1, 1, 1);
  const winInst = new THREE.InstancedMesh(winGeo, new THREE.MeshLambertMaterial({ color: 0x2a3540, emissive: 0x000000 }), bldg.length * 2);
  const dummy = new THREE.Object3D(), col = new THREE.Color();
  let wi = 0;
  const footprintGeos = [];
  bldg.forEach((b, i) => {
    if (b.poly) { // real footprint: extrude it, vertex-coloured; collider is the shrunk bounding box
      const shape = new THREE.Shape(b.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
      const c = col.setHex(palette[Math.floor(rnd() * palette.length)]), n = g.attributes.position.count, arr = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { arr[k * 3] = c.r; arr[k * 3 + 1] = c.g; arr[k * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); g.deleteAttribute('uv'); footprintGeos.push(g.toNonIndexed());
      dummy.scale.set(0, 0, 0); dummy.updateMatrix(); bInst.setMatrixAt(i, dummy.matrix); shopInst.setMatrixAt(i, dummy.matrix); tankInst.setMatrixAt(i, dummy.matrix);
      const k = 0.8; addCollider({ type: 'box', x0: b.x - b.w * k / 2, x1: b.x + b.w * k / 2, z0: b.z - b.d * k / 2, z1: b.z + b.d * k / 2, h: b.h });
      return;
    }
    const yaw = b.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw);
    const loc = (lx, lz) => [b.x + lx * cy + lz * sy, b.z - lx * sy + lz * cy]; // box-local → world (rotation about y)
    dummy.position.set(b.x, b.h / 2, b.z); dummy.scale.set(b.w, b.h, b.d); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix();
    bInst.setMatrixAt(i, dummy.matrix); bInst.setColorAt(i, col.setHex(palette[Math.floor(rnd() * palette.length)]));
    dummy.position.set(b.x, 1.6, b.z); dummy.scale.set(b.w + 0.3, 0.7, b.d + 0.3); dummy.updateMatrix();
    shopInst.setMatrixAt(i, dummy.matrix); shopInst.setColorAt(i, col.setHSL(rnd(), 0.75, 0.45));
    { const [tx, tz] = loc(b.w * 0.25, -b.d * 0.2); dummy.position.set(tx, b.h + 0.7, tz); } dummy.scale.set(1, 1, 1); dummy.updateMatrix(); tankInst.setMatrixAt(i, dummy.matrix);
    if (b.h > 4) for (const s of [1, -1]) { // window band on two faces
      { const [wx, wz] = loc(0, s * (b.d / 2 + 0.02)); dummy.position.set(wx, b.h * 0.62, wz); } dummy.scale.set(b.w * 0.75, Math.min(1.2, b.h * 0.15), 0.05); dummy.updateMatrix();
      winInst.setMatrixAt(wi++, dummy.matrix);
    }
    if (yaw) { // rotated infill: bounding box of the rotated footprint, shrunk so streets stay walkable
      const hw = (Math.abs(cy) * b.w + Math.abs(sy) * b.d) / 2 * 0.8, hd = (Math.abs(sy) * b.w + Math.abs(cy) * b.d) / 2 * 0.8;
      addCollider({ type: 'box', x0: b.x - hw, x1: b.x + hw, z0: b.z - hd, z1: b.z + hd, h: b.h });
    } else addCollider({ type: 'box', x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, h: b.h });
  });
  winInst.count = wi;
  m.fillStyle = '#d8cdb8'; for (const b of bldg) { const w = Math.max(1.5, b.w / S * 512), d = Math.max(1.5, b.d / S * 512); m.fillRect(mp(b.x) - w / 2, mp(b.z) - d / 2, w, d); } // the same houses you see in the world
  if (footprintGeos.length) { const fm = new THREE.Mesh(mergeGeometries(footprintGeos), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })); fm.castShadow = quality.shadows; fm.receiveShadow = true; scene.add(fm); }
  [bInst, shopInst, tankInst, winInst].forEach(im => { im.castShadow = quality.shadows; im.receiveShadow = true; scene.add(im); });
  world.windows = winInst;

  // Waypoint candidates are picked before trees, from their own stream, so they never depend on quality.
  const wr = mulberry32(777), wpCand = [];
  for (let i = 0; i < 400; i++) { const x = -680 + wr() * 1360, z = -680 + wr() * 1360, r = wr(); if (!inLake(x, z, 4) && !collide(x, z, 2).hit) wpCand.push([x, z, r]); }

  // --- Forest, scrub and street trees (instanced) ---
  const trees = { neem: [], palm: [], scrub: [], banyan: [] };
  const coverGrid = new Float32Array(140 * 140); // 10 m cells
  const cIdx = (x, z) => Math.floor((x + 700) / 10) + Math.floor((z + 700) / 10) * 140;
  let treeN = 0;
  const tryTree = (x, z, kind) => {
    if (inLake(x, z, 6) || roadsAvoid(x, z, 2)) return;
    if (Math.hypot(x - E.x, z - E.z) < E.r + 4) return;
    if (special.some(([sx, sz, sr]) => Math.hypot(x - sx, z - sz) < sr * 0.8)) return;
    const n = treeN++, s = rnd();
    if (kind !== 'palm') coverGrid[cIdx(x, z)] += kind === 'scrub' ? 0.35 : 0.2;
    if (quality.low && n % 5 === 4 && kind === 'scrub') return; // shortcut: low quality drops some scrub meshes only, cover stays identical
    trees[kind].push([x, z, s]);
    if (kind === 'neem' || kind === 'banyan') addCollider({ type: 'circle', x, z, r: 0.6 });
  };
  const forestN = 1600; // fixed so the daily hunt is identical on every device
  for (let i = 0; i < forestN; i++) {
    const x = Z.x0 + 8 + rnd() * (MAP.half - Z.x0 - 10), z = -690 + rnd() * 1380;
    if (!inZoo(x, z) && x < Z.x1) continue;
    tryTree(x, z, rnd() < 0.55 ? 'scrub' : rnd() < 0.85 ? 'neem' : 'banyan');
  }
  for (let i = 0; i < 450; i++) { // town trees and fields
    const x = -690 + rnd() * 1380, z = -690 + rnd() * 1380;
    if (inZoo(x, z) || x > Z.x1) continue;
    if (bldg.some(b => Math.abs(b.x - x) < b.w / 2 + 2 && Math.abs(b.z - z) < b.d / 2 + 2)) continue;
    tryTree(x, z, rnd() < 0.4 ? 'palm' : rnd() < 0.6 ? 'neem' : 'scrub');
  }
  if (MAP.green) for (const p of MAP.green) { // live map: woods and scrub inside real green polygons
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.max(-MAP.half, Math.min(...xs)), x1 = Math.min(MAP.half, Math.max(...xs)), z0 = Math.max(-MAP.half, Math.min(...zs)), z1 = Math.min(MAP.half, Math.max(...zs));
    const n = Math.min(400, Math.max(0, (x1 - x0) * (z1 - z0) / 900));
    for (let i = 0; i < n; i++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (inPoly(x, z, p)) tryTree(x, z, rnd() < 0.6 ? 'scrub' : 'neem'); }
  }
  for (const r of MAP.roads) if (r.kind === 'highway') { // avenue palms on medians' edges
    const d = densify(r.pts, 30);
    d.forEach((p, i) => { if (i % 2) tryTree(p[0] + r.width / 2 + 3, p[1], 'palm'); });
  }
  for (const [kind, list] of Object.entries(trees)) {
    if (!list.length) continue;
    const proto = makeTree(kind, 0.5); proto.updateMatrixWorld(true);
    const parts = []; proto.traverse(o => { if (o.isMesh) { const gg = o.geometry.clone(); gg.applyMatrix4(o.matrixWorld); parts.push({ g: gg, m: o.material }); } });
    const byMat = new Map(); parts.forEach(p => { if (!byMat.has(p.m)) byMat.set(p.m, []); byMat.get(p.m).push(p.g); });
    for (const [mtl, geos] of byMat) {
      const merged = mergeGeometries(geos.map(x => x.index ? x.toNonIndexed() : x));
      const im = new THREE.InstancedMesh(merged, mtl, list.length);
      list.forEach(([x, z, s], i) => {
        const sc = (kind === 'banyan' ? 1.8 : 0.8) + s * 0.6;
        dummy.position.set(x, 0, z); dummy.rotation.set(0, s * 6.28, 0); dummy.scale.set(sc, sc * (0.9 + s * 0.3), sc); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      });
      im.castShadow = quality.shadows; scene.add(im);
    }
  }
  world.cover = coverGrid;
  world.coverAt = (x, z) => (Math.abs(x) >= 700 || Math.abs(z) >= 700) ? 0 : Math.min(1, coverGrid[cIdx(x, z)]);

  // Tiger waypoints: forest/scrub cover, lake shore, back lanes and fields.
  for (const [x, z, r] of wpCand) {
    const c = world.coverAt(x, z);
    if (c > 0.3 || r < 0.15) world.tigerWaypoints.push({ x, z, cover: c, zoo: inZoo(x, z) });
  }
  for (let a = 0; a < 6.28; a += 0.5) world.tigerWaypoints.push({ x: L.x + Math.cos(a) * (L.rx + 8), z: L.z + Math.sin(a) * (L.rz + 8), cover: 0.4, zoo: true, shore: true });

  // --- Street lights along highways (instanced poles + emissive bulbs) ---
  const lights = [];
  for (const r of MAP.roads) if (r.kind === 'highway' || r.kind === 'arterial') densify(r.pts, 40).forEach((p, i) => { if (i % 1 === 0) lights.push([p[0], p[1]]); });
  const poleI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.15, 8, 5), mat(0x777777), lights.length);
  const bulbI = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.3, 0.6), new THREE.MeshBasicMaterial({ color: 0x555555 }), lights.length);
  lights.forEach(([x, z], i) => {
    dummy.position.set(x, 4, z); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); poleI.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 8, z); dummy.updateMatrix(); bulbI.setMatrixAt(i, dummy.matrix);
  });
  scene.add(poleI, bulbI); world.streetBulbs = bulbI;

  // Parked vehicles near shops and the gate: free to borrow.
  world.parked = [
    { kind: 'jeep', x: Z.x0 + 15, z: -36, yaw: 0 }, { kind: 'auto', x: -16, z: 40, yaw: Math.PI }, { kind: 'bike', x: -20, z: 18, yaw: 0.3 },
    { kind: 'auto', x: -40, z: -360, yaw: 0 }, { kind: 'bike', x: 40, z: -470, yaw: 1 }, { kind: 'jeep', x: 445, z: -110, yaw: 1.2 },
    { kind: 'auto', x: -120, z: 345, yaw: 1.5 }, { kind: 'car', x: 30, z: 420, yaw: 0 }, { kind: 'bike', x: 180, z: -430, yaw: 1.6 },
    ...world.parkedBuses,
  ];
  flushBatch(scene, quality.shadows);
  world.scenery = buildScenery(scene, quality, gc);
  return world;
}

// Static boxes are batched per material and merged once at the end of buildWorld.
const batch = new Map();
function addBox(scene, x, z, w, h, d, material, y0 = 0, noCollide = false) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y0 + h / 2, z); g.deleteAttribute('uv');
  if (!batch.has(material)) batch.set(material, []); batch.get(material).push(g);
  if (!noCollide && y0 < 2) addCollider({ type: 'box', x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
}
function flushBatch(scene, shadows) {
  for (const [m, geos] of batch) { const mesh = new THREE.Mesh(mergeGeometries(geos), m); mesh.castShadow = shadows; mesh.receiveShadow = true; scene.add(mesh); }
  batch.clear();
}
function label(scene, text, x, y, z, color, bg, scale) { const s = makeLabelSprite(text, color, bg, scale); s.position.set(x, y, z); scene.add(s); return s; }
function signPlane(ta, en, w, h) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 100; const g = c.getContext('2d');
  g.fillStyle = '#1f5a2e'; g.fillRect(0, 0, 1024, 100); g.fillStyle = '#ffe680'; g.textAlign = 'center';
  g.font = 'bold 40px "Noto Sans Tamil", "Latha", system-ui, sans-serif'; g.fillText(ta, 512, 44);
  g.font = 'bold 34px system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillText(en, 512, 88);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
}
function sign2(scene, en, ta, x, z, yaw) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = '#0f6b3a'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 144);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 40px "Noto Sans Tamil", system-ui, sans-serif'; g.fillText(ta, 256, 66);
  g.font = 'bold 36px system-ui, sans-serif'; g.fillText(en, 256, 124);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
  p.position.set(x, 6.5, z); p.rotation.y = yaw; scene.add(p);
  for (const s of [-4, 4]) addBox(scene, x + Math.cos(yaw) * s, z - Math.sin(yaw) * s, 0.25, 5.2, 0.25, mat(0x888888), 0, true);
}

// Gives a parked vehicle object for spawning.
export function spawnParked(scene, p) { const v = makeVehicle(p.kind); v.position.set(p.x, 0, p.z); v.rotation.y = p.yaw; scene.add(v); return v; }
