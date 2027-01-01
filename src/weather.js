// Cuaca: hujan (partikel) + kabus + basah
import * as THREE from '../vendor/three.module.js';

export class Weather {
  constructor(scene) {
    this.scene = scene;
    this.rain = 0;      // 0..1 current
    this.target = 0;
    this.timer = 8 + Math.random() * 10;
    this.active = false;

    const N = 2600;
    const pos = new Float32Array(N * 3);
    const vel = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 40;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      vel[i] = 18 + Math.random() * 10;
    }
    this.vel = vel;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      color: 0xaad4ff, size: 0.18, transparent: true, opacity: 0.55,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
  }

  update(dt, camPos) {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.target = this.target > 0.5 ? 0 : 1;
      this.timer = this.target > 0.5 ? (22 + Math.random() * 18) : (26 + Math.random() * 26);
      this.active = this.target > 0.5;
    }
    this.rain += (this.target - this.rain) * Math.min(1, dt * 0.6);

    if (this.rain > 0.02) {
      this.points.visible = true;
      const arr = this.points.geometry.attributes.position.array;
      const n = arr.length / 3;
      const speed = 1 + this.rain * 0.6;
      for (let i = 0; i < n; i++) {
        arr[i * 3 + 1] -= this.vel[i] * speed * dt;
        if (arr[i * 3 + 1] < -2) {
          arr[i * 3 + 1] = 34 + Math.random() * 6;
          arr[i * 3] = (Math.random() - 0.5) * 90;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 90;
        }
      }
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.position.set(camPos.x, camPos.y - 4, camPos.z);
      this.points.material.opacity = 0.55 * this.rain;
    } else {
      this.points.visible = false;
    }
  }
}
