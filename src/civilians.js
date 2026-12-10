// Pooled crowd. People walk the footpaths, flee the tiger, and get cartoon "puff" knockdowns (never hurt).
import * as THREE from 'three';
import { makePersonLite } from './models.js';
import { MAP } from './data.js';
import { collide, inZoo, inLake } from './world.js';
import { sfx } from './audio.js';
import { angDiff, clamp } from './util.js';

const tmp = { x: 0, z: 0, hit: false };
const puffGeo = new THREE.SphereGeometry(0.6, 6, 4), puffMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });

export class Crowd {
  constructor(scene, max = 50) {
    this.scene = scene; this.list = []; this.target = 26;
    for (let i = 0; i < max; i++) {
      const m = makePersonLite(Math.random()); m.visible = false; scene.add(m);
      this.list.push({ mesh: m, active: false, x: 0, z: 0, yaw: 0, speed: 0, state: 'walk', t: 0, sawTiger: false, phase: Math.random() * 6 });
    }
    this.puffs = [];
    // Footpath spawn spots: alongside roads outside the zoo (which is closed during the operation).
    this.spots = [];
    for (const r of MAP.roads) {
      if (r.kind === 'path') continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1]; const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 10);
        const nx = (bz - az) / L, nz = -(bx - ax) / L;
        for (let k = 0; k < n; k++) for (const s of [1, -1]) {
          const t = (k + 0.5) / n, x = ax + (bx - ax) * t + nx * s * (r.width / 2 + 2), z = az + (bz - az) * t + nz * s * (r.width / 2 + 2);
          const nearZoo = [[0, 0], [180, 0], [-180, 0], [0, 180], [0, -180]].some(([ox, oz]) => inZoo(x + ox, z + oz)); // lockdown: nobody near the zoo or forest
          if (!nearZoo && !inLake(x, z, 2)) this.spots.push({ x, z, yaw: Math.atan2(bx - ax, bz - az) + (s > 0 ? 0 : Math.PI) });
        }
      }
    }
    // Extra hotspots: tea kadai, station platform, KCBT bays.
    this.hot = [{ x: -18, z: 30, r: 8 }, { x: -47, z: -390, r: 25 }, { x: -240, z: 420, r: 55 }];
  }
  spawn(c, px, pz) {
    const near = this.spots.filter(s => { const d = Math.hypot(s.x - px, s.z - pz); return d > 35 && d < 140; });
    let s;
    if (this.hot.some(h => Math.hypot(h.x - px, h.z - pz) < 160) && Math.random() < 0.45) {
      const h = this.hot.find(h => Math.hypot(h.x - px, h.z - pz) < 160);
      s = { x: h.x + (Math.random() - 0.5) * h.r * 2, z: h.z + (Math.random() - 0.5) * h.r * 2, yaw: Math.random() * 6.28 };
    } else s = near[Math.floor(Math.random() * near.length)];
    if (!s || collide(s.x, s.z, 0.4, tmp).hit) return;
    Object.assign(c, { active: true, x: s.x, z: s.z, yaw: s.yaw, speed: 1.2, state: Math.random() < 0.3 ? 'idle' : 'walk', t: 0, sawTiger: false });
    c.mesh.visible = true;
  }
  update(dt, G) {
    const P = G.player, T = G.tiger;
    let active = 0;
    for (const c of this.list) {
      if (!c.active) continue;
      active++;
      if (Math.hypot(c.x - P.x, c.z - P.z) > 170) { c.active = false; c.mesh.visible = false; continue; }
      c.t += dt;
      const td = T ? Math.hypot(T.x - c.x, T.z - c.z) : 999;
      const tigerScary = T && T.state !== 'captured' && !(T.state === 'drowsy' && T.drowsyT > 8);
      if (tigerScary && td < (G.env.night ? 15 : 25) && c.state !== 'down' && c.state !== 'dozing') {
        if (!c.sawTiger) { c.sawTiger = true; G.addPanic(3, 'sighting'); if (Math.random() < 0.5) sfx.scream(); }
        c.state = 'flee';
      }
      if (c.state === 'flee') {
        const away = Math.atan2(c.x - T.x, c.z - T.z);
        c.yaw += clamp(angDiff(c.yaw, away), -6 * dt, 6 * dt); c.speed = 5.5;
        if (td > 45) { c.state = 'walk'; c.speed = 1.2; }
        // Tiger brushes past: cartoon knockdown, +Public Panic.
        if (td < 2.2 && tigerScary) { c.state = 'down'; c.t = 0; this.puff(c.x, c.z); G.addPanic(12, 'knockdown'); G.stats.knockdowns++; }
      } else if (c.state === 'walk') {
        c.speed = 1.2;
        if (Math.random() < dt * 0.05) c.state = 'idle';
      } else if (c.state === 'idle') {
        c.speed = 0; if (Math.random() < dt * 0.15) { c.state = 'walk'; c.yaw += (Math.random() - 0.5) * 2; }
        // Phone up when the reporter or tiger is around: filming reels.
      } else if (c.state === 'down' || c.state === 'dozing') {
        c.speed = 0; if (c.t > (c.state === 'down' ? 3 : 6)) { c.state = 'flee'; c.t = 0; }
      }
      // Run from the player's speeding vehicle.
      if (P.vehicle && Math.abs(P.vehicle.speed) > 6) {
        const vd = Math.hypot(P.vehicle.x - c.x, P.vehicle.z - c.z);
        if (vd < 7 && c.state !== 'down') { c.yaw = Math.atan2(c.x - P.vehicle.x, c.z - P.vehicle.z); c.speed = 6; }
        if (vd < P.vehicle.r + 0.8 && c.state !== 'down') { c.state = 'down'; c.t = 0; this.puff(c.x, c.z); G.addPanic(8, 'bumped'); G.stats.damage += 200; G.say('civ', 'Aiyo! Paathu ottunga sir!'); }
      }
      if (c.speed > 0) {
        const nx = c.x + Math.sin(c.yaw) * c.speed * dt, nz = c.z + Math.cos(c.yaw) * c.speed * dt;
        const r = collide(nx, nz, 0.35, tmp);
        if (r.hit || inLake(r.x, r.z)) { c.yaw += 1.5 + Math.random(); } else { c.x = r.x; c.z = r.z; }
      }
      const down = c.state === 'down' || c.state === 'dozing';
      c.mesh.position.set(c.x, down ? 0.25 : Math.abs(Math.sin(c.t * c.speed * 3 + c.phase)) * 0.08 * Math.min(1, c.speed), c.z);
      c.mesh.rotation.set(down ? -Math.PI / 2 : 0, c.yaw, 0);
      if (c.state === 'flee') c.mesh.rotation.x = 0.15;
    }
    const want = Math.round(this.target * G.crowdMult);
    this.spawnT = (this.spawnT || 0) - dt;
    if (this.spawnT <= 0) { // throttled: footpath search is not free
      this.spawnT = 0.25;
      for (let i = active, n = 0; i < want && n < 3; i++, n++) { const c = this.list.find(c => !c.active); if (c) this.spawn(c, P.x, P.z); }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]; p.t += dt; p.m.scale.setScalar(1 + p.t * 3); p.m.material.opacity = Math.max(0, 0.8 - p.t);
      if (p.t > 0.8) { this.scene.remove(p.m); this.puffs.splice(i, 1); }
    }
  }
  puff(x, z) { const m = new THREE.Mesh(puffGeo, puffMat.clone()); m.position.set(x, 0.8, z); this.scene.add(m); this.puffs.push({ m, t: 0 }); }
  // Nearest civilian close to the dart line, if any (before the tiger).
  blocking(ax, az, bx, bz) {
    const L = Math.hypot(bx - ax, bz - az); let best = null, bt = 1;
    for (const c of this.list) {
      if (!c.active || c.state === 'down') continue;
      const t = ((c.x - ax) * (bx - ax) + (c.z - az) * (bz - az)) / (L * L);
      if (t <= 0.05 || t >= bt) continue;
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      if (Math.hypot(c.x - px, c.z - pz) < 0.7) { best = c; bt = t; }
    }
    return best;
  }
}
