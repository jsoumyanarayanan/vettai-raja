// "Search week" atmosphere, drawn from the verified scene around Vandalur in early Dec 2026,
// kept fictional: thermal drones, field teams, camera traps, bait cages, a closed zoo, TV vans,
// police barricades on forest-edge roads, a KCBT diversion and public safety boards.
import * as THREE from 'three';
import { MAP } from './data.js';
import { makePerson, makeVehicle, makeLabelSprite, mat, bake } from './models.js';

// Static props become one vertex-coloured mesh each (keeps phones under ~120 draw calls).
function baked(group) { group.updateMatrixWorld(true); const m = bake(group); m.position.copy(group.position); m.rotation.copy(group.rotation); m.castShadow = false; return m; }
import { addCollider } from './world.js';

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
  const Z = MAP.zoo;
  // Zoo closed: banner across the gate and a barricade line.
  const closed = board([['உயிரியல் பூங்கா மூடப்பட்டுள்ளது', 30], ['ZOO CLOSED TO VISITORS', 40], ['until further notice', 26]], '#7a1010', '#fff', 8, 3);
  closed.position.set(Z.x0 - 6, 0, 0); closed.rotation.y = -Math.PI / 2; scene.add(closed);
  { const bar = new THREE.Group(); for (let i = -3; i <= 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 2.2), mat(i % 2 ? 0xffffff : 0xd62828)); b.position.set(Z.x0 - 3, 0.5, i * 2.4); bar.add(b); } scene.add(baked(bar)); }
  addCollider({ type: 'box', x0: Z.x0 - 3.3, x1: Z.x0 - 2.7, z0: -8.6, z1: 8.6 });
  // Vet unit and TV vans parked across GST from the gate.
  const vet = makeVehicle('car', 0xffffff); vet.position.set(Z.x0 - 14, 0, -26); vet.rotation.y = 0; scene.add(baked(vet));
  const vl = makeLabelSprite('🩺 VET UNIT · FOREST DEPT', '#fff', 'rgba(20,110,60,0.92)', 0.5); vl.position.set(Z.x0 - 14, 3.2, -26); scene.add(vl);
  [['PULI TV LIVE', 0xd92b2b, [-30, 52]], ['CHENNAI 24x7', 0x2b5fd9, [-34, 66]]].forEach(([name, col, [x, z]]) => {
    const v = makeVehicle('car', 0xf2f2f2); v.position.set(x, 0, z); v.rotation.y = Math.PI / 2; scene.add(baked(v));
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.1, 0.3, 10), mat(0xdddddd)); dish.position.set(x, 2.2, z); dish.rotation.z = 0.6; scene.add(dish);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), mat(0x999999)); mast.position.set(x - 1, 3.4, z); scene.add(mast);
    const l = makeLabelSprite('📡 ' + name, '#fff', `#${col.toString(16).padStart(6, '0')}`, 0.45); l.position.set(x, 3.6, z); scene.add(l);
  });
  // Public safety boards (generic, real advice) at the junction, KCBT and the Kelambakkam Road.
  const safety = [['வனவிலங்கு எச்சரிக்கை', 34], ['Wild animal alert: keep away from bushes', 26], ['Do not chase or photograph · Call 112', 26]];
  for (const [x, z, yaw] of [[34, -360, Math.PI], [-60, 300, 0], [320, -448, Math.PI]]) { const b = board(safety, '#8a5a00', '#fff', 8, 3); b.position.set(x, 0, z); b.rotation.y = yaw; scene.add(b); }
  // KCBT diversion.
  const div = board([['⟲ TRAFFIC DIVERTED', 40], ['போக்குவரத்து மாற்றம்', 30], ['KCBT via service road', 26]], '#f2c200', '#111', 7, 3);
  div.position.set(8, 0, 320); div.rotation.y = Math.PI / 2; scene.add(div);
  // Police barricades on forest-edge roads (Kelambakkam Rd and Urapakkam Rd), with officers.
  for (const [x, z, yaw] of [[260, -432, 0.1], [520, -428, 0], [170, 540, 0.9]]) {
    const g = new THREE.Group();
    for (let i = -2; i <= 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2, 1.1, 0.35), mat(0xf2f2f2)); b.position.set(i * 2.6, 0.55, 0); g.add(b); const s = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.2, 0.37), mat(0xd62828)); s.position.set(i * 2.6, 0.8, 0); g.add(s); }
    for (const ox of [-7, 7]) { const p = makePerson('police', Math.random()); p.position.set(ox, 0, 1.2); g.add(p); }
    g.position.set(x, 0, z); g.rotation.y = yaw; g.position.z += 7; scene.add(baked(g));
  }
  // Field teams along the forest edge: three rangers each, torches on at night.
  const edge = [[Z.x0 + 30, Z.z0 + 20], [Z.x1 - 40, Z.z0 + 30], [Z.x1 - 30, 60], [Z.x1 - 60, Z.z1 - 30], [Z.x0 + 180, Z.z1 - 25], [Z.x0 + 260, -40]];
  for (const [x, z] of edge) {
    const team = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const r = makePerson('ranger', 0.2 + i * 0.3); r.position.set(i * 1.6 - 1.6, 0, (i % 2) * 1.2); r.rotation.y = Math.random() * 6.28; team.add(baked(r));
      const torch = new THREE.SpotLight(0xfff2c0, 0, 30, 0.35, 0.6, 1.4); torch.position.set(i * 1.6 - 1.6, 1.5, (i % 2) * 1.2);
      torch.target.position.set(i * 1.6 - 1.6 + Math.sin(i) * 10, 0, 10); team.add(torch, torch.target); A.torches.push(torch);
    }
    if (quality.low) A.torches.splice(-2); // shortcut: phones get one torch per team, upgrade if GPUs allow
    team.position.set(x, 0, z); scene.add(team); A.teams.push(team);
  }
  // Camera traps strapped to trees along trails (blinking red LED).
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xff2020 });
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, x = (Z.x0 + Z.x1) / 2 + Math.cos(a) * 230 * (0.8 + (i % 3) * 0.12), z = (Z.z0 + Z.z1) / 2 + Math.sin(a) * 280 * (0.8 + (i % 2) * 0.15);
    const g = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.4, 6), mat(0x5b4630)); post.position.y = 1.2; g.add(post);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.2), mat(0x3d4a2a)); cam.position.set(0, 1.1, 0.24); g.add(cam);
    g.position.set(x, 0, z); g.rotation.y = a + Math.PI; const body = baked(g); scene.add(body);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), ledMat); led.position.set(0, 1.2, 0.35); body.add(led); A.leds.push(led);
  }
  // Baited cages at the forest edge (scenery).
  for (const [x, z] of [[Z.x1 - 20, -200], [Z.x0 + 120, Z.z1 + 20], [Z.x1 + 15, 150]]) {
    const g = new THREE.Group(), bar = mat(0x2d2d2d);
    for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), bar); b.position.set(i * 0.45, 1.1, s * 1.2); g.add(b); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.5), bar); top.position.y = 2.2; g.add(top);
    const meat = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), mat(0xa03030)); meat.position.y = 0.3; g.add(meat);
    g.position.set(x, 0, z); scene.add(baked(g));
    const l = makeLabelSprite('Bait cage · do not approach', '#fff', 'rgba(60,60,60,0.85)', 0.35); l.position.set(x, 3, z); scene.add(l);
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
    A.drones.push({ g, cx: (Z.x0 + Z.x1) / 2 + (i - 1.5) * 120, cz: (Z.z0 + Z.z1) / 2 + (i % 2 ? 90 : -90), r: 80 + i * 25, h: 28 + i * 6, sp: 0.12 + i * 0.03, lights: [red, grn] });
  }
  return {
    update(t, env) {
      for (const d of A.drones) {
        const a = t * d.sp + d.r; d.g.position.set(d.cx + Math.cos(a) * d.r, d.h + Math.sin(t * 0.7 + d.r) * 1.5, d.cz + Math.sin(a) * d.r);
        d.g.rotation.y = -a; d.g.children.forEach((c, i) => { if (i > 0 && i < 5) c.rotation.y += 0.9; });
        const on = Math.sin(t * 6 + d.r) > 0.6; d.lights[0].visible = on; d.lights[1].visible = !on;
      }
      const blink = Math.sin(t * 3) > 0.85; for (const l of A.leds) l.visible = blink;
      for (const tl of A.torches) tl.intensity = env.night ? 25 : env.tod === 'dusk' ? 6 : 0;
      for (const team of A.teams) team.children.forEach((c, i) => { if (c.isGroup) c.rotation.y += Math.sin(t * 0.3 + i) * 0.003; });
    },
  };
}
