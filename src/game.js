// Game orchestration: one run = one mission or one Daily Puli Rescue.
import * as THREE from 'three';
import { MAP, MISSIONS, DIALOGUE, at } from './data.js';
import { world, collide, onRoad, inLake, addCollider, removeCollider, nearestRoad } from './world.js';
import { Tiger } from './tiger.js';
import { Player } from './player.js';
import { Traffic, Vehicle, makeFollowerVan } from './vehicles.js';
import { Crowd } from './civilians.js';
import { input, consume } from './input.js';
import { sfx, setEngine, setRain, setIntensity } from './audio.js';
import { clamp, angDiff, mulberry32, pick, rescueNo } from './util.js';
import { makeVehicle } from './models.js';
import { Kit, TOOLS } from './kit.js';
import { Coach } from './coach.js';
import { Cordon } from './cordon.js';
import { inZoo } from './world.js';
import { Nav, gatePoints } from './nav.js';
import { episodeConfig, rankFor, REWARDS } from './campaign.js';
import { makeRanger } from './ranger.js';
import { t as tr } from './i18n.js';

const DART_GEO = new THREE.CylinderGeometry(0.05, 0.05, 0.6, 4), DART_MAT = new THREE.MeshBasicMaterial({ color: 0xff3366 });
const BAIT_GEO = new THREE.DodecahedronGeometry(0.4, 0), BAIT_MAT = new THREE.MeshLambertMaterial({ color: 0xb03030 });
const MODS = [
  { id: 'noDrone', name: 'No Drone (battery dead)' },
  { id: 'rush', name: 'Rush Hour (2× traffic)' },
  { id: 'reporter', name: 'Breaking Bala from the start' },
  { id: 'extraDarts', name: 'Extra darts (+6)' },
  { id: 'monsoon', name: 'Monsoon downpour' },
  { id: 'oneNet', name: 'Only one net' },
  { id: 'sprinter', name: 'Kumar had coffee (faster)' },
];
const TOD = {
  dawn: { sky: 0xf2b48a, fog: 0xe8b090, sun: 0.9, hemi: 0.75, sunCol: 0xffc48a, night: false, elev: 0.25 },
  noon: { sky: 0x9fd0f0, fog: 0xc9dce8, sun: 1.25, hemi: 0.9, sunCol: 0xfff3dd, night: false, elev: 1.2 },
  dusk: { sky: 0xe98a5a, fog: 0xc98a70, sun: 0.7, hemi: 0.6, sunCol: 0xff9a5a, night: false, elev: 0.2 },
  night: { sky: 0x13213f, fog: 0x13213f, sun: 0.32, hemi: 0.45, sunCol: 0x8aa0ff, night: true, elev: 0.9 },
};

export class Game {
  constructor({ renderer, scene, camera, lights, hud, quality }) {
    Object.assign(this, { renderer, scene, camera, lights, hud, quality });
    this.running = false; this.paused = false;
    this.pugs = makePugPool(scene, 140);
    this.markers = makeMarkers(scene);
    this.rainFx = makeRain(scene, quality.low ? 900 : 1500);
    this.kit = new Kit(scene); this.bags = {};
    this.input = input; this.nav = new Nav(scene); this.settings = { assist: true }; this.slowT = 0; this.wheelOpen = false;
    this.camYaw = Math.PI / 2; this.camPitch = 0.32; this.lookIdle = 0;
    this.tmpV = new THREE.Vector3();
  }

  // ---------- Run setup ----------
  start(cfg) {
    this.cleanup();
    this.cfg = cfg;
    let M;
    if (cfg.mode === 'mission') M = { ...MISSIONS[cfg.index] };
    else if (cfg.mode === 'campaign') { M = episodeConfig(cfg.level); M.title = `Ep ${cfg.level} · ${rankFor(cfg.level)}`; }
    else M = this.huntConfig(cfg.seed);
    this.officer = cfg.officer || 'Ranger';
    const reward = cfg.reward && REWARDS.find(x => x.id === cfg.reward);
    if (reward && (reward.id === 'jeep' || reward.id === 'time')) reward.apply(M, this); // these shape the mission itself
    this.M = M; M.player = [...M.player]; M.tiger = [...M.tiger];
    const rnd = mulberry32(cfg.seed || 7);
    this.rnd = rnd;
    this.time = 0; this.timeLeft = M.timer; this.over = false; this.result = null;
    this.events = []; this.baits = []; this.roadblocks = []; this.hornAt = null; this.saidAt = new Map(); // bags persist across runs so restarts keep cycling fresh lines
    this.panic = 0; this.peakPanic = 0; this.fiveStarT = 0; this.lastSightingT = -99; this.stars = 0;
    this.stats = { darts: 0, hits: 0, knockdowns: 0, damage: 0, civHits: 0, usedBus: false, usedAuto: false, swim: false, place: null, vehiclesUsed: new Set() };
    this.env = { tod: M.time, night: M.time === 'night', rain: M.rain || 0, lightningT: 8 };
    this.crowdMult = M.crowd || 1;
    this.setLighting();

    // Nudge spawns out of buildings and water.
    for (const pt of [M.player, M.tiger]) {
      for (let k = 0; k < 40 && inLake(pt[0], pt[1], 4) && !(pt === M.tiger && M.swim); k++) pt[0] += 6;
      const c = collide(pt[0], pt[1], 3, {}); pt[0] = c.x; pt[1] = c.z;
    }
    this.player = new Player(this.scene, M.player[0], M.player[1]);
    this.player.yaw = Math.atan2(M.tiger[0] - M.player[0], M.tiger[1] - M.player[1]);
    this.camYaw = this.player.yaw;
    if (M.extraDarts) this.player.reserve += 12;
    if (M.oneNet) this.player.nets = 2;
    this.tiger = new Tiger(this.scene, M.tiger[0], M.tiger[1], { quality: this.quality, swim: M.swim, escape: M.escape, dose0: M.dose0, panic0: M.tutorial ? 0 : 25 });
    if (M.sprinter) this.tiger.sprintBoost = 1.15;
    this.tiger.glow?.(this.env.night ? 0.35 : 0);
    this.setupGhost();
    // Escape cutscene: Kumar's transport cage sits right in front of the ranger, and he bursts out.
    this.escapeCage = null;
    if (M.escapeIntro) {
      const P = this.player, a = P.yaw = this.camYaw = Math.atan2(-P.x, -P.z); // face roughly toward the map centre
      let tx = P.x + Math.sin(a) * 11, tz = P.z + Math.cos(a) * 11; const c = collide(tx, tz, 3, {}); tx = c.x; tz = c.z;
      this.tiger.x = tx; this.tiger.z = tz; this.tiger.yaw = a + Math.PI; this.tiger.mesh.position.set(tx, 0, tz);
      const cage = new THREE.Group(), barM = new THREE.MeshLambertMaterial({ color: 0x3a3a3a });
      for (let i = -3; i <= 3; i++) for (const z of [-1.6, 1.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.4, 0.09), barM); b.position.set(i * 0.55, 1.2, z); cage.add(b); }
      for (let i = -2; i <= 2; i++) for (const x of [-1.7, 1.7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.4, 0.09), barM); b.position.set(x, 1.2, i * 0.6); cage.add(b); }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 3.4), barM); roof.position.y = 2.45; cage.add(roof);
      cage.position.set(tx, 0, tz); cage.rotation.y = a; this.scene.add(cage); this.escapeCage = cage;
    }
    if (M.tutorial) { this.tiger.setState('hide'); this.tiger.target = { hideFor: 1e9 }; this.tiger.lastHit = 1e9; this.tutStep = 0; this.layTutorialTrail(); }
    this.kit.reset(this);
    const P0 = this.player, count = { thermal: () => P0.kit.thermal, drone: () => P0.kit.fpv, darts: () => P0.reserve }[reward?.id], before = count?.();
    if (reward && reward.id !== 'jeep' && reward.id !== 'time') reward.apply(M, this); // after the kit reset, so it sticks
    this.rewardNote = reward ? [reward, before, count?.()] : null;
    if (!this.coach) this.coach = new Coach(this); this.coach.reset();
    if (M.cordon) {
      // Start outside the cordon: walk the spawn outward until it is well clear of the zoo wall.
      const Z = MAP.zoo, zc = [(Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2];
      for (let k = 0; k < 60 && (inZoo(this.player.x, this.player.z) || inZoo(this.player.x + 40, this.player.z) || inZoo(this.player.x - 40, this.player.z) || inZoo(this.player.x, this.player.z + 40) || inZoo(this.player.x, this.player.z - 40)); k++) {
        const a = Math.atan2(this.player.x - zc[0], this.player.z - zc[1]); this.player.x += Math.sin(a) * 12; this.player.z += Math.cos(a) * 12;
      }
      this.cordon = new Cordon(this.scene, this);
      this.player.kit.parachute += 1; this.player.kit.smoke += 1; // the air route and cover are the point of this mission
    }
    this.traffic = new Traffic(this.scene); this.traffic.mult = M.traffic ?? 1;
    for (const p of world.parked) this.traffic.addParked(p);
    if (M.startVehicle) {
      const v = new Vehicle(this.scene, M.startVehicle, M.player[0] + 3, M.player[1], this.player.yaw);
      this.traffic.list.push(v); this.player.x = v.x - 3;
    }
    if (!this.crowd) this.crowd = new Crowd(this.scene, 60);
    this.crowd.list.forEach(c => { c.active = false; c.mesh.visible = false; });
    this.crowd.target = M.crowd ? 8 : 4; // lockdown: residents mostly indoors
    this.reporter = null; if (M.reporterStart) this.spawnReporter();
    this.train = null; this.trainT = M.train ? 20 : 60 + rnd() * 60;
    this.tipT = 4; this.fwdT = 15; this.chatT = 6; this.unseenT = 0;
    this.knownTiger = null; this.cutT = 0; this.firstTip = false;
    this.goalAt = null; this.thermalOn = false; this.gateHinted = false; this.gateOffer = false; this.nav.hide(); this.slowT = 0; this.revealT = 0; this.wheelOpen = false; this.hud.wheel?.(false);
    this.trail = [[Math.round(this.player.x), Math.round(this.player.z)]]; this.trailT = 0; // 1 Hz path for ghost challenges
    Object.assign(this.stats, { tricks: 0, style: 0, usedPara: false, droneSeen: false, maxAlert: 0, thirstyCatch: false, collared: false });
    this.introT = M.tutorial || this.skipIntro ? 0 : M.escapeIntro ? 4.6 : 3.4; this.introLen = this.introT; this.burst = false;
    if (this.skipIntro && this.escapeCage) this.breakOut();
    if (this.introT) { this.hud.intro?.(M, this); sfx.roar(40); }
    this.reporterCD = 0; this.snapshot = null; this.flashT = 0; this.shakeT = 0; this.autoReloadT = 0; this.thunderT = 0; this.fireCD = 0;
    this.lights.torch.visible = this.env.night;
    this.hud.reset(M, this);
    if (!M.ep) this.hud.toast(M.tutorial ? 'Training: follow the steps' : M.brief, 5); // episodes brief through the superior's order
    setRain(this.env.rain);
    this.startLine = M.tutorial ? 'Vetri, first day-aa? Bayapadaadha. Naan solradha pannu.' : this.bag('start');
    if (!this.introT) this.say('boss', this.startLine);
    this.running = true; this.paused = false;
  }

  huntConfig(seed) {
    const r = mulberry32(seed * 7919);
    const tods = ['dawn', 'noon', 'dusk', 'night'];
    const mods = [], pool = [...MODS];
    for (let i = 0; i < 2; i++) mods.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    const starts = [at('gate', -80, -120), at('kcbt', 180, -90), at('gate', -30, 5), at('station', 45, 30), at('junction', 135, -40), at('temple', -150, 250)];
    const st = starts[Math.floor(r() * starts.length)];
    let tg;
    for (let i = 0; i < 50; i++) {
      const w = world.tigerWaypoints[Math.floor(r() * world.tigerWaypoints.length)];
      const d = Math.hypot(w.x - st[0], w.z - st[1]);
      if (d > 140 && d < 260 && !inLake(w.x, w.z, 4)) { tg = [w.x, w.z]; break; }
    }
    const M = { id: 'HUNT', title: `Puli Rescue #${rescueNo(seed)}`, brief: `Daily rescue. Same tiger for everyone today. Modifiers: ${mods.map(m => m.name).join(' · ')}`, player: st, tiger: tg || [300, -50], time: tods[Math.floor(r() * 4)], rain: 0, timer: 600, traffic: 1, mods };
    for (const m of mods) {
      if (m.id === 'noDrone') M.noDrone = true; if (m.id === 'rush') M.traffic = 2; if (m.id === 'reporter') M.reporterStart = true;
      if (m.id === 'extraDarts') M.extraDarts = true; if (m.id === 'monsoon') M.rain = 1; if (m.id === 'oneNet') M.oneNet = true; if (m.id === 'sprinter') M.sprinter = true;
    }
    if (!M.rain && r() < 0.25) M.rain = 0.5;
    return M;
  }

  cleanup() {
    if (this.player) this.scene.remove(this.player.mesh);
    if (this.tiger) { this.scene.remove(this.tiger.mesh); this.scene.remove(this.tiger.zzz); }
    if (this.traffic) this.traffic.list.forEach(v => v.remove());
    if (this.reporter) { this.reporter.van.remove(); this.scene.remove(this.reporter.guy); }
    if (this.train) { this.scene.remove(this.train.mesh); this.train = null; }
    if (this.cage) this.scene.remove(this.cage);
    (this.roadblocks || []).forEach(rb => { this.scene.remove(rb.mesh); removeCollider(rb.col); });
    (this.baits || []).forEach(b => this.scene.remove(b.mesh));
    (this.darts || []).forEach(d => this.scene.remove(d.mesh));
    this.darts = []; this.cage = null;
    this.pugs.clear(); this.kit.clear();
    if (this.fpv) { this.scene.remove(this.fpv.mesh); this.fpv = null; }
    if (this.canopy && this.player) { this.player.mesh.remove(this.canopy); this.canopy = null; }
    if (this.cordon) { this.cordon.dispose(); this.cordon = null; }
    if (this.ghostRig) { this.scene.remove(this.ghostRig); this.ghostRig = null; }
    if (this.escapeCage) { this.scene.remove(this.escapeCage); this.escapeCage = null; }
    this.nav?.hide(); document.body.classList.remove('thermal');
    setEngine(false); setIntensity(0); setRain(0); this.rainFx.update(0, this.camera.position, 0);
  }

  setLighting() {
    const T = TOD[this.env.tod], { hemi, sun, scene } = { ...this.lights, scene: this.scene };
    const rainDim = 1 - this.env.rain * 0.35;
    scene.background = new THREE.Color(T.sky).multiplyScalar(this.env.rain ? 0.6 : 1);
    scene.fog.color.set(T.fog).multiplyScalar(this.env.rain ? 0.6 : 1);
    scene.fog.near = 30; scene.fog.far = this.env.night ? 125 : this.env.rain ? 140 : 420;
    hemi.intensity = T.hemi * rainDim; sun.intensity = T.sun * rainDim; sun.color.set(T.sunCol);
    if (T.night) { hemi.color.set(0x9db8ff); hemi.groundColor.set(0x2a3040); } else { hemi.color.set(0xdfefff); hemi.groundColor.set(0x6b5a3a); }
    this.tiger?.glow?.(T.night ? 0.35 : 0);
    world.scenery?.setSky(T, this.env.rain);
    this.sunOffset = new THREE.Vector3(Math.cos(T.elev) * 60, Math.sin(T.elev) * 80 + 20, 40);
    this.lights.torch.visible = T.night;
    world.streetBulbs.material.color.set(T.night ? 0xffd98a : 0x555555);
    world.windows.material.emissive.set(T.night ? 0x6a5520 : 0x000000);
    this.lights.ambientNight = T.night;
  }

  // ---------- Helpers used by actors ----------
  // Lines never repeat within ~4 minutes; random picks cycle through a shuffled bag so nothing comes twice in a row.
  // pos (optional): a world position; nearby speakers get a comic bubble over their head instead of a phone pop-up.
  say(who, text, force = false, pos = null) {
    if (!text) return;
    if (this.officer && this.officer !== 'Vetri') text = text.replace(/\bVetri\b/g, this.officer); // the player's own name, not ours
    const now = this.time || 0, last = this.saidAt.get(text);
    if (last !== undefined && (!force || now - last < 30)) return; // ambient lines never repeat in a run; gameplay calls may, 30 s apart
    this.saidAt.set(text, now);
    const P = this.player;
    if (pos && P && Math.hypot(pos.x - P.x, pos.z - P.z) < 70 && this.hud.bubble(who, text, pos, this.camera)) { sfx.voice(who === 'raja' ? 0.55 : who === 'civ' ? 1.25 : 1, 5); return; }
    this.hud.popup(who, text); if (who !== 'raja') sfx.ping();
  }
  bag(cat, list = DIALOGUE[cat]) {
    let b = this.bags[cat];
    if (!b || !b.length) { b = this.bags[cat] = [...list].sort(() => Math.random() - 0.5); }
    return b.pop();
  }
  hint(text) { this.hud.toast(this.officer ? text.replace(/\bVetri\b/g, this.officer) : text, 2); }
  onRoadAt(x, z) { return onRoad(x, z); }
  addPanic(pct, why) {
    if (!this.M.tutorial) this.panic = clamp(this.panic + pct, 0, 100);
    if (why === 'sighting' || why === 'knockdown') this.lastSightingT = this.time;
    if (why === 'knockdown') this.say('civ', this.bag('trip'));
  }
  dropPug(x, z, yaw) { this.pugs.drop(x, z, yaw, this.time); }
  onRoar(t) { this.knownTiger = { x: t.x + (Math.random() - 0.5) * 20, z: t.z + (Math.random() - 0.5) * 20, t: this.time, kind: 'roar' }; this.hud.flashRoar(); }
  knockPlayer() {
    const P = this.player; if (P.vehicle || P.knockT > 0 || P.trick) return; // a vault at the right moment dodges a charge
    P.knockT = 1.2; this.hud.hurt(); sfx.crash(); // never out of energy: a stumble, no health loss
    this.say('boss', 'Vetri thadukki vizhundhutaan! Ezhundhiru da! Avan fake charge dhaan pannaan.', true);
  }
  vehicleCrash(v, rel) {
    if ((v._crashT || 0) > this.time) return; v._crashT = this.time + 0.6;
    const dmg = rel * 3.6 * 0.5; v.hp -= dmg; this.stats.damage += Math.round(dmg * 40); sfx.crash();
    this.addPanic(4, 'crash'); this.shakeT = 0.3; this.shakeAmt = Math.min(0.8, rel / 20);
    if (v.hp <= 0 && v === this.player.vehicle) { this.player.exit(); v.dead = true; this.hint('Vandi pochu! Vera vandi edu.'); this.say(v.kind === 'auto' ? 'auto' : 'boss', v.kind === 'auto' ? 'EN AUTO!!! EMI yaaru kattuva?!' : 'Govt vehicle-a odachitta. Report ezhudhu.'); }
  }
  honkNear(v) { if (Math.hypot(v.x - this.player.x, v.z - this.player.z) < 60) sfx.horn(); }
  tigerEscaped() { this.fail(`${this.cfg.tigerName} crossed into Perungalathur. Operation zone breached!`); }
  get tigerName() { return this.cfg.tigerName || 'Kumar'; }

  // ---------- Frame ----------
  update(dt) {
    if (!this.running || this.paused) return;
    const G = this, P = this.player, T = this.tiger;
    this.time += dt;
    if (!this.over && consume('pause')) { this.hud.pause(true); this.paused = true; return; }
    if (this.over) { this.pip = false; this.updateCutscene(dt); return; }
    if (this.rewardNote && !this.introT) { this.coach.reward(...this.rewardNote); this.rewardNote = null; }
    if (this.introT > 0) { // skippable opening swoop: clock frozen, Kumar on show
      this.introT -= dt;
      if (this.escapeCage && !this.burst && this.introT < this.introLen - 1.6) this.breakOut();
      this.vehicles = this.traffic.list;
      if (this.burst) this.tiger.update(dt, this); else this.tiger.anim(dt, this);
      this.updateCamera(dt);
      if (consume('skip') || consume('fire') || consume('act')) this.introT = 0;
      if (this.introT <= 0) { this.introT = 0; this.hud.intro?.(null); this.say('boss', this.startLine); }
      return;
    }
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) return this.fail('Time up! Ranger Murugesan has taken over. Nee poi tea kudi.');

    // Shared context for actors.
    this.input = input;
    this.playerNoise = P.noise(this.env);
    if (consume('torch') && this.env.night) { this.lights.torch.visible = !this.lights.torch.visible; this.hint(this.lights.torch.visible ? '🔦 Torch ON (Kumar can see it from 50 m)' : '🔦 Torch OFF'); }
    this.playerLit = this.env.night && this.lights.torch.visible;
    this.fireCD -= dt;
    if (this.autoReloadT > 0 && (this.autoReloadT -= dt) <= 0) this.reload();
    if (this.thunderT > 0 && (this.thunderT -= dt) <= 0) sfx.crash();
    this.vehicles = this.traffic.list;
    this.civs = this.crowd;

    if (consume('tools')) this.setWheel(!this.wheelOpen);
    if (this.fpv) this.updateFpv(dt); else this.handleActions();
    this.coach.update(dt);
    this.updatePara(dt);
    P.update(dt, G);
    if (T.collared) this.knownTiger = { x: T.x, z: T.z, t: this.time, kind: 'drone' };
    if (this.M.tutorial && this.tutStep < 3) T.anim(dt, G); else T.update(dt, G);
    this.traffic.jam = this.stars >= 4 ? 1 : 0;
    this.traffic.maintain(P.x, P.z, this.env.night ? 3 : 5); // lockdown: only police, CRPF and forest vehicles move
    this.traffic.update(dt, G);
    this.crowd.update(dt, G);
    this.separateFromVehicles();
    this.kit.update(dt, G);
    if (this.cordon) { this.cordon.update(dt, G); this.updateCordonObjective(); this.stats.maxAlert = Math.max(this.stats.maxAlert, this.cordon.alert); }
    if ((this.trailT += dt) >= 1) { this.trailT -= 1; if (this.trail.length < 1800) this.trail.push([Math.round(P.x), Math.round(P.z)]); }
    this.nav.update(dt, P, this.fpv ? null : this.navTarget());
    if (T.state === 'charge' && Math.hypot(T.x - P.x, T.z - P.z) < 30) { this.shakeT = Math.max(this.shakeT, 0.12); this.shakeAmt = 0.22; }
    if (this.ghostRig) this.updateGhost(dt);
    this.updateDarts(dt);
    this.updatePanic(dt);
    this.updateReporter(dt);
    this.updateTrain(dt);
    this.updateWeather(dt);
    this.updateChatter(dt);
    if (this.M.tutorial) this.updateTutorial();
    this.pugs.update(this.time, this.env.rain > 0.3 ? 20 : 60, P.x, P.z, this.env.night);
    this.hornAt = null;

    // Seen state for HUD + "last known" marker.
    const td = Math.hypot(T.x - P.x, T.z - P.z);
    const visible = td < (this.env.night ? 28 : this.env.rain > 0.3 ? 45 : 90) && world.coverAt(T.x, T.z) < 0.6 || td < 14;
    if (visible) { this.knownTiger = { x: T.x, z: T.z, t: this.time, kind: 'seen' }; this.unseenT = 0; if (!T.spotted) { T.spotted = true; this.say('boss', `${this.tigerName}-a paathutta! Dart ready pannu!`); this.reveal(td); } }
    else this.unseenT += dt;
    if (P.droneT > 0) this.knownTiger = { x: T.x, z: T.z, t: this.time, kind: 'drone' };
    // Kumar-cam: a live corner feed whenever we can see or track him but he is not right next to us.
    this.pip = !!this.pipCam && td > 15 && td < 400 && T.state !== 'captured' && (visible || T.collared || P.thermalT > 0 || P.droneT > 0 || !!this.fpv?.seen);
    if (this.pip) { const a = this.time * 0.25 + T.yaw + 2.4; this.pipCam.position.set(T.x + Math.sin(a) * 7, 2.6, T.z + Math.cos(a) * 7); this.pipCam.lookAt(T.x, 0.9, T.z); }
    this.stats.place = placeName(T.x, T.z);
    const th = P.thermalT > 0;
    if (th !== !!this.thermalOn) { this.thermalOn = th; document.body.classList.toggle('thermal', th); T.glow(th ? 2.2 : this.env.night ? 0.35 : 0, th ? 0xffffff : 0xff9a4a); }
    setIntensity(T.state === 'flee' || T.state === 'charge' ? 0.9 : td < 60 ? 0.5 : this.stars >= 2 ? 0.35 : 0.1);

    // Engine audio.
    if (P.vehicle) setEngine(true, Math.abs(P.vehicle.speed) / P.vehicle.stats.top, P.vehicle.kind); else setEngine(false);

    this.updateCamera(dt);
    this.markers.update(this, visible, dt);
    this.hud.update(this, visible, dt);
  }

  handleActions() {
    const P = this.player, T = this.tiger;
    // Enter / exit vehicles.
    const nearV = P.vehicle ? null : this.nearestVehicle(7);
    this.nearV = nearV;
    // Ranger entry: Kumar is inside the zoo and we are not. Officials get waved through the gate (not in the stealth mission).
    this.gateOffer = !this.M.cordon && !this.M.tutorial && !P.para && inZoo(this.tiger.x, this.tiger.z) && !inZoo(P.x, P.z);
    if (this.gateOffer && !this.gateHinted) { this.gateHinted = true; this.hint(tr('gate.hint')); }
    if (consume('gate') && this.gateOffer) this.enterZoo();
    if (!P.para && consume('enter')) { // under a canopy, EXIT belongs to the parachute
      if (P.vehicle) { P.exit(); setEngine(false); }
      else if (nearV) {
        if (nearV === this.reporter?.van) { this.say('reporter', 'Sir! En van-a illa! Byte mattum kudunga!', false, nearV); }
        else {
          if (nearV.ai === 'traffic') this.say(nearV.kind === 'auto' ? 'auto' : 'civ', DIALOGUE.hijack[nearV.kind]);
          else if (nearV.kind === 'jeep') this.hint(DIALOGUE.hijack.jeep);
          P.enter(nearV, this.scene);
          this.stats.vehiclesUsed.add(nearV.kind);
          if (nearV.kind.includes('bus')) this.stats.usedBus = true; if (nearV.kind === 'auto') this.stats.usedAuto = true;
          if (this.M.tutorial) this.hint('Training-la vandi vendaam, but seri!');
        }
      }
    }
    if (consume('horn') && P.vehicle) { sfx.horn(); this.hornAt = { x: P.x, z: P.z, r: P.vehicle.kind.includes('bus') ? 90 : 60 }; }
    if (consume('reload')) this.reload();
    if (consume('fire')) this.fireDart();
    if (consume('drone')) {
      if (this.M.noDrone || this.env.rain > 0.7) this.hint(this.env.rain > 0.7 ? 'Mazhai! Drone parakkadhu.' : 'Drone battery dead. Kannu dhaan drone.');
      else if (P.droneCD > 0) this.hint(`Drone recharging… ${Math.ceil(P.droneCD)}s`);
      else { P.droneCD = 45; P.droneT = 6; sfx.drone(); this.hud.toast('🛸 Drone scan: tiger pinged on the map', 2); this.markers.droneAt(P.x, P.z); }
    }
    if (consume('net') || consume('act')) this.action();
    if (consume('bait')) this.dropBait();
    if (consume('map')) this.hud.toggleBigMap();
    if (consume('call')) { this.kit.callVehicle(this); this.coach.noteUse('call'); }
    if (consume('sneak')) { P.sneak = !P.sneak; if (P.sneak) this.coach.noteUse('sneak'); this.hint(P.sneak ? '🤫 Sneaking: slow, quiet, hard to see' : '🏃 Normal pace'); }
    for (const id of Object.keys(TOOLS)) if (consume('tool:' + id)) { const n = P.kit[id]; this.kit.use(id, this); if (P.kit[id] < n) this.coach.noteUse(id); this.setWheel(false); }
  }
  action() {
    const P = this.player, T = this.tiger, d = Math.hypot(T.x - P.x, T.z - P.z);
    if (d < 12 && !P.vehicle) this.throwNet(d); // net launcher: 12 m
    else this.dropBait();
  }
  nearestVehicle(r) {
    let best = null, bd = r;
    for (const v of this.traffic.list) { const d = Math.hypot(v.x - this.player.x, v.z - this.player.z) - v.len * 0.3; if (d < bd && !v.dead) { bd = d; best = v; } }
    return best;
  }

  separateFromVehicles() {
    for (const o of [this.player, this.tiger]) {
      if (o.vehicle) continue;
      const r = o === this.tiger ? 1.1 : 0.45;
      for (const v of this.traffic.list) {
        if (Math.abs(v.x - o.x) > 8 || Math.abs(v.z - o.z) > 8) continue;
        for (const [cx, cz] of v.circles()) {
          const dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz), rr = r + v.r;
          if (d < rr && d > 0.01) { o.x = cx + dx / d * rr; o.z = cz + dz / d * rr; }
        }
      }
    }
  }

  // ---------- Air tools: parachute and personal recon drone ----------
  startPara() {
    const P = this.player;
    if (P.vehicle) P.exit(true);
    // Drop height scales with how far the target is (90 to 260 m), so the glide can actually reach it.
    const tg = this.navTarget(), far = tg ? Math.hypot(tg.x - P.x, tg.z - P.z) : 0, top = clamp(far / 5.2, 90, 260);
    P.para = { alt: 0, lift: top / 38, top, yaw: tg ? Math.atan2(tg.x - P.x, tg.z - P.z) : P.yaw }; sfx.drone(); this.stats.usedPara = true;
    this.say('boss', `🚁 Heli lift! ${Math.round(top)} metre-la vidaporaanga. Stick-la steer pannu. Iranganum-na EXIT.`);
  }
  updatePara(dt) {
    const P = this.player, p = P.para; if (!p) return;
    if (consume('enter')) { p.landing = true; p.lift = 0; } // EXIT any time: spiral down fast and land
    if (p.lift > 0) { p.lift -= dt; p.alt = Math.min(p.top, p.alt + dt * 38); }
    else {
      p.yaw -= input.move.x * dt * 1.3;
      const sp = p.landing ? 6 : 10 + Math.max(0, input.move.y) * 6;
      P.x += Math.sin(p.yaw) * sp * dt; P.z += Math.cos(p.yaw) * sp * dt;
      p.alt -= dt * (p.landing ? 16 : input.move.y < -0.3 ? 1.0 : 2.4);  // pull back to float much longer
      p.reach = p.alt / (input.move.y < -0.3 ? 1.0 : 2.4) * sp;        // metres of glide left, for the HUD
      const H = MAP.half - 10; P.x = clamp(P.x, -H, H); P.z = clamp(P.z, -H, H);
    }
    P.yaw = p.yaw; P.speed = 0;
    P.mesh.position.set(P.x, p.alt, P.z); P.mesh.rotation.y = p.yaw;
    if (!this.canopy) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), new THREE.MeshLambertMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }));
      c.scale.y = 0.45; c.position.y = 6; const lines = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.2, 4.4, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x333333, wireframe: true }));
      lines.position.y = 3.6; this.canopy = new THREE.Group(); this.canopy.add(c, lines); P.mesh.add(this.canopy);
    }
    if (p.lift <= 0 && p.alt <= 0.2) {
      if (inLake(P.x, P.z, 1)) { P.x += Math.sin(p.yaw) * 30; P.z += Math.cos(p.yaw) * 30; }
      const c = collide(P.x, P.z, 0.6, {}); P.x = c.x; P.z = c.z;
      P.para = null; P.mesh.remove(this.canopy); this.canopy = null; P.mesh.position.y = 0; P.mesh.rotation.x = 0; sfx.hit();
      P.act = { pose: 'roll', t: 0, dur: 0.8 };
      this.hint('🪂 Landed. Quiet now.');
    }
  }
  startFpv() {
    const P = this.player;
    if (P.vehicle) return this.hint('Irangi drone vidu (get out of the vehicle).');
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), new THREE.MeshLambertMaterial({ color: 0xf2c200 })));
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 10), new THREE.MeshBasicMaterial({ color: 0xaaccff, transparent: true, opacity: 0.5 })); r.position.set(x, 0.12, z); g.add(r); }
    this.scene.add(g);
    this.fpv = { x: P.x, z: P.z, alt: 3, yaw: P.yaw, bat: 60, mesh: g, seen: false };
    P.sneak = true; sfx.drone();
    this.hint('🚁 Recon drone up. Stick = fly · DART = drop bait · EXIT = come back any time. 60 s battery.');
  }
  updateFpv(dt) {
    const f = this.fpv, P = this.player, T = this.tiger;
    f.bat -= dt; f.alt = Math.min(22, f.alt + dt * 8);
    const mv = input.move, sp = 14;
    f.yaw = this.camYaw;
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    f.x += (fx * mv.y - fz * mv.x) * sp * dt; f.z += (fz * mv.y + fx * mv.x) * sp * dt; // forward·y + right·x, right = (-fz, fx)
    // keep it within radio range of the ranger
    const dx = f.x - P.x, dz = f.z - P.z, d = Math.hypot(dx, dz); if (d > 450) { f.x = P.x + dx / d * 450; f.z = P.z + dz / d * 450; }
    f.mesh.position.set(f.x, f.alt + Math.sin(this.time * 3) * 0.2, f.z); f.mesh.rotation.y = f.yaw; f.mesh.children.slice(1).forEach(r => r.rotation.y += 0.9);
    // Camera eye: zoom lens in the day, thermal at night sees through canopy.
    const td = Math.hypot(T.x - f.x, T.z - f.z), canSee = td < 45 && (this.env.night || world.coverAt(T.x, T.z) < 0.6);
    if (canSee) { this.knownTiger = { x: T.x, z: T.z, t: this.time, kind: 'drone' }; if (!f.seen) { f.seen = true; this.stats.droneSeen = true; sfx.ping(); this.say('boss', '🚁 Un drone camera-la Kumar theriyuraan! Map-la mark pannitten.'); } }
    if (td < 12 && f.alt < 14) T.panic = Math.min(100, T.panic + dt * 10);   // a low drone spooks him
    if (consume('fire')) {
      if (P.baits > 0) { P.baits--; this.placeBait(f.x, f.z); this.hint('🍖 Bait dropped from the drone.'); } else this.hint('No bait left.');
    }
    if (consume('enter') || consume('tool:fpv') || f.bat <= 0) {
      this.scene.remove(f.mesh); this.fpv = null; P.sneak = false;
      this.hint(f.bat <= 0 ? '🔋 Drone battery over. Back to the ranger.' : '🚁 Drone back.');
    }
    input.move.x = 0; input.move.y = 0; // the ranger holds still while flying
  }

  // ---------- Weapons ----------
  reload() {
    const P = this.player;
    if (P.reloadT > 0 || P.mag === 6 || P.reserve === 0) return;
    P.reloadT = 2.2; sfx.reload();
  }
  fireDart(tracker = false) {
    const P = this.player, T = this.tiger;
    if (P.knockT > 0 || this.fireCD > 0 || P.para) return false;
    this.fireCD = 0.25;
    if (P.vehicle && (P.vehicle.kind === 'bike' || P.vehicle.kind.includes('bus'))) { this.hint('Bike/bus-la irundhu shoot panna mudiyaadhu. Irangu!'); return false; }
    if (!tracker) {
      if (P.reloadT > 0) { this.hint('Reloading…'); return false; }
      if (P.mag <= 0) { if (P.reserve > 0) { this.reload(); this.hint('Reloading…'); return false; } this.hint('Darts theernthuduchu! Net or bait use pannu.'); return false; }
      P.mag--; this.stats.darts++;
    }
    sfx.dart();
    // Auto-aim: generous cone towards the tiger, from the camera's heading.
    const dx = T.x - P.x, dz = T.z - P.z, dist = Math.hypot(dx, dz);
    const aimRef = P.vehicle ? this.camYaw : (input.move.x || input.move.y ? P.yaw : this.camYaw);
    const toT = Math.atan2(dx, dz);
    const inCone = Math.abs(angDiff(aimRef, toT)) < 0.62 || Math.abs(angDiff(P.yaw, toT)) < 0.62;
    const yaw = inCone && dist <= 25 ? toT : aimRef;
    P.aimT = 0.6; P.aimYaw = yaw; P.shotT = 0;
    P.stance = P.vehicle || P.speed > 0.5 || dist < 12 ? 'stand' : P.sneak ? 'prone' : 'kneel'; // still and far: take a steady position
    if (P.stance !== 'stand') P.aimT = 1.2;
    let ex, ez, hitTiger = false;
    if (inCone && dist <= 25 && T.state !== 'captured') {
      let p = 0.95 - dist / 60 - T.speed * 0.028 - (world.coverAt(T.x, T.z) > 0.5 ? 0.15 : 0);
      if (T.state === 'drowsy' || T.speed < 0.5) p = 0.97;
      p = clamp(p, 0.15, 0.97);
      if (this.M.tutorial) p = 1; // training darts always land
      hitTiger = Math.random() < p;
      ex = T.x + (hitTiger ? 0 : (Math.random() - 0.5) * 6); ez = T.z + (hitTiger ? 0 : (Math.random() - 0.5) * 6);
    } else { ex = P.x + Math.sin(yaw) * 25; ez = P.z + Math.cos(yaw) * 25; }
    // Walls and buildings stop darts.
    const L = Math.hypot(ex - P.x, ez - P.z), steps = Math.floor(L / 1.5), los = { x: 0, z: 0 };
    for (let i = 2; i < steps; i++) {
      const k = i / steps, x = P.x + (ex - P.x) * k, z = P.z + (ez - P.z) * k;
      if (!this.M.tutorial && collide(x, z, 0.1, los).hit) { ex = x; ez = z; hitTiger = false; break; }
    }
    // A civilian in the line of fire takes the dart instead (dozes off, big panic).
    const civ = this.crowd.blocking(P.x, P.z, ex, ez);
    if (civ) { hitTiger = false; ex = civ.x; ez = civ.z; }
    this.spawnDart(P.x, P.z, ex, ez, () => {
      if (civ) {
        civ.state = 'dozing'; civ.t = 0; this.stats.civHits++; this.addPanic(20, 'civhit'); sfx.hit();
        this.say('reporter', 'BREAKING: Officer darts uncle! Uncle: "Nalla thookam vandhuchu."');
        if (this.M.maxCivHits && this.stats.civHits >= this.M.maxCivHits) this.fail('Too many civilians got sleepy darts. Operation suspended!');
      } else if (hitTiger && tracker) {
        T.collared = true; this.stats.collared = true; sfx.success(); this.hud.hitMarker();
        this.say('boss', '📡 Collar dart hit! Kumar ippo map-la live-aa theriyuvaan. Super, Vetri!');
      } else if (hitTiger) {
        const d = T.dart(dist, this.env, this);
        if (d === 0) { this.hint('💦 Water-la dart vela seyyadhu! Bait vechu karaikku kootitu vaa.'); sfx.miss(); return; }
        this.stats.hits++; sfx.hit(); this.hud.hitMarker();
        if (T.dose < 1) this.hint(`Hit! Dose ${Math.round(T.dose * 100)}%`);
        else { this.slowT = 1.2; this.hud.slowmo?.(); }
      } else { sfx.miss(); if (inCone && dist <= 25) this.hint('Miss! Nearer-aa po, or wait till he slows.'); else if (dist > 25 && dist < 50) this.hint('Too far! Dart range 25 m.'); }
    });
    return true;
    if (P.mag === 0 && P.reserve > 0) this.autoReloadT = 0.35;
  }
  spawnDart(ax, az, bx, bz, onHit) {
    const mesh = new THREE.Mesh(DART_GEO, DART_MAT);
    mesh.rotation.x = Math.PI / 2; const holder = new THREE.Group(); holder.add(mesh); this.scene.add(holder);
    const d = Math.hypot(bx - ax, bz - az);
    this.darts.push({ mesh: holder, ax, az, bx, bz, t: 0, dur: Math.max(0.08, d / 70), onHit });
  }
  updateDarts(dt) {
    for (let i = this.darts.length - 1; i >= 0; i--) {
      const d = this.darts[i]; d.t += dt; const k = Math.min(1, d.t / d.dur);
      d.mesh.position.set(d.ax + (d.bx - d.ax) * k, 1.4 - k * 0.3, d.az + (d.bz - d.az) * k);
      d.mesh.rotation.y = Math.atan2(d.bx - d.ax, d.bz - d.az);
      if (k >= 1) { d.onHit(); this.scene.remove(d.mesh); this.darts.splice(i, 1); }
    }
  }
  throwNet(d) {
    const P = this.player, T = this.tiger;
    if (P.nets <= 0) return this.hint('Net illa! Backup varum varaikum wait… (no nets left)');
    P.nets--;
    if (T.state === 'drowsy') return this.capture();
    if (['charge', 'bunch'].includes(T.state) || T.netT > 0) { this.hint('Net waste! Charge-la net nikkaadhu. Dodge pannu!'); return; } // mid-charge he tears straight through
    T.netT = d < 7 ? 5 : 4; T.speed = 0; sfx.hit(); navigator.vibrate?.(60); // closer throw, better wrap
    this.hint(`🕸️ Net on ${this.tigerName}! ${Math.round(T.netT)} s: dart him now (darts hit 1.5× harder).`);
  }
  dropBait() {
    const P = this.player;
    if (P.vehicle) return this.hint('Vandi-la irundhu bait poda mudiyaadhu.');
    if (P.baits <= 0) return this.hint('Bait theernthuduchu.');
    P.baits--; P.act = { pose: 'place', t: 0, dur: 0.6 };
    const x = P.x + Math.sin(P.yaw) * 1.5, z = P.z + Math.cos(P.yaw) * 1.5;
    this.placeBait(x, z);
    // Civilians near meat raise panic.
    if (this.crowd.list.some(c => c.active && Math.hypot(c.x - x, c.z - z) < 10)) this.addPanic(6, 'bait');
    this.hint('🍖 Bait vechachu. Thalli nillu, avan varuvaan (40 m radius).');
  }

  placeBait(x, z, cage = false) {
    const m = new THREE.Mesh(BAIT_GEO, BAIT_MAT); m.position.set(x, 0.3, z); this.scene.add(m);
    const b = { x, z, mesh: m, eaten: false, cage }; this.baits.push(b); return b;
  }

  // ---------- Systems ----------
  updatePanic(dt) {
    if (this.time - this.lastSightingT > 10) this.panic = Math.max(0, this.panic - 1.5 * dt);
    if (this.reporter && Math.hypot(this.reporter.van.x - this.player.x, this.reporter.van.z - this.player.z) < 25) this.addPanic(1 * dt, 'camera');
    this.peakPanic = Math.max(this.peakPanic, this.panic);
    const stars = Math.min(5, Math.floor(this.panic / 20));
    for (let k = this.stars + 1; k <= stars; k++) this.onStarsUp(k);
    this.stars = stars;
    this.crowdMult = (this.M.crowd || 1) * (stars >= 4 ? 1.5 : 1) * (this.M.train && this.train ? 2 : 1);
    if (stars >= 5) { this.fiveStarT += dt; if (this.fiveStarT > 20) this.fail('Panic 5 stars for too long. Government suspended the operation!'); }
    else this.fiveStarT = 0;
    // Buses smash straight through roadblocks.
    const pv = this.player.vehicle;
    if (pv && pv.kind.includes('bus')) for (const rb of [...this.roadblocks]) if (Math.hypot(rb.x - pv.x, rb.z - pv.z) < 11) {
      this.scene.remove(rb.mesh); removeCollider(rb.col); this.roadblocks.splice(this.roadblocks.indexOf(rb), 1);
      sfx.crash(); this.addPanic(8, 'smash'); this.stats.damage += 2000; this.say('boss', 'Roadblock-a udaichitta! Commissioner-ku naan enna solradhu?!');
    }
    // Roadblocks fade after panic drops.
    if (stars < 3 && this.roadblocks.length) { this.roadblocks.forEach(rb => { this.scene.remove(rb.mesh); removeCollider(rb.col); }); this.roadblocks = []; }
  }
  onStarsUp(s) {
    if (s === 1) this.say('fwd', this.bag('fwd'));
    if (s === 2 && !this.reporter) { this.spawnReporter(); sfx.news(); }
    if (s === 3) { this.spawnRoadblocks(); this.say('boss', 'Police roadblock pottaachu GST-la. Bus irundha udachitu po!'); }
    if (s === 4) this.say('reporter', 'LIVE: Vandalur full traffic jam! Makkal panic!');
    if (s === 5) { this.say('boss', '20 SECONDS! Panic kammi pannu, illa operation cancel!'); sfx.fail(); }
  }
  spawnReporter() {
    const P = this.player, a = this.rnd() * 6.28;
    let x = P.x + Math.cos(a) * 60, z = P.z + Math.sin(a) * 60;
    const c = collide(x, z, 2, {}); x = c.x; z = c.z;
    const van = makeFollowerVan(this.scene, x, z);
    this.traffic.list.push(van);
    const guy = new THREE.Group(); this.scene.add(guy);
    this.reporter = { van, guy, farT: 0, lineT: 3 };
    this.say('reporter', DIALOGUE.reporter[0]);
  }
  updateReporter(dt) {
    const R = this.reporter; if (!R) return;
    const d = Math.hypot(R.van.x - this.player.x, R.van.z - this.player.z);
    R.lineT -= dt; if (d < 30 && R.lineT < 0) { R.lineT = 9 + Math.random() * 6; this.say('reporter', this.bag('reporter'), false, R.guy.position); }
    R.farT = d > 80 ? R.farT + dt : 0;
    const offroad = this.player.vehicle && !onRoad(this.player.x, this.player.z);
    if (R.farT > 8 || (offroad && d > 50 && this.stars < 2)) {
      this.say('reporter', 'Signal pochu… back to studio!'); R.van.remove(); this.traffic.list.splice(this.traffic.list.indexOf(R.van), 1); this.scene.remove(R.guy); this.reporter = null;
      if (this.stars >= 2) this.reporterCD = this.time + 20;
    }
    if (!this.reporter && this.stars >= 2 && this.time > (this.reporterCD || 0)) this.spawnReporter();
  }
  spawnRoadblocks() {
    const spots = [[8, -260], [-2, 220], [-60, -330]];
    for (const [x, z] of spots) {
      if (Math.hypot(x - this.player.x, z - this.player.z) < 20) continue;
      const g = new THREE.Group();
      for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 0.4), new THREE.MeshLambertMaterial({ color: i % 2 ? 0xffffff : 0xd62828 })); b.position.set(i * 2.4, 0.5, 0); g.add(b); }
      const car = makeVehicle('car', 0xc9a86a); car.position.set(6, 0, 3); car.rotation.y = 1.4; g.add(car);
      g.position.set(x, 0, z); this.scene.add(g);
      const col = { type: 'box', x0: x - 9, x1: x + 9, z0: z - 1, z1: z + 1, rb: true };
      // Buses smash through: their collision ignores roadblocks (handled by removing on contact).
      addCollider(col);
      this.roadblocks.push({ x, z, r: 9, mesh: g, col });
    }
  }
  updateTrain(dt) {
    this.trainT -= dt;
    if (!this.train && this.trainT <= 0) {
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(3, 3.6, 19), new THREE.MeshLambertMaterial({ color: 0xc9c2b0 })); c.position.set(0, 2.1, -i * 20); g.add(c);
        const s = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.6, 19), new THREE.MeshLambertMaterial({ color: 0x7a2a6a })); s.position.set(0, 2.6, -i * 20); g.add(s);
      }
      this.scene.add(g);
      const dir = Math.random() < 0.5 ? 1 : -1;
      this.train = { mesh: g, s: dir > 0 ? 0 : 1, dir, stopT: 0 };
      { const st = at('station'); if (Math.hypot(this.player.x - st[0], this.player.z - st[1]) < 200) this.say('civ', DIALOGUE.civ[4]); }
      if (this.M.train) this.hint('🚆 EMU varudhu! Station-la koottam!');
    }
    if (!this.train) return;
    const T = this.train, path = world.trainPath;
    const L = path.length - 1;
    const pos = clamp(T.s, 0, 1) * L, i = Math.min(L - 1, Math.floor(pos)), f = pos - i;
    const [ax, az] = path[i], [bx, bz] = path[i + 1];
    const x = ax + (bx - ax) * f, z = az + (bz - az) * f;
    const atStation = Math.abs(z + 390) < 20;
    if (atStation && T.stopT < 8) { T.stopT += dt; } else T.s += T.dir * dt * 0.018;
    T.mesh.position.set(x, 0, z); T.mesh.rotation.y = Math.atan2(bx - ax, bz - az) + (T.dir > 0 ? 0 : Math.PI);
    // Push anyone on the track.
    // Push anyone standing on the track anywhere along the 6-car rake.
    const back = { x: -Math.sin(T.mesh.rotation.y), z: -Math.cos(T.mesh.rotation.y) };
    for (const o of [this.player, this.tiger]) {
      if (o.vehicle) continue;
      const rx = o.x - x, rz = o.z - z, along = rx * back.x + rz * back.z;
      if (along < -10 || along > 115) continue;
      const side = rx * back.z - rz * back.x;
      if (Math.abs(side) < 2.5) {
        const s = Math.sign(side) || 1; o.x += back.z * s * (2.8 - Math.abs(side)); o.z -= back.x * s * (2.8 - Math.abs(side));
        const c = collide(o.x, o.z, 0.5, {}); o.x = c.x; o.z = c.z;
        if (o === this.tiger && o.state !== 'drowsy' && o.state !== 'captured') o.setState('flee');
      }
    }
    if (T.s < -0.05 || T.s > 1.05) { this.scene.remove(T.mesh); T.mesh.traverse(o => o.geometry?.dispose()); this.train = null; this.trainT = this.M.train ? 45 : 80 + Math.random() * 60; }
  }
  updateWeather(dt) {
    const E = this.env;
    this.rainFx.update(dt, this.camera.position, E.rain);
    if (E.rain > 0.3) {
      E.lightningT -= dt;
      if (E.lightningT < 0) {
        E.lightningT = 15 + Math.random() * 10; this.flashT = 0.5; this.lights.hemi.intensity += 1.5;
        this.knownTiger = { x: this.tiger.x, z: this.tiger.z, t: this.time, kind: 'flash' };
        this.thunderT = 0.6;
      }
      if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.setLighting(); }
    }
    // Sun and torch follow the player.
    const P = this.player;
    this.lights.sun.position.set(P.x + this.sunOffset.x, this.sunOffset.y, P.z + this.sunOffset.z);
    world.scenery?.update(performance.now() / 1000, this.camera, P.x, P.z);
    this.lights.sun.target.position.set(P.x, 0, P.z); this.lights.sun.target.updateMatrixWorld();
    if (this.lights.torch.visible) {
      const t = this.lights.torch, y = P.vehicle ? P.vehicle.yaw : P.yaw;
      t.position.set(P.x, P.vehicle ? 1.2 : 1.6, P.z);
      t.target.position.set(P.x + Math.sin(y) * 20, 0, P.z + Math.cos(y) * 20); t.target.updateMatrixWorld();
    }
  }
  updateChatter(dt) {
    this.tipT -= dt; this.fwdT -= dt; this.chatT -= dt;
    const T = this.tiger;
    if ((this.unseenT > 25 || !this.firstTip) && this.tipT < 0 && !this.M.tutorial) {
      this.tipT = 35; this.firstTip = true;
      const place = placeName(T.x, T.z);
      const opts = [
        ['boss', `📻 Control room: "Resident call from ${place}. Something big moved behind the houses."`],
        ['civ', `Resident (terrace): "Sir, ${place} pakkam oru periya nizhal pochu. Naanga veetukulla dhaan irukkom."`],
        ['boss', `📻 "Camera trap near ${place} triggered. Image is blurry, check it."`],
        ['boss', `📻 CRPF post: "Dogs barking non-stop near ${place}."`],
        ['civ', `Night watchman: "${place} gate kitta pugmark maadhiri irukku sir!"`],
      ];
      const [who, line] = opts[this.bag('tips', opts.map((_, i) => i))];
      this.say(who, line);
      this.knownTiger = { x: T.x + (Math.random() - 0.5) * 50, z: T.z + (Math.random() - 0.5) * 50, t: this.time, kind: 'tip' };
    }
    if (this.stars >= 1 && this.fwdT < 0) { this.fwdT = 60; this.say('fwd', this.bag('fwd')); }
    if (this.chatT < 0) {
      this.chatT = 22 + Math.random() * 15;
      const tk = at('teakadai'), P = this.player;
      if (Math.hypot(P.x - tk[0], P.z - tk[1]) < 40) this.say('tea', this.bag('tea'), false, { x: tk[0], z: tk[1] });
      else if (P.vehicle?.kind === 'auto') this.say('auto', this.bag('auto'));
      else if (this.unseenT > 40 && !this.cordon) this.say('boss', this.bag('hint'));
    }
  }

  updateCordonObjective() {
    const T = this.tiger, C = this.cordon;
    this.hud.objective(!C.inside ? (input.isTouch ? '1/3 · Sneak (🤫) past the cordon into the zoo. Stay out of the red cones, 🧨 to distract.' : '1/3 · Sneak (C) past the cordon into the zoo. Stay out of the red cones, 6 = 🧨 distract.')
      : T.state === 'drowsy' ? '3/3 · NET him now!' : '2/3 · Find and dart Kumar. Patrols still sweep the edge.');
  }

  // ---------- Tutorial ----------
  layTutorialTrail() {
    const [gx, gz] = at('gate');
    for (let i = 0; i <= 12; i++) { const k = i / 12; this.pugs.drop(gx + 30 + 30 * k, gz - 20 - 20 * k, 0.9, 0, true); }
  }
  updateTutorial() {
    const P = this.player, T = this.tiger, s = this.tutStep;
    const steps = [
      { text: input.isTouch ? '1/5 · Left side drag panni gate-kku po (green marker)' : '1/5 · WASD / arrows to walk to the gate (green marker)', at: at('gate'), r: 6 },
      { text: input.isTouch ? '2/5 · Stick-a full-aa thallu = sprint. Pugmarks kitta po' : '2/5 · Hold Shift to sprint to the pugmarks', at: at('gate', 30, -20), r: 6 },
      { text: '3/5 · Orange pugmarks follow pannu. Kumar inga dhaan irukkaan', at: [T.x, T.z], r: 20 },
      { text: input.isTouch ? '4/5 · DART button press pannu (25 m range)' : '4/5 · Press Space (or click) to fire a dart', at: null },
      { text: input.isTouch ? '5/5 · Avan thoonguraan! NET button!' : '5/5 · He is drowsy! Press F to throw the net', at: null },
    ];
    const cur = steps[s]; if (!cur) return;
    this.hud.objective(cur.text);
    this.markers.goal(cur.at); this.goalAt = cur.at;
    if (cur.at && Math.hypot(P.x - cur.at[0], P.z - cur.at[1]) < cur.r) { this.tutStep++; sfx.ping(); if (this.tutStep === 3) { T.setState('hide'); T.target = { hideFor: 1e9 }; } }
    if (s === 3 && T.state === 'drowsy') { this.tutStep = 4; }
    if (s === 4 && T.state !== 'drowsy' && T.state !== 'captured') { this.tutStep = 3; T.dose = 0.68; T.lastHit = 1e9; }
  }

  // ---------- Capture / end ----------
  capture() {
    const T = this.tiger;
    this.stats.thirstyCatch = T.drinkT > 0 || T.need === 'water';
    T.setState('captured'); this.over = true; this.quiet(); this.win = true; this.cutT = 0; sfx.success();
    this.say('raja', this.bag('raja'), false, { x: T.x, z: T.z, y: 2.2 });
    // Cage drops around him.
    const cage = new THREE.Group();
    const barM = new THREE.MeshLambertMaterial({ color: 0x333333 });
    for (let i = -3; i <= 3; i++) for (const z of [-2.2, 2.2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.8, 0.1), barM); b.position.set(i * 0.6, 1.4, z); cage.add(b); }
    for (let i = -3; i <= 3; i++) for (const x of [-2, 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.8, 0.1), barM); b.position.set(x, 1.4, i * 0.7); cage.add(b); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.15, 4.6), barM); top.position.y = 2.8; cage.add(top);
    cage.position.set(T.x, 8, T.z); cage.rotation.y = T.yaw + Math.PI / 2; this.scene.add(cage); this.cage = cage;
    this.hud.objective('');
  }
  fail(reason) {
    if (this.over) return;
    this.over = true; this.quiet(); this.win = false; this.cutT = 0; this.failReason = reason; sfx.fail();
  }
  updateCutscene(dt) {
    this.cutT += dt;
    const T = this.tiger, P = this.player;
    if (this.cage) this.cage.position.y = Math.max(0, 8 - Math.max(0, this.cutT - 0.45) * 12);
    T.anim(dt, this); this.markers.update(this, false);
    const a = this.cutT * 0.6 + T.yaw, cx = this.win ? T.x : P.x, cz = this.win ? T.z : P.z, r = this.cutT < 0.5 ? 6.5 : 9;
    if (this.win && this.cutT > 0.6 && this.cutT < 1.5) { // drone cutaway: straight down on the cage
      const k = (this.cutT - 0.6) / 0.9; this.camera.position.set(cx + 3 - k * 2, 9 + k * 9, cz + 3 - k * 2); this.camera.lookAt(cx, 0, cz);
    } else { this.camera.position.set(cx + Math.sin(a) * r, this.cutT < 0.5 ? 2.8 : 4.5, cz + Math.cos(a) * r); this.camera.lookAt(cx, 1, cz); }
    this.traffic.update(dt, this); this.crowd.update(dt, this);
    if (this.win ? this.cutT > 0.4 && !this.snapshot : false) {
      this.renderer.render(this.scene, this.camera);
      try { this.snapshot = this.renderer.domElement.toDataURL('image/jpeg', 0.85); } catch { this.snapshot = null; }
    }
    if (this.cutT > 2.6 && !this.result) {
      setEngine(false); setIntensity(0);
      this.result = this.win ? this.score() : { win: false, reason: this.failReason };
      this.result.snapshot = this.snapshot; this.snapshot = null;
      this.running = false;
      this.onEnd?.(this.result);
    }
  }
  score() {
    const used = this.M.timer - this.timeLeft, S = this.stats;
    let score = 10000 - used * 10 - S.darts * 150 - this.peakPanic * 30 - S.damage * 0.2;
    const perfect = S.darts <= 3 && S.hits >= 3; if (perfect) score += 1000;
    if (S.knockdowns === 0) score += 1500;
    score = Math.max(0, Math.round(score));
    const grade = score >= 10000 ? 'S' : score >= 8000 ? 'A' : score >= 5500 ? 'B' : 'C';
    return { win: true, score, grade, time: used, darts: S.darts, hits: S.hits, peakStars: Math.min(5, Math.floor(this.peakPanic / 20)), damage: S.damage, knockdowns: S.knockdowns, perfect, place: S.place, usedBus: S.usedBus, usedAuto: S.usedAuto, rain: this.env.rain > 0.3, night: this.env.night, swim: !!this.M.swim, tricks: S.tricks || 0, style: S.style || 0, usedPara: S.usedPara, droneSeen: S.droneSeen, cordon: !!this.M.cordon, maxAlert: S.maxAlert, thirstyCatch: S.thirstyCatch, collared: S.collared, vehicles: S.vehiclesUsed.size, trail: this.trail };
  }

  // ---------- Guidance, wheel, intro, ghost ----------
  // What the blue route points at: the current objective, else Kumar's freshest trace, else the nearest supply crate.
  navTarget() {
    const P = this.player, T = this.tiger, K = this.knownTiger;
    if (this.goalAt) return { x: this.goalAt[0], z: this.goalAt[1], label: tr('nav.goal') };
    if (this.cordon && !this.cordon.inside) return null; // no route through a police line: that part is yours
    if (K && this.time - K.t < 45) {
      if (Math.hypot(T.x - P.x, T.z - P.z) < 18 && (K.kind === 'seen' || K.kind === 'drone')) return null; // he is right there
      const lab = K.kind === 'seen' ? 'nav.seen' : K.kind === 'drone' ? (T.collared ? 'nav.collar' : 'nav.live') : K.kind === 'roar' ? 'nav.roar' : K.kind === 'tip' ? 'nav.tip' : 'nav.seen';
      return { x: K.x, z: K.z, label: tr(lab) };
    }
    let best = null, bd = 260;
    for (const c of this.kit.crates) { if (c.respawn > 0) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; best = c; } }
    return best ? { x: best.x, z: best.z, label: tr('nav.crate') } : null;
  }
  enterZoo() {
    const P = this.player, G = gatePoints();
    if (P.vehicle) { P.exit(true); setEngine(false); }
    P.x = G.in[0]; P.z = G.in[1]; P.yaw = P.moveYaw = G.yaw; P.speed = 0; P.mesh.position.set(P.x, 0, P.z);
    this.camYaw = G.yaw; this.timeLeft = Math.max(5, this.timeLeft - 15);
    this.hud.flash?.(); this.hint(tr('gate.done')); this.nav.recalc = 0;
  }
  // Mission over: cut every loop at once (chase drums, engine, rain). Only the success sting and Kumar's line remain.
  quiet() { setEngine(false); setIntensity(0); setRain(0); }
  shake(a) { this.shakeT = Math.max(this.shakeT || 0, 0.4); this.shakeAmt = a; }
  // Parkour tricks: name on screen, style points, combos within 2.5 s.
  onTrick(name) {
    const now = this.time || 0; this.combo = now - (this.lastTrickT ?? -9) < 2.5 ? (this.combo || 1) + 1 : 1; this.lastTrickT = now;
    const pts = (name.includes('CLIMB') ? 250 : name.includes('FLIP') || name.includes('SCREW') || name.includes('GAINER') ? 200 : name === 'JUMP' ? 0 : 120) * this.combo;
    this.stats.tricks = (this.stats.tricks || 0) + (name === 'JUMP' ? 0 : 1); this.stats.style = (this.stats.style || 0) + pts;
    if (name !== 'JUMP') { this.hud.trick?.(name, pts, this.combo); sfx.whoosh?.(); }
  }
  setWheel(on) { this.wheelOpen = on; this.hud.wheel?.(on); }
  // Real-time multiplier: the tool wheel slows the world (GTA-style), a full-dose dart gets a short slow-mo.
  timeScale(realDt) {
    if (this.slowT > 0) { this.slowT -= realDt; return 0.3; }
    return this.wheelOpen && !this.over ? 0.25 : 1;
  }
  breakOut() {
    this.burst = true; const T = this.tiger;
    if (this.escapeCage) { this.scene.remove(this.escapeCage); this.escapeCage = null; }
    sfx.roar(5); sfx.hit(); this.hud.flashRoar(); this.shakeT = 0.6; this.shakeAmt = 0.5;
    T.panic = 80; T.setState('flee');
    this.say('boss', `${this.officer}! Cage door open!! Avan odaraan, pidi pidi!`, true);
  }
  updateIntro() {
    if (this.M.escapeIntro) { // over the ranger's shoulder, watching the cage, then the breakout
      const P = this.player, T = this.tiger, a = this.camYaw;
      this.camera.position.set(P.x - Math.sin(a) * 4.2 + Math.cos(a) * 1.1, 2.4, P.z - Math.cos(a) * 4.2 - Math.sin(a) * 1.1);
      if (this.shakeT > 0) { this.shakeT -= 1 / 60; this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt; this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt; }
      this.camera.lookAt(T.x, 1.1, T.z); return;
    }
    const T = this.tiger, P = this.player, k = 1 - this.introT / this.introLen;
    const e = k < 0.45 ? 0 : (k - 0.45) / 0.55, s = e * e * (3 - 2 * e);
    const a = k * 1.6 + T.yaw, ox = T.x + Math.sin(a) * 11, oz = T.z + Math.cos(a) * 11; // orbit Kumar first
    const ex = P.x - Math.sin(this.camYaw) * 6.5, ez = P.z - Math.cos(this.camYaw) * 6.5; // then swoop to the chase view
    const hy = 4 + Math.sin(s * Math.PI) * 45;
    this.camera.position.set(ox + (ex - ox) * s, hy * (1 - s) + 3.3 * s, oz + (ez - oz) * s);
    const lx = T.x + (P.x + Math.sin(this.camYaw) * 4 - T.x) * s, lz = T.z + (P.z + Math.cos(this.camYaw) * 4 - T.z) * s;
    this.camera.lookAt(lx, 1.2 + 0.3 * s, lz);
  }
  // A translucent rival ranger replaying the challenger's route (decoded from the challenge link).
  setupGhost() {
    if (this.ghostRig) { this.scene.remove(this.ghostRig); this.ghostRig = null; }
    const gp = this.ghost?.path; if (!gp || gp.pts.length < 2) return;
    const rig = makeRanger();
    rig.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.38; o.material.depthWrite = false; if (o.material.color) o.material.color.lerp(new THREE.Color(0x66ccff), 0.6); } o.castShadow = false; });
    this.scene.add(rig); this.ghostRig = rig; this.ghostPos = { x: gp.pts[0][0], z: gp.pts[0][1] };
  }
  updateGhost(dt) {
    const gp = this.ghost.path, f = (this.M.timer - this.timeLeft) / gp.step, i = Math.min(gp.pts.length - 2, Math.floor(f)), k = Math.min(1, f - i);
    const a = gp.pts[i], b = gp.pts[i + 1], x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k;
    const sp = Math.hypot(x - this.ghostPos.x, z - this.ghostPos.z) / Math.max(dt, 1e-3);
    if (sp > 0.2) this.ghostRig.rotation.y = Math.atan2(x - this.ghostPos.x, z - this.ghostPos.z);
    this.ghostPos = { x, z }; this.ghostRig.position.set(x, 0, z); this.ghostRig.visible = f < gp.pts.length;
    this.ghostRig.userData.animate(dt, Math.min(9, sp), false, false);
  }

  // ---------- Camera ----------
  // First sighting: a beat of slow motion, letterbox bars, the camera swings onto him and the lens tightens.
  reveal(td) {
    if (this.M.tutorial) return;
    this.revealT = 2.2; this.slowT = Math.max(this.slowT, 1.1); sfx.roar(Math.min(60, td));
    this.hud.reveal?.(this.tigerName, Math.round(td), this.tiger.injured);
  }
  updateCamera(dt) {
    const P = this.player, v = P.vehicle;
    if (input.look) { this.camYaw += input.look; this.lookIdle = 0; } else this.lookIdle += dt;
    if (this.fpv || P.para) { // drone eye or parachute chase cam
      const f = this.fpv, x = f ? f.x : P.x, z = f ? f.z : P.z, y = f ? f.alt : P.para.alt, yaw = f ? this.camYaw : P.para.yaw;
      if (!f) this.camYaw += angDiff(this.camYaw, yaw) * Math.min(1, dt * 3);
      const back = f ? 10 : 14, up = f ? 9 : 6;
      const k = Math.min(1, dt * 6);
      this.camera.position.x += (x - Math.sin(this.camYaw) * back - this.camera.position.x) * k;
      this.camera.position.z += (z - Math.cos(this.camYaw) * back - this.camera.position.z) * k;
      this.camera.position.y += (y + up - this.camera.position.y) * k;
      this.camera.lookAt(x + Math.sin(this.camYaw) * (f ? 14 : 6), f ? 0 : y - 4, z + Math.cos(this.camYaw) * (f ? 14 : 6));
      return;
    }
    // Maps-style follow: the camera swings in behind you only while you push mostly forward, so strafing
    // and turning never drag the view around; in vehicles it follows like a driving camera.
    const followYaw = v ? (v.speed < -0.5 ? v.yaw + Math.PI : v.yaw) : (P.moveYaw ?? P.yaw);
    const steer = this.settings?.controls !== 'classic';
    const fwd = steer || (input.move.y > 0.5 && Math.abs(input.move.x) < 0.5);
    const moving = v ? Math.abs(v.speed) > 1 : P.speed > (steer ? 0.3 : 1.5) && fwd;
    if (this.introT > 0) return this.updateIntro(dt);
    if (this.lookIdle > (v ? 0.6 : 0.8) && moving) this.camYaw += angDiff(this.camYaw, followYaw) * Math.min(1, dt * (v ? 3 : steer ? 3.2 : 1.1 + Math.min(1.2, P.speed * 0.12)));
    if (this.revealT > 0) { this.revealT -= dt; const T = this.tiger; this.camYaw += angDiff(this.camYaw, Math.atan2(T.x - P.x, T.z - P.z)) * Math.min(1, dt * 5); this.lookIdle = 0; }
    // Speed feel: the lens widens and the camera pulls back as speed builds.
    const spd = v ? Math.abs(v.speed) : P.speed, fov = this.revealT > 0 ? 46 : 62 + Math.min(16, Math.max(0, spd - 6) * 0.65);
    if (Math.abs(this.camera.fov - fov) > 0.1) { this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 3); this.camera.updateProjectionMatrix(); }
    const dist = (v ? (v.kind.includes('bus') ? 18 : v.kind === 'bike' ? 7 : 10) : 6.5) + Math.min(3, spd * 0.08);
    const h = v ? (v.kind.includes('bus') ? 8 : 4.5) : 3.3;
    const tx = P.x - Math.sin(this.camYaw) * dist, tz = P.z - Math.cos(this.camYaw) * dist;
    const k = Math.min(1, dt * 8);
    this.camera.position.x += (tx - this.camera.position.x) * k;
    this.camera.position.z += (tz - this.camera.position.z) * k;
    this.camera.position.y += (h - this.camera.position.y) * k;
    if (this.shakeT > 0) { this.shakeT -= dt; this.camera.position.x += (Math.random() - 0.5) * this.shakeAmt; this.camera.position.y += (Math.random() - 0.5) * this.shakeAmt; }
    this.camera.lookAt(P.x + Math.sin(this.camYaw) * 4, v ? 1.6 : 1.5, P.z + Math.cos(this.camYaw) * 4);
  }
}

// Map a position to the nearest named place for tips and headlines.
export function placeName(x, z) {
  if (inLake(x, z, 15)) return 'Otteri Lake';
  let best = MAP.landmarks[0], bd = Infinity;
  for (const l of MAP.landmarks) { const d = Math.hypot(l.x - x, l.z - z); if (d < bd) { bd = d; best = l; } }
  if (bd > 120) {
    const r = nearestRoad(x, z); if (r.dist < 20) return r.road.name;
    if (x > MAP.zoo.x0) return 'Reserve Forest';
    return 'Vandalur scrub';
  }
  return best.name;
}

// ---------- FX pools ----------
function makePugPool(scene, n) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 40, 14, 12, 0, 0, 7); g.fill();
  for (const [x, y] of [[16, 22], [27, 14], [38, 14], [49, 22]]) { g.beginPath(); g.ellipse(x, y, 5, 7, 0, 0, 7); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  const geo = new THREE.PlaneGeometry(0.7, 0.7); geo.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), n);
  m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  m.frustumCulled = false; m.renderOrder = 2; scene.add(m);
  const list = []; let head = 0; const dummy = new THREE.Object3D(), col = new THREE.Color();
  const hide = i => { dummy.position.set(0, -100, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); };
  for (let i = 0; i < n; i++) { list.push({ x: 0, z: 0, yaw: 0, t: -999, side: 0, fixed: false }); hide(i); }
  return {
    drop(x, z, yaw, t, fixed = false) {
      const p = list[head]; const side = (head % 2 ? 1 : -1) * 0.35;
      Object.assign(p, { x: x + Math.cos(yaw) * side, z: z - Math.sin(yaw) * side, yaw, t, fixed }); head = (head + 1) % n;
    },
    clear() { list.forEach((p, i) => { p.t = -999; hide(i); }); m.instanceMatrix.needsUpdate = true; },
    update(now, life, px, pz, night) {
      list.forEach((p, i) => {
        const age = p.fixed ? 0 : now - p.t;
        if (age > life || Math.abs(p.x - px) > 120 || Math.abs(p.z - pz) > 120) { hide(i); return; }
        const k = age / life;
        dummy.position.set(p.x, 0.09, p.z); dummy.rotation.set(0, p.yaw, 0); dummy.scale.setScalar(1 - k * 0.3); dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        col.setRGB(1 - k * 0.55, 0.45 - k * 0.2, 0.05).multiplyScalar(night ? 1.6 : 1); m.setColorAt(i, col);
      });
      m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true;
    },
  };
}
function makeMarkers(scene) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 24), new THREE.MeshBasicMaterial({ color: 0x3cff6a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.visible = false; scene.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.35, depthWrite: false }));
  beam.visible = false; scene.add(beam);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 4), new THREE.MeshBasicMaterial({ color: 0xff5a1f }));
  arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
  const drone = new THREE.Group();
  drone.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.8), new THREE.MeshLambertMaterial({ color: 0x222222 })));
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.03, 10), new THREE.MeshBasicMaterial({ color: 0x99ccff, transparent: true, opacity: 0.6 })); r.position.set(x, 0.12, z); drone.add(r); }
  drone.visible = false; scene.add(drone);
  let goal = null, t = 0, droneOrigin = null;
  return {
    goal(at) { goal = at; },
    droneAt(x, z) { droneOrigin = { x, z }; },
    update(G, visible, dt = 0.016) {
      t += dt;
      ring.visible = !!goal; if (goal) { ring.position.set(goal[0], 0.12, goal[1]); ring.scale.setScalar(1 + Math.sin(t * 5) * 0.12); }
      const T = G.tiger, P = G.player;
      beam.visible = P.droneT > 0 || P.thermalT > 0 || (G.knownTiger?.kind === 'flash' && G.time - G.knownTiger.t < 0.6);
      if (beam.visible) beam.position.set(T.x, 15, T.z);
      arrow.visible = visible && T.state !== 'captured';
      if (arrow.visible) arrow.position.set(T.x, 4 + Math.sin(t * 4) * 0.3, T.z);
      drone.visible = P.droneT > 0;
      if (drone.visible && droneOrigin) { const k = 1 - P.droneT / 6; drone.position.set(droneOrigin.x + (T.x - droneOrigin.x) * Math.min(1, k * 1.5), 20 + Math.sin(t * 3), droneOrigin.z + (T.z - droneOrigin.z) * Math.min(1, k * 1.5)); drone.children.slice(1).forEach(r => r.rotation.y += 0.8); }
    },
  };
}
function makeRain(scene, n) {
  const pos = new Float32Array(n * 6), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaac4dd, transparent: true, opacity: 0.55 }));
  lines.frustumCulled = false; lines.visible = false; scene.add(lines);
  const drops = Array.from({ length: n }, () => [Math.random() * 60 - 30, Math.random() * 25, Math.random() * 60 - 30]);
  return {
    update(dt, cam, level) {
      lines.visible = level > 0; if (!lines.visible) return;
      const cnt = Math.floor(n * level);
      for (let i = 0; i < n; i++) {
        const d = drops[i]; d[1] -= dt * 28; if (d[1] < 0) { d[1] = 25; d[0] = Math.random() * 60 - 30; d[2] = Math.random() * 60 - 30; }
        const x = cam.x + d[0], z = cam.z + d[2], y = i < cnt ? d[1] : -50;
        const k = i * 6; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; pos[k + 3] = x + 0.15; pos[k + 4] = y + 1.1; pos[k + 5] = z;
      }
      g.attributes.position.needsUpdate = true;
    },
  };
}
