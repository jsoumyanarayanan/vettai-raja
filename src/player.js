// Officer Vetri: on-foot controller, kit, and entering/leaving vehicles.
import { makePerson, animatePerson } from './models.js';
import { collide, inLake } from './world.js';
import { MAP } from './data.js';
import { clamp, angDiff } from './util.js';

const tmp = { x: 0, z: 0, hit: false };
const NOISE = { auto: 25, bike: 30, jeep: 35, car: 28, bus: 45, bigbus: 45 };

export class Player {
  constructor(scene, x, z) {
    this.mesh = makePerson('ranger', 0.3); scene.add(this.mesh);
    this.x = x; this.z = z; this.yaw = Math.PI / 2; this.speed = 0; this.t = 0;
    this.stamina = 100; this.hp = 100; this.knockT = 0; this.vehicle = null;
    this.mag = 6; this.reserve = 12; this.reloadT = 0; this.nets = 2; this.baits = 3;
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
    if (this.vehicle) {
      const v = this.vehicle; this.x = v.x; this.z = v.z; this.yaw = v.yaw; this.mesh.visible = false; return;
    }
    this.mesh.visible = true;
    if (this.knockT > 0) {
      this.knockT -= dt; this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.y = 0.3; this.speed = 0;
      if (this.knockT <= 0) { this.mesh.rotation.x = 0; this.mesh.position.y = 0; }
      return;
    }
    const inp = G.input, mv = inp.move;
    const mag = Math.min(1, Math.hypot(mv.x, mv.y));
    let target = 0;
    if (mag > 0.1) {
      const sprint = inp.sprint && this.stamina > 2;
      target = sprint ? 7 : mag > 0.6 ? 4.5 : 2;
      this.stamina = clamp(this.stamina + (sprint ? -20 : target > 3 ? 5 : 15) * dt, 0, 100);
      // Camera-relative movement.
      const camYaw = G.camYaw;
      const want = camYaw + Math.atan2(-mv.x, mv.y); // camYaw = camera forward heading
      if (this.aimT <= 0) this.yaw += clamp(angDiff(this.yaw, want), -10 * dt, 10 * dt);
      this.moveYaw = want;
    } else this.stamina = clamp(this.stamina + 15 * dt, 0, 100);
    if (this.aimT > 0) this.yaw += angDiff(this.yaw, this.aimYaw) * Math.min(1, dt * 18);
    this.speed += clamp(target - this.speed, -25 * dt, 18 * dt);
    if (this.speed > 0.05) {
      const my = mag > 0.1 ? this.moveYaw : this.yaw;
      const nx = this.x + Math.sin(my) * this.speed * dt, nz = this.z + Math.cos(my) * this.speed * dt;
      const c = collide(nx, nz, 0.45, tmp);
      if (!inLake(c.x, c.z, -1)) { this.x = c.x; this.z = c.z; }
      else G.hint('Otteri-la neenthamudiyaadhu! Bait use pannu.');
    }
    this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.yaw;
    animatePerson(this.mesh, this.t, this.speed, this.aimT > 0);
  }
  enter(v, scene) {
    this.vehicle = v; v.ai = 'player'; v.lane = null; this.mesh.visible = false; void scene;
  }
  exit() {
    const v = this.vehicle; if (!v) return;
    v.ai = 'parked'; this.vehicle = null;
    // Step out on the left side, clear of the body.
    for (const side of [-1, 1]) {
      const a = v.yaw + side * Math.PI / 2, d = v.r + 1.2 + (v.kind.includes('bus') ? 0.8 : 0);
      const x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d;
      if (!collide(x, z, 0.45, tmp).hit && !inLake(x, z, 1) && Math.abs(x) < MAP.half - 3) { this.x = x; this.z = z; break; }
    }
    this.speed = 0;
  }
}
