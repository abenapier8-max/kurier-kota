// Bandar + jalan raya untuk Kurier Kota
import * as THREE from '../vendor/three.module.js';

export const CFG = { N: 8, PITCH: 132, ROAD_W: 12, BLOCK: 120, MIN: -6, MAX: 1062 };

export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function noiseTex(base, amount, size = 128) {
  return canvasTex(size, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s * 0.25; i++) {
      const v = Math.floor(Math.random() * amount);
      g.fillStyle = `rgba(${v},${v},${v},0.25)`;
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  });
}

function windowTex(bg, lit, cols, rows) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = bg; g.fillRect(0, 0, s, s);
    const cw = s / cols, ch = s / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const on = Math.random() < 0.45;
        g.fillStyle = on ? lit : 'rgba(20,26,34,0.9)';
        g.fillRect(x * cw + cw * 0.18, y * ch + ch * 0.22, cw * 0.64, ch * 0.5);
      }
    }
  });
}

export function buildWorld(scene) {
  const R = mulberry32(20270101);
  const world = new THREE.Group();
  scene.add(world);

  const colliders = [];
  const destinations = [];
  const intersections = [];
  const lamps = [];
  const petrol = [];

  const addCol = (x, z, w, d) => colliders.push({ x1: x - w / 2, z1: z - d / 2, x2: x + w / 2, z2: z + d / 2 });

  // ---------- MATERIALS ----------
  const asphaltMap = noiseTex('#2b2d31', 60);
  asphaltMap.repeat.set(60, 60);
  const asphaltMat = new THREE.MeshStandardMaterial({ map: asphaltMap, color: 0x9aa0a8, roughness: 0.95, metalness: 0.0 });
  const concreteMat = new THREE.MeshStandardMaterial({ map: noiseTex('#8d8f8c', 90), color: 0xffffff, roughness: 0.9 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 1 });
  const dirtMat = new THREE.MeshStandardMaterial({ color: 0x6b5b45, roughness: 1 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.7 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xd8b13a, roughness: 0.7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x6d747c, roughness: 0.5, metalness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x4a5a66, roughness: 0.25, metalness: 0.4 });

  const buildingMats = [
    new THREE.MeshStandardMaterial({ map: windowTex('#b9b2a4', '#ffd98a', 6, 8), color: 0xffffff, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ map: windowTex('#8fa0a8', '#ffe9b0', 8, 10), color: 0xffffff, roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ map: windowTex('#a88f7a', '#ffcf7a', 5, 7), color: 0xffffff, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ map: windowTex('#7d8b93', '#cfe6ff', 7, 9), color: 0xffffff, roughness: 0.85 }),
  ];
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8c3b2e, roughness: 0.9 });
  const warehouseMat = new THREE.MeshStandardMaterial({ map: windowTex('#9aa3a8', '#dfe9ee', 3, 2), color: 0xffffff, roughness: 0.95 });

  // ---------- GROUND ----------
  const size = CFG.MAX - CFG.MIN;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size + 120, size + 120), asphaltMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((CFG.MIN + CFG.MAX) / 2, 0, (CFG.MIN + CFG.MAX) / 2);
  ground.receiveShadow = true;
  world.add(ground);

  // ---------- BLOCK SLABS ----------
  const slabGeo = new THREE.BoxGeometry(CFG.BLOCK, 0.3, CFG.BLOCK);
  const slabMat = concreteMat.clone();
  const slabs = new THREE.InstancedMesh(slabGeo, slabMat, CFG.N * CFG.N);
  const lotGeo = new THREE.BoxGeometry(CFG.BLOCK - 14, 0.06, CFG.BLOCK - 14);
  const lots = new THREE.InstancedMesh(lotGeo, grassMat, CFG.N * CFG.N);
  const dm = new THREE.Object3D();
  let si = 0;
  for (let i = 0; i < CFG.N; i++) {
    for (let k = 0; k < CFG.N; k++) {
      const bx = i * CFG.PITCH + CFG.ROAD_W / 2 + CFG.BLOCK / 2;
      const bz = k * CFG.PITCH + CFG.ROAD_W / 2 + CFG.BLOCK / 2;
      dm.position.set(bx, 0.15, bz); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1);
      dm.updateMatrix(); slabs.setMatrixAt(si, dm.matrix);
      dm.position.set(bx, 0.31, bz); dm.updateMatrix(); lots.setMatrixAt(si, dm.matrix);
      si++;
    }
  }
  slabs.receiveShadow = true; lots.receiveShadow = true;
  world.add(slabs); world.add(lots);

  // ---------- ROAD MARKINGS ----------
  const dashGeo = new THREE.BoxGeometry(0.28, 0.02, 3.2);
  const dashCount = 2 * (CFG.N + 1) * CFG.N * 10;
  const dashes = new THREE.InstancedMesh(dashGeo, yellowMat, dashCount);
  let di = 0;
  const P = CFG.PITCH, RW = CFG.ROAD_W;
  for (let i = 0; i <= CFG.N; i++) {
    for (let k = 0; k < CFG.N; k++) {
      const along = i * P + 6;            // road along Z at x=along
      const z0 = k * P + RW / 2 + 2, z1 = (k + 1) * P - RW / 2 - 2;
      for (let z = z0; z < z1; z += 6) {
        dm.position.set(along, 0.03, z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
        if (di < dashCount) dashes.setMatrixAt(di++, dm.matrix);
        const x = along;
        dm.position.set(x, 0.03, k * P + RW / 2 + (z - z0) + 3); dm.rotation.set(0, Math.PI / 2, 0); dm.updateMatrix();
        if (di < dashCount) dashes.setMatrixAt(di++, dm.matrix);
      }
    }
  }
  dashes.count = di;
  world.add(dashes);

  // crosswalks + stop lines at intersections
  const cwGeo = new THREE.BoxGeometry(0.7, 0.02, 4.6);
  const crossCount = (CFG.N + 1) * (CFG.N + 1) * 4 * 7;
  const cross = new THREE.InstancedMesh(cwGeo, whiteMat, crossCount);
  let ci = 0;
  for (let i = 0; i <= CFG.N; i++) {
    for (let k = 0; k <= CFG.N; k++) {
      const x = i * P, z = k * P;
      intersections.push({ i, k, x, z });
      for (let n = -3; n <= 3; n++) {
        dm.position.set(x + n * 1.3, 0.031, z - RW / 2 - 2.2); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); if (ci < crossCount) cross.setMatrixAt(ci++, dm.matrix);
        dm.position.set(x + n * 1.3, 0.031, z + RW / 2 + 2.2); dm.updateMatrix(); if (ci < crossCount) cross.setMatrixAt(ci++, dm.matrix);
        dm.position.set(x - RW / 2 - 2.2, 0.031, z + n * 1.3); dm.rotation.set(0, Math.PI / 2, 0); dm.updateMatrix(); if (ci < crossCount) cross.setMatrixAt(ci++, dm.matrix);
        dm.position.set(x + RW / 2 + 2.2, 0.031, z + n * 1.3); dm.updateMatrix(); if (ci < crossCount) cross.setMatrixAt(ci++, dm.matrix);
      }
    }
  }
  cross.count = ci;
  world.add(cross);

  // ---------- TRAFFIC LIGHTS ----------
  const signaled = new Set();
  const lightObjs = [];
  const lampGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.14, 7, 8);
  const headGeo = new THREE.BoxGeometry(0.5, 1.3, 0.5);

  for (const it of intersections) {
    if (it.i % 2 !== 0 || it.k % 2 !== 0) continue;
    signaled.add(it.i + '_' + it.k);
    const mats = {
      red: new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1a1a, emissiveIntensity: 0 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0x332200, emissive: 0xffc400, emissiveIntensity: 0 }),
      green: new THREE.MeshStandardMaterial({ color: 0x003300, emissive: 0x2bff5a, emissiveIntensity: 0 }),
    };
    const corners = [[-1, -1], [1, 1]];
    for (const [cx, cz] of corners) {
      const px = it.x + cx * (RW / 2 + 1.6);
      const pz = it.z + cz * (RW / 2 + 1.6);
      const pole = new THREE.Mesh(poleGeo, steelMat);
      pole.position.set(px, 3.5, pz); world.add(pole);
      const head = new THREE.Mesh(headGeo, darkMat);
      head.position.set(px, 7.2, pz); world.add(head);
      ['red', 'yellow', 'green'].forEach((c, n) => {
        const b = new THREE.Mesh(lampGeo, mats[c]);
        b.position.set(px, 7.6 - n * 0.42, pz + (cz > 0 ? 0.28 : -0.28) * 0);
        b.position.x += (cx > 0 ? 0.0 : 0.0);
        b.position.z += 0.0;
        world.add(b);
      });
      addCol(px, pz, 0.5, 0.5);
    }
    lightObjs.push({ ...it, mats });
  }

  function getLightState(i, k, axis, t) {
    if (!signaled.has(i + '_' + k)) return 'none';
    const ph = ((t + i * 7 + k * 13) % 28 + 28) % 28;
    if (axis === 'z') {
      if (ph < 11) return 'green';
      if (ph < 13) return 'yellow';
      return 'red';
    }
    if (ph < 14) return 'red';
    if (ph < 25) return 'green';
    if (ph < 27) return 'yellow';
    return 'red';
  }

  function updateLights(t) {
    for (const L of lightObjs) {
      const zs = getLightState(L.i, L.k, 'z', t);
      const xs = getLightState(L.i, L.k, 'x', t);
      // approximate: show whichever axis is green (poles are shared visually)
      const state = (zs === 'green' || xs === 'green') ? 'green' : ((zs === 'yellow' || xs === 'yellow') ? 'yellow' : 'red');
      L.mats.red.emissiveIntensity = state === 'red' ? 2.2 : 0.05;
      L.mats.yellow.emissiveIntensity = state === 'yellow' ? 2.2 : 0.05;
      L.mats.green.emissiveIntensity = state === 'green' ? 2.2 : 0.05;
    }
  }

  // ---------- STREET LAMPS (instanced) ----------
  const lampPositions = [];
  for (let i = 0; i <= CFG.N; i++) {
    for (let k = 0; k < CFG.N; k++) {
      const z0 = k * P + RW / 2 + 6;
      for (let z = z0; z < (k + 1) * P - RW / 2 - 4; z += 30) {
        lampPositions.push([i * P + RW / 2 + 0.9, z]);
        lampPositions.push([i * P - RW / 2 - 0.9, z + 15]);
        lampPositions.push([z, i * P + RW / 2 + 0.9]);
        lampPositions.push([z + 15, i * P - RW / 2 - 0.9]);
      }
    }
  }
  const poleLGeo = new THREE.CylinderGeometry(0.1, 0.13, 8, 6);
  const lampGeo2 = new THREE.SphereGeometry(0.32, 8, 6);
  const lampPoles = new THREE.InstancedMesh(poleLGeo, steelMat, lampPositions.length);
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0x555550, emissive: 0xffe9b0, emissiveIntensity: 0.1 });
  const lampBulbs = new THREE.InstancedMesh(lampGeo2, lampBulbMat, lampPositions.length);
  lampPositions.forEach(([x, z], n) => {
    dm.position.set(x, 4, z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); lampPoles.setMatrixAt(n, dm.matrix);
    dm.position.set(x, 8.05, z); dm.updateMatrix(); lampBulbs.setMatrixAt(n, dm.matrix);
    lamps.push({ x, z });
  });
  world.add(lampPoles); world.add(lampBulbs);

  // ---------- TREES (instanced) ----------
  const treePos = [];
  for (let i = 0; i < CFG.N; i++) {
    for (let k = 0; k < CFG.N; k++) {
      if (i >= 2 && i <= 5 && k >= 2 && k <= 5) continue; // commercial core: no trees
      const bx = i * P + RW / 2, bz = k * P + RW / 2;
      for (let n = 0; n < 5; n++) treePos.push([bx + 8 + R() * 104, bz + 8 + R() * 104]);
    }
  }
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 3, 6);
  const leafGeo = new THREE.SphereGeometry(2.2, 8, 6);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }), treePos.length);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 1 }), treePos.length);
  treePos.forEach(([x, z], n) => {
    dm.position.set(x, 1.5, z); dm.rotation.set(0, 0, 0); dm.scale.set(1, 1, 1); dm.updateMatrix(); trunks.setMatrixAt(n, dm.matrix);
    dm.position.set(x, 4.2, z); dm.updateMatrix(); leaves.setMatrixAt(n, dm.matrix);
  });
  world.add(trunks); world.add(leaves);

  // ---------- BUILDINGS ----------
  function box(w, h, d, mat, x, y, z) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    world.add(m); return m;
  }

  const doorGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.08, 12);
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0x35c2ff, emissiveIntensity: 0.8 });

  function addHouse(hx, hz, rot) {
    const w = 17, d = 14, h = 3.4;
    const b = box(w, h, d, buildingMats[0], hx, h / 2 + 0.3, hz);
    b.rotation.y = rot;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 2.6, 4), roofMat);
    roof.rotation.y = Math.PI / 4 + rot;
    roof.position.set(hx, h + 1.6, hz);
    world.add(roof);
    // door faces +Z (rot applied)
    const fwd = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    const dx = hx + fwd.x * (d / 2 + 0.6), dz = hz + fwd.z * (d / 2 + 0.6);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12), darkMat);
    door.position.set(dx, 1.35, dz); door.rotation.y = rot; world.add(door);
    const mark = new THREE.Mesh(doorGeo, doorMat);
    mark.position.set(dx, 0.42, dz); world.add(mark);
    addCol(hx, hz, w, d);
    destinations.push({ x: hx, z: hz, door: { x: dx, z: dz }, rot, taken: false });
  }

  function addShop(x, z, w, d, h, matIdx) {
    const mat = buildingMats[matIdx % buildingMats.length].clone();
    mat.map = buildingMats[matIdx % buildingMats.length].map.clone();
    mat.map.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 5)));
    mat.map.needsUpdate = true;
    const b = box(w, h, d, mat, x, h / 2 + 0.3, z);
    // shop front awning + sign
    const aw = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.2, 2.2), new THREE.MeshStandardMaterial({ color: [0x2f7d6a, 0xb04a3a, 0x3a5fa0, 0xb08a2f][matIdx % 4], roughness: 0.8 }));
    aw.position.set(x, 4.2, z + d / 2 + 1.1); world.add(aw);
    addCol(x, z, w, d);
    return b;
  }

  const hub = { x: 0, z: 0 };

  for (let i = 0; i < CFG.N; i++) {
    for (let k = 0; k < CFG.N; k++) {
      const bx = i * P + RW / 2;       // block left edge
      const bz = k * P + RW / 2;
      const cx = bx + CFG.BLOCK / 2, cz = bz + CFG.BLOCK / 2;

      const isHub = (i === 1 && k === 1);
      const isPetrol = (i === 4 && k === 1) || (i === 1 && k === 5);
      const industrial = ['6_6', '7_6', '6_7', '7_5', '7_7'].includes(i + '_' + k);
      const central = i >= 2 && i <= 5 && k >= 2 && k <= 5;

      if (isHub) {
        box(62, 11, 46, warehouseMat, cx - 12, 5.8, cz + 6);
        addCol(cx - 12, cz + 6, 62, 46);
        box(30, 4, 18, buildingMats[1], cx + 34, 2.3, cz - 22);
        addCol(cx + 34, cz - 22, 30, 18);
        // parcel racks
        for (let n = 0; n < 3; n++) {
          box(9, 2.4, 1.4, new THREE.MeshStandardMaterial({ color: 0x8a5a2b }), cx + 2 + n * 11, 1.5, cz + 40);
        }
        hub.x = cx + 40; hub.z = cz + 48;
        hub.van = { x: bx + 26, z: cz + 26 };
        hub.truck = { x: bx + 62, z: cz + 26 };
        hub.bike = { x: bx + 98, z: cz + 26 };
        // parking bays
        for (let n = 0; n < 6; n++) {
          const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 6), whiteMat);
          l.position.set(bx + 12 + n * 12, 0.35, cz + 26); world.add(l);
        }
        continue;
      }

      if (isPetrol) {
        const px = cx, pz = cz;
        // canopy
        const canopy = box(26, 0.6, 16, new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }), px, 6.2, pz);
        canopy.castShadow = true;
        const edge = box(26.2, 0.9, 16.2, new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }), px, 5.7, pz);
        for (const [ox, oz] of [[-11, -6], [11, -6], [-11, 6], [11, 6]]) {
          box(0.7, 6, 0.7, steelMat, px + ox, 3, pz + oz);
        }
        for (const ox of [-6, 6]) {
          box(2.6, 1.6, 1.2, new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.4 }), px + ox, 1.2, pz - 3);
          box(2.6, 1.6, 1.2, new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.4 }), px + ox, 1.2, pz + 3);
          addCol(px + ox, pz - 3, 2.6, 1.2); addCol(px + ox, pz + 3, 2.6, 1.2);
        }
        box(14, 4, 10, buildingMats[2], px + 22, 2.3, pz + 26);
        addCol(px + 22, pz + 26, 14, 10);
        petrol.push({ x: px, z: pz, r: 22 });
        continue;
      }

      if (industrial) {
        box(64, 9, 52, warehouseMat, cx - 16, 4.8, cz);
        addCol(cx - 16, cz, 64, 52);
        box(20, 5, 14, buildingMats[3], cx + 40, 2.8, cz - 34);
        addCol(cx + 40, cz - 34, 20, 14);
        for (let n = 0; n < 4; n++) box(5, 1.2, 5, dirtMat, bx + 12 + n * 26, 0.9, bz + 100);
        continue;
      }

      if (central) {
        const rows = [bx + 26, bx + 64, bx + 102];
        for (let r = 0; r < 3; r++) {
          const w = 26 + R() * 6;
          const d = 24 + R() * 8;
          const h = 8 + R() * 16;
          const zz = rows[r] + (r === 1 ? 12 : -12) * (R() > 0.5 ? 1 : -1);
          addShop(bx + 30 + (R() - 0.5) * 10, zz, w, d, h, Math.floor(R() * 4));
        }
        continue;
      }

      // residential: 4 houses
      const pos = [[bx + 32, bz + 32], [bx + 88, bz + 32], [bx + 32, bz + 88], [bx + 88, bz + 88]];
      for (const [hx, hz] of pos) addHouse(hx + (R() - 0.5) * 4, hz + (R() - 0.5) * 4, 0);
    }
  }

  // ---------- NIGHT/DAY ----------
  const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x40402f, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d0, 2.2);
  sun.position.set(300, 500, 200);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 1; sc.far = 900;
  scene.add(sun);
  scene.add(sun.target);
  const ambient = new THREE.AmbientLight(0x30364a, 0.6);
  scene.add(ambient);

  const dayFog = new THREE.Fog(0x9fb6cc, 180, 620);
  scene.fog = dayFog;

  function setNight(f) { // f: 0 = noon, 1 = midnight
    const day = 1 - f;
    hemi.intensity = 0.25 + day * 0.85;
    sun.intensity = 0.05 + day * 2.4;
    sun.color.setHSL(0.09, 0.5, 0.55 + day * 0.35);
    ambient.intensity = 0.25 + day * 0.4;
    lampBulbMat.emissiveIntensity = f > 0.35 ? 2.4 * f : 0.1;
    doorMat.emissiveIntensity = f > 0.4 ? 1.6 : 0.5;
    const sky = new THREE.Color().setHSL(0.58, 0.45, 0.06 + day * 0.55);
    scene.background = sky;
    scene.fog.color.copy(sky);
  }
  setNight(0);

  function wet(on) {
    asphaltMat.roughness = on ? 0.18 : 0.95;
    asphaltMat.metalness = on ? 0.35 : 0.0;
    asphaltMat.color.setHex(on ? 0x7a8088 : 0x9aa0a8);
  }

  return {
    group: world, colliders, worldColliders: colliders.slice(), destinations, intersections, signaled, lamps, petrol, hub,
    asphaltMat, lampBulbMat, doorMat, sun, hemi,
    bounds: { min: CFG.MIN, max: CFG.MAX },
    getLightState, updateLights, setNight, wet,
  };
}
