// Kumar: tiger AI state machine (ROAM, STALK, HIDE, FLEE, CHARGE, DROWSY, CAPTURED).
import * as THREE from 'three';
import { makeRealTiger } from './tigermodel.js';
import { collide, inLake, world } from './world.js';
import { MAP } from './data.js';
import { sfx } from './audio.js';
import { angDiff, clamp } from './util.js';

const SPEED = { walk: 3, trot: 7, sprint: 16, swim: 2, drowsy: 1.5 };
const tmp = { x: 0, z: 0, hit: false };
const NET_GEO = new THREE.SphereGeometry(1.7, 12, 8), NET_MAT = new THREE.MeshBasicMaterial({ color: 0xe8dcb5, wireframe: true });

export class Tiger {
  // Night/thermal readability: the fur texture itself glows (stripes stay visible).
  glow(v, col = 0xff9a4a) {
    this.mesh.traverse(o => { const m = o.material; if (!m?.emissive) return; if (m.map && m.emissiveMap !== m.map) { m.emissiveMap = m.map; m.needsUpdate = true; } m.emissive.set(col); m.emissiveIntensity = v; });
  }
  constructor(scene, x, z, opts = {}) {
    this.mesh = makeRealTiger(opts.quality); scene.add(this.mesh); this.roarAnim = 0; this.lookYaw = 0;
    this.x = x; this.z = z; this.yaw = Math.random() * 6.28; this.speed = 0;
    this.state = 'roam'; this.stateT = 0; this.t = 0;
    this.stamina = 100; this.panic = opts.panic0 ?? 20; this.dose = opts.dose0 ?? 0; this.lastHit = -99;
    this.target = null; this.swim = !!opts.swim; this.escape = opts.escape || null;
    this.pugDist = 0; this.roarT = 5; this.lured = null; this.eatT = 0;
    this.sprintT = 0; this.drowsyT = 0; this.chargeT = 0; this.swatted = false;
    this.inWater = false; this.spotted = false; this.lastSeenPos = { x, z };
    // Escaped-animal condition: an injured foreleg (limp, no full gallop), rising hunger and thirst.
    this.injured = opts.injured ?? true; this.hunger = opts.hunger ?? 55; this.thirst = opts.thirst ?? 45;
    this.need = null; this.drinkT = 0;
    this.agit = 0.2; this.swipeT = 0; this.waterT = 0; this.bluff = false; // agitation 0..1 drives warnings, bluff and real charges
    this.zzz = makeZzz(); scene.add(this.zzz);
    this.place();
  }
  place() { this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.yaw; }
  setState(s) { if (this.state === s) return; this.state = s; this.stateT = 0; this.target = null; this.swatted = false; }

  // Pick a waypoint, scored by distance from a threat and cover.
  pickWaypoint(fromX, fromZ, wantFar, preferCover) {
    let best = null, bs = -Infinity;
    for (let i = 0; i < 40; i++) {
      const w = world.tigerWaypoints[Math.floor(Math.random() * world.tigerWaypoints.length)];
      const dSelf = Math.hypot(w.x - this.x, w.z - this.z);
      if (dSelf < 25 || dSelf > 220) continue;
      const dThreat = Math.hypot(w.x - fromX, w.z - fromZ);
      let s = (wantFar ? dThreat : -Math.abs(dThreat - 60)) * 0.02 + (preferCover ? w.cover * 3 : 0) - dSelf * 0.004 + Math.random();
      if (this.escape) s -= Math.hypot(w.x - this.escape[0], w.z - this.escape[1]) * 0.012;
      if (w.shore && this.swim) s += 1.5;
      if (this.avoid) for (const [ax, az, ar] of this.avoid) if (Math.hypot(w.x - ax, w.z - az) < ar) s -= 3; // searchlights, checkpoints, crowds
      if (this.injured) s += w.cover * 1.2;
      if (s > bs) { bs = s; best = w; }
    }
    return best || { x: this.x + (Math.random() - 0.5) * 80, z: this.z + (Math.random() - 0.5) * 80 };
  }

  // Main update. G gives player, env, vehicles, baits, callbacks.
  update(dt, G) {
    this.t += dt; this.stateT += dt;
    const P = G.player, px = P.x, pz = P.z;
    const dx = px - this.x, dz = pz - this.z, dist = Math.hypot(dx, dz);
    const env = G.env;
    if (this.state === 'captured') { this.speed = 0; this.anim(dt, G); return; }
    if (this.netT > 0) { // tangled in the net: he thrashes in place, then tears free angry
      if (!this.netMesh) { this.netMesh = new THREE.Mesh(NET_GEO, NET_MAT); this.netMesh.position.y = 0.9; this.mesh.add(this.netMesh); }
      this.netMesh.rotation.y += dt * 2; this.netMesh.scale.setScalar(1 + Math.sin(this.t * 9) * 0.05);
      this.netT -= dt; this.speed = 0; this.agit = Math.min(1, this.agit + dt * 0.2); this.swipeT = Math.max(this.swipeT, 0.3 * Math.abs(Math.sin(this.t * 7)));
      if (G.time - this.lastHit > 8) this.dose = Math.max(0, this.dose - 0.04 * dt);
      if (this.dose >= 1) { this.netT = 0; this.setState('drowsy'); this.drowsyT = 0; G.say('boss', 'Avan thoonguraan! NET podu, 20 second dhaan!', true); }
      if (this.netT <= 0) { this.mesh.remove(this.netMesh); this.netMesh = null; }
      if (this.netT > 0) { /* still tangled */ } else if (this.state !== 'drowsy') { this.setState('flee'); G.say('boss', 'Net-a kizhichittaan! Thirumba dart podu!'); }
      this.anim(dt, G); return;
    }

    // Dose decays once 10 s pass without a hit.
    if (this.state !== 'drowsy' && G.time - this.lastHit > 10) this.dose = Math.max(0, this.dose - 0.04 * dt);
    if (this.dose >= 1 && this.state !== 'drowsy') { this.setState('drowsy'); this.drowsyT = 0; G.say('boss', 'Avan thoonguraan! NET podu, 20 second dhaan!', true); }

    // Senses.
    const coverHere = world.coverAt(px, pz);
    let sightR = env.night ? 20 : env.rain > 0.3 ? 25 : 35;
    if (coverHere > 0.5) sightR = 12;
    if (env.night && G.playerLit) sightR = Math.max(sightR, 50); // he sees your torch
    const facing = Math.abs(angDiff(this.yaw, Math.atan2(dx, dz))) < 0.96;
    const sees = dist < sightR && facing;
    const hears = dist < G.playerNoise;
    const aware = sees || hears || dist < 6;

    // Panic dynamics.
    let nearVeh = false;
    for (const v of G.vehicles) if (v.speed > 2 && Math.hypot(v.x - this.x, v.z - this.z) < 15) { nearVeh = true; break; }
    this.panic = clamp(this.panic + (nearVeh ? 5 : -2) * dt, 0, 100);
    if (G.hornAt && Math.hypot(G.hornAt.x - this.x, G.hornAt.z - this.z) < G.hornAt.r) this.panic = clamp(this.panic + 10, 0, 100);

    // Agitation: a hungry, hurt, cornered animal. Rises when you close in, when darted, near traffic; settles when left alone.
    const base = (this.injured ? 0.12 : 0) + this.hunger / 500;
    this.agit = clamp(this.agit + ((dist < 22 ? (22 - dist) / 22 * 0.35 : 0) + (nearVeh ? 0.15 : 0) - 0.06 + (this.agit < base ? 0.08 : 0)) * dt, 0, 1);
    this.swipeT = Math.max(0, this.swipeT - dt);
    // Needs: thirst climbs faster in the midday heat, hunger steadily; both make him bolder and more predictable.
    const heat = env.tod === 'noon' ? 1.6 : env.night ? 0.6 : 1;
    this.thirst = Math.min(100, this.thirst + dt * 0.45 * heat); this.hunger = Math.min(100, this.hunger + dt * 0.2);
    // Lights and observers he avoids (cordon towers, guards, ranger torches).
    this.avoid = G.cordon ? G.cordon.obs.filter(o => o.type !== 'drone').map(o => [o.x, o.z, o.type === 'tower' ? 40 : 22]) : null;
    if (['roam', 'hide'].includes(this.state) && !this.lured) {
      if (this.thirst > 65 && !this.target?.water) { // head for the nearest real water body
        const wp = nearestWater(this.x, this.z); if (wp) { this.need = 'water'; if (!this.toldWater) { this.toldWater = true; G.say('boss', 'Avanukku thaagam. Ippo thanni pakkam dhaan poovaan: lake, kuttai ellaam paaru.'); } this.state = 'roam'; this.target = { x: wp[0], z: wp[1], water: true }; this.stateT = 0; }
      } else if (env.tod === 'noon' && this.state === 'roam' && this.thirst < 65 && this.panic < 30 && world.coverAt(this.x, this.z) > 0.4 && Math.random() < dt * 0.05) {
        this.setState('hide'); this.target = { hideFor: 25 + Math.random() * 20 };      // midday rest in dense shade
      }
    }
    if (this.need === 'water' && this.target?.water && Math.hypot(this.target.x - this.x, this.target.z - this.z) < 5) {
      this.drinkT += dt; this.speed = 0;
      if (this.drinkT > 7) { this.thirst = 0; this.drinkT = 0; this.need = null; this.target = null; }
    }
    // Bait lure check (not while fleeing hard). Hunger widens the lure radius.
    if (!this.lured && ['roam', 'stalk', 'hide'].includes(this.state)) {
      const lureR = 30 + this.hunger * 0.6;
      for (const b of G.baits) if (!b.eaten && Math.hypot(b.x - this.x, b.z - this.z) < lureR) { this.lured = b; G.say('boss', 'Bait vela seyyudhu! Ready-aa iru.'); break; }
    }

    const st = this.state;
    let desiredSpeed = 0, tx = this.x, tz = this.z;
    if (this.lured && ['roam', 'stalk', 'hide'].includes(st)) {
      const b = this.lured; const bd = Math.hypot(b.x - this.x, b.z - this.z);
      if (bd > 2.5) { tx = b.x; tz = b.z; desiredSpeed = SPEED.trot; }
      else { this.eatT += dt; desiredSpeed = 0; if (this.eatT > 5) { b.eaten = true; this.lured = null; this.eatT = 0; this.panic = 10; } }
      if (aware && dist < 6) { this.lured = null; this.setState('flee'); }
    } else if (st === 'roam') {
      if (!this.target || (!this.target.water && Math.hypot(this.target.x - this.x, this.target.z - this.z) < 4) || (!this.target.water && this.stateT > 25)) { this.target = this.pickWaypoint(px, pz, false, true); this.stateT = 0; }
      tx = this.target.x; tz = this.target.z; desiredSpeed = this.drinkT > 0 ? 0 : SPEED.walk * (this.hunger > 85 ? 0.8 : 1);
      if (aware && dist < 45) this.setState(this.panic < 40 ? 'stalk' : 'flee');
    } else if (st === 'stalk') {
      // Follow the player at 15–25 m, low crouch.
      const want = 20; const k = (dist - want) / Math.max(dist, 1);
      tx = this.x + dx * k; tz = this.z + dz * k; desiredSpeed = Math.abs(dist - want) > 3 ? SPEED.walk : 0;
      if (desiredSpeed === 0) this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * dt * 3;
      if (this.stateT > 1 && Math.random() < dt * 0.4) sfx.growl(dist);
      const playerFacesMe = Math.abs(angDiff(P.yaw, Math.atan2(-dx, -dz))) < 0.6;
      if (dist < 14 && (playerFacesMe || this.agit > 0.5)) this.setState(this.agit > 0.35 || this.injured ? 'warn' : 'flee'); // a real tiger warns first
      if (dist > 60 || this.stateT > 30) this.setState('roam');
      if (this.panic > 60) this.setState('flee');
    } else if (st === 'warn') {
      // Snarl, ears flat, low growl, facing you. Back off and he may leave; come closer and he commits.
      desiredSpeed = 0; this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 5);
      if (this.stateT < dt * 1.5) { sfx.growl(dist); G.say('boss', 'Avan seeruraan! Kitta pogaadha, pinnaadi vaa!', true); }
      if (this.stateT > 0.6 && Math.random() < dt * 1.5) sfx.growl(dist);
      if (dist < 9 || (this.agit > 0.85 && this.stateT > 1)) { this.bluff = this.agit < 0.75 && Math.random() < 0.6; this.setState('bunch'); }
      else if (this.stateT > 2.4) this.setState(dist > 18 ? 'roam' : 'flee');
    } else if (st === 'bunch') {
      desiredSpeed = 0; this.yaw += angDiff(this.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8); // rump wiggle, then the launch
      if (this.stateT > 0.55) this.setState('charge');
    } else if (st === 'hide') {
      desiredSpeed = 0;
      if (!this.target) this.target = { hideFor: 10 + Math.random() * 10 };
      if (dist < 8) this.setState('flee');
      else if (this.stateT > this.target.hideFor) this.setState(this.panic < 20 ? 'roam' : 'flee');
      this.panic = Math.max(0, this.panic - 3 * dt);
    } else if (st === 'flee') {
      if (!this.target || Math.hypot(this.target.x - this.x, this.target.z - this.z) < 5) {
        this.target = this.pickWaypoint(px, pz, true, this.panic < 70);
        if (this.swim && this.panic > 50 && !this.inWater) this.target = { x: MAP.lake.x + (Math.random() - 0.5) * 60, z: MAP.lake.z + (Math.random() - 0.5) * 30 };
      }
      tx = this.target.x; tz = this.target.z;
      const sprinting = this.stamina > 20 && (dist < 30 || this.panic > 70);
      desiredSpeed = (sprinting ? (this.injured ? 11 : SPEED.sprint) : SPEED.trot) * (this.sprintBoost || 1);
      this.stamina = clamp(this.stamina + (sprinting ? -20 : 8) * dt, 0, 100);
      if (this.stamina < 20 && dist > 25) this.setState(world.coverAt(this.x, this.z) > 0.3 ? 'hide' : 'roam');
      if (dist > 120 && this.stateT > 8) this.setState('hide');
      // Cornered: player close and the escape probe is blocked.
      if (dist < (this.injured ? 15 : 12) && this.stateT > 2 && this.blockedT > (this.injured ? 0.3 : 0.6)) { this.bluff = this.agit < 0.7; this.setState('bunch'); } // cornered and hurting: quicker to bluff-charge
      if (this.roarT <= 0 && dist < 60) { sfx.roar(dist); this.roarAnim = 1.3; this.roarT = 6 + Math.random() * 6; G.onRoar(this); }
    } else if (st === 'charge') {
      // Bluff charges stop short with a roar and an air swipe; real ones carry through to a paw strike.
      this.chargeT += dt;
      const stopAt = this.bluff ? 5.5 : 2;
      if (this.stateT < 1.6 && dist > stopAt) { tx = px; tz = pz; desiredSpeed = SPEED.sprint; }
      else {
        desiredSpeed = 0;
        if (!this.swatted) { this.swatted = true; this.swipeT = 0.7; sfx.roar(dist); this.roarAnim = 1.3; G.onRoar(this); G.shake?.(this.bluff ? 0.3 : 0.6); if (!this.bluff && dist < 2.8) G.knockPlayer(this); if (this.bluff) G.say('boss', 'Bluff charge! Asaiyaadha, nillu!', true); }
        if (this.stateT > 2.3) { this.swatted = false; this.panic = Math.min(100, this.panic + 20); this.agit *= 0.6; this.setState('flee'); }
      }
    } else if (st === 'drowsy') {
      this.drowsyT += dt;
      desiredSpeed = this.inWater ? SPEED.swim : this.drowsyT < 8 ? SPEED.drowsy : 0;
      if (this.inWater) { if (!this.target?.bank) { const b = nearestBank(this.x, this.z); this.target = { x: b[0], z: b[1], bank: true }; } this.drowsyT = Math.min(this.drowsyT, 7); } // a sedated tiger heads for the bank
      else if (desiredSpeed && (!this.target || Math.hypot(this.target.x - this.x, this.target.z - this.z) < 3)) this.target = { x: this.x + (Math.random() - 0.5) * 20, z: this.z + (Math.random() - 0.5) * 20 };
      if (this.target) { tx = this.target.x; tz = this.target.z; }
      if (this.drowsyT > 20) { this.dose = 0.4; this.panic = Math.min(100, this.panic + 30); this.setState('flee'); G.say('boss', 'Muzhichittaan! Net podala-ye da!', true); }
    }
    this.roarT -= dt;

    // Tigers cool off in water, then come out (never camp in the lake forever).
    this.waterT = this.inWater ? this.waterT + dt : 0;
    if (this.waterT > 18 && !this.target?.bank && this.state !== 'drowsy') { const b = nearestBank(this.x, this.z); this.target = { x: b[0], z: b[1], bank: true }; }
    // Escape mission: tiger heads toward the city edge when roaming/fleeing.
    if (this.escape && ['roam', 'flee'].includes(this.state) && Math.random() < dt * 0.3) this.target = { x: this.escape[0] + (Math.random() - 0.5) * 30, z: this.escape[1] };
    if (this.escape && Math.hypot(this.x - this.escape[0], this.z - this.escape[1]) < 18) G.tigerEscaped();

    // Steering with obstacle probes.
    this.inWater = inLake(this.x, this.z);
    if (this.inWater) desiredSpeed = Math.min(desiredSpeed || SPEED.swim, SPEED.swim);
    this.speed += clamp(desiredSpeed - this.speed, -30 * dt, 12 * dt);
    if (desiredSpeed > 0) {
      let want = Math.atan2(tx - this.x, tz - this.z);
      // Dodge moving vehicles in the path.
      for (const v of G.vehicles) {
        const vd = Math.hypot(v.x - this.x, v.z - this.z);
        if (v.speed > 4 && vd < 9) { want = Math.atan2(this.x - v.x, this.z - v.z) + 0.6; this.panic = Math.min(100, this.panic + 15 * dt); }
      }
      let best = want, blocked = true;
      for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
        const a = want + off, ahead = 4;
        const fx = this.x + Math.sin(a) * ahead, fz = this.z + Math.cos(a) * ahead;
        if (collide(fx, fz, 1.2, tmp).hit) continue;
        if (!this.swim && !this.target?.bank && inLake(fx, fz, 3)) continue;
        if (this.state !== 'drowsy' && Math.abs(fx) > MAP.half - 20 && !this.escape) continue;
        best = a; blocked = off !== 0; break;
      }
      this.blockedT = blocked ? (this.blockedT || 0) + dt : 0;
      this.yaw += clamp(angDiff(this.yaw, best), -4 * dt, 4 * dt);
    }
    const nx = this.x + Math.sin(this.yaw) * this.speed * dt, nz = this.z + Math.cos(this.yaw) * this.speed * dt;
    const c = collide(nx, nz, 1.0, tmp); this.x = c.x; this.z = c.z;
    if (!this.swim && !this.target?.bank && inLake(this.x, this.z, 1)) { // pushed out of water when not allowed
      const L = MAP.lake, a = Math.atan2((this.z - L.z) / L.rz, (this.x - L.x) / L.rx);
      this.x = L.x + Math.cos(a) * (L.rx + 2); this.z = L.z + Math.sin(a) * (L.rz + 2);
    }

    // Pugmarks every 4 m on land.
    this.pugDist += this.speed * dt;
    if (this.pugDist > 4 && !this.inWater) { this.pugDist = 0; G.dropPug(this.x, this.z, this.yaw); }
    this.anim(dt, G);
  }

  anim(dt, G) {
    this.place();
    const s = this.state;
    this.roarAnim = Math.max(0, this.roarAnim - dt);
    // Look toward the player when stalking or nearby.
    if (G && (s === 'stalk' || s === 'roam')) {
      const want = Math.atan2(G.player.x - this.x, G.player.z - this.z) - this.yaw;
      const d = Math.atan2(Math.sin(want), Math.cos(want));
      this.lookYaw += (clamp(d, -0.9, 0.9) * (Math.hypot(G.player.x - this.x, G.player.z - this.z) < 40 ? 1 : 0) - this.lookYaw) * Math.min(1, dt * 3);
    } else this.lookYaw *= 0.9;
    this.mesh.userData.animate(dt, this.speed, s, { drowsyT: this.drowsyT, roar: this.roarAnim > 0, lookYaw: this.lookYaw, limp: this.injured, drink: this.drinkT > 0, agit: this.agit, swipe: Math.sin(Math.min(1, this.swipeT / 0.7) * Math.PI) });
    const lying = (s === 'drowsy' && this.drowsyT > 8) || s === 'captured';
    if (this.inWater) this.mesh.position.y = -0.75;
    this.zzz.visible = lying; this.zzz.position.set(this.x, 2.4 + Math.sin(this.t * 2) * 0.3, this.z);
  }

  // Dose from a dart; returns the applied fraction.
  dart(dist, env, G) {
    if (G.M.tutorial) { this.dose = 1; this.lastHit = G.time; return 0.34; }
    let d = dist <= 15 ? 0.34 : 0.17;
    if (this.netT > 0) d *= 1.5; // a netted tiger can't twist away from the dart
    if (this.inWater) d *= 0.6; // only the shoulders show above water
    if (env.night || env.rain > 0.3) d += 0.1 * 0.34;
    this.dose = Math.min(1, this.dose + d); this.lastHit = G.time;
    this.panic = Math.min(100, this.panic + 15); this.agit = Math.min(1, this.agit + 0.35);
    if (this.state !== 'drowsy' && this.dose < 1) { if (this.agit > 0.7 && dist < 25 && !this.inWater) { this.bluff = Math.random() < 0.5; this.setState('bunch'); } else this.setState('flee'); } // a stung, angry tiger may turn on you
    return d;
  }
}

function nearestWater(x, z) {
  const polys = MAP.waterPolys || [[[MAP.lake.x - MAP.lake.rx, MAP.lake.z], [MAP.lake.x + MAP.lake.rx, MAP.lake.z]]];
  let best = null, bd = 600;
  for (const p of polys) for (const q of p) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = q; } }
  if (!best) return null;
  const a = Math.atan2(x - best[0], z - best[1]); return [best[0] + Math.sin(a) * 3, best[1] + Math.cos(a) * 3]; // stand on the bank
}

// Nearest dry, walkable point (spiral search): the bank he climbs out on.
function nearestBank(x, z) {
  for (let r = 4; r < 120; r += 4) for (let a = 0; a < 6.28; a += 0.4) { const bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r; if (!inLake(bx, bz, 2) && !collide(bx, bz, 1.5, tmp).hit) return [bx, bz]; }
  return [x, z];
}

function makeZzz() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.font = 'bold 48px system-ui'; g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 5; g.strokeText('Zzz', 10, 50); g.fillText('Zzz', 10, 50);
  const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(2.4, 1.2, 1); s.visible = false; return s;
}
