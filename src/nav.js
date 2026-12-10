// Google-Maps-style guidance: A* over a walkability grid, a smoothed glowing route on the ground,
// animated chevrons, and a turn banner. Recomputed when the target or the player moves.
import * as THREE from 'three';
import { MAP } from './data.js';
import { collide, inLake, inZoo } from './world.js';

const CELL = 8;
let grid = null, N = 0, OFF = 0;
const tmp = { x: 0, z: 0, hit: false };

function buildGrid() {
  N = Math.ceil(MAP.half * 2 / CELL); OFF = MAP.half;
  grid = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * CELL - OFF + CELL / 2, z = j * CELL - OFF + CELL / 2;
    grid[j * N + i] = collide(x, z, 2.2, tmp).hit || inLake(x, z, 1) ? 0 : 1;
  }
}
const cellOf = (x, z) => [Math.max(0, Math.min(N - 1, Math.floor((x + OFF) / CELL))), Math.max(0, Math.min(N - 1, Math.floor((z + OFF) / CELL)))];
const centre = (i, j) => [i * CELL - OFF + CELL / 2, j * CELL - OFF + CELL / 2];
const free = (i, j) => i >= 0 && j >= 0 && i < N && j < N && grid[j * N + i] === 1;

// Nearest walkable cell (start or goal may sit inside a wall or lake).
function snap(i, j) {
  if (free(i, j)) return [i, j];
  for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && free(i + di, j + dj)) return [i + di, j + dj];
  return [i, j];
}
// Binary-heap A* with 8 neighbours, restricted to a window around start and goal.
function astar(sx, sz, gx, gz) {
  let [si, sj] = snap(...cellOf(sx, sz)), [gi, gj] = snap(...cellOf(gx, gz));
  const pad = 60, i0 = Math.max(0, Math.min(si, gi) - pad), i1 = Math.min(N - 1, Math.max(si, gi) + pad), j0 = Math.max(0, Math.min(sj, gj) - pad), j1 = Math.min(N - 1, Math.max(sj, gj) + pad);
  const W = i1 - i0 + 1, H = j1 - j0 + 1, size = W * H;
  const g = new Float32Array(size).fill(Infinity), came = new Int32Array(size).fill(-1), closed = new Uint8Array(size);
  const idx = (i, j) => (j - j0) * W + (i - i0);
  const heap = [], hf = [];
  const push = (n, f) => { heap.push(n); hf.push(f); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; [hf[p], hf[k]] = [hf[k], hf[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(), lf = hf.pop(); if (heap.length) { heap[0] = last; hf[0] = lf; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && hf[l] < hf[m]) m = l; if (r < heap.length && hf[r] < hf[m]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; [hf[m], hf[k]] = [hf[k], hf[m]]; k = m; } } return top; };
  const h = (i, j) => Math.hypot(i - gi, j - gj);
  const s = idx(si, sj); g[s] = 0; push(s, h(si, sj));
  let found = -1, iter = 0;
  while (heap.length && iter++ < 250000) {
    const cur = pop(); if (closed[cur]) continue; closed[cur] = 1;
    const ci = cur % W + i0, cj = Math.floor(cur / W) + j0;
    if (ci === gi && cj === gj) { found = cur; break; }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni < i0 || ni > i1 || nj < j0 || nj > j1 || !free(ni, nj)) continue;
      if (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj))) continue; // no corner cutting
      const n = idx(ni, nj), ng = g[cur] + (di && dj ? 1.414 : 1);
      if (ng < g[n]) { g[n] = ng; came[n] = cur; push(n, ng + h(ni, nj)); }
    }
  }
  if (found < 0) return null;
  const cells = []; for (let n = found; n >= 0; n = came[n]) cells.push([n % W + i0, Math.floor(n / W) + j0]);
  cells.reverse();
  return cells;
}
// String-pull: keep only corners, testing straight walkability between points.
function lineFree([ai, aj], [bi, bj]) {
  const n = Math.ceil(Math.hypot(bi - ai, bj - aj) * 2);
  for (let k = 1; k < n; k++) { const t = k / n; if (!free(Math.round(ai + (bi - ai) * t), Math.round(aj + (bj - aj) * t))) return false; }
  return true;
}
function pull(cells) {
  if (cells.length < 3) return cells;
  const out = [cells[0]]; let a = 0;
  for (let k = 2; k < cells.length; k++) if (!lineFree(cells[a], cells[k])) { out.push(cells[k - 1]); a = k - 1; }
  out.push(cells.at(-1)); return out;
}
// Smooth corners with quadratic Bezier fillets (Maps-style rounded route).
function smooth(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let k = 1; k < pts.length - 1; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], [cx, cz] = pts[k + 1];
    const r = Math.min(10, Math.hypot(bx - ax, bz - az) / 2, Math.hypot(cx - bx, cz - bz) / 2);
    const la = Math.hypot(bx - ax, bz - az) || 1, lc = Math.hypot(cx - bx, cz - bz) || 1;
    const p0 = [bx - (bx - ax) / la * r, bz - (bz - az) / la * r], p2 = [bx + (cx - bx) / lc * r, bz + (cz - bz) / lc * r];
    for (let t = 0; t <= 1; t += 0.2) out.push([(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * bx + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * bz + t * t * p2[1]]);
  }
  out.push(pts.at(-1)); return out;
}

const leg = (ax, az, bx, bz) => { const c = astar(ax, az, bx, bz); return c && c.length > 1 ? smooth(pull(c).map(([i, j]) => centre(i, j))) : [[ax, az], [bx, bz]]; };
// Crossing the zoo wall: always route through the main-gate passway (outside point -> inside point).
export function gatePoints() {
  const g = MAP.landmarks.find(l => l.id === 'gate'), Z = MAP.zoo, zc = [(Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2];
  const a = Math.atan2(g.x - zc[0], g.z - zc[1]);
  return { out: [g.x + Math.sin(a) * 14, g.z + Math.cos(a) * 14], in: [g.x - Math.sin(a) * 16, g.z - Math.cos(a) * 16], yaw: a + Math.PI };
}
function route(px, pz, tx, tz) {
  if (inZoo(px, pz) === inZoo(tx, tz)) return leg(px, pz, tx, tz);
  const G = gatePoints(), [a, b] = inZoo(px, pz) ? [G.in, G.out] : [G.out, G.in];
  return [...leg(px, pz, a[0], a[1]), ...leg(b[0], b[1], tx, tz).slice()];
}

export class Nav {
  constructor(scene) {
    this.scene = scene; this.path = null; this.target = null; this.t = 0; this.recalc = 0;
    const mk = (w, color, op, y) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide })); m.position.y = y; m.renderOrder = 3; m.frustumCulled = false; scene.add(m); m.userData.w = w; return m; };
    this.glow = mk(1.5, 0xff9cc4, 0.14, 0.1); this.line = mk(0.8, 0xffffff, 0.62, 0.11); // GTA-subtle lane
    // Blue lane with white chevrons that scroll toward the target (texture v runs along the route, 1 tile = 2.5 m).
    const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ff3d8b'; g.fillRect(0, 0, 32, 64); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(8, 40); g.lineTo(16, 28); g.lineTo(24, 40); g.stroke();
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    this.line.material.map = tex; this.tex = tex; this.hide();
  }
  prepare() { if (!grid) buildGrid(); }
  hide() { this.line.visible = this.glow.visible = false; this.path = null; }
  // target = { x, z, label } or null
  update(dt, P, target) {
    if (!grid) buildGrid();
    this.t += dt; this.recalc -= dt;
    if (!target || P.vehicle?.kind === 'bus' || P.para) { this.hide(); this.target = null; return; }
    const moved = !this.from || Math.hypot(P.x - this.from[0], P.z - this.from[1]) > 10;
    const retarget = !this.target || Math.hypot(target.x - this.target.x, target.z - this.target.z) > 12;
    if (retarget || moved || this.recalc <= 0) {
      this.recalc = 1.5; this.target = { ...target }; this.from = [P.x, P.z];
      this.path = route(P.x, P.z, target.x, target.z);
      this.path[0] = [P.x, P.z]; this.path[this.path.length - 1] = [target.x, target.z];
      this.build();
    }
    this.label = target.label + (inZoo(P.x, P.z) !== inZoo(target.x, target.z) ? ' · ' + (document.documentElement.lang === 'ta' ? 'கேட் வழியாக' : 'via zoo gate') : '');
    this.tex.offset.y = -(this.t * 1.2 % 1); // chevrons flow toward the target
  }
  build() {
    const pts = this.path; if (!pts || pts.length < 2) return;
    for (const m of [this.glow, this.line]) {
      const w = m.userData.w / 2, pos = [], idx = [], uv = []; let run = 0;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        if (i) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
        pos.push(p[0] + dz * w, 0, p[1] - dx * w, p[0] - dz * w, 0, p[1] + dx * w); uv.push(0, run / 2.5, 1, run / 2.5);
        if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      });
      m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.geometry.setIndex(idx);
      m.visible = true;
    }
    this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.len = this.cum.at(-1);
  }
  sample(s) {
    const pts = this.path, c = this.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++;
    const k = (s - c[i - 1]) / ((c[i] - c[i - 1]) || 1), a = pts[i - 1], b = pts[i];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[0] - a[0], b[1] - a[1])];
  }
  // Turn banner data: relative direction of the route ~15 m ahead, and distance left.
  banner(camYaw) {
    if (!this.path || !this.len) return null;
    const [x, z] = this.sample(Math.min(this.len, 15)), [x0, z0] = this.path[0];
    const rel = Math.atan2(Math.sin(Math.atan2(x - x0, z - z0) - camYaw), Math.cos(Math.atan2(x - x0, z - z0) - camYaw));
    const arrows = ['⬆️', '↖️', '⬅️', '↙️', '⬇️', '↘️', '➡️', '↗️'];
    const k = ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8;
    return { arrow: arrows[k], dist: Math.round(this.len), label: this.label };
  }
  minimapPath() { return this.path; }
  // Heading of the route ~8 m ahead of (x, z), or null when there is no usable route.
  ahead(x, z) {
    if (!this.path || !this.len || this.len < 8 || Math.hypot(x - this.path[0][0], z - this.path[0][1]) > 14) return null;
    const [ax, az] = this.sample(Math.min(this.len, 8));
    return Math.atan2(ax - x, az - z);
  }
}
