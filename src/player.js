// Officer Vetri: on-foot controller, kit, and entering/leaving vehicles.
import { makeRanger } from './ranger.js';
import { collide, inLake } from './world.js';
import { MAP } from './data.js';
import { clamp, angDiff } from './util.js';

const tmp = { x: 0, z: 0, hit: false };
const NOISE = { auto: 25, bike: 30, jeep: 35, car: 28, bus: 45, bigbus: 45 };

export class Player {
  constructor(scene, x, z) {
    this.mesh = makeRanger(); scene.add(this.mesh);
    this.x = x; this.z = z; this.yaw = Math.PI / 2; this.speed = 0; this.t = 0;
    this.stamina = 100; this.hp = 100; this.knockT = 0; this.vehicle = null;
    this.mag = 6; this.reserve = 30; this.reloadT = 0; this.nets = 4; this.baits = 6; this.kit = {}; this.thermalT = 0;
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
    if (this.para) { this.mesh.userData.animate(dt, 0, false, false); return; } // the game steers the glide
    if (this.knockT > 0) {
      this.knockT -= dt; this.speed = 0;
      this.mesh.position.set(this.x, 0, this.z); this.mesh.userData.animate(dt, 0, false, this.knockT > 0);
      return;
    }
    const inp = G.input, mv = inp.move;
    const mag = Math.min(1, Math.hypot(mv.x, mv.y));
    let target = 0;
    if (mag > 0.1) {
      const sprint = inp.sprint; // Vetri never runs out of energy
      // Momentum: start at a walk, build to a run, and only reach a full sprint after a couple of seconds.
      this.runT = (this.runT || 0) + dt;
      const ramp = Math.min(1, this.runT / 2.2), e = ramp * ramp * (3 - 2 * ramp);
      const sprintRamp = Math.min(1, Math.max(0, (this.runT - 1.5) / 2));
      target = this.sneak ? 1.7 * mag : mag > 0.6 ? 1.8 + e * 3.7 + (sprint ? sprintRamp * 3.5 : 0) : 1.8 * Math.max(0.5, mag / 0.6);
      // Camera-relative movement with a latched frame: while the stick is held, directions are measured
      // from where the camera pointed when you started pushing (plus any deliberate look), so the camera
      // easing behind Vetri can never feed back into the stick and spin him in circles.
      let want;
      const sa = Math.atan2(-mv.x, mv.y); // stick angle: 0 = up, -pi/2 = right
      if (G.settings?.controls !== 'classic') {
        // Point-and-settle: a push means "go that way on screen as it looks right now". The screen frame is
        // captured when you start pushing or swing the stick to a clearly new direction (>60 deg); holding or
        // wobbling the stick never re-captures it, so he turns once, runs straight, and the camera settles
        // in behind him. Then "up" is straight ahead again.
        // A swing to a new direction is taken once the thumb has settled (~80 ms), never mid-slide,
        // so sliding from right back to up means "straight ahead now", not a half-way angle.
        // Slide speed from a smoothed thumb angle, so touch jitter never reads as a slide.
        const prevF = this.saF ?? sa; this.saF = prevF + angDiff(prevF, sa) * Math.min(1, dt * 16);
        const spin = Math.abs(angDiff(prevF, this.saF)) / Math.max(dt, 1e-3);
        if (this.refYaw === undefined) { this.refYaw = G.camYaw; this.stickA = sa; this.settleT = 0; }
        const swung = Math.abs(angDiff(this.stickA, sa)) > 1.05;
        if (swung) { this.settleT = spin < 1.8 ? this.settleT + dt : 0; if (this.settleT >= 0.08) { this.refYaw = G.camYaw; this.stickA = sa; this.settleT = 0; } }
        this.refYaw += inp.look || 0;
        const hold = this.lastWant !== undefined && (spin > 1.8 || Math.abs(angDiff(this.stickA, sa)) > 1.05); // thumb mid-slide: keep the current line
        want = hold ? this.lastWant : this.refYaw + sa;
        this.lastWant = want;
      } else {
        if (this.refYaw === undefined) this.refYaw = G.camYaw;
        this.refYaw += inp.look || 0;
        want = this.refYaw + Math.atan2(-mv.x, mv.y);
      }
      // Maps-style guidance: if you are roughly heading along the blue route, the route gently bends you round corners.
      const rd = G.nav?.ahead(this.x, this.z);
      if (rd !== null && rd !== undefined && G.settings?.assist !== false) { const off = angDiff(want, rd); if (Math.abs(off) < 0.55) want += off * 0.6; }
      if (this.moveYaw === undefined) this.moveYaw = this.speed > 0.5 ? this.yaw : want;
      if (Math.abs(angDiff(this.moveYaw, want)) > 2.2) this.runT *= 0.4; // a hard reversal costs momentum
      // Smooth heading: turn rate falls as speed rises (tight when walking, car-like arcs at a sprint).
      const rate = this.sneak ? 7 : 9 - Math.min(5, this.speed * 0.55);
      const d = angDiff(this.moveYaw, want);
      this.moveYaw += clamp(d * Math.min(1, dt * 10), -rate * dt, rate * dt);
      if (this.aimT <= 0) this.yaw = this.moveYaw;
    } else { this.refYaw = undefined; this.saF = undefined; this.lastWant = undefined; if (this.speed < 0.3) this.moveYaw = undefined; }
    if (this.aimT > 0) this.yaw += angDiff(this.yaw, this.aimYaw) * Math.min(1, dt * 18);
    if (mag <= 0.1 || this.knockT > 0) this.runT = 0;
    this.speed += clamp(target - this.speed, -12 * dt, 3.2 * dt); // gradual acceleration, quicker braking
    if (this.speed > 0.05) {
      const my = this.moveYaw ?? this.yaw;
      const nx = this.x + Math.sin(my) * this.speed * dt, nz = this.z + Math.cos(my) * this.speed * dt;
      const c = collide(nx, nz, 0.45, tmp);
      if (!inLake(c.x, c.z, -1)) { this.x = c.x; this.z = c.z; }
      else G.hint('Otteri-la neenthamudiyaadhu! Bait use pannu.');
    }
    this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.yaw;
    this.mesh.userData.animate(dt, this.speed, this.aimT > 0, false, this.sneak);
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
