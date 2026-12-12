// Vehicles: left-hand traffic AI on road lanes, arcade driving for the player, parked/borrowable cars.
import * as THREE from 'three';
import { makeVehicle, makeVehicleBaked, VEHICLES } from './models.js';
import { buildLanes, laneSample, collide, inLake } from './world.js';
import { clamp, angDiff } from './util.js';

const LEN = { auto: 2.6, bike: 1.8, car: 4.2, jeep: 4.0, bus: 10.5, bigbus: 10.5, police: 4.2, vet: 4.2, crpf: 7 };
const RAD = { auto: 1.0, bike: 0.6, car: 1.1, jeep: 1.2, bus: 1.5, bigbus: 1.5, police: 1.1, vet: 1.1, crpf: 1.4 };
// Lockdown: only the operation's own vehicles are on the road.
const TRAFFIC_MIX = ['jeep', 'jeep', 'police', 'police', 'crpf', 'vet'];
const CAR_COLS = [0xf5f5f5, 0xd0d0d0, 0x2c3e50, 0xb22222, 0xf2c200, 0x2a6ebd];
const tmp = { x: 0, z: 0, hit: false, nx: 0, nz: 0 }, LS1 = {}, LS2 = {};

export class Vehicle {
  constructor(scene, kind, x, z, yaw, { baked = true, color } = {}) {
    this.kind = kind; this.stats = VEHICLES[kind];
    this.mesh = baked ? makeVehicleBaked(kind, color) : makeVehicle(kind, color);
    scene.add(this.mesh); this.scene = scene;
    this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.steer = 0;
    this.hp = this.stats.hp; this.ai = 'parked'; this.lane = null; this.s = 0; this.honkT = 0; this.blockedT = 0;
    this.len = LEN[kind]; this.r = RAD[kind]; this.smoke = 0; this.dead = false;
    this.place();
  }
  place() { this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.yaw; }
  // Circles along the body for collision.
  circles() {
    const n = this.len > 6 ? 3 : this.len > 3 ? 2 : 1, out = [];
    for (let i = 0; i < n; i++) { const o = n === 1 ? 0 : (i / (n - 1) - 0.5) * (this.len - this.r * 2); out.push([this.x + Math.sin(this.yaw) * o, this.z + Math.cos(this.yaw) * o]); }
    return out;
  }
  collideWorld() {
    let hit = false, nx = 0, nz = 0;
    for (const [cx, cz] of this.circles()) {
      const c = collide(cx, cz, this.r, tmp);
      if (c.hit) { this.x += c.x - cx; this.z += c.z - cz; hit = true; nx += c.nx; nz += c.nz; }
    }
    return hit ? { nx, nz } : null;
  }
  remove() { this.scene.remove(this.mesh); }
}

export class Traffic {
  constructor(scene) {
    this.scene = scene; this.lanes = buildLanes(); this.list = []; this.mult = 1; this.jam = 0;
    this.totalW = this.lanes.reduce((a, l) => a + l.weight, 0);
  }
  addParked(p) { const v = new Vehicle(this.scene, p.kind, p.x, p.z, p.yaw); this.list.push(v); return v; }
  spawnNear(px, pz, minD, maxD) {
    for (let tries = 0; tries < 20; tries++) {
      let r = Math.random() * this.totalW, lane = this.lanes[0];
      for (const l of this.lanes) { r -= l.weight; if (r <= 0) { lane = l; break; } }
      const s = Math.random() * lane.len, p = laneSample(lane, s);
      const d = Math.hypot(p.x - px, p.z - pz);
      if (d < minD || d > maxD) continue;
      if (this.list.some(v => Math.hypot(v.x - p.x, v.z - p.z) < 14)) continue;
      let kind = TRAFFIC_MIX[Math.floor(Math.random() * TRAFFIC_MIX.length)];
      if (lane.road.kind === 'local' && kind === 'crpf') kind = 'jeep';
      const v = new Vehicle(this.scene, kind, p.x, p.z, p.yaw, { color: CAR_COLS[Math.floor(Math.random() * CAR_COLS.length)] });
      v.ai = 'traffic'; v.lane = lane; v.s = s; v.cruise = (kind === 'crpf' ? 8 : 10) * (0.85 + Math.random() * 0.3); // patrol pace
      v.speed = v.cruise * 0.6; this.list.push(v); return v;
    }
    return null;
  }
  // Keep traffic density around the player.
  maintain(px, pz, target) {
    target = Math.round(target * this.mult);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const v = this.list[i];
      if (v.ai === 'traffic' && (Math.hypot(v.x - px, v.z - pz) > 300 || v.dead)) { v.remove(); this.list.splice(i, 1); }
    }
    const active = this.list.filter(v => v.ai === 'traffic').length;
    for (let i = active; i < target; i++) this.spawnNear(px, pz, i < target / 2 ? 50 : 120, 260);
  }

  update(dt, G) {
    const P = G.player;
    for (const v of this.list) {
      if (v.ai === 'traffic') this.updateTraffic(v, dt, G);
      else if (v.ai === 'player') driveVehicle(v, dt, G);
      else if (v.ai === 'follow') this.updateFollower(v, dt, G);
      else { v.speed *= Math.max(0, 1 - dt * 3); if (Math.abs(v.speed) > 0.1) { v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt; v.collideWorld(); } }
      v.place();
      if (v.mesh.userData.wheels) v.mesh.userData.wheels.forEach(w => { w.rotation.x += v.speed * dt * 2.5; });
    }
    // Vehicle–vehicle separation; the player's vehicle takes damage.
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) {
      const a = this.list[i], b = this.list[j];
      if (Math.abs(a.x - b.x) > 14 || Math.abs(a.z - b.z) > 14) continue;
      for (const [ax, az] of a.circles()) for (const [bx, bz] of b.circles()) {
        const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), rr = a.r + b.r;
        if (d < rr && d > 0.01) {
          const push = (rr - d) / 2, ux = dx / d, uz = dz / d;
          const am = VEHICLES[a.kind].mass, bm = VEHICLES[b.kind].mass, ta = bm / (am + bm), tb = am / (am + bm);
          a.x -= ux * push * 2 * ta; a.z -= uz * push * 2 * ta; b.x += ux * push * 2 * tb; b.z += uz * push * 2 * tb;
          const rel = Math.abs(a.speed - b.speed);
          if ((a.ai === 'player' || b.ai === 'player') && rel > 4) {
            const pv = a.ai === 'player' ? a : b; G.vehicleCrash(pv, rel);
            a.speed *= 0.5; b.speed *= 0.5;
          }
        }
      }
    }
    void P;
  }

  updateTraffic(v, dt, G) {
    // Brake for anything in front: vehicles, player, tiger, civilians.
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    let clear = 26;
    const check = (x, z, r = 1.5) => {
      const dx = x - v.x, dz = z - v.z, along = dx * fx + dz * fz;
      if (along <= 0 || along > 26) return;
      const side = Math.abs(dx * fz - dz * fx);
      if (side < r + v.r + 0.4) clear = Math.min(clear, along - v.len / 2 - r);
    };
    for (const o of G.traffic.list) if (o !== v && Math.abs(o.x - v.x) < 30 && Math.abs(o.z - v.z) < 30) check(o.x, o.z, o.len / 2);
    if (!G.player.vehicle) check(G.player.x, G.player.z, 0.6);
    if (G.tiger) check(G.tiger.x, G.tiger.z, 1.5);
    for (const c of G.civs.list) if (c.active && Math.abs(c.x - v.x) < 26 && Math.abs(c.z - v.z) < 26) check(c.x, c.z, 0.5);
    for (const rb of G.roadblocks) check(rb.x, rb.z, rb.r);
    let target = v.cruise * (G.env.rain > 0.3 ? 0.8 : 1) * (1 - G.traffic.jam * 0.6);
    if (clear < 14) target = Math.min(target, Math.max(0, (clear - 3) * 0.9));
    v.speed += clamp(target - v.speed, -14 * dt, 4 * dt);
    if (v.speed < 0.5 && clear < 8) {
      v.blockedT += dt;
      if (v.blockedT > 2 && (v.honkT -= dt) < 0) { v.honkT = 2 + Math.random() * 4; G.honkNear(v); }
    } else v.blockedT = 0;
    v.s += v.speed * dt;
    if (v.s >= v.lane.len - 1) { v.dead = true; return; }
    const p = laneSample(v.lane, v.s, LS1), ahead = laneSample(v.lane, v.s + 4, LS2);
    v.x = p.x; v.z = p.z; v.yaw += angDiff(v.yaw, Math.atan2(ahead.x - p.x, ahead.z - p.z)) * Math.min(1, dt * 6);
  }

  // Reporter van: chases the player at about 40 km/h.
  updateFollower(v, dt, G) {
    const tx = G.player.x, tz = G.player.z, d = Math.hypot(tx - v.x, tz - v.z);
    const target = d > 14 ? 11 : 0;
    v.speed += clamp(target - v.speed, -10 * dt, 5 * dt);
    v.yaw += clamp(angDiff(v.yaw, Math.atan2(tx - v.x, tz - v.z)), -1.6 * dt, 1.6 * dt);
    v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt;
    if (v.collideWorld()) v.speed *= 0.6;
  }
}

// Arcade driving for the player's vehicle.
export function driveVehicle(v, dt, G) {
  const inp = G.input, st = v.stats;
  let throttle = clamp(inp.move.y * 1.35, -1, 1), steerIn = -inp.move.x; // a phone stick rarely reaches 1.0
  const mag = Math.min(1, Math.hypot(inp.move.x, inp.move.y));
  if (inp.isTouch && mag > 0.2) { // point the stick where you want to go; the frame is latched while the thumb is down so the turning camera can't feed back
    if (v.ref === undefined) v.ref = G.camYaw;
    const want = v.ref - Math.atan2(inp.move.x, inp.move.y), diff = Math.atan2(Math.sin(want - v.yaw), Math.cos(want - v.yaw));
    if (inp.move.y < -0.7 && Math.abs(inp.move.x) < 0.45) { throttle = -mag; steerIn = 0; } // pull straight back: brake, then reverse
    else { steerIn = clamp(diff * 1.8, -1, 1); throttle = mag * (Math.abs(diff) > 1.4 ? 0.55 : 1); }
  } else v.ref = undefined;
  const grip = (G.env.rain > 0.3 ? 0.7 : 1);
  const top = st.top * (v.hp < st.hp * 0.25 ? 0.6 : 1);
  if (throttle > 0.1) v.speed += st.accel * throttle * dt;
  else if (throttle < -0.1) v.speed += (v.speed > 0.5 ? -st.accel * 2.2 : -st.accel * 0.6) * -throttle * dt;
  else v.speed *= Math.max(0, 1 - dt * 0.8);
  v.speed = clamp(v.speed, -top * 0.35, top);
  // Off-road: a mild cap (the jeep ignores it). Every vehicle stays well above a sprint (9 m/s).
  if (!G.onRoadAt(v.x, v.z) && v.kind !== 'jeep') v.speed = clamp(v.speed, -top * 0.3, top * (v.kind === 'auto' ? 0.75 : 0.82));
  const speedFactor = Math.max(throttle > 0.1 ? 0.45 : 0, clamp(Math.abs(v.speed) / 6, 0, 1)) * (v.speed >= 0 ? 1 : -1); // can turn while pulling away
  v.steer += (steerIn - v.steer) * Math.min(1, dt * 8);
  v.yaw += v.steer * st.handling * grip * speedFactor * dt;
  const ox = v.x, oz = v.z;
  v.x += Math.sin(v.yaw) * v.speed * dt; v.z += Math.cos(v.yaw) * v.speed * dt;
  if (inLake(v.x, v.z, 1)) { v.x = ox; v.z = oz; v.speed *= -0.3; } // no driving into Otteri
  const hit = v.collideWorld();
  if (hit && Math.abs(v.speed) > 3) { G.vehicleCrash(v, Math.abs(v.speed)); v.speed *= -0.25; }
  // Auto tips at high speed on hard turns: fun wobble, small damage.
  if (v.kind === 'auto') {
    const lean = v.steer * Math.max(0, v.speed - 11) * 0.05;
    v.mesh.rotation.z = clamp(lean, -0.5, 0.5);
    if (Math.abs(lean) > 0.45 && Math.random() < dt * 2) { v.speed *= 0.6; G.say('auto', 'Sir, mella!! Auto kavizhndhurum!'); }
  } else if (v.kind === 'bike') v.mesh.rotation.z = -v.steer * clamp(v.speed / 20, 0, 0.4);
}

export function makeFollowerVan(scene, x, z) {
  const v = new Vehicle(scene, 'car', x, z, 0, { baked: false, color: 0xffffff });
  // "PULI TV" livery stripe.
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#d92b2b'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = 'bold 40px system-ui'; g.fillText('PULI TV', 40, 46);
  const t = new THREE.CanvasTexture(c);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.75), new THREE.MeshBasicMaterial({ map: t })); p.position.set(s * 0.89, 0.8, 0); p.rotation.y = s * Math.PI / 2; v.mesh.add(p); }
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.1, 0.3, 8), new THREE.MeshLambertMaterial({ color: 0xdddddd })); dish.position.set(0, 1.8, -1); v.mesh.add(dish);
  v.ai = 'follow';
  return v;
}
