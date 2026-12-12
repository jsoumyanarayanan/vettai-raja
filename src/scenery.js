// Scenery that makes the place feel alive: detailed ground, grass around the ranger, a real sky, dust and fireflies.
import * as THREE from 'three';
import { MAP } from './data.js';
import { collide, inLake, onRoad } from './world.js';

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;

// Ground: world-space noise breaks the 1.5 m/px land-use map into dirt patches, grass and shade.
export function detailGround(material) {
  material.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + NOISE)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float big = vn(vWp.xz * 0.045), mid = vn(vWp.xz * 0.33), fine = vn(vWp.xz * 2.1);
          float green = clamp((diffuseColor.g - diffuseColor.r) * 7.0 + 0.45, 0.0, 1.0);
          vec3 dirt = diffuseColor.rgb * (0.8 + 0.32 * fine) * mix(vec3(1.08, 0.98, 0.86), vec3(0.9, 0.86, 0.8), mid);
          // Woodland as seen on satellite: tan laterite earth broken by dark patches under the tree crowns.
          float pch = smoothstep(0.4, 0.62, vn(vWp.xz * 0.07) * 0.65 + vn(vWp.xz * 0.29) * 0.35);
          vec3 earth = vec3(0.5, 0.4, 0.25) * (0.86 + 0.28 * fine), under = vec3(0.15, 0.21, 0.09) * (0.8 + 0.4 * mid);
          vec3 grass = mix(earth, under, pch);
          vec3 c = mix(dirt, grass, green);
          diffuseColor.rgb = c * (0.82 + 0.3 * big); }`);
  };
}

export function buildScenery(scene, quality, groundCanvas) {
  const S = MAP.half * 2, W = groundCanvas.width, px = groundCanvas.getContext('2d').getImageData(0, 0, W, W).data;
  const greenAt = (x, z) => { const i = (Math.floor((z + MAP.half) / S * W) * W + Math.floor((x + MAP.half) / S * W)) * 4; return Math.max(0, Math.min(1, (px[i + 1] - px[i]) / 40)); };

  // --- Grass tufts in a ring around the ranger, relaid as he moves (same tuft per spot every time) ---
  const blades = [];
  for (let b = 0; b < 5; b++) { const a = b * 1.26, r = 0.12, h = 0.35 + (b % 3) * 0.12, x = Math.cos(a) * r, z = Math.sin(a) * r, lx = Math.cos(a + 1.57) * 0.05, lz = Math.sin(a + 1.57) * 0.05;
    blades.push(x - lx, 0, z - lz, x + lx, 0, z + lz, x + Math.cos(a) * 0.12, h, z + Math.sin(a) * 0.12); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3)); geo.computeVertexNormals();
  const N = quality.low ? 1600 : 4200, R = quality.low ? 34 : 46, CELL = R * 2 / Math.sqrt(N);
  const gmat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const wind = { value: 0 };
  gmat.onBeforeCompile = sh => {
    sh.uniforms.uT = wind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = instanceMatrix[3].xyz; float k = position.y * position.y * 3.0;
          transformed.x += sin(uT * 1.7 + ip.x * 0.3 + ip.z * 0.2) * 0.12 * k; transformed.z += cos(uT * 1.3 + ip.z * 0.3) * 0.06 * k; }`);
  };
  const grass = new THREE.InstancedMesh(geo, gmat, N); grass.frustumCulled = false; grass.receiveShadow = true;
  scene.add(grass);
  const d = new THREE.Object3D(), col = new THREE.Color(), dry = new THREE.Color(0xb8a55e), lush = new THREE.Color(0x7d8f3c);
  let cx = 1e9, cz = 1e9;
  const relay = (x0, z0) => {
    let n = 0;
    for (let gx = x0 - R; gx < x0 + R && n < N; gx += CELL) for (let gz = z0 - R; gz < z0 + R && n < N; gz += CELL) {
      const ix = Math.round(gx / CELL), iz = Math.round(gz / CELL), h = Math.abs(Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453) % 1, h2 = Math.abs(Math.sin(ix * 39.3 + iz * 11.1) * 9631.7) % 1;
      const x = ix * CELL + (h - 0.5) * CELL, z = iz * CELL + (h2 - 0.5) * CELL;
      if (Math.abs(x) > MAP.half - 2 || Math.abs(z) > MAP.half - 2) continue;
      const gr = greenAt(x, z); if (h2 > 0.25 + gr * 0.75) continue; // sparse dry grass in town, thick in green areas
      if (onRoad(x, z) || inLake(x, z, 0.5) || collide(x, z, 0.3).hit) continue;
      const s = 0.6 + h * 0.9 + gr * 0.5;
      d.position.set(x, 0, z); d.rotation.set(0, h * 6.28, 0); d.scale.set(s, s * (0.8 + h2 * 0.6), s); d.updateMatrix(); grass.setMatrixAt(n, d.matrix);
      grass.setColorAt(n++, col.copy(dry).lerp(lush, gr * (0.6 + 0.4 * h)).multiplyScalar(0.85 + h2 * 0.3));
    }
    grass.count = n; grass.instanceMatrix.needsUpdate = true; if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
  };

  // --- Woodland ring: round dark crowns near the ranger wherever the land is forest (40-60% canopy, like the satellite view) ---
  const TR = quality.low ? 85 : 130, TC = 5.6, TN = quality.low ? 1100 : 2800;
  const crownG = new THREE.IcosahedronGeometry(1, quality.low ? 0 : 1); crownG.scale(1, 0.72, 1);
  const trunkG = new THREE.CylinderGeometry(0.14, 0.22, 1, 5); trunkG.translate(0, 0.5, 0);
  const crownM = new THREE.MeshLambertMaterial({ flatShading: true });
  crownM.onBeforeCompile = sh => { // crowns between the camera and the ranger dissolve, so the forest never blinds the view
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCw;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvCw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCw;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (distance(vCw, cameraPosition) < 9.0 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) < (9.0 - distance(vCw, cameraPosition)) / 3.0) discard;');
  };
  const crowns = new THREE.InstancedMesh(crownG, crownM, TN * 2);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x4a3626 }), TN);
  for (const m of [crowns, trunks]) { m.frustumCulled = false; m.castShadow = quality.shadows; m.receiveShadow = true; scene.add(m); }
  const leaf = [0x2f4a1c, 0x3b5a22, 0x26401a, 0x4a6a2a, 0x556b2f];
  let tx = 1e9, tz = 1e9;
  const relayTrees = (x0, z0) => {
    let n = 0, c = 0;
    for (let ix = Math.floor((x0 - TR) / TC); ix * TC < x0 + TR && n < TN; ix++) for (let iz = Math.floor((z0 - TR) / TC); iz * TC < z0 + TR && n < TN; iz++) {
      const h = Math.abs(Math.sin(ix * 91.7 + iz * 47.3) * 24634.6) % 1, h2 = Math.abs(Math.sin(ix * 13.1 + iz * 71.9) * 8314.2) % 1, h3 = Math.abs(Math.sin(ix * 5.3 + iz * 29.7) * 1931.7) % 1;
      const x = (ix + 0.15 + h * 0.7) * TC, z = (iz + 0.15 + h2 * 0.7) * TC;
      if ((x - x0) ** 2 + (z - z0) ** 2 > TR * TR || Math.abs(x) > MAP.half - 3 || Math.abs(z) > MAP.half - 3) continue;
      const gr = greenAt(x, z); if (h3 > gr * 0.8) continue;
      if (onRoad(x, z) || inLake(x, z, 2) || collide(x, z, 1.5).hit) continue;
      const s = 2.2 + h * 2.6, th = 1.6 + h2 * 2.2;
      d.position.set(x, 0, z); d.rotation.set(0, h * 6.28, 0); d.scale.set(1, th + s * 0.3, 1); d.updateMatrix(); trunks.setMatrixAt(n++, d.matrix);
      for (let k = 0; k < (h3 < 0.25 ? 2 : 1); k++) { // a second, offset clump makes bigger trees read as rounder canopies
        d.position.set(x + (k ? (h - 0.5) * s : 0), th + s * 0.55 + k * 0.4, z + (k ? (h2 - 0.5) * s : 0)); d.scale.set(s * (k ? 0.75 : 1), s * (k ? 0.7 : 0.8), s * (k ? 0.75 : 1)); d.updateMatrix();
        crowns.setMatrixAt(c, d.matrix); crowns.setColorAt(c++, col.setHex(leaf[Math.floor(h2 * leaf.length)]).multiplyScalar(0.85 + h * 0.3));
      }
    }
    trunks.count = n; crowns.count = c; trunks.instanceMatrix.needsUpdate = crowns.instanceMatrix.needsUpdate = true; if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  };

  // --- Sky dome: zenith to horizon gradient with a sun glow; the horizon matches the fog so the edge disappears ---
  const sky = new THREE.Mesh(new THREE.SphereGeometry(820, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, night: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, hor, sun, sunCol; uniform float night; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main(){ float y = max(vD.y, 0.0); vec3 c = mix(hor, top, pow(y, 0.55));
        float s = max(dot(vD, normalize(sun)), 0.0); c += sunCol * (pow(s, 600.0) * 2.0 + pow(s, 12.0) * 0.35) * (1.0 - night * 0.7);
        if (night > 0.5 && y > 0.08) { vec3 q = floor(vD * 260.0); float st = step(0.9965, h(q)); c += st * vec3(0.9) * y; }
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -1; scene.add(sky);

  // --- Dust in the sunlight by day, fireflies at night ---
  const P = quality.low ? 120 : 260, pos = new Float32Array(P * 3), seed = new Float32Array(P);
  for (let i = 0; i < P; i++) { pos[i * 3] = (Math.random() - 0.5) * 40; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 40; seed[i] = Math.random() * 6.28; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.09, transparent: true, opacity: 0.5, depthWrite: false, color: 0xfff2c8, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false; scene.add(motes);
  let mood = { night: false, rain: 0 };

  return {
    setSky(T, rain) { // T: the time-of-day entry from game.js
      const fog = new THREE.Color(T.fog).multiplyScalar(rain ? 0.6 : 1), topC = new THREE.Color(T.sky).multiplyScalar(rain ? 0.55 : 1);
      if (!T.night) topC.lerp(new THREE.Color(0x3d7fd0), 0.45 * (1 - rain));
      const u = sky.material.uniforms;
      u.top.value.copy(topC); u.hor.value.copy(fog); u.sunCol.value.set(T.sunCol).multiplyScalar(rain ? 0.2 : 1); u.night.value = T.night ? 1 : 0;
      u.sun.value.set(Math.cos(T.elev) * 60, Math.sin(T.elev) * 80 + 20, 40);
      mood = { night: T.night, rain };
      motes.material.color.set(T.night ? 0xc8ff6a : 0xfff2c8); motes.material.size = T.night ? 0.16 : 0.09; motes.visible = rain < 0.3;
    },
    update(t, cam, x, z) {
      wind.value = t;
      if (Math.hypot(x - cx, z - cz) > R * 0.3) { cx = x; cz = z; relay(x, z); }
      if (Math.hypot(x - tx, z - tz) > TR * 0.25) { tx = x; tz = z; relayTrees(x, z); } // shortcut: ring trees are scenery only (no trunk colliders, not counted as tiger cover); add colliders if players complain about walking through trunks
      sky.position.copy(cam.position);
      const a = pg.attributes.position.array;
      for (let i = 0; i < P; i++) { // drift, and wrap around the camera
        a[i * 3] += Math.sin(t * 0.3 + seed[i]) * 0.01; a[i * 3 + 1] += Math.sin(t * 0.7 + seed[i] * 2) * 0.004;
        for (const [k, c] of [[0, cam.position.x], [2, cam.position.z]]) { const dd = a[i * 3 + k] - c; if (dd > 20) a[i * 3 + k] -= 40; else if (dd < -20) a[i * 3 + k] += 40; }
      }
      pg.attributes.position.needsUpdate = true;
      motes.material.opacity = mood.night ? 0.45 + 0.4 * Math.sin(t * 3) : 0.45;
    },
  };
}
