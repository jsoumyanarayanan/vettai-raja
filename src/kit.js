// Ranger kit: supply crates, the first-sighting supply drop, call-a-vehicle, and placeable/usable tools.
import * as THREE from 'three';
import { MAP } from './data.js';
import { collide, inLake } from './world.js';
import { Vehicle } from './vehicles.js';
import { makeLabelSprite, mat } from './models.js';
import { sfx } from './audio.js';
import { mulberry32 } from './util.js';

// Sound only: harmless if the run ends first.
const setTimeoutSafe = (f, ms) => setTimeout(f, ms);

export const TOOLS = {
  camtrap: { icon: '📷', name: 'Camera trap', key: 'Digit1' },
  cage: { icon: '🪤', name: 'Cage trap', key: 'Digit2' },
  flare: { icon: '🎆', name: 'Flare', key: 'Digit3' },
  thermal: { icon: '🌡️', name: 'Thermal goggles', key: 'Digit4' },
  megaphone: { icon: '📢', name: 'Megaphone', key: 'Digit5' },
  cracker: { icon: '🧨', name: 'Firecracker', key: 'Digit6' },
  parachute: { icon: '🪂', name: 'Parachute drop', key: 'Digit7' },
  fpv: { icon: '🚁', name: 'Recon drone', key: 'Digit8' },
  tracker: { icon: '📡', name: 'GPS tracker dart', key: 'Digit9' },
  smoke: { icon: '💨', name: 'Smoke grenade', key: 'Digit0' },
};
export const START_KIT = { camtrap: 3, cage: 2, flare: 3, thermal: 2, megaphone: 2, cracker: 4, parachute: 1, fpv: 2, tracker: 2, smoke: 3 };
const LOOT = [
  { reserve: 12, nets: 2, baits: 3, text: '💉 +12 darts · 🕸️ +2 nets · 🍖 +3 bait' },
  { reserve: 18, camtrap: 2, flare: 2, cracker: 2, text: '💉 +18 darts · 📷 +2 camera traps · 🎆 +2 flares · 🧨 +2 crackers' },
  { reserve: 12, cage: 1, baits: 4, thermal: 1, text: '💉 +12 darts · 🪤 cage trap · 🍖 +4 bait · 🌡️ thermal' },
  { reserve: 24, nets: 3, megaphone: 1, drone: true, fpv: 1, parachute: 1, text: '💉 +24 darts · 🕸️ +3 nets · 📢 megaphone · 🚁 drone battery · 🪂 parachute' },
  { reserve: 12, tracker: 1, smoke: 2, cracker: 2, text: '💉 +12 darts · 📡 tracker dart · 💨 +2 smoke · 🧨 +2 crackers' },
];

const crateGeo = new THREE.BoxGeometry(1.4, 1, 1), tarpGeo = new THREE.BoxGeometry(1.45, 0.25, 1.05);
const ringGeo = new THREE.RingGeometry(1.4, 1.8, 24);

export class Kit {
  constructor(scene) { this.scene = scene; this.crates = []; this.placed = []; this.flares = []; this.smokes = []; this.callCD = 0; }

  clear() {
    for (const c of this.crates) this.scene.remove(c.mesh);
    for (const p of this.placed) this.scene.remove(p.mesh);
    for (const f of this.flares) { this.scene.remove(f.mesh); this.scene.remove(f.light); }
    for (const s of this.smokes) this.scene.remove(s.mesh); this.smokes = [];
    this.crates = []; this.placed = []; this.flares = []; this.callCD = 0; this.dropped = false;
  }
  reset(G) {
    this.clear();
    Object.assign(G.player.kit = {}, START_KIT);
    // Forest-department supply caches along roads and trails, same layout every run.
    const r = mulberry32(4242);
    for (let i = 0; i < 400 && this.crates.length < 34; i++) {
      const road = MAP.roads[Math.floor(r() * MAP.roads.length)], k = Math.floor(r() * (road.pts.length - 1)), t = r();
      const [ax, az] = road.pts[k], [bx, bz] = road.pts[k + 1], L = Math.hypot(bx - ax, bz - az) || 1, s = r() < 0.5 ? 1 : -1;
      const x = ax + (bx - ax) * t + (bz - az) / L * s * (road.width / 2 + 2.5), z = az + (bz - az) * t - (bx - ax) / L * s * (road.width / 2 + 2.5);
      if (inLake(x, z, 3) || collide(x, z, 1.2).hit || this.crates.some(c => Math.hypot(c.x - x, c.z - z) < 60)) continue;
      this.addCrate(x, z, i % LOOT.length);
    }
  }
  addCrate(x, z, lootIdx, fromSky = false) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(crateGeo, mat(0x8a5a2b)); box.position.y = 0.5; box.castShadow = true; g.add(box);
    const tarp = new THREE.Mesh(tarpGeo, mat(0x2f5d2a)); tarp.position.y = 1.05; g.add(tarp);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; g.add(ring);
    const tag = makeLabelSprite('🧰 FOREST DEPT KIT', '#111', 'rgba(255,210,63,0.95)', 0.45); tag.position.y = 2.4; g.add(tag);
    g.position.set(x, fromSky ? 40 : 0, z); this.scene.add(g);
    this.crates.push({ x, z, mesh: g, lootIdx, fall: fromSky, respawn: 0, ring });
  }

  update(dt, G) {
    const P = G.player;
    this.callCD = Math.max(0, this.callCD - dt);
    // First sighting: backup drone drops a big kit right beside the ranger.
    if (!this.dropped && G.tiger.spotted && !G.M.tutorial) {
      this.dropped = true;
      const a = P.yaw + Math.PI / 2, x = P.x + Math.sin(a) * 4, z = P.z + Math.cos(a) * 4;
      this.addCrate(x, z, 3, true); this.addCrate(x + Math.sin(P.yaw) * 2.5, z + Math.cos(P.yaw) * 2.5, 2, true);
      G.say('boss', 'Backup drone varudhu! Supply drop un pakkathula. Ellaam eduthuko!'); sfx.drone();
    }
    const t = G.time;
    for (const c of this.crates) {
      if (c.fall) { c.mesh.position.y = Math.max(0, c.mesh.position.y - dt * 25); if (c.mesh.position.y === 0) { c.fall = false; sfx.crash(); } }
      if (c.respawn > 0) { c.respawn -= dt; c.mesh.visible = c.respawn <= 0; continue; }
      c.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08); c.mesh.rotation.y += dt * 0.5;
      if (!c.fall && Math.hypot(c.x - P.x, c.z - P.z) < (P.vehicle ? 4 : 2.6)) this.loot(c, G);
    }
    // Camera traps report the tiger; cage traps catch him when he eats the bait inside.
    for (const p of this.placed) {
      const d = Math.hypot(G.tiger.x - p.x, G.tiger.z - p.z);
      if (p.type === 'camtrap' && d < 30 && t - (p.last || -99) > 12) {
        p.last = t; G.knownTiger = { x: G.tiger.x, z: G.tiger.z, t, kind: 'drone' };
        G.say('boss', `📷 Camera trap #${p.n}: ${G.tigerName} ippo dhaan cross pannaan!`);
      }
      if (p.type === 'cage' && p.bait.eaten && !p.sprung) { p.sprung = true; G.tiger.x = p.x; G.tiger.z = p.z; G.stats.cage = true; G.capture(); }
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]; f.t -= dt; f.light.intensity = 40 * Math.max(0, f.t / 8) * (0.8 + Math.random() * 0.4);
      if (f.t <= 0) { this.scene.remove(f.mesh); this.scene.remove(f.light); this.flares.splice(i, 1); }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i]; s.t -= dt; const k = 1 - s.t / 14;
      s.mesh.scale.setScalar(0.4 + Math.min(1, k * 4) * 1.0); s.mesh.children.forEach((c, j) => { c.position.y = 1.5 + j * 0.4 + k * 2; c.material.opacity = Math.min(0.75, s.t / 4) * 0.8; });
      if (s.t <= 0) { this.scene.remove(s.mesh); this.smokes.splice(i, 1); }
    }
    if (P.thermalT > 0) { P.thermalT -= dt; G.knownTiger = { x: G.tiger.x, z: G.tiger.z, t, kind: 'drone' }; }
  }

  loot(c, G) {
    const P = G.player, L = LOOT[c.lootIdx];
    P.reserve += L.reserve || 0; P.nets += L.nets || 0; P.baits += L.baits || 0;
    for (const k of Object.keys(TOOLS)) if (L[k]) P.kit[k] += L[k];
    if (L.drone) P.droneCD = 0;
    if (P.mag < 6) G.reload();
    G.hud.toast(`🧰 Kit collected: ${L.text}`, 3); sfx.success();
    c.respawn = 75; c.mesh.visible = false;
  }

  // Bring a ranger jeep (or bike in tight spots) right next to the player.
  callVehicle(G) {
    const P = G.player;
    if (P.vehicle) return G.hint('Already in a vehicle!');
    if (this.callCD > 0) return G.hint(`Next ranger vehicle in ${Math.ceil(this.callCD)}s`);
    for (const kind of ['jeep', 'bike']) for (const side of [1, -1, 2, -2]) {
      const a = P.yaw + side * Math.PI / 2 * (Math.abs(side) > 1 ? 0.5 : 1), d = kind === 'jeep' ? 4 : 2.5;
      const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      if (collide(x, z, kind === 'jeep' ? 2.2 : 1).hit || inLake(x, z, 2)) continue;
      const v = new Vehicle(G.scene, kind, x, z, P.yaw); G.traffic.list.push(v);
      this.callCD = 20; sfx.horn();
      G.say('boss', kind === 'jeep' ? 'Ranger jeep anuppitten, key ulla irukku. Po!' : 'Jeep vara mudiyaadhu, bike anuppitten!');
      return;
    }
    G.hint('No space here for a vehicle. Move to the road.');
  }

  inSmoke(x, z) { return this.smokes.some(s => Math.hypot(s.x - x, s.z - z) < 9); }
  use(id, G) {
    const P = G.player, k = P.kit;
    if (!k[id]) return G.hint(`${TOOLS[id].icon} ${TOOLS[id].name}: none left. Find a 🧰 kit crate.`);
    if (P.para && id !== 'thermal') return G.hint('Parachute-la irukkum podhu adhu mudiyaadhu.');
    if (id === 'parachute') { k[id]--; return G.startPara(); }
    if (id === 'fpv') { if (P.vehicle) return G.hint('Irangi drone vidu (get out of the vehicle).'); k[id]--; return G.startFpv(); }
    if (id === 'tracker') { if (G.fireDart(true)) k[id]--; return; }
    if (id === 'smoke') {
      k[id]--;
      const g = new THREE.Group();
      for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(2.4 + Math.random(), 8, 6), new THREE.MeshLambertMaterial({ color: 0xc8c8c8, transparent: true, opacity: 0.7, depthWrite: false })); m.position.set((Math.random() - 0.5) * 8, 1.5, (Math.random() - 0.5) * 8); g.add(m); }
      g.position.set(P.x, 0, P.z); this.scene.add(g); this.smokes.push({ x: P.x, z: P.z, t: 14, mesh: g }); sfx.drone();
      return G.hint('💨 Smoke! Cameras and guards can\'t see into it for ~14 s.');
    }
    if (P.vehicle && (id === 'camtrap' || id === 'cage')) return G.hint('Irangi place pannu (get out of the vehicle).');
    k[id]--;
    const fx = P.x + Math.sin(P.yaw) * 2, fz = P.z + Math.cos(P.yaw) * 2;
    if (id === 'camtrap') {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 5), mat(0x5b4630)); post.position.y = 0.6; g.add(post);
      const cam = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.3, 0.18), mat(0x3d4a2a)); cam.position.y = 1.15; g.add(cam);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: 0xff2020 })); led.position.set(0, 1.22, 0.1); g.add(led);
      g.position.set(fx, 0, fz); g.rotation.y = P.yaw; this.scene.add(g);
      const n = this.placed.filter(p => p.type === 'camtrap').length + 1;
      this.placed.push({ type: 'camtrap', x: fx, z: fz, mesh: g, n }); G.hint(`📷 Camera trap #${n} placed. It reports Raja within 30 m.`);
    } else if (id === 'cage') {
      const g = new THREE.Group(), bar = mat(0x2d2d2d);
      for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2, 0.08), bar); b.position.set(i * 0.5, 1, s * 1.1); g.add(b); }
      for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2, 0.08), bar); b.position.set(-1.5, 1, i * 0.5); g.add(b); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.1, 2.3), bar); top.position.y = 2; g.add(top);
      g.position.set(fx + Math.sin(P.yaw) * 2, 0, fz + Math.cos(P.yaw) * 2); g.rotation.y = P.yaw; this.scene.add(g);
      const bait = G.placeBait(g.position.x, g.position.z, true);
      this.placed.push({ type: 'cage', x: g.position.x, z: g.position.z, mesh: g, bait });
      G.hint('🪤 Cage trap set with bait. Step back; if Raja eats it, the door shuts.');
    } else if (id === 'flare') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5a2a }));
      m.position.set(fx, 0.4, fz); this.scene.add(m);
      const light = new THREE.PointLight(0xff6a2a, 40, 60); light.position.set(fx, 3, fz); this.scene.add(light);
      this.flares.push({ mesh: m, light, t: 8 }); sfx.crash();
      const T = G.tiger;
      if (Math.hypot(T.x - fx, T.z - fz) < 60 && T.state !== 'drowsy' && T.state !== 'captured') {
        T.setState('flee'); const a = Math.atan2(T.x - fx, T.z - fz); T.target = { x: T.x + Math.sin(a) * 80, z: T.z + Math.cos(a) * 80 };
      }
      G.panic = Math.max(0, G.panic - 8);
      if (G.cordon) G.cordon.distract(fx, fz, 90);
      G.hint('🎆 Flare! Raja moves away from the light, crowd calms down.');
    } else if (id === 'thermal') {
      P.thermalT = 45; G.hint('🌡️ Thermal goggles ON for 45 s: Raja shows live on the map and through walls.');
    } else if (id === 'cracker') {
      // Lob it ~18 m ahead: a loud bang that pulls nearby guards over to look.
      const x = P.x + Math.sin(P.yaw) * 18, z = P.z + Math.cos(P.yaw) * 18;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd23f })); m.position.set(x, 0.3, z); this.scene.add(m);
      const light = new THREE.PointLight(0xffc040, 30, 25); light.position.set(x, 2, z); this.scene.add(light);
      this.flares.push({ mesh: m, light, t: 1.2 }); sfx.crash(); setTimeoutSafe(() => sfx.crash(), 180);
      const n = G.cordon ? G.cordon.distract(x, z, 80) : 0;
      G.hint(n ? `🧨 Bang! ${n} guard${n > 1 ? 's' : ''} going to check. Move now!` : '🧨 Bang! (nobody around to fool)');
    } else if (id === 'megaphone') {
      G.panic = Math.max(0, G.panic - 25); sfx.horn();
      G.say('boss', '📢 "Makkale, bayapadaadheenga! Forest team inga irukku. Veetukulla irunga."');
    }
  }
}
