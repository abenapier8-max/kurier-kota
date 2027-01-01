// Kenderaan: motosikal, van, trak — fizik + model
import * as THREE from '../vendor/three.module.js';

export const VEH = {
  bike: {
    name: 'Motosikal Kurier', maxSpeed: 31, accel: 7.5, brake: 14, wheelbase: 1.42,
    maxSteer: 0.42, width: 0.62, length: 2.05, reverse: 0.32, fuelUse: 0.0018,
    mass: 180, camH: 1.55, color: 0xe8e8e8,
  },
  van: {
    name: 'Van Kurier', maxSpeed: 25, accel: 4.6, brake: 9, wheelbase: 3.1,
    maxSteer: 0.34, width: 1.95, length: 5.1, reverse: 0.28, fuelUse: 0.0026,
    mass: 2600, camH: 2.35, color: 0xf0f0f0,
  },
  truck: {
    name: 'Lori Kurier', maxSpeed: 19, accel: 3.2, brake: 6.5, wheelbase: 4.4,
    maxSteer: 0.3, width: 2.4, length: 7.6, reverse: 0.24, fuelUse: 0.0055,
    mass: 8500, camH: 3.0, color: 0xdcdcdc,
  },
};

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function makeBikeModel(spec) {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.45, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.25, metalness: 0.9 });
  const green = new THREE.MeshStandardMaterial({ color: 0x1f9d55, roughness: 0.5 });

  // frame / body
  g.add(box(0.34, 0.42, 1.1, body, 0, 0.72, 0));
  // seat
  g.add(box(0.3, 0.14, 0.62, dark, 0, 1.0, -0.28));
  // tank
  g.add(box(0.36, 0.26, 0.42, body, 0, 1.02, 0.12));
  // delivery box at rear
  const boxRear = box(0.66, 0.6, 0.6, green, 0, 1.12, -0.86);
  g.add(boxRear);
  g.add(box(0.68, 0.1, 0.62, new THREE.MeshStandardMaterial({ color: 0x0f6b3a }), 0, 1.44, -0.86));
  // forks + front wheel
  const fw = new THREE.Group();
  fw.position.set(0, 0.34, 0.72);
  const tyreF = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.085, 10, 18), dark);
  tyreF.rotation.y = Math.PI / 2;
  fw.add(tyreF);
  const hubF = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 10), chrome);
  hubF.rotation.z = Math.PI / 2;
  fw.add(hubF);
  g.add(fw);
  // rear wheel
  const rw = new THREE.Group();
  rw.position.set(0, 0.34, -0.72);
  const tyreR = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 10, 18), dark);
  tyreR.rotation.y = Math.PI / 2;
  rw.add(tyreR);
  g.add(rw);
  // fork
  g.add(box(0.08, 0.5, 0.08, chrome, -0.13, 0.62, 0.72));
  g.add(box(0.08, 0.5, 0.08, chrome, 0.13, 0.62, 0.72));
  // handlebars
  const hb = box(0.62, 0.06, 0.06, chrome, 0, 1.02, 0.52);
  g.add(hb);
  // mirrors
  for (const s of [-1, 1]) {
    g.add(box(0.02, 0.2, 0.02, chrome, s * 0.3, 1.14, 0.5));
    g.add(box(0.16, 0.1, 0.03, chrome, s * 0.34, 1.26, 0.5));
  }
  // headlight
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0xfff4c0, emissive: 0xffe9a0, emissiveIntensity: 1.2 }));
  hl.position.set(0, 0.92, 0.86); g.add(hl);
  // tail light
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.05), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 0.8 }));
  tl.position.set(0, 0.92, -1.16); g.add(tl);
  // indicators
  const indMats = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: 0x3a2a00, emissive: 0xffa000, emissiveIntensity: 0.1 }));
  const inds = [];
  for (const s of [-1, 1]) {
    const i1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), indMats[0]);
    i1.position.set(s * 0.3, 0.95, 0.66); g.add(i1); inds.push(i1);
    const i2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), indMats[1]);
    i2.position.set(s * 0.3, 0.95, -1.1); g.add(i2);
  }
  // exhaust
  g.add(box(0.07, 0.07, 0.7, chrome, 0.22, 0.42, -0.35));

  // headlight beam (visual cone)
  const beam = new THREE.SpotLight(0xfff0c0, 0, 42, 0.6, 0.5, 1.2);
  beam.position.set(0, 0.95, 0.9);
  beam.target.position.set(0, 0, 16);
  g.add(beam); g.add(beam.target);

  g.userData = { frontWheel: fw, rearWheel: rw, headlight: beam, tail: tl, indicators: inds, headMesh: hl };
  return g;
}

function makeVanModel(spec, truck = false) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.55, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.8 });
  const green = new THREE.MeshStandardMaterial({ color: 0x1f9d55, roughness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x33414d, roughness: 0.2, metalness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.3, metalness: 0.9 });

  const L = truck ? 7.6 : 5.1;
  const W = truck ? 2.4 : 1.95;
  const H = truck ? 2.6 : 2.3;
  // cargo body
  g.add(box(W, H, L * 0.62, white, 0, 1.1 + H / 2, -L * 0.16));
  // cab
  g.add(box(W, H * 0.86, L * 0.3, white, 0, 1.1 + H * 0.43, L * 0.3));
  // windscreen
  g.add(box(W * 0.86, H * 0.3, 0.06, glass, 0, 1.1 + H * 0.55, L * 0.46));
  // side windows
  for (const s of [-1, 1]) g.add(box(0.05, H * 0.26, L * 0.2, glass, s * (W / 2 + 0.01), 1.1 + H * 0.55, L * 0.3));
  // green stripe + branding
  g.add(box(W + 0.02, 0.5, L * 0.62, green, 0, 1.35, -L * 0.16));
  g.add(box(W + 0.02, 0.22, L * 0.62, green, 0, 2.1, -L * 0.16));
  // bumper
  g.add(box(W + 0.06, 0.28, 0.3, dark, 0, 0.75, L / 2 + 0.05));
  // wheels
  const wheels = [];
  const wr = truck ? 0.55 : 0.42;
  const wheelZ = truck ? [L * 0.32, -L * 0.22, -L * 0.42] : [L * 0.3, -L * 0.28];
  for (const z of wheelZ) {
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(s * (W / 2 - 0.12), wr, z);
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(wr, wr, 0.26, 14), dark);
      tyre.rotation.z = Math.PI / 2;
      wg.add(tyre);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.55, wr * 0.55, 0.27, 10), chrome);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);
      g.add(wg); wheels.push(wg);
    }
  }
  // headlights
  const hlM = new THREE.MeshStandardMaterial({ color: 0xfff4c8, emissive: 0xffe9a0, emissiveIntensity: 1.2 });
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.06), hlM);
    h.position.set(s * (W / 2 - 0.35), 1.0, L / 2 + 0.18); g.add(h);
  }
  const tl = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.1, 0.05), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 0.8 }));
  tl.position.set(0, 1.0, -L / 2 + 0.1); g.add(tl);
  // mirrors
  for (const s of [-1, 1]) {
    g.add(box(0.05, 0.28, 0.14, dark, s * (W / 2 + 0.14), 1.9, L * 0.42));
  }
  // headlight beams
  const beam = new THREE.SpotLight(0xfff0c0, 0, 60, 0.62, 0.55, 1.1);
  beam.position.set(0, 1.0, L / 2 + 0.3);
  beam.target.position.set(0, 0, L / 2 + 22);
  g.add(beam); g.add(beam.target);

  g.userData = { frontWheel: null, rearWheel: null, headlight: beam, tail: tl, wheels, headMesh: hlM };
  return g;
}

export function createVehicle(scene, type) {
  const spec = VEH[type];
  const model = type === 'bike' ? makeBikeModel(spec) : makeVanModel(spec, type === 'truck');
  const pivot = new THREE.Group();
  pivot.add(model);
  scene.add(pivot);

  const v = {
    type, spec, model, pivot,
    x: 0, z: 0, yaw: 0, speed: 0, steer: 0, roll: 0,
    fuel: 1, damage: 0, horn: 0,
    indicator: 0, // -1 left, 1 right, 0 off
    running: true, beep: 0,
    // helpers
    get forward() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; },
    get vx() { return Math.sin(this.yaw) * this.speed; },
    get vz() { return Math.cos(this.yaw) * this.speed; },
    place(x, z, yaw) {
      this.x = x; this.z = z; this.yaw = yaw; this.speed = 0; this.steer = 0; this.roll = 0;
      this.sync();
    },
    sync() {
      this.pivot.position.set(this.x, 0.3, this.z);
      this.pivot.rotation.set(0, this.yaw, 0);
      this.model.rotation.z = this.roll;
    },
    update(dt, input, world) {
      const s = this.spec;
      const throttle = input.throttle || 0;
      const steerIn = input.steer || 0;
      const brake = input.brake || 0;

      // steering smoothing
      const steerTarget = steerIn * s.maxSteer;
      this.steer += (steerTarget - this.steer) * Math.min(1, dt * 7);

      // engine
      let accel = 0;
      if (throttle > 0 && this.fuel > 0 && this.running) {
        const frac = Math.min(1, Math.max(0, this.speed) / s.maxSpeed);
        accel += s.accel * throttle * (1 - frac) * (1 - frac * 0.25);
        this.fuel = Math.max(0, this.fuel - s.fuelUse * dt * (0.4 + Math.abs(throttle)));
      }
      if (brake > 0) {
        if (this.speed > 0.2) accel -= s.brake * brake;
        else if (this.speed <= 0.2 && throttle <= 0) accel -= s.accel * s.reverse * brake;
      }
      // drag / rolling resistance (kecil supaya kelajuan puncak hampir maxSpeed)
      accel -= 0.00018 * this.speed * Math.abs(this.speed) + 0.05 * Math.sign(this.speed);
      this.speed += accel * dt;
      if (this.speed > s.maxSpeed) this.speed = s.maxSpeed;
      if (this.speed < -s.maxSpeed * s.reverse) this.speed = -s.maxSpeed * s.reverse;
      if (Math.abs(this.speed) < 0.02 && throttle === 0) this.speed = 0;

      // turning
      const turnRate = (this.speed / s.wheelbase) * Math.tan(this.steer);
      const damping = 1 / (1 + Math.abs(this.speed) * 0.035);
      this.yaw += turnRate * dt * damping;

      // integrate
      const nx = this.x + Math.sin(this.yaw) * this.speed * dt;
      const nz = this.z + Math.cos(this.yaw) * this.speed * dt;
      const blocked = world.collide(nx, nz, s.width, s.length);
      if (blocked) {
        // slide along the free axis, otherwise stay put and bounce back
        if (!world.collide(nx, this.z, s.width, s.length)) { this.x = nx; }
        else if (!world.collide(this.x, nz, s.width, s.length)) { this.z = nz; }
        this.speed *= -0.25;
        this.damage = Math.min(1, this.damage + Math.min(0.06, Math.abs(this.speed) * 0.004));
      } else {
        this.x = nx; this.z = nz;
      }

      // lean
      const targetRoll = this.type === 'bike'
        ? THREE.MathUtils.clamp(-this.speed * turnRate * 0.035, -0.6, 0.6)
        : THREE.MathUtils.clamp(-this.speed * turnRate * 0.01, -0.12, 0.12);
      this.roll += (targetRoll - this.roll) * Math.min(1, dt * 8);

      // suspension bob
      const bob = Math.sin(performance.now() * 0.008) * Math.min(0.02, Math.abs(this.speed) * 0.0008);

      // wheel spin
      const spin = this.speed * dt / (this.type === 'bike' ? 0.32 : 0.45);
      const u = this.model.userData;
      if (u.frontWheel) u.frontWheel.rotation.x += spin;
      if (u.rearWheel) u.rearWheel.rotation.x += spin;
      if (u.wheels) u.wheels.forEach(w => w.rotation.x += spin);
      if (this.type === 'bike') {
        u.frontWheel.rotation.y = this.steer * 1.4;
      }

      // lights
      const night = world.night || 0;
      if (u.headlight) u.headlight.intensity = 0.2 + night * 5.5;
      if (u.tail) u.tail.material.emissiveIntensity = (brake > 0 ? 2.6 : 0.8) + night * 0.4;
      if (u.indicators) {
        const blink = Math.floor(performance.now() / 260) % 2 === 0;
        u.indicators.forEach(m => { m.material.emissiveIntensity = this.indicator !== 0 && blink ? 3 : 0.1; });
      }

      this.sync();
      this.model.position.y = bob;
      this.model.position.y = bob;
      return this;
    },
  };
  v.place(0, 0, 0);
  return v;
}

export function createPlayerFoot(scene) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc98a5e, roughness: 0.8 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x1f9d55, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.62, 4, 8), cloth);
  body.position.y = 1.05; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin);
  head.position.y = 1.62; head.castShadow = true; g.add(head);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.24), dark);
  legs.position.y = 0.4; g.add(legs);
  // parcel in hands
  const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 0.34), new THREE.MeshStandardMaterial({ color: 0xb98544, roughness: 0.9 }));
  parcel.position.set(0, 1.1, 0.42); parcel.visible = false; g.add(parcel);
  scene.add(g);
  return {
    model: g, parcel, x: 0, z: 0, yaw: 0, speed: 0, walkPhase: 0,
    place(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.sync(); },
    sync() { this.model.position.set(this.x, 0.3, this.z); this.model.rotation.y = this.yaw; },
    update(dt, input, world) {
      const speed = 4.2;
      let mx = (input.right || 0) - (input.left || 0);
      let mz = (input.back || 0) - (input.fwd || 0);
      const len = Math.hypot(mx, mz);
      if (len > 0.01) {
        mx /= len; mz /= len;
        const wx = Math.sin(this.yaw) * (-mz) + Math.cos(this.yaw) * mx;
        const wz = Math.cos(this.yaw) * (-mz) - Math.sin(this.yaw) * mx;
        const nx = this.x + wx * speed * dt;
        const nz = this.z + wz * speed * dt;
        if (!world.collide(nx, nz, 0.6, 0.6)) { this.x = nx; this.z = nz; }
        this.walkPhase += dt * 9;
        this.model.position.y = 0.3 + Math.abs(Math.sin(this.walkPhase)) * 0.05;
        const targetYaw = Math.atan2(wx, wz);
        let d = ((targetYaw - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        this.yaw += d * Math.min(1, dt * 8);
      } else {
        this.model.position.y = 0.3;
      }
      this.sync();
      this.model.position.y = 0.3 + (Math.abs(Math.sin(this.walkPhase)) * 0.05 * (len > 0 ? 1 : 0));
      this.model.rotation.y = this.yaw;
    },
  };
}
