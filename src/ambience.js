// "Search week" atmosphere, drawn from the verified scene around Vandalur in early Dec 2026,
// kept fictional: thermal drones, field teams, camera traps, bait cages, a closed zoo, TV vans,
// police barricades on forest-edge roads, a KCBT diversion and public safety boards.
import * as THREE from 'three';
import { MAP } from './data.js';
import { makePerson, makeVehicle, makeLabelSprite, mat, bake, makeElephant, makeGoat, makeDog } from './models.js';

// Static props become one vertex-coloured mesh each (keeps phones under ~120 draw calls).
function baked(group) { group.updateMatrixWorld(true); const m = bake(group); m.position.copy(group.position); m.rotation.copy(group.rotation); m.castShadow = false; return m; }
import { addCollider, inZoo, inLake, collide } from './world.js';

function board(lines, bg = '#0f3d22', fg = '#fff', w = 7, h = 3.2) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 290; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 640, 290); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, 620, 270);
  g.fillStyle = fg; g.textAlign = 'center';
  lines.forEach(([txt, size], i, a) => { g.font = `bold ${size}px "Noto Sans Tamil", system-ui, sans-serif`; g.fillText(txt, 320, 290 / (a.length + 1) * (i + 1) + size / 3); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group();
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide })); p.position.y = h / 2 + 1.6; grp.add(p);
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, h + 1.6, 0.15), mat(0x777777)); post.position.set(s * (w / 2 - 0.3), (h + 1.6) / 2, -0.02); grp.add(post); }
  return grp;
}

export function buildAmbience(scene, quality) {
  const A = { drones: [], leds: [], torches: [], teams: [] };
  const Z = MAP.zoo, L = id => MAP.landmarks.find(l => l.id === id);
  const gate = L('gate'), zc = [(Z.x0 + Z.x1) / 2, (Z.z0 + Z.z1) / 2];
  const out = Math.atan2(gate.x - zc[0], gate.z - zc[1]);           // direction from the zoo out through the gate
  const G = (along, side) => [gate.x + Math.sin(out) * along + Math.cos(out) * side, gate.z + Math.cos(out) * along - Math.sin(out) * side];
  // Points on the zoo boundary pulled inward (for teams, cages and traps), spread around the perimeter.
  const ring = MAP.zooPoly || [[Z.x0, Z.z0], [Z.x1, Z.z0], [Z.x1, Z.z1], [Z.x0, Z.z1]];
  const inward = (k, d) => { const p = ring[Math.floor(k * (ring.length - 1))], a = Math.atan2(zc[0] - p[0], zc[1] - p[1]); return [p[0] + Math.sin(a) * d, p[1] + Math.cos(a) * d]; };
  const free = ([x, z]) => !inLake(x, z, 3) && !collide(x, z, 2).hit;
  // Zoo closed: banner across the gate and a barricade line.
  const closed = board([['உயிரியல் பூங்கா மூடப்பட்டுள்ளது', 30], ['ZOO CLOSED TO VISITORS', 40], ['until further notice', 26]], '#7a1010', '#fff', 8, 3);
  { const [x, z] = G(6, -9); closed.position.set(x, 0, z); closed.rotation.y = out; scene.add(closed); }
  // Barricade line with a staffed ranger lane in the middle (officials only: that's you).
  { const bar = new THREE.Group(); for (const i of [-4, -3, -2, 2, 3, 4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 0.4), mat(i % 2 ? 0xffffff : 0xd62828)); b.position.set(i * 2.4, 0.5, 0); bar.add(b); }
    const [x, z] = G(3, 0); bar.position.set(x, 0, z); bar.rotation.y = out; scene.add(baked(bar));
    for (const i of [-4, -3, -2, 2, 3, 4]) { const [px, pz] = G(3, i * 2.4); addCollider({ type: 'circle', x: px, z: pz, r: 1.1 }); } }
  // Vet unit and TV vans parked across GST from the gate.
  { const [x, z] = G(-14, -24); const vet = makeVehicle('car', 0xffffff); vet.position.set(x, 0, z); vet.rotation.y = out; scene.add(baked(vet));
    const vl = makeLabelSprite('🩺 VET UNIT · FOREST DEPT', '#fff', 'rgba(20,110,60,0.92)', 0.5); vl.position.set(x, 3.2, z); scene.add(vl); }
  [['PULI TV LIVE', 0xd92b2b, G(40, 30)], ['CHENNAI 24x7', 0x2b5fd9, G(44, 44)]].forEach(([name, col, [x, z]]) => {
    const v = makeVehicle('car', 0xf2f2f2); v.position.set(x, 0, z); v.rotation.y = Math.PI / 2; scene.add(baked(v));
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.1, 0.3, 10), mat(0xdddddd)); dish.position.set(x, 2.2, z); dish.rotation.z = 0.6; scene.add(dish);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), mat(0x999999)); mast.position.set(x - 1, 3.4, z); scene.add(mast);
    const l = makeLabelSprite('📡 ' + name, '#fff', `#${col.toString(16).padStart(6, '0')}`, 0.45); l.position.set(x, 3.6, z); scene.add(l);
  });
  // Public safety boards (generic, real advice) at the junction, KCBT and the Kelambakkam Road.
  const safety = [['வனவிலங்கு எச்சரிக்கை', 34], ['Wild animal alert: keep away from bushes', 26], ['Do not chase or photograph · Call 112', 26]];
  for (const id of ['junction', 'kcbt', 'station']) { const l = L(id); const b = board(safety, '#8a5a00', '#fff', 8, 3); b.position.set(l.x + 14, 0, l.z + 10); b.rotation.y = Math.PI / 4; scene.add(b); }
  // KCBT diversion.
  const div = board([['⟲ TRAFFIC DIVERTED', 40], ['போக்குவரத்து மாற்றம்', 30], ['KCBT via service road', 26]], '#f2c200', '#111', 7, 3);
  { const k = L('kcbt'); div.position.set(k.x + 40, 0, k.z - 70); div.rotation.y = Math.PI / 2; scene.add(div); }
  // Police barricades on forest-edge roads (Kelambakkam Rd and Urapakkam Rd), with officers.
  // Barricades where real arterial roads pass close to the zoo/forest edge.
  const edgeRoads = [];
  for (const r of MAP.roads) if (r.kind !== 'local' && r.kind !== 'path') for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (!inZoo(mx, mz) && ring.some(p => Math.hypot(p[0] - mx, p[1] - mz) < 90) && !edgeRoads.some(e => Math.hypot(e[0] - mx, e[1] - mz) < 250)) edgeRoads.push([mx, mz, Math.atan2(bx - ax, bz - az) + Math.PI / 2]);
  }
  for (const [x, z, yaw] of edgeRoads.slice(0, 3)) {
    const g = new THREE.Group();
    for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2, 1.1, 0.35), mat(0xf2f2f2)); b.position.set(i * 2.6, 0.55, 0); g.add(b); const s = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.2, 0.37), mat(0xd62828)); s.position.set(i * 2.6, 0.8, 0); g.add(s); }
    for (const ox of [-7, 7]) { const p = makePerson('police', Math.random()); p.position.set(ox, 0, 1.2); g.add(p); }
    g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(baked(g));
  }
  // Field teams along the forest edge: three rangers each, torches on at night.
  const edge = [0.05, 0.22, 0.38, 0.55, 0.72, 0.88].map(k => inward(k, 45)).filter(free);
  for (const [x, z] of edge) {
    const team = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const r = makePerson('ranger', 0.2 + i * 0.3); r.position.set(i * 1.6 - 1.6, 0, (i % 2) * 1.2); r.rotation.y = Math.random() * 6.28; team.add(baked(r));
      const torch = new THREE.SpotLight(0xfff2c0, 0, 30, 0.35, 0.6, 1.4); torch.position.set(i * 1.6 - 1.6, 1.5, (i % 2) * 1.2);
      torch.target.position.set(i * 1.6 - 1.6 + Math.sin(i) * 10, 0, 10); team.add(torch, torch.target); A.torches.push(torch);
    }
    if (quality.low) A.torches.splice(-2); // shortcut: phones get one torch per team, upgrade if GPUs allow
    team.position.set(x, 0, z); scene.add(team); A.teams.push(team);
    if (A.teams.length === 1) { const l = makeLabelSprite('🐾 NILGIRIS CAPTURE TEAM', '#fff', 'rgba(47,93,42,0.92)', 0.5); l.position.set(x, 3.4, z); scene.add(l); }
    if (A.teams.length === 3) { const l = makeLabelSprite('🛩️ UNIVERSITY DRONE TEAM', '#fff', 'rgba(40,70,140,0.92)', 0.45); l.position.set(x, 3.4, z); scene.add(l); }
  }
  // Camera traps strapped to trees along trails (blinking red LED).
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2020 });
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, [x, z] = inward(i / 26, 70 + (i % 3) * 25);
    if (!free([x, z])) continue;
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.4, 6), mat(0x5b4630)); post.position.y = 1.2; g.add(post);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.2), mat(0x3d4a2a)); cam.position.set(0, 1.1, 0.24); g.add(cam);
    g.position.set(x, 0, z); g.rotation.y = a + Math.PI; const body = baked(g); scene.add(body);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), ledMat); led.position.set(0, 1.2, 0.35); body.add(led); A.leds.push(led);
  }
  // Baited cages at the forest edge (scenery).
  for (const [x, z] of [0.15, 0.48, 0.8].map(k => inward(k, 30)).filter(free)) {
    const g = new THREE.Group(), bar = mat(0x2d2d2d);
    for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), bar); b.position.set(i * 0.45, 1.1, s * 1.2); g.add(b); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.5), bar); top.position.y = 2.2; g.add(top);
    const goat = makeGoat(); goat.rotation.y = Math.random() * 6; g.add(goat); // live-goat bait, as reported
    g.position.set(x, 0, z); scene.add(baked(g));
    const l = makeLabelSprite('Trap cage · empty for days', '#fff', 'rgba(60,60,60,0.85)', 0.35); l.position.set(x, 3, z); scene.add(l);
  }
  // Capture experts: kumki elephants with mahouts, five vet darting units, sniffer-dog units, CRPF posts.
  for (const k of [0.3, 0.62]) {
    const [x, z] = inward(k, 60); if (!free([x, z])) continue;
    const e = makeElephant(); e.position.set(x, 0, z); e.rotation.y = Math.random() * 6.28; scene.add(baked(e));
    const l = makeLabelSprite('🐘 KUMKI ELEPHANT TEAM', '#fff', 'rgba(110,80,40,0.92)', 0.5); l.position.set(x, 5.2, z); scene.add(l);
    addCollider({ type: 'circle', x, z, r: 2.2 });
  }
  for (let i = 0; i < 5; i++) {
    const [x, z] = inward(0.08 + i * 0.19, -40); if (!free([x, z])) continue;
    const v = makeVehicle('car', 0xffffff); v.position.set(x, 0, z); v.rotation.y = Math.random() * 6.28; scene.add(baked(v));
    const l = makeLabelSprite(`🩺 VET DARTING UNIT ${i + 1}`, '#fff', 'rgba(20,110,60,0.92)', 0.42); l.position.set(x, 3, z); scene.add(l);
    addCollider({ type: 'circle', x, z, r: 2 });
  }
  for (const k of [0.18, 0.5, 0.85]) {
    const [x, z] = inward(k, -25); if (!free([x, z])) continue;
    const grp = new THREE.Group(); const h = makePerson('police', 0.4); grp.add(h); const d = makeDog(); d.position.set(0.9, 0, 0.4); grp.add(d);
    grp.position.set(x, 0, z); grp.rotation.y = Math.random() * 6.28; scene.add(baked(grp));
  }
  for (const k of [0.12, 0.42, 0.7, 0.95]) {
    const [x, z] = inward(k, -55); if (!free([x, z])) continue;
    const grp = new THREE.Group();
    for (let i = 0; i < 3; i++) { const c = makePerson('crpf', 0.3 + i * 0.2); c.position.set(i * 1.4 - 1.4, 0, 0); c.rotation.y = (i - 1) * 0.6; grp.add(c); }
    for (let i = -1; i <= 1; i++) { const sb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 0.6), mat(0x9a8a62)); sb.position.set(i * 1.25, 0.3, 1.2); grp.add(sb); } // sandbag line
    grp.position.set(x, 0, z); grp.rotation.y = Math.atan2(zc[0] - x, zc[1] - z); scene.add(baked(grp));
    const l = makeLabelSprite('CRPF', '#fff', 'rgba(60,70,30,0.92)', 0.45); l.position.set(x, 2.8, z); scene.add(l);
  }
  // Armed police patrol jeep shuttling along the forest-edge road.
  const patrolRoad = edgeRoads.length ? MAP.roads.find(r => r.kind !== 'local' && r.kind !== 'path' && r.pts.some(p => Math.hypot(p[0] - edgeRoads[0][0], p[1] - edgeRoads[0][1]) < 200)) : null;
  if (patrolRoad) {
    const jeep = baked(makeVehicle('jeep')); scene.add(jeep);
    const tag = makeLabelSprite('🚓 POLICE PATROL', '#fff', 'rgba(30,60,160,0.9)', 0.4); jeep.add(tag); tag.position.y = 3.2;
    const P = patrolRoad.pts, cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    A.patrol = { jeep, P, cum, len: cum.at(-1), s: 0, dir: 1 };
  }

  // Thermal drones circling over the scrub.
  const dGeo = new THREE.BoxGeometry(0.9, 0.22, 0.9), rGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.03, 10);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(dGeo, mat(0x222222)));
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) { const r = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color: 0xaaccff, transparent: true, opacity: 0.5 })); r.position.set(x, 0.14, z); g.add(r); }
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2020 })); red.position.set(-0.5, -0.1, 0); g.add(red);
    const grn = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), new THREE.MeshBasicMaterial({ color: 0x20ff40 })); grn.position.set(0.5, -0.1, 0); g.add(grn);
    scene.add(g);
    const [cx, cz] = inward(0.1 + i * 0.22, 220);
    A.drones.push({ g, cx, cz, r: 80 + i * 25, h: 28 + i * 6, sp: 0.12 + i * 0.03, lights: [red, grn] });
  }
  return {
    update(t, env) {
      for (const d of A.drones) {
        const a = t * d.sp + d.r; d.g.position.set(d.cx + Math.cos(a) * d.r, d.h + Math.sin(t * 0.7 + d.r) * 1.5, d.cz + Math.sin(a) * d.r);
        d.g.rotation.y = -a; d.g.children.forEach((c, i) => { if (i > 0 && i < 5) c.rotation.y += 0.9; });
        const on = Math.sin(t * 6 + d.r) > 0.6; d.lights[0].visible = on; d.lights[1].visible = !on;
      }
      const blink = Math.sin(t * 3) > 0.85; for (const l of A.leds) l.visible = blink;
      if (A.patrol) { // shuttle back and forth at ~30 km/h
        const p = A.patrol; p.s += p.dir * 0.14; if (p.s > p.len || p.s < 0) { p.dir *= -1; p.s = Math.max(0, Math.min(p.len, p.s)); }
        let i = 1; while (i < p.cum.length - 1 && p.cum[i] < p.s) i++;
        const [ax, az] = p.P[i - 1], [bx, bz] = p.P[i], k = (p.s - p.cum[i - 1]) / ((p.cum[i] - p.cum[i - 1]) || 1);
        p.jeep.position.set(ax + (bx - ax) * k, 0, az + (bz - az) * k); p.jeep.rotation.y = Math.atan2(bx - ax, bz - az) + (p.dir < 0 ? Math.PI : 0);
      }
      for (const tl of A.torches) tl.intensity = env.night ? 25 : env.tod === 'dusk' ? 6 : 0;
      for (const team of A.teams) team.children.forEach((c, i) => { if (c.isGroup) c.rotation.y += Math.sin(t * 0.3 + i) * 0.003; });
    },
  };
}
