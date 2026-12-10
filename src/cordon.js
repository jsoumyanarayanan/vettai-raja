// Mission "Cordon Breaker": a police and forest cordon rings the zoo. Sneak through it, unseen, into tiger territory.
// Non-violent stealth: observers raise suspicion; being seen up close means being escorted out (mission fails).
import * as THREE from 'three';
import { MAP } from './data.js';
import { collide, inZoo, inLake, world } from './world.js';
import { makePerson, makeLabelSprite, mat, bake } from './models.js';
import { angDiff } from './util.js';
import { sfx } from './audio.js';

const tmp = { x: 0, z: 0, hit: false };
const coneMat = new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
const LINES = {
  spot: ['Yaaru adhu?! Torch adi!', 'Hey! Inga vara koodaadhu!', 'Something moved near the bushes…', 'Check that side, quick!'],
  calm: ['Onnum illa… poonai-aa irukkum.', 'False alarm. Back to post.', 'Kaathu dhaan. Seri.'],
  speaker: ['📢 "6 manikku mela vandi ottaadheenga, two-wheeler venaam." (evening advisory)', '📢 "Zoo pakkam yaarum varaadheenga. Veetukulla irunga."', '📢 "Do not enter the forest area. Search operation in progress."', '📢 "Puli paatha udane 112-ku call pannunga. Pakkathula pogaadheenga."'],
  radio: ['📻 "Sector 3 clear. Drone moving to the lake side."', '📻 "Thermal shows nothing near the college wall."', '📻 "Night team change at the main gate in ten."', '📻 "Vet team on standby near the rescue centre."',
    '📻 "CRPF section, hold the college wall. Nobody in or out."', '📻 "Kumki team moving along the east trail. Mahouts, keep it slow."',
    '📻 "Cage 3 still empty. Goat is fine. He will not come near human smell."', '📻 "Nilgiris team: fresh pugmarks, left fore dragging. He is limping."',
    '📻 "Thermal lost him again under the canopy."', '📻 "Reminder: court order. Capture alive. Darts only."', '📻 "Sniffer dogs lost the trail at the water."'],
};

function baked(group) { group.updateMatrixWorld(true); const m = bake(group); m.position.copy(group.position); m.rotation.copy(group.rotation); return m; }
function cone(range, fov) {
  const g = new THREE.ConeGeometry(Math.tan(fov / 2) * range, range, 16, 1, true);
  g.translate(0, -range / 2, 0); g.rotateX(-Math.PI / 2); // tip at origin, opening along +z
  return new THREE.Mesh(g, coneMat);
}

export class Cordon {
  constructor(scene, G) {
    this.scene = scene; this.G = G; this.obs = []; this.objs = []; this.alert = 0; this.inside = false; this.caught = false; this.t = 0;
    this.lineT = 6; this.radioT = 14;
    const Z = MAP.zoo, ring = MAP.zooPoly || [[Z.x0, Z.z0], [Z.x1, Z.z0], [Z.x1, Z.z1], [Z.x0, Z.z1], [Z.x0, Z.z0]];
    const zc = [(Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2];
    // Walk the boundary and drop posts every ~110 m, just outside the wall.
    const pts = []; let acc = 0;
    for (let i = 0; i < ring.length - 1; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[i + 1], L = Math.hypot(bx - ax, bz - az);
      for (let s = 0; s < L; s += 10) { acc += 10; if (acc >= 110) { acc = 0; const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L, a = Math.atan2(x - zc[0], z - zc[1]); pts.push([x + Math.sin(a) * 14, z + Math.cos(a) * 14, a]); } }
    }
    const ok = ([x, z]) => Math.abs(x) < MAP.half - 30 && Math.abs(z) < MAP.half - 30 && !inLake(x, z, 3) && !collide(x, z, 1.5, tmp).hit;
    pts.filter(ok).forEach(([x, z, a], i) => {
      if (i % 3 === 0) this.addTower(x, z, a + Math.PI);                    // searchlight tower facing the zoo wall
      else if (i % 3 === 1) { const n = pts[(i + 1) % pts.length]; this.addGuard(x, z, a + Math.PI, n && ok(n) ? [n[0], n[1]] : null); }
      else this.addCctv(x, z, a + Math.PI);
    });
    // Heavy checkpoint at the main gate.
    const gate = MAP.landmarks.find(l => l.id === 'gate'), ga = Math.atan2(gate.x - zc[0], gate.z - zc[1]);
    for (const s of [-6, -2, 2, 6]) this.addGuard(gate.x + Math.sin(ga) * 10 + Math.cos(ga) * s, gate.z + Math.cos(ga) * 10 - Math.sin(ga) * s, ga, null, true);
    const cp = makeLabelSprite('🚧 POLICE + CRPF CHECKPOINT · NO ENTRY', '#fff', 'rgba(170,20,20,0.92)', 0.55); cp.position.set(gate.x + Math.sin(ga) * 12, 3.6, gate.z + Math.cos(ga) * 12); scene.add(cp); this.objs.push(cp);
    // Thermal drones sweeping the boundary.
    for (let i = 0; i < 3; i++) this.addDrone(ring, i / 3);
    this.ring = ring;
  }
  add(o) { this.obs.push(o); return o; }
  addGuard(x, z, yaw, toward, fixed = false) {
    const p = baked(makePerson((this.obs.length % 2) ? 'crpf' : 'police', Math.random())); p.position.set(x, 0, z); this.scene.add(p); this.objs.push(p);
    const torch = cone(16, 0.7); torch.position.y = 1.4; p.add(torch);
    return this.add({ type: 'guard', mesh: p, x, z, yaw, hx: x, hz: z, fov: 1.4, range: 18, susp: 0, state: 'patrol', a: [x, z], b: fixed ? null : toward, leg: 0, said: false });
  }
  addTower(x, z, yaw) {
    const g = new THREE.Group();
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7, 0.2), mat(0x555555)); l.position.set(dx, 3.5, dz); g.add(l); }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 3), mat(0x444444)); deck.position.y = 7; g.add(deck);
    g.position.set(x, 0, z); const body = baked(g); this.scene.add(body); this.objs.push(body);
    const head = new THREE.Group(); head.position.set(x, 7.6, z); this.scene.add(head); this.objs.push(head);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 0.6, 10), new THREE.MeshBasicMaterial({ color: 0xffffee })); lamp.rotation.x = Math.PI / 2; head.add(lamp);
    const beam = cone(34, 0.32); beam.rotation.x = 0.22; head.add(beam);
    const spot = new THREE.SpotLight(0xfff6d8, this.G.quality.low ? 0 : 35, 45, 0.3, 0.5, 1.2); head.add(spot); spot.target.position.set(0, -7, 30); head.add(spot.target);
    return this.add({ type: 'tower', mesh: head, x, z, yaw, base: yaw, fov: 0.6, range: 34, susp: 0, phase: Math.random() * 6 });
  }
  addCctv(x, z, yaw) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.5, 6), mat(0x777777)); pole.position.y = 2.25; g.add(pole);
    g.position.set(x, 0, z); const body = baked(g); this.scene.add(body); this.objs.push(body);
    const head = new THREE.Group(); head.position.set(x, 4.4, z); this.scene.add(head); this.objs.push(head);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.5), mat(0xeeeeee)));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0, 0, 0.27); head.add(led);
    const view = cone(22, 0.9); view.rotation.x = 0.18; head.add(view);
    return this.add({ type: 'cctv', mesh: head, x, z, yaw, base: yaw, fov: 0.9, range: 22, susp: 0, phase: Math.random() * 6, led });
  }
  addDrone(ring, s0) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.9), mat(0x222222)));
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2020 })); red.position.y = -0.15; g.add(red);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(15, 24), new THREE.MeshBasicMaterial({ color: 0xff5050, transparent: true, opacity: 0.1, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; this.scene.add(disc); this.objs.push(disc);
    this.scene.add(g); this.objs.push(g);
    return this.add({ type: 'drone', mesh: g, disc, ring, s: s0, x: 0, z: 0, yaw: 0, fov: 7, range: 15, susp: 0, red });
  }

  // Position along the ring (0..1).
  ringAt(ring, s) {
    let total = 0; const seg = [];
    for (let i = 0; i < ring.length - 1; i++) { const L = Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]); seg.push(L); total += L; }
    let d = ((s % 1) + 1) % 1 * total;
    for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const k = d / seg[i]; return [ring[i][0] + (ring[i + 1][0] - ring[i][0]) * k, ring[i][1] + (ring[i + 1][1] - ring[i][1]) * k]; } d -= seg[i]; }
    return ring[0];
  }

  // Can observer o see the player? Returns 0..1 visibility.
  visibility(o, P, G) {
    const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz);
    if (G.kit.inSmoke(P.x, P.z) && d > 3) return 0;                   // smoke blinds everyone but someone standing in it
    if (P.para && P.para.alt > 12) {                                  // in the air: only drones and searchlight beams catch a canopy
      if (o.type === 'drone') return d < 35 ? 0.6 : 0;
      if (o.type === 'tower') return d < o.range * 1.6 && Math.abs(angDiff(o.yaw, Math.atan2(dx, dz))) < o.fov ? 0.5 : 0;
      return 0;
    }
    if (o.type === 'drone') {
      if (d > o.range) return 0;
      return world.coverAt(P.x, P.z) > 0.45 ? 0 : (1 - d / o.range) * 0.8;  // thermal: only canopy hides you
    }
    const range = o.range * (G.env.night ? (o.type === 'tower' ? 1 : 0.75) : 1.25);
    if (d > range) return 0;
    if (Math.abs(angDiff(o.yaw, Math.atan2(dx, dz))) > o.fov / 2) return 0;
    for (let k = 3; k < d - 1; k += 3) if (collide(o.x + dx * k / d, o.z + dz * k / d, 0.2, tmp).hit) return 0; // walls and houses block sight
    let v = 1 - d / range;
    if (P.sneak) v *= 0.4;
    if (world.coverAt(P.x, P.z) > 0.4) v *= 0.3;
    if (P.speed > 5) v *= 1.5;
    if (P.vehicle) v *= 2.2;
    if (G.env.night && G.lights.torch.visible) v *= 1.6;
    return v;
  }

  update(dt, G) {
    this.t += dt;
    const P = G.player;
    let maxS = 0;
    for (const o of this.obs) {
      // Movement and scanning.
      if (o.type === 'guard') {
        if (o.state === 'investigate' || o.state === 'distract') {
          const tx = o.tx, tz = o.tz, d = Math.hypot(tx - o.x, tz - o.z);
          if (d > 1.5) { o.yaw += angDiff(o.yaw, Math.atan2(tx - o.x, tz - o.z)) * Math.min(1, dt * 5); this.step(o, 2.6, dt); }
          else { o.yaw += dt * 1.6; o.wait = (o.wait || 0) + dt; if (o.wait > 5) { o.state = 'return'; o.wait = 0; if (Math.random() < 0.5) G.say('civ', 'Police: ' + LINES.calm[Math.floor(Math.random() * 3)]); } }
        } else if (o.state === 'return') {
          const d = Math.hypot(o.hx - o.x, o.hz - o.z);
          if (d > 1.5) { o.yaw += angDiff(o.yaw, Math.atan2(o.hx - o.x, o.hz - o.z)) * Math.min(1, dt * 5); this.step(o, 1.6, dt); } else o.state = 'patrol';
        } else if (o.b) { // patrol between two posts
          const [tx, tz] = o.leg ? o.a : o.b, d = Math.hypot(tx - o.x, tz - o.z);
          if (d < 1.5) o.leg ^= 1; else { o.yaw += angDiff(o.yaw, Math.atan2(tx - o.x, tz - o.z)) * Math.min(1, dt * 3); this.step(o, 1.3, dt); }
        } else o.yaw = o.yaw + Math.sin(this.t * 0.5 + o.hx) * dt * 0.6;
        o.mesh.position.set(o.x, Math.abs(Math.sin(this.t * 7)) * 0.04, o.z); o.mesh.rotation.y = o.yaw;
        // Hearing: sprinting and engines carry; sneaking is silent.
        const dd = Math.hypot(P.x - o.x, P.z - o.z), noise = P.para ? 0 : P.vehicle ? 40 : P.sneak ? 2 : P.speed > 5 ? 16 : 6;
        if (dd < noise) { o.susp = Math.min(99, o.susp + 25 * dt); if (o.state === 'patrol') { o.state = 'investigate'; o.tx = P.x; o.tz = P.z; } }
      } else if (o.type === 'tower') { o.yaw = o.base + Math.sin(this.t * 0.35 + o.phase) * 1.1; o.mesh.rotation.y = o.yaw; }
      else if (o.type === 'cctv') { o.yaw = o.base + Math.sin(this.t * 0.5 + o.phase) * 0.8; o.mesh.rotation.y = o.yaw; o.led.visible = Math.sin(this.t * 4) > 0; }
      else if (o.type === 'drone') {
        o.s += dt * 0.004; const [x, z] = this.ringAt(o.ring, o.s); o.x = x; o.z = z;
        o.mesh.position.set(x, 24 + Math.sin(this.t + o.s * 20), z); o.mesh.rotation.y += dt; o.disc.position.set(x, 0.15, z); o.red.visible = Math.sin(this.t * 6) > 0;
      }
      // Suspicion.
      const v = this.caught ? 0 : this.visibility(o, P, G);
      if (v > 0) {
        o.susp = Math.min(100, o.susp + v * 140 * dt);
        if (o.susp > 35 && !o.said) { o.said = true; sfx.ping(); G.say('civ', 'Police: ' + LINES.spot[Math.floor(Math.random() * LINES.spot.length)]); this.alertGuards(P.x, P.z, o.type === 'guard' ? 40 : 90); }
      } else { o.susp = Math.max(0, o.susp - 12 * dt); if (o.susp < 10) o.said = false; }
      maxS = Math.max(maxS, o.susp);
      if (o.susp >= 100 && Math.hypot(P.x - o.x, P.z - o.z) < (o.type === 'guard' ? 30 : 60) && !this.caught) this.catchPlayer(G, o);
    }
    this.alert = maxS;
    // Ambient: loudspeaker announcements and police radio chatter.
    if ((this.lineT -= dt) < 0) { this.lineT = 24 + Math.random() * 14; G.say('civ', LINES.speaker[Math.floor(Math.random() * LINES.speaker.length)]); }
    if ((this.radioT -= dt) < 0) { this.radioT = 30 + Math.random() * 20; G.say('boss', LINES.radio[Math.floor(Math.random() * LINES.radio.length)]); }
    // Crossing into tiger territory.
    if (!this.inside && inZoo(P.x, P.z) && !this.caught) {
      this.inside = true; sfx.success();
      G.hud.toast('🐯 TIGER TERRITORY. You slipped through the cordon. Find Raja, quietly.', 4);
      G.say('boss', '(whisper) Vetri… nee ulla vandhuttiya?! Seri, seekiram pidi, yaarukkum theriyaama.');
    }
  }
  step(o, sp, dt) {
    const nx = o.x + Math.sin(o.yaw) * sp * dt, nz = o.z + Math.cos(o.yaw) * sp * dt, c = collide(nx, nz, 0.4, tmp);
    if (!inLake(c.x, c.z, 1)) { o.x = c.x; o.z = c.z; } else o.yaw += 1.5;
  }
  alertGuards(x, z, r) {
    for (const o of this.obs) if (o.type === 'guard' && Math.hypot(o.x - x, o.z - z) < r && o.state !== 'investigate') { o.state = 'investigate'; o.tx = x + (Math.random() - 0.5) * 6; o.tz = z + (Math.random() - 0.5) * 6; o.wait = 0; }
  }
  // Firecracker / flare: every guard nearby walks over to look.
  distract(x, z, r = 80) {
    let n = 0;
    for (const o of this.obs) if (o.type === 'guard' && Math.hypot(o.x - x, o.z - z) < r) { o.state = 'distract'; o.tx = x; o.tz = z; o.wait = -3; n++; }
    return n;
  }
  catchPlayer(G, o) {
    this.caught = true; sfx.horn();
    const who = o.type === 'guard' ? 'A patrol' : o.type === 'drone' ? 'The thermal drone' : o.type === 'tower' ? 'The searchlight tower' : 'A CCTV camera';
    G.fail(`${who} spotted you at the cordon. Police: "Sir, off-duty-la ulla vida mudiyaadhu!" You were escorted out. (In real life, never cross a police or forest cordon.)`);
  }
  // Minimap: red view cones of nearby observers.
  drawMarks(c, toMM, pxPerM, P) {
    for (const o of this.obs) {
      if (Math.abs(o.x - P.x) > 220 || Math.abs(o.z - P.z) > 220) continue;
      const [x, y] = toMM(o.x, o.z), r = o.range * pxPerM;
      c.fillStyle = `rgba(255,${o.susp > 35 ? 40 : 180},40,${0.18 + o.susp / 400})`;
      c.beginPath();
      if (o.type === 'drone') c.arc(x, y, r, 0, 7);
      else { const a = Math.PI / 2 - o.yaw; c.moveTo(x, y); c.arc(x, y, r, a - o.fov / 2, a + o.fov / 2); }
      c.closePath(); c.fill();
      c.fillStyle = o.type === 'guard' ? '#1d4ed8' : '#ddd'; c.fillRect(x - 2, y - 2, 4, 4);
    }
  }
  dispose() { for (const m of this.objs) this.scene.remove(m); this.obs = []; this.objs = []; }
}
