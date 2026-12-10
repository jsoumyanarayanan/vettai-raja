// Loft-and-skin builder: sculpt smooth skinned meshes from rings along bones (no asset files needed).
import * as THREE from 'three';

// A skeleton described as { name: [parentName|null, [x,y,z] world rest position] }.
export function makeSkeleton(def) {
  const bones = {}, list = [];
  for (const [name, [parent, pos]] of Object.entries(def)) {
    const b = new THREE.Bone(); b.name = name; b.userData.rest = new THREE.Vector3(...pos);
    bones[name] = b; list.push(b);
  }
  for (const [name, [parent]] of Object.entries(def)) {
    const b = bones[name], p = parent ? bones[parent] : null;
    if (p) { p.add(b); b.position.copy(b.userData.rest).sub(p.userData.rest); } else b.position.copy(b.userData.rest);
  }
  const index = Object.fromEntries(list.map((b, i) => [b.name, i]));
  return { bones, list, index, root: list[0] };
}

// Catmull-Rom over control rings so joints blend smoothly.
function cr(a, b, c, d, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); }

/**
 * tube(rings, opts) → geometry part. A ring is
 *  { p: [x,y,z] centre, rx, ry, w: [[bone, weight],...], c: 0xRRGGBB, f: front bulge, dy: belly sag, yaw }
 * The tube axis follows the ring centres; rx is sideways, ry is "up" relative to opts.up.
 */
export function tube(sk, rings, { seg = 16, sub = 3, capStart = true, capEnd = true, up = [0, 1, 0], v0 = 0, v1 = 1, uv = true } = {}) {
  // Densify rings.
  const R = [];
  const n = rings.length;
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sub; s++) {
    const t = s / sub, a = rings[Math.max(0, i - 1)], b = rings[i], c = rings[i + 1], d = rings[Math.min(n - 1, i + 2)];
    R.push({
      p: [0, 1, 2].map(k => cr(a.p[k], b.p[k], c.p[k], d.p[k], t)),
      rx: Math.max(0.002, cr(a.rx, b.rx, c.rx, d.rx, t)), ry: Math.max(0.002, cr(a.ry, b.ry, c.ry, d.ry, t)),
      f: cr(a.f || 0, b.f || 0, c.f || 0, d.f || 0, t), back: cr(a.back || 0, b.back || 0, c.back || 0, d.back || 0, t),
      w: blendW(b.w, c.w, t), c: t < 0.5 ? b.c : c.c,
    });
  }
  R.push({ ...rings[n - 1], f: rings[n - 1].f || 0, back: rings[n - 1].back || 0 });
  const pos = [], nor = [], col = [], uvs = [], si = [], sw = [], idx = [];
  const U = new THREE.Vector3(...up), tmpC = new THREE.Color();
  let len = 0; const cum = [0];
  for (let i = 1; i < R.length; i++) { len += Math.hypot(R[i].p[0] - R[i - 1].p[0], R[i].p[1] - R[i - 1].p[1], R[i].p[2] - R[i - 1].p[2]); cum.push(len); }
  R.forEach((r, i) => {
    const a = R[Math.max(0, i - 1)].p, b = R[Math.min(R.length - 1, i + 1)].p;
    const T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    let X = new THREE.Vector3().crossVectors(U, T); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize();
    const Y = new THREE.Vector3().crossVectors(T, X).normalize();
    const v = v0 + (v1 - v0) * (len ? cum[i] / len : 0);
    for (let j = 0; j <= seg; j++) {
      const th = j / seg * Math.PI * 2, cx = Math.sin(th), cy = Math.cos(th);   // th=0 → top (Y)
      // Front bulge (chest, belly sag, muzzle) acts on the -Y half; back acts on +Y.
      const ry = r.ry * (1 + (cy < 0 ? -cy * r.f : cy * r.back));
      const P = new THREE.Vector3(...r.p).addScaledVector(X, cx * r.rx).addScaledVector(Y, cy * ry);
      const N = new THREE.Vector3().addScaledVector(X, cx / r.rx).addScaledVector(Y, cy / ry).normalize();
      pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z);
      tmpC.setHex(typeof r.c === 'function' ? r.c(th, v) : (r.c ?? 0xffffff)); col.push(tmpC.r, tmpC.g, tmpC.b);
      if (uv) uvs.push(j / seg, v);
      const w4 = [...r.w].sort((p, q) => q[1] - p[1]).slice(0, 4); while (w4.length < 4) w4.push([w4[0][0], 0]);
      const tot = w4.reduce((s, q) => s + q[1], 0) || 1;
      si.push(...w4.map(q => sk.index[q[0]])); sw.push(...w4.map(q => q[1] / tot));
    }
    if (i > 0) for (let j = 0; j < seg; j++) {
      const A = (i - 1) * (seg + 1) + j, B = A + seg + 1;
      idx.push(A, B, A + 1, A + 1, B, B + 1);
    }
  });
  // Caps: fan to a centre vertex.
  const cap = (ri, flip) => {
    const r = R[ri], ci = pos.length / 3, base = ri * (seg + 1);
    const a = R[Math.max(0, ri - 1)].p, b = R[Math.min(R.length - 1, ri + 1)].p;
    const T = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(flip ? -1 : 1);
    pos.push(...r.p); nor.push(T.x, T.y, T.z);
    const cc = col.slice(base * 3, base * 3 + 3); col.push(...cc); if (uv) uvs.push(0.5, uvs[base * 2 + 1]);
    si.push(...si.slice(base * 4, base * 4 + 4)); sw.push(...sw.slice(base * 4, base * 4 + 4));
    for (let j = 0; j < seg; j++) flip ? idx.push(ci, base + j + 1, base + j) : idx.push(ci, base + j, base + j + 1);
  };
  if (capStart) cap(0, true);
  if (capEnd) cap(R.length - 1, false);
  return { pos, nor, col, uvs, si, sw, idx };
}
function blendW(a, b, t) {
  const m = new Map();
  for (const [n, w] of a) m.set(n, (m.get(n) || 0) + w * (1 - t));
  for (const [n, w] of b) m.set(n, (m.get(n) || 0) + w * t);
  return [...m.entries()];
}

// Rigid part (ellipsoid or box) bound fully to one bone.
export function blob(sk, bone, center, radii, color, { seg = 10, box = false } = {}) {
  const g = box ? new THREE.BoxGeometry(radii[0] * 2, radii[1] * 2, radii[2] * 2, 1, 1, 1) : new THREE.SphereGeometry(1, seg, Math.max(4, seg - 2));
  if (!box) g.scale(...radii);
  g.translate(...center);
  const p = g.attributes.position.array, nn = g.attributes.normal.array, cnt = p.length / 3;
  const c = new THREE.Color(color), out = { pos: [...p], nor: [...nn], col: [], uvs: [], si: [], sw: [], idx: g.index ? [...g.index.array] : [...Array(cnt).keys()] };
  for (let i = 0; i < cnt; i++) { out.col.push(c.r, c.g, c.b); out.uvs.push(0.5, 0.995); out.si.push(sk.index[bone], 0, 0, 0); out.sw.push(1, 0, 0, 0); }
  return out;
}

export function merge(parts) {
  const all = { pos: [], nor: [], col: [], uvs: [], si: [], sw: [], idx: [] };
  for (const p of parts) {
    const off = all.pos.length / 3;
    for (const k of ['pos', 'nor', 'col', 'uvs', 'si', 'sw']) for (const v of p[k]) all[k].push(v);
    for (const i of p.idx) all.idx.push(i + off);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(all.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(all.nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(all.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(all.uvs, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(all.si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(all.sw, 4));
  g.setIndex(all.idx);
  g.computeBoundingSphere();
  return g;
}

export function skinned(geo, material, sk) {
  const m = new THREE.SkinnedMesh(geo, material);
  m.add(sk.root); m.bind(new THREE.Skeleton(sk.list));
  m.castShadow = true; m.frustumCulled = false;
  return m;
}

// Smoothly set a bone's local rotation (Euler XYZ) toward a target.
export function rot(b, x = 0, y = 0, z = 0, k = 1) {
  b.rotation.x += (x - b.rotation.x) * k; b.rotation.y += (y - b.rotation.y) * k; b.rotation.z += (z - b.rotation.z) * k;
}
