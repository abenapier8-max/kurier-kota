// Trafik AI + pejalan kaki
import * as THREE from '../vendor/three.module.js';
import { CFG, mulberry32 } from './world.js';

const P = CFG.PITCH;
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // +Z, +X, -Z, -X
const right = (d) => [-d[1], d[0]];
const node = (i, k) => ({ x: i * P, z: k * P });

function carModel(kind, rng) {
  const g = new THREE.Group();
  const colors = [0xc0392b, 0x2c3e50, 0x7f8c8d, 0xf1c40f, 0xecf0f1, 0x16a085, 0x8e44ad, 0xd35400];
  const paint = new THREE.MeshStandardMaterial({ color: colors[Math.floor(rng() * colors.length)], roughness: 0.5, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x2a3742, roughness: 0.2, metalness: 0.5 });
  const hl = new THREE.MeshStandardMaterial({ color: 0xfff4c8, emissive: 0xffe9a0, emissiveIntensity: 1.0 });
  const tl = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2020, emissiveIntensity: 0.8 });

  let W = 1.8, L = 4.2, H = 1.5, wheelR = 0.34, wheelZ = [L * 0.3, -L * 0.28], wheelOff = 0.78;
  if (kind === 'truck') { W = 2.4; L = 8.2; H = 3.1; wheelR = 0.5; wheelZ = [L * 0.3, -L * 0.25, -L * 0.42]; wheelOff = 1.05; }
  if (kind === 'bus') { W = 2.4; L = 9.6; H = 3.0; wheelR = 0.5; wheelZ = [L * 0.3, -L * 0.3]; wheelOff = 1.05; }
  if (kind === 'van') { W = 1.95; L = 5.1; H = 2.3; wheelR = 0.42; wheelZ = [L * 0.3, -L * 0.28]; wheelOff = 0.85; }
  if (kind === 'bike') { W = 0.6; L = 2.0; H = 1.1; wheelR = 0.3; wheelZ = [L * 0.32, -L * 0.32]; wheelOff = 0; }

  const bodyH = kind === 'bike' ? 0.5 : H * 0.55;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bodyH, L * (kind === 'bike' ? 0.9 : 0.98)), paint);
  body.position.y = 0.35 + bodyH / 2; body.castShadow = true; g.add(body);

  if (kind !== 'bike') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(W * 0.94, H * 0.5, L * 0.55), paint);
    cab.position.set(0, 0.35 + bodyH + H * 0.24, -L * 0.05); cab.castShadow = true; g.add(cab);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, H * 0.28, 0.06), glass);
    ws.position.set(0, 0.35 + bodyH + H * 0.26, L * 0.24); g.add(ws);
  } else {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.5), paint);
    tank.position.set(0, 1.0, 0.1); g.add(tank);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.6), dark);
    seat.position.set(0, 1.0, -0.35); g.add(seat);
    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), dark);
    hb.position.set(0, 1.05, 0.5); g.add(hb);
  }

  // lights
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), hl);
    h.position.set(s * (W / 2 - 0.3), 0.35 + bodyH * 0.55, L / 2 - 0.02); g.add(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.06), tl);
    t.position.set(s * (W / 2 - 0.3), 0.35 + bodyH * 0.6, -L / 2 + 0.02); g.add(t);
  }
  // wheels
  const wheels = [];
  for (const z of wheelZ) {
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(s * (W / 2 - 0.06), wheelR, z);
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.2, 12), dark);
      tyre.rotation.z = Math.PI / 2; wg.add(tyre);
      g.add(wg); wheels.push(wg);
    }
  }
  return { group: g, wheels, length: L, width: W };
}

export class Traffic {
  constructor(scene, world, rng = mulberry32(7)) {
    this.scene = scene;
    this.world = world;
    this.rng = rng;
    this.cars = [];
    this.peds = [];
    this.buildPedModels();
  }

  spawnCars(count = 46) {
    const kinds = ['car', 'car', 'car', 'van', 'truck', 'bus', 'bike'];
    for (let n = 0; n < count; n++) {
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      const i = Math.floor(this.rng() * (CFG.N + 1));
      const k = Math.floor(this.rng() * (CFG.N + 1));
      const dir = Math.floor(this.rng() * 4);
      const m = carModel(kind, this.rng);
      this.scene.add(m.group);
      const car = {
        kind, model: m, dir, i, k,
        path: [], speed: 0, maxSpeed: 9 + this.rng() * 5,
        nodeI: i, nodeK: k, active: true,
        stuckTime: 0, ghost: 0,
      };
      this.cars.push(car);
      this.placeAt(car, i, k, dir);
    }
  }

  placeAt(car, i, k, dir) {
    const d = DIRS[dir];
    const r = right(d);
    const B = node(i, k);
    car.nodeI = i; car.nodeK = k; car.dir = dir;
    car.path = [{ x: B.x + r[0] * 3 + d[0] * P, z: B.z + r[1] * 3 + d[1] * P, turn: 0 }];
    car.pos = { x: B.x + r[0] * 3, z: B.z + r[1] * 3 };
    car.yaw = Math.atan2(d[0], d[1]);
  }

  buildNext(car) {
    // car reached node (nodeI,nodeK) travelling along car.dir
    const d = DIRS[car.dir];
    const r = right(d);
    const B = node(car.nodeI, car.nodeK);

    // only consider directions that stay inside the grid
    const cands = [];
    for (const cd of [car.dir, (car.dir + 3) % 4, (car.dir + 1) % 4]) {
      const ni = car.nodeI + DIRS[cd][0], nk = car.nodeK + DIRS[cd][1];
      if (ni >= 0 && ni <= CFG.N && nk >= 0 && nk <= CFG.N) cands.push(cd);
    }
    if (!cands.length) { // dead end: U-turn
      car.dir = (car.dir + 2) % 4;
      const u = DIRS[car.dir];
      car.path = [{ x: B.x + right(u)[0] * 3 + u[0] * P, z: B.z + right(u)[1] * 3 + u[1] * P, turn: 0 }];
      car.nodeI += u[0]; car.nodeK += u[1];
      return;
    }
    let nd = cands[0];
    if (cands.length > 1) {
      const roll = this.rng();
      if (roll < 0.55) nd = car.dir;
      else if (roll < 0.78) nd = (car.dir + 3) % 4;
      else nd = (car.dir + 1) % 4;
      if (!cands.includes(nd)) nd = cands[0];
    }

    const nd2 = DIRS[nd];
    const r2 = right(nd2);
    if (nd === car.dir) {
      const N = node(car.nodeI + nd2[0], car.nodeK + nd2[1]);
      car.path.push({ x: N.x + r2[0] * 3, z: N.z + r2[1] * 3, turn: 0 });
    } else {
      // suku bulatan radius 3: dari B+r*3 ke B+r2*3, pusat C = B + r*3 + r2*3
      const C = { x: B.x + r[0] * 3 + r2[0] * 3, z: B.z + r[1] * 3 + r2[1] * 3 };
      const A = { x: B.x + r[0] * 3, z: B.z + r[1] * 3 };
      const E = { x: B.x + r2[0] * 3, z: B.z + r2[1] * 3 };
      let a0 = Math.atan2(A.z - C.z, A.x - C.x);
      let a1 = Math.atan2(E.z - C.z, E.x - C.x);
      let da = ((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const steps = 5;
      for (let s = 1; s <= steps; s++) {
        const a = a0 + da * (s / steps);
        car.path.push({ x: C.x + Math.cos(a) * 3, z: C.z + Math.sin(a) * 3, turn: 1 });
      }
    }
    car.nodeI += nd2[0]; car.nodeK += nd2[1]; car.dir = nd;
  }

  update(dt, t, player) {
    // lights
    this.world.updateLights(t);

    for (const car of this.cars) {
      if (!car.path.length) this.buildNext(car);
      const wp = car.path[0];
      const dx = wp.x - car.pos.x, dz = wp.z - car.pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const targetYaw = Math.atan2(dx, dz);
      let dy = ((targetYaw - car.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      car.yaw += dy * Math.min(1, dt * 6);

      // desired speed
      let target = car.maxSpeed;
      if (wp.turn || car.path.length > 1) target = Math.min(target, 4.2);
      // red light ahead?
      const d = DIRS[car.dir];
      const axis = (d[0] !== 0) ? 'x' : 'z';
      const ahead = dist;
      const light = this.world.getLightState(car.nodeI, car.nodeK, axis, t);
      if (car.ghost <= 0) {
        if ((light === 'red' || light === 'yellow') && ahead < 16 && ahead > 2) target = Math.min(target, Math.max(0, (ahead - 6) * 0.6));
        // obstacle ahead: other cars + player
        for (const o of this.cars) {
          if (o === car) continue;
          const odx = o.pos.x - car.pos.x, odz = o.pos.z - car.pos.z;
          const f = odx * d[0] + odz * d[1];
          if (f > 0 && f < 14) {
            const side = Math.abs(odx * -d[1] + odz * d[0]);
            if (side < 2.2) target = Math.min(target, Math.max(0, (f - 6) * 0.8));
          }
        }
        if (player) {
          const odx = player.x - car.pos.x, odz = player.z - car.pos.z;
          const f = odx * d[0] + odz * d[1];
          const side = Math.abs(odx * -d[1] + odz * d[0]);
          if (f > 0 && f < 12 && side < 2.0) target = Math.min(target, Math.max(0, (f - 5) * 0.8));
        }
      }

      // move
      const acc = target > car.speed ? 3.5 : 8;
      car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), acc * dt);
      const step = Math.min(dist, car.speed * dt + 0.001);
      car.pos.x += (dx / dist) * step;
      car.pos.z += (dz / dist) * step;
      if (dist <= step + 0.35) { car.path.shift(); if (!car.path.length) this.buildNext(car); }

      // anti-gridlock: kalau tersekat lama, hantu (abaikan halangan) sekejap
      if (target < 0.5 && car.speed < 0.3) {
        car.stuckTime += dt;
        if (car.stuckTime > 7) { car.ghost = 3; car.stuckTime = 0; }
      } else car.stuckTime = Math.max(0, car.stuckTime - dt * 0.5);
      if (car.ghost > 0) car.ghost -= dt;

      // render
      car.model.group.position.set(car.pos.x, 0.3, car.pos.z);
      car.model.group.rotation.y = car.yaw;
      const spin = car.speed * dt / 0.4;
      car.model.wheels.forEach(w => w.rotation.x += spin);
    }
  }

  buildPedModels() {
    this.pedGeo = new THREE.CapsuleGeometry(0.24, 0.62, 3, 6);
    this.pedHead = new THREE.SphereGeometry(0.22, 8, 6);
    this.pedMats = [0x3a6ea5, 0xb5651d, 0x8e44ad, 0x27ae60, 0xc0392b, 0x34495e].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xc98a5e, roughness: 0.9 });
  }

  spawnPeds(count = 30) {
    for (let n = 0; n < count; n++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(this.pedGeo, this.pedMats[n % this.pedMats.length]);
      body.position.y = 0.95; body.castShadow = true; g.add(body);
      const head = new THREE.Mesh(this.pedHead, this.headMat);
      head.position.y = 1.55; g.add(head);
      this.scene.add(g);
      const i = Math.floor(this.rng() * (CFG.N + 1));
      const k = Math.floor(this.rng() * (CFG.N + 1));
      const side = Math.floor(this.rng() * 4);
      const off = 7.2;
      const px = side === 0 ? i * P + off : side === 1 ? i * P - off : i * P;
      const pz = side === 2 ? k * P + off : side === 3 ? k * P - off : k * P;
      this.peds.push({
        g, x: px, z: pz, yaw: this.rng() * Math.PI * 2,
        target: { x: px, z: pz }, speed: 1.0 + this.rng() * 0.7,
        wait: 0, phase: 0,
      });
      this.newPedTarget(this.peds[this.peds.length - 1]);
    }
  }

  newPedTarget(p) {
    const i = Math.floor(this.rng() * (CFG.N + 1));
    const k = Math.floor(this.rng() * (CFG.N + 1));
    const side = Math.floor(this.rng() * 4);
    const off = 7.2;
    let tx, tz;
    if (side === 0) { tx = i * P + off; tz = p.z + (this.rng() - 0.5) * 60; }
    else if (side === 1) { tx = i * P - off; tz = p.z + (this.rng() - 0.5) * 60; }
    else if (side === 2) { tz = k * P + off; tx = p.x + (this.rng() - 0.5) * 60; }
    else { tz = k * P - off; tx = p.x + (this.rng() - 0.5) * 60; }
    const min = CFG.MIN + 4, max = CFG.MAX - 4;
    p.target = { x: Math.min(max, Math.max(min, tx)), z: Math.min(max, Math.max(min, tz)) };
  }

  updatePeds(dt) {
    for (const p of this.peds) {
      if (p.wait > 0) { p.wait -= dt; continue; }
      const dx = p.target.x - p.x, dz = p.target.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 1) { p.wait = 1 + this.rng() * 4; this.newPedTarget(p); continue; }
      p.x += (dx / d) * p.speed * dt;
      p.z += (dz / d) * p.speed * dt;
      p.yaw = Math.atan2(dx, dz);
      p.phase += dt * 8;
      p.g.position.set(p.x, 0.3 + Math.abs(Math.sin(p.phase)) * 0.05, p.z);
      p.g.rotation.y = p.yaw;
    }
  }
}
