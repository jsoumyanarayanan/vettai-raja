// Officer Vetri: on-foot controller, kit, and entering/leaving vehicles.
import { makeRanger } from './ranger.js';
import { collide, inLake, inZoo } from './world.js';
import { MAP } from './data.js';
import { clamp, angDiff } from './util.js';

const tmp = { x: 0, z: 0, hit: false };
// Where the ranger sits in each vehicle (local x, y, z; driver on the right, Indian style) and which ones you can see him in.
const SEAT = { jeep: [-0.42, 0.24, -0.3], bike: [0, 0.12, -0.2], auto: [0, -0.1, 0.35], car: [-0.4, -0.25, -0.2], crpf: [-0.5, 0.45, 2.4], bus: [-0.8, 0.5, 4.2] };
const OPEN = { jeep: 1, bike: 1, auto: 1 };
const NOISE = { auto: 25, bike: 30, jeep: 35, car: 28, bus: 45, bigbus: 45 };

export class Player {
  constructor(scene, x, z) {
    this.mesh = makeRanger(); this.mesh.rotation.order = 'YXZ'; scene.add(this.mesh); this.scene = scene; this.shotT = 9; // yaw first, so flips pitch along the facing
    this.x = x; this.z = z; this.yaw = Math.PI / 2; this.speed = 0; this.t = 0;
    this.stamina = 100; this.hp = 100; this.knockT = 0; this.vehicle = null;
    this.mag = 6; this.reserve = 30; this.reloadT = 0; this.nets = 4; this.baits = 6; this.kit = {}; this.thermalT = 0;
    this.droneCD = 0; this.droneT = 0; this.aimT = 0; this.aimYaw = 0;
  }
  noise(env) {
    let n = this.vehicle ? NOISE[this.vehicle.kind] * (Math.abs(this.vehicle.speed) > 1 ? 1 : 0.4) : this.speed > 5 ? 15 : this.speed > 3 ? 10 : 5;
    if (env.rain > 0.3) n *= 0.6;
    if (env.night && this.vehicle) n += 10;
    return n;
  }
  update(dt, G) {
    this.t += dt;
    this.droneCD = Math.max(0, this.droneCD - dt); this.droneT = Math.max(0, this.droneT - dt);
    this.aimT = Math.max(0, this.aimT - dt);
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) { const n = Math.min(6 - this.mag, this.reserve); this.mag += n; this.reserve -= n; } }
    this.shotT += dt;
    const A = this.mesh.userData.animate;
    if (this.vehicle) return this.ride(dt);
    this.mesh.visible = true;
    if (this.para) { // the game steers the glide; arms work the toggles, legs flare for the landing
      const p = this.para; A(dt, 0, false, false, false, 'para', 0, { steer: G.input.move.x, land: p.landing || (p.lift <= 0 && p.alt < 6) ? 1 : 0 }); return;
    }
    if (this.knockT > 0) {
      this.knockT -= dt; this.speed = 0;
      this.mesh.position.set(this.x, 0, this.z); A(dt, 0, false, true, false, 'knock', 1 - this.knockT / 1.2);
      return;
    }
    if (this.alight) { // swing out of the seat and step down
      const a = this.alight; a.t += dt; const u = Math.min(1, a.t / 0.55), e = u * u * (3 - 2 * u);
      this.mesh.position.set(a.x + (this.x - a.x) * e, a.y * (1 - e), a.z + (this.z - a.z) * e);
      this.mesh.rotation.set(0, a.yaw + angDiff(a.yaw, this.yaw) * e, 0);
      A(dt, 0, false, false, false, 'board', 1 - u, { fast: true });
      if (u >= 1) this.alight = null;
      return;
    }
    if (this.act) { // timed moves that own the body: landing roll, setting bait down
      const a = this.act; a.t += dt; const p = Math.min(1, a.t / a.dur);
      if (a.pose === 'roll') { const c = collide(this.x + Math.sin(this.yaw) * 3.5 * (1 - p) * dt, this.z + Math.cos(this.yaw) * 3.5 * (1 - p) * dt, 0.45, tmp); this.x = c.x; this.z = c.z; }
      this.speed = 0; this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.set(0, this.yaw, 0);
      A(dt, 0, false, false, false, a.pose, p, { fast: true });
      if (p >= 1) this.act = null;
      return;
    }
    const inp = G.input, mv = inp.move;
    const mag = Math.min(1, Math.hypot(mv.x, mv.y));
    // Parkour (Vector-style): mid-trick the move plays out by itself and nothing can touch you.
    if (this.trick) return this.updateTrick(dt, G);
    this.trickCD = Math.max(0, (this.trickCD || 0) - dt);
    const jump = inp.pressed?.delete('jump');
    if ((jump || (mag > 0.5 && this.speed > 3.2)) && this.trickCD <= 0 && !this.swimming && this.tryTrick(G, jump)) return this.updateTrick(0, G);
    let target = 0;
    if (mag > 0.1) {
      const sprint = inp.sprint; // Vetri never runs out of energy
      // Momentum: start at a walk, build to a run, and only reach a full sprint after a couple of seconds.
      this.runT = (this.runT || 0) + dt;
      const ramp = Math.min(1, this.runT / 2.2), e = ramp * ramp * (3 - 2 * ramp);
      const sprintRamp = Math.min(1, Math.max(0, (this.runT - 1.5) / 2));
      target = this.sneak ? 1.7 * mag : mag > 0.6 ? 1.8 + e * 3.7 + (sprint ? sprintRamp * 3.5 : 0) : 1.8 * Math.max(0.5, mag / 0.6);
      // Camera-relative movement with a latched frame: while the stick is held, directions are measured
      // from where the camera pointed when you started pushing (plus any deliberate look), so the camera
      // easing behind Vetri can never feed back into the stick and spin him in circles.
      let want;
      const sa = Math.atan2(-mv.x, mv.y); // stick angle: 0 = up, -pi/2 = right
      if (G.settings?.controls !== 'classic') {
        // Point-and-settle: a push means "go that way on screen as it looks right now". The screen frame is
        // captured when you start pushing or swing the stick to a clearly new direction (>60 deg); holding or
        // wobbling the stick never re-captures it, so he turns once, runs straight, and the camera settles
        // in behind him. Then "up" is straight ahead again.
        // A swing to a new direction is taken once the thumb has settled (~80 ms), never mid-slide,
        // so sliding from right back to up means "straight ahead now", not a half-way angle.
        // Slide speed from a smoothed thumb angle, so touch jitter never reads as a slide.
        const prevF = this.saF ?? sa; this.saF = prevF + angDiff(prevF, sa) * Math.min(1, dt * 16);
        const spin = Math.abs(angDiff(prevF, this.saF)) / Math.max(dt, 1e-3);
        if (this.refYaw === undefined) { this.refYaw = G.camYaw; this.stickA = sa; this.settleT = 0; }
        const swung = Math.abs(angDiff(this.stickA, sa)) > 1.05;
        if (swung) { this.settleT = spin < 1.8 ? this.settleT + dt : 0; if (this.settleT >= 0.08) { this.refYaw = G.camYaw; this.stickA = sa; this.settleT = 0; } }
        this.refYaw += inp.look || 0;
        const hold = this.lastWant !== undefined && (spin > 1.8 || Math.abs(angDiff(this.stickA, sa)) > 1.05); // thumb mid-slide: keep the current line
        want = hold ? this.lastWant : this.refYaw + sa;
        this.lastWant = want;
      } else {
        if (this.refYaw === undefined) this.refYaw = G.camYaw;
        this.refYaw += inp.look || 0;
        want = this.refYaw + Math.atan2(-mv.x, mv.y);
      }
      // Maps-style guidance: if you are roughly heading along the blue route, the route gently bends you round corners.
      const rd = G.nav?.ahead(this.x, this.z);
      if (rd !== null && rd !== undefined && G.settings?.assist !== false) { const off = angDiff(want, rd); if (Math.abs(off) < 0.55) want += off * 0.6; }
      if (this.moveYaw === undefined) this.moveYaw = this.speed > 0.5 ? this.yaw : want;
      if (Math.abs(angDiff(this.moveYaw, want)) > 2.2) this.runT *= 0.4; // a hard reversal costs momentum
      // Smooth heading: turn rate falls as speed rises (tight when walking, car-like arcs at a sprint).
      const rate = this.sneak ? 7 : 9 - Math.min(5, this.speed * 0.55);
      const d = angDiff(this.moveYaw, want);
      this.moveYaw += clamp(d * Math.min(1, dt * 10), -rate * dt, rate * dt);
      if (this.aimT <= 0) this.yaw = this.moveYaw;
    } else { this.refYaw = undefined; this.saF = undefined; this.lastWant = undefined; if (this.speed < 0.3) this.moveYaw = undefined; }
    if (this.aimT > 0) this.yaw += angDiff(this.yaw, this.aimYaw) * Math.min(1, dt * 18);
    if (mag <= 0.1 || this.knockT > 0) this.runT = 0;
    this.speed += clamp(target - this.speed, -12 * dt, 3.2 * dt); // gradual acceleration, quicker braking
    if (this.speed > 0.05) {
      const my = this.moveYaw ?? this.yaw;
      const nx = this.x + Math.sin(my) * this.speed * dt, nz = this.z + Math.cos(my) * this.speed * dt;
      const c = collide(nx, nz, 0.45, tmp);
      this.x = c.x; this.z = c.z;
    }
    // Wading and swimming: allowed, but slow (2.4 m/s), shoulders above the water.
    const wet = inLake(this.x, this.z, -1);
    if (wet && !this.swimming && !this.toldSwim) { this.toldSwim = true; G.hint('🏊 Swimming: slow going. A dosed Kumar swims to the bank. Wait for him there.'); }
    this.swimming = wet; if (wet) this.speed = Math.min(this.speed, 2.4);
    this.mesh.position.set(this.x, wet ? -0.95 : 0, this.z); this.mesh.rotation.set(0, this.yaw, 0);
    // Firing positions: kneel or go prone when standing still, stand and shoot on the move; then work the bolt.
    const aim = this.aimT > 0, still = this.speed < 0.5;
    let pose = null, p = 0;
    if (wet) pose = 'swim';
    else if (G.fpv) pose = 'remote';
    else if (aim && still && this.stance !== 'stand') pose = this.stance;
    else if (aim && this.shotT > 0.22 && this.shotT < 0.65) pose = 'cycle';
    else if (!aim && this.reloadT > 0) { pose = 'reload'; p = 1 - this.reloadT / 2.2; }
    A(dt, this.speed, aim, false, this.sneak && !pose, pose, p, { rec: Math.max(0, 1 - this.shotT / 0.18) });
  }
  // ---------- Parkour ----------
  // Probe ahead: blocked close in, free a little further = something to vault or climb.
  tryTrick(G, manual) {
    const dir = this.moveYaw ?? this.yaw, sx = this.x, sz = this.z, sin = Math.sin(dir), cos = Math.cos(dir);
    const at = d => [sx + sin * d, sz + cos * d], hit = (d, r = 0.35) => { const [x, z] = at(d); return collide(x, z, r, tmp).hit; };
    let dHit = 0; for (let d = 0.5; d <= (manual ? 1.6 : 1.0); d += 0.15) if (hit(d)) { dHit = d; break; }
    const sprint = this.speed > 7.5, r = Math.random();
    if (!dHit) { // open ground: only a manual jump does something
      if (!manual) return false;
      const name = sprint ? (r < 0.4 ? 'FRONT FLIP' : r < 0.7 ? 'SIDE FLIP' : 'GAINER') : this.speed < 1 ? 'BACKFLIP' : 'JUMP';
      const len = Math.max(1.2, this.speed * 0.55), [lx, lz] = at(len);
      if (collide(lx, lz, 0.45, tmp).hit || inLake(lx, lz, 0)) return false;
      return this.startTrick(name, { kind: 'hop', sx, sz, lx, lz, dur: name === 'JUMP' ? 0.5 : 0.75, h: name === 'JUMP' ? 0.8 : 1.4 }, G);
    }
    let dFree = 0; for (let d = dHit + 0.4; d <= 4.8; d += 0.2) { const [x, z] = at(d); if (!collide(x, z, 0.45, tmp).hit && !inLake(x, z, 0) && Math.abs(x) < MAP.half - 3) { dFree = d; break; } }
    if (!dFree) return false; // too thick: a building, not a wall
    let [lx, lz] = at(dFree + 0.5); if (collide(lx, lz, 0.45, tmp).hit) [lx, lz] = at(dFree);
    const high = inZoo(sx, sz) !== inZoo(lx, lz); // the compound wall
    if (high) {
      const [wx, wz] = at(Math.max(0.2, dHit - 0.25)), [ox, oz] = at(dFree - 0.3);
      return this.startTrick('WALL CLIMB › CAT LEAP › ROLL', { kind: 'climb', sx, sz, wx, wz, ox, oz, lx, lz, dur: 1.45 }, G);
    }
    const long = dFree > 2.8;
    const pool = long ? ['DOUBLE KONG', 'KONG VAULT', 'DASH VAULT'] : sprint ? ['KONG VAULT', 'SPEED VAULT', 'KASH VAULT', 'SCREWDRIVER', 'FRONT FLIP VAULT', 'DASH VAULT'] : ['SPEED VAULT', 'LAZY VAULT', 'MONKEY VAULT', 'REVERSE VAULT', 'KONG VAULT'];
    return this.startTrick(pool[Math.floor(r * pool.length)], { kind: 'vault', sx, sz, lx, lz, dur: long ? 0.85 : 0.6, h: long ? 1.35 : 1.15 }, G);
  }
  startTrick(name, T, G) {
    T.name = name; T.t = 0; T.exit = Math.max(this.speed, 4); this.trick = T;
    G.onTrick?.(name);
    return true;
  }
  updateTrick(dt, G) {
    const T = this.trick; T.t += dt;
    const k = Math.min(1, T.t / T.dur), L = (a, b, s) => a + (b - a) * s, S = Math.sin(k * Math.PI), TAU = Math.PI * 2;
    let x, z, y, px = 0, ry = 0, rz = 0, legs = 0;
    if (T.kind === 'climb') { // run up the wall, pull over the top, drop and roll out
      if (k < 0.42) { const a = k / 0.42; x = L(T.sx, T.wx, Math.min(1, a * 2)); z = L(T.sz, T.wz, Math.min(1, a * 2)); y = 2.75 * a * a * (3 - 2 * a); px = -0.3; legs = 4; }
      else if (k < 0.68) { const b = (k - 0.42) / 0.26; x = L(T.wx, T.ox, b); z = L(T.wz, T.oz, b); y = 2.75 + 0.35 * Math.sin(b * Math.PI); px = 0.7 * Math.sin(b * Math.PI); }
      else { const c = (k - 0.68) / 0.32; x = L(T.ox, T.lx, c); z = L(T.oz, T.lz, c); y = 2.75 * (1 - c) * (1 - c); px = c > 0.55 ? (c - 0.55) / 0.45 * TAU : 0; }
    } else {
      x = L(T.sx, T.lx, k); z = L(T.sz, T.lz, k); y = T.h * 4 * k * (1 - k);
      switch (T.name) {
        case 'SPEED VAULT': rz = 0.95 * S; break;
        case 'LAZY VAULT': rz = -0.8 * S; ry = 0.7 * S; break;
        case 'KONG VAULT': px = 0.95 * S; break;
        case 'DOUBLE KONG': px = 0.9 * Math.abs(Math.sin(k * TAU)); break;
        case 'DASH VAULT': px = -0.75 * S; break;
        case 'MONKEY VAULT': px = 0.5 * S; break;
        case 'KASH VAULT': px = k < 0.5 ? 0.9 * Math.sin(k * TAU) : -0.7 * Math.sin((k - 0.5) * TAU); break;
        case 'REVERSE VAULT': ry = TAU * k; rz = 0.4 * S; break;
        case 'SCREWDRIVER': px = 0.8 * S; ry = TAU * k; break;
        case 'FRONT FLIP VAULT': case 'FRONT FLIP': px = TAU * k; break;
        case 'SIDE FLIP': rz = TAU * k; break;
        case 'GAINER': px = -TAU * k; break;
        case 'BACKFLIP': px = -TAU * k; break;
        default: px = 0.15 * S;
      }
    }
    this.x = x; this.z = z; this.speed = T.exit;
    this.mesh.position.set(x, y, z); this.mesh.rotation.set(px, this.yaw + ry, rz);
    this.mesh.userData.animate(dt, legs, false, false, false, 'trick', k, { kind: T.kind, name: T.name, fast: true });
    if (k >= 1) { this.trick = null; this.trickCD = 0.3; this.mesh.position.y = 0; this.mesh.rotation.set(0, this.yaw, 0); }
  }
  // ---------- Vehicles: climb in, drive seated (visible in open vehicles), climb out ----------
  seat(v) { return SEAT[v.kind] || SEAT[v.kind.includes('bus') ? 'bus' : 'car']; }
  enter(v) {
    this.vehicle = v; v.ai = 'player'; v.lane = null; this.alight = null; this.act = null;
    v.mesh.add(this.mesh); this.board = { t: 0 };
  }
  ride(dt) {
    const v = this.vehicle, s = this.seat(v), b = this.board;
    this.x = v.x; this.z = v.z; this.yaw = v.yaw;
    let p = 1; if (b) { b.t += dt; p = Math.min(1, b.t / 0.6); if (p >= 1) this.board = null; }
    const e = p * p * (3 - 2 * p), dx = -(v.r + 0.45);
    this.mesh.position.set(dx + (s[0] - dx) * e, s[1] * e, s[2]); this.mesh.rotation.set(0, (1 - e) * Math.PI / 2, 0);
    this.mesh.visible = !!OPEN[v.kind] || !!b;
    this.mesh.userData.animate(dt, 0, false, false, false, b ? 'board' : v.kind === 'bike' ? 'ride' : 'seat', p, { steer: v.steer, fast: !!b });
  }
  exit(instant = false) {
    const v = this.vehicle; if (!v) return;
    v.ai = 'parked'; this.vehicle = null; this.board = null;
    const s = this.seat(v), c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
    v.mesh.remove(this.mesh); this.scene.add(this.mesh); this.mesh.visible = true;
    this.alight = instant ? null : { t: 0, x: v.x + s[0] * c + s[2] * sn, y: s[1], z: v.z - s[0] * sn + s[2] * c, yaw: v.yaw };
    // Step out on the driver's side if it is clear, else the other, facing away from the vehicle.
    for (const side of [-1, 1]) {
      const a = v.yaw + side * Math.PI / 2, d = v.r + 1.2 + (v.kind.includes('bus') ? 0.8 : 0);
      const x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d;
      if (!collide(x, z, 0.45, tmp).hit && !inLake(x, z, 1) && Math.abs(x) < MAP.half - 3) { this.x = x; this.z = z; this.yaw = a; break; }
    }
    this.speed = 0; this.moveYaw = undefined;
  }
}
