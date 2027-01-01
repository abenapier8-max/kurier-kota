// Kurier Kota — simulator kurier dunia terbuka (Three.js)
import * as THREE from '../vendor/three.module.js';
import { buildWorld, CFG } from './world.js';
import { createVehicle, createPlayerFoot, VEH } from './vehicles.js';
import { Traffic } from './traffic.js';
import { Weather } from './weather.js';
import { AudioKit } from './audio.js';

const $ = (id) => document.getElementById(id);
const moneyFmt = (n) => 'RM' + n.toFixed(2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

// ---------- RENDERER ----------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 900);
camera.position.set(300, 200, 400);

// ---------- WORLD ----------
const world = buildWorld(scene);
const hub = world.hub;

// ---------- VEHICLES ----------
const vehicles = {
  bike: createVehicle(scene, 'bike'),
  van: createVehicle(scene, 'van'),
  truck: createVehicle(scene, 'truck'),
};
const player = createPlayerFoot(scene);
let activeType = 'bike';
let active = vehicles.bike;
vehicles.bike.place(hub.bike.x, hub.bike.z, Math.PI);
vehicles.van.place(hub.van.x, hub.van.z, Math.PI);
vehicles.truck.place(hub.truck.x, hub.truck.z, Math.PI);

// parcels / destinations
let order = null;
let inParcel = false;
let carrying = false;
let lastFailReason = '';
const drops = [];
const npcs = [];
const pedWander = [];
let finishedCount = 0;
const money0 = 120;

function findDest() {
  const cands = world.destinations.filter(d => !d.taken);
  if (!cands.length) { world.destinations.forEach(d => d.taken = false); return findDest(); }
  const d = cands[Math.floor(Math.random() * cands.length)];
  d.taken = true;
  return d;
}

function addMarker(x, z) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.0, 32), new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.45, z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 12, 8), new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.35 }));
  beam.position.set(x, 6.3, z);
  scene.add(ring); scene.add(beam);
  return { ring, beam };
}
function removeMarker(m) { if (!m) return; scene.remove(m.ring); scene.remove(m.beam); }

function makeParcel() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.42), new THREE.MeshStandardMaterial({ color: 0xc08a45, roughness: 0.9 }));
  m.castShadow = true; g.add(m);
  const t = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.1), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  t.position.y = 0.21; g.add(t);
  return g;
}
function makeNPC(role) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.62, 3, 8), new THREE.MeshStandardMaterial({ color: 0xb03a3a, roughness: 0.9 }));
  body.position.y = 1.0; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc98a5e, roughness: 0.9 }));
  head.position.y = 1.62; g.add(head);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.6, 0.26), new THREE.MeshStandardMaterial({ color: 0x2b2f33 }));
  legs.position.y = 0.4; g.add(legs);
  return { group: g, role };
}

function spawnPickup() {
  const n = makeNPC('pickup');
  n.group.position.set(hub.x + 1.8, 0.3, hub.z);
  n.group.rotation.y = Math.PI / 2;
  scene.add(n.group);
  const p = makeParcel();
  p.position.set(hub.x, 1.0, hub.z + 0.5);
  scene.add(p);
  return { npc: n, parcel: p, pos: { x: hub.x, z: hub.z } };
}

// ---------- TRAFFIC / WEATHER / AUDIO ----------
const traffic = new Traffic(scene, world);
traffic.spawnCars(46);
traffic.spawnPeds(30);
const weather = new Weather(scene);
const audio = new AudioKit();

// ---------- COLLISION ----------
const tmpBox = { x1: 0, z1: 0, x2: 0, z2: 0 };
function aabb(cx, cz, w, d) {
  tmpBox.x1 = cx - w / 2; tmpBox.x2 = cx + w / 2; tmpBox.z1 = cz - d / 2; tmpBox.z2 = cz + d / 2;
  return tmpBox;
}
const noHits = { pushX: 0, pushZ: 0 };
function circleVsAABB(px, pz, r, c) {
  const cx = clamp(px, c.x1, c.x2), cz = clamp(pz, c.z1, c.z2);
  const dx = px - cx, dz = pz - cz;
  return dx * dx + dz * dz < r * r;
}
const col = world.colliders;
world.collide = (x, z, w, d) => {
  const B = world.bounds;
  if (x < B.min - 10 || x > B.max + 10 || z < B.min - 10 || z > B.max + 10) {
    noHits.pushX = clamp(x, B.min, B.max); noHits.pushZ = clamp(z, B.min, B.max);
    return noHits;
  }
  for (let i = 0; i < col.length; i++) {
    const c = col[i];
    if (x > c.x1 && x < c.x2 && z > c.z1 && z < c.z2) return noHits;
  }
  for (const k in vehicles) {
    if (vehicles[k] === active) continue;
    const v = vehicles[k];
    if (Math.abs(v.x) > CFG.MAX + 200 || Math.abs(v.z) > CFG.MAX + 200) continue; // diparkir jauh (ujian)
    const hw = v.spec.width / 2 + w / 2, hd = v.spec.length / 2 + d / 2;
    if (Math.abs(x - v.x) < hw && Math.abs(z - v.z) < hd) return noHits;
  }
  return null;
};
function circleCollide(x, z, r) {
  const B = world.bounds;
  if (x < B.min || x > B.max || z < B.min || z > B.max) return true;
  for (let i = 0; i < col.length; i++) if (circleVsAABB(x, z, r, col[i])) return true;
  return false;
}
function pointInPetrol(x, z) {
  for (const p of world.petrol) if (Math.hypot(x - p.x, z - p.z) < p.r) return true;
  return false;
}

// ---------- STATE ----------
let state = 'intro';
let mode = 'drive';          // drive | walk
let view = 'third';          // third | first
let dayT = 0.18;             // 0..1 -> night 0..1
let night = 0;
let inPetrol = false;
let time = 0;
let inGame = false;
let currentDrop = null;
let pickup = null;
let nearPickup = false;
let money = money0, xp = 0, level = 1, orders = 0, onTime = 0, rank = 'Rookie';

const SAVE_KEY = 'kurier-kota-v1';
function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ money, xp, level, orders, onTime, dayT, fuel: active.fuel, at: { x: player.x, z: player.z, yaw: player.yaw } }));
  } catch (e) { /* ignore */ }
}
function loadGame() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!s || typeof s.money !== 'number') return;
    money = s.money; xp = s.xp || 0; level = s.level || 1; orders = s.orders || 0; onTime = s.onTime || 0;
    dayT = typeof s.dayT === 'number' ? s.dayT : dayT;
    for (const k in vehicles) vehicles[k].fuel = typeof s.fuel === 'number' ? s.fuel : 1;
    if (s.at) player.place(s.at.x, s.at.z, s.at.yaw || 0);
    rank = level < 3 ? 'Rookie' : level < 6 ? 'Penghantar' : level < 10 ? 'Ketua Kurier' : 'Legenda Kurier';
  } catch (e) { /* ignore */ }
}
setInterval(saveGame, 10000);
addEventListener('beforeunload', saveGame);
const camPos = new THREE.Vector3(0, 5, 10);
let camYaw = 0;

// ---------- INPUT ----------
const keys = {};
const touch = { up: false, down: false, left: false, right: false, brake: false, enter: false, exit: false };
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyQ') exitVehicle();
  if (e.code === 'KeyV') toggleView();
  if (e.code === 'KeyH') { audio.horn(); active.horn = 0.3; }
  if (e.code === 'KeyR') respawn();
  if (e.code === 'Digit1') switchVehicle('bike');
  if (e.code === 'Digit2') switchVehicle('van');
  if (e.code === 'Digit3') switchVehicle('truck');
  if (e.code === 'Enter') interact();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });

// touch buttons
document.querySelectorAll('[data-k]').forEach(el => {
  const k = el.dataset.k;
  const on = (ev) => { ev.preventDefault(); touch[k] = true; el.classList.add('on'); if (k === 'enter') interact(); if (k === 'exit') exitVehicle(); };
  const off = (ev) => { ev.preventDefault(); touch[k] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
});

// ---------- UI ----------
function toast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), ms);
}
function setMode(m) {
  mode = m;
  active.pivot.visible = (m === 'drive');
  player.model.visible = (m === 'walk');
}
function switchVehicle(type) {
  if (state !== 'play' || type === activeType) return;
  mountVehicle(type);
}
function mountVehicle(type) {
  const v = vehicles[type];
  const d = Math.hypot(player.x - v.x, player.z - v.z);
  if (d > 8 && mode === 'walk') {
    // jauh — hantar pemain ke kenderaan
    player.place(v.x, v.z, v.yaw);
  }
  active = v;
  activeType = type;
  setMode('drive');
  toast('Menunggang ' + active.spec.name);
}
function exitVehicle() {
  if (state !== 'play' || mode !== 'drive') return;
  const v = active;
  const left = { x: Math.cos(v.yaw), z: -Math.sin(v.yaw) };
  let px = v.x + left.x * 2.2, pz = v.z + left.z * 2.2;
  if (world.collide(px, pz, 0.7, 0.7)) { px = v.x - left.x * 2.2; pz = v.z - left.z * 2.2; }
  if (world.collide(px, pz, 0.7, 0.7)) { px = v.x; pz = v.z; }
  player.place(px, pz, v.yaw);
  setMode('walk');
  if (currentDrop && !currentDrop.delivered) {
    const d = Math.hypot(px - currentDrop.dest.door.x, pz - currentDrop.dest.door.z);
    if (d < 40) toast('Jalan ke pintu rumah pelanggan');
  }
}
function respawn() {
  if (state !== 'play') return;
  if (mode === 'drive') {
    // snap to nearest road centre
    const P = CFG.PITCH;
    const i = Math.round(active.x / P), k = Math.round(active.z / P);
    const cands = [[i * P, active.z], [active.x, k * P], [i * P, k * P]];
    let best = cands[0], bd = 1e9;
    for (const c of cands) { const d = Math.hypot(c[0] - active.x, c[1] - active.z); if (d < bd) { bd = d; best = c; } }
    active.place(clamp(best[0], 0, CFG.MAX), clamp(best[1], 0, CFG.MAX), active.yaw);
    toast('Kenderaan ditarik ke jalan');
  } else {
    player.place(clamp(player.x, 0, CFG.MAX), clamp(player.z, 0, CFG.MAX), player.yaw);
  }
}
function toggleView() {
  view = view === 'third' ? 'first' : 'third';
  toast(view === 'first' ? 'Pandangan orang pertama' : 'Pandangan orang ketiga');
}

function interact() {
  if (state !== 'play') return;
  // 0) naik kenderaan berdekatan
  if (mode === 'walk') {
    let best = null, bd = 6.5;
    for (const k in vehicles) {
      const v = vehicles[k];
      const d = Math.hypot(player.x - v.x, player.z - v.z);
      if (d < bd) { bd = d; best = k; }
    }
    if (best) { mountVehicle(best); return; }
  }
  // 1) ambil parcel di hub
  if (pickup && !inParcel && !carrying && !order) {
    const d = Math.hypot(player.x - pickup.pos.x, player.z - pickup.pos.z);
    if (d < 6) { pickup.parcel.visible = false; carrying = true; player.parcel.visible = true; toast('Parcel diambil. Naik motosikal.'); audio.blip(660); return; }
  }
  // 1b) ambil parcel dari kenderaan
  if (!carrying && !inParcel && !order && mode === 'walk') {
    const d = Math.hypot(player.x - active.x, player.z - active.z);
    if (d < 5 && activeType === 'bike') { carrying = true; player.parcel.visible = true; toast('Parcel diambil dari kotak.'); audio.blip(660); return; }
  }
  // 2) mula penghantaran
  if (pickup && carrying && !order) {
    const d = Math.hypot(player.x - pickup.pos.x, player.z - pickup.pos.z);
    if (d < 6) { startDelivery(); return; }
  }
  // 3) sahkan penghantaran
  if (currentDrop && !currentDrop.delivered && carrying && currentDrop.inZone) {
    const d = Math.hypot(player.x - currentDrop.npc.group.position.x, player.z - currentDrop.npc.group.position.z);
    if (d < 5) { completeDelivery(); return; }
  }
}

function startDelivery() {
  const dest = findDest();
  const npc = makeNPC('customer');
  npc.group.position.set(dest.door.x, 0.3, dest.door.z);
  npc.group.rotation.y = dest.rot + Math.PI;
  scene.add(npc.group);
  const parcel = makeParcel();
  parcel.position.set(dest.door.x, 1.1, dest.door.z);
  parcel.visible = false;
  scene.add(parcel);
  order = {
    dest,
    timeLeft: 170,
    marker: addMarker(dest.door.x, dest.door.z),
    dist: Math.hypot(dest.door.x - player.x, dest.door.z - player.z),
  };
  currentDrop = { dest, npc, parcel, delivered: false, inZone: false };
  $('orderTitle').textContent = 'Hantar parcel ke rumah ini';
  $('orderAddr').textContent = `Zon ${'ABCD'[Math.floor(dest.x / CFG.PITCH) % 4]}${Math.floor(dest.z / CFG.PITCH)} · ~${Math.round(order.dist)} m`;
  $('orderTime').textContent = '2:50';
  $('orderPanel').classList.add('show');
  toast('Misi bermula — ikut anak panah hijau');
  audio.blip(880, 0.15, 'triangle', 0.12);
}

function completeDelivery() {
  const base = 25, distBonus = Math.round(order.dist * 0.05);
  const late = order.timeLeft <= 0 ? -8 : 0;
  const damagePen = Math.round(active.damage * 20);
  const pay = Math.max(8, base + distBonus + late - damagePen);
  money += pay; orders++;
  if (late === 0) onTime++;
  xp += 30;
  if (xp >= 100) { xp -= 100; level++; }
  rank = level < 3 ? 'Rookie' : level < 6 ? 'Penghantar' : level < 10 ? 'Ketua Kurier' : 'Legenda Kurier';
  currentDrop.delivered = true;
  currentDrop.parcel.visible = true;
  currentDrop.npc.group.visible = false;
  carrying = false;
  $('orderTitle').textContent = 'Dihantar! +' + moneyFmt(pay);
  $('orderAddr').textContent = (late ? 'Lewat' : 'Tepat masa') + (damagePen ? ' · kerosakan -RM' + damagePen : '');
  $('orderTime').textContent = '0:00';
  $('orderPanel').classList.remove('show');
  $('fxFlash').classList.add('go');
  setTimeout(() => $('fxFlash').classList.remove('go'), 700);
  toast(`Parcel dihantar! +${moneyFmt(pay)} · XP +30`);
  audio.blip(1040, 0.2, 'triangle', 0.14);
  setTimeout(() => {
    removeMarker(order.marker);
    scene.remove(currentDrop.npc.group); scene.remove(currentDrop.npc.parcel || null);
    for (const k in vehicles) { vehicles[k].damage = 0; }
    currentDrop = null; order = null;
    carrying = false; inParcel = false; player.parcel.visible = false;
    pickup = spawnPickup();
    $('orderTitle').textContent = 'Ambil parcel di hub';
    $('orderAddr').textContent = 'Tekan E untuk ambil parcel';
    $('orderTime').textContent = '—';
    $('orderPanel').classList.add('show');
  }, 1800);
}

function failDelivery(reason) {
  toast('Gagal: ' + reason);
  order = null;
  removeMarker(currentDrop.marker);
  if (currentDrop.npc) scene.remove(currentDrop.npc.group);
  scene.remove(currentDrop.npc.parcel);
  carrying = false;
  currentDrop = null;
  $('orderPanel').classList.remove('show');
  pickup = spawnPickup();
}

function startGame() {
  $('menu').classList.remove('show');
  $('hud').classList.add('show');
  $('touch').classList.add('show');
  state = 'play';
  audio.start();
  loadGame();
  $('orderPanel').classList.add('show');
}

// ---------- LOOP ----------
let last = performance.now();
let frameCount = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  frameCount++;

  if (state === 'play') {
    // kitaran hari: 1 hari = 4 minit; jam 06:00 = siang, 18:00 = malam
    dayT = (dayT + dt / 240) % 1;
    night = clamp(-Math.cos(dayT * Math.PI * 2) * 1.1, 0, 1);
    world.setNight(night);
    world.night = night;

    const input = {
      throttle: (keys.KeyW || keys.ArrowUp || touch.up) ? 1 : 0,
      brake: (keys.KeyS || keys.ArrowDown || touch.brake) ? 1 : 0,
      steer: ((keys.KeyD || keys.ArrowRight || touch.right) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft || touch.left) ? 1 : 0),
    };

    if (mode === 'drive') {
      if (input.steer < 0) active.indicator = -1; else if (input.steer > 0) active.indicator = 1;
      active.update(dt, input, world);
      active.indicator = Math.abs(active.steer) > 0.08 ? Math.sign(-active.steer) * 0 + (input.steer > 0 ? 1 : input.steer < 0 ? -1 : 0) : 0;
    } else {
      player.update(dt, {
        fwd: (keys.KeyW || keys.ArrowUp || touch.up) ? 1 : 0,
        back: (keys.KeyS || keys.ArrowDown || touch.down) ? 1 : 0,
        left: (keys.KeyA || keys.ArrowLeft || touch.left) ? 1 : 0,
        right: (keys.KeyD || keys.ArrowRight || touch.right) ? 1 : 0,
      }, { collide: (x, z, w, d) => circleCollide(x, z, 0.55) });
      // keep pedestrian inside bounds
      player.x = clamp(player.x, world.bounds.min + 2, world.bounds.max - 2);
      player.z = clamp(player.z, world.bounds.min + 2, world.bounds.max - 2);
    }

    traffic.update(dt, time, mode === 'drive' ? active : player);
    traffic.updatePeds(dt);

    // petrol
    const px = mode === 'drive' ? active.x : player.x;
    const pz = mode === 'drive' ? active.z : player.z;
    inPetrol = pointInPetrol(px, pz);
    if (inPetrol && mode === 'drive' && active.fuel < 1) {
      active.fuel = Math.min(1, active.fuel + dt * 0.08);
      if (active.fuel >= 1) toast('Tangki penuh');
    }

    // parcel visuals
    if (pickup && pickup.parcel.visible === false && !carrying && !order) {
      // parcel diambil tetapi pemain belum mula misi
    }
    if (mode === 'walk' && carrying) player.parcel.visible = true;
    if (mode === 'drive') player.parcel.visible = false;

    // pickup proximity
    nearPickup = pickup && Math.hypot(player.x - pickup.pos.x, player.z - pickup.pos.z) < 7 && mode === 'walk';

    // order timer + zone
    if (currentDrop && !currentDrop.delivered) {
      order.timeLeft -= dt;
      if (order.timeLeft <= 0) { failDelivery('masa tamat'); }
      else {
        currentDrop.inZone = Math.hypot(player.x - currentDrop.dest.door.x, player.z - currentDrop.dest.door.z) < 30;
        if (!carrying && mode === 'walk' && currentDrop.inZone) toast('Ambil parcel dari kenderaan (E)');
        $('orderTime').textContent = `${Math.floor(order.timeLeft / 60)}:${String(Math.floor(order.timeLeft % 60)).padStart(2, '0')}`;
        const remain = Math.hypot(currentDrop.dest.door.x - px, currentDrop.dest.door.z - pz);
        $('orderAddr').textContent = `Zon ${'ABCD'[Math.floor(currentDrop.dest.x / CFG.PITCH) % 4]}${Math.floor(currentDrop.dest.z / CFG.PITCH)} · ${Math.round(remain)} m`;
      }
    }

    // weather
    weather.update(dt, camera.position);
    world.wet(weather.rain > 0.3);
    audio.setRain(weather.rain);
    audio.update(mode === 'drive' ? active.speed : 0, mode === 'drive' ? input.throttle : 0, night);

    updateHUD(dt, night);
  }

  // camera follow
  const targetPos = mode === 'drive' ? new THREE.Vector3(active.x, 0.3, active.z) : new THREE.Vector3(player.x, 0.3, player.z);
  const yaw = mode === 'drive' ? active.yaw : player.yaw;
  let want;
  if (view === 'first') {
    want = new THREE.Vector3(targetPos.x + Math.sin(yaw) * 0.35, (mode === 'drive' ? active.spec.camH : 1.55), targetPos.z + Math.cos(yaw) * 0.35);
  } else {
    want = new THREE.Vector3(targetPos.x - Math.sin(yaw) * 8.5, (mode === 'drive' ? active.spec.camH + 2.4 : 3.4), targetPos.z - Math.cos(yaw) * 8.5);
  }
  camPos.lerp(want, Math.min(1, dt * 6));
  if (state !== 'play') camPos.lerp(new THREE.Vector3(hub.x, 26, hub.z + 40), Math.min(1, dt * 2));
  camera.position.copy(camPos);
  const look = view === 'first'
    ? new THREE.Vector3(camera.position.x + Math.sin(yaw) * 8, camera.position.y - 0.4, camera.position.z + Math.cos(yaw) * 8)
    : new THREE.Vector3(targetPos.x + Math.sin(yaw) * 4, 1.4, targetPos.z + Math.cos(yaw) * 4);
  camera.lookAt(look);

  renderer.render(scene, camera);
}

function updateHUD(dt, night) {
  const sp = mode === 'drive' ? active.speed : 0;
  $('spd').textContent = Math.round(Math.abs(sp) * 3.6);
  $('speedbar').style.width = Math.min(100, Math.abs(sp) / VEH[activeType].maxSpeed * 100) + '%';
  $('fuelbar').style.width = (active.fuel * 100) + '%';
  $('fuelbar').className = active.fuel < 0.2 ? 'bar fuel low' : 'bar fuel';
  $('dmgbar').style.width = (active.damage * 100) + '%';
  $('money').textContent = moneyFmt(money);
  $('level').textContent = 'Lv ' + level + ' · ' + rank;
  $('xptxt').textContent = xp + '/100';
  $('xpbar').style.width = xp + '%';
  $('orders').textContent = orders;
  $('ontime').textContent = onTime;
  const hh = (dayT * 24 + 6) % 24;
  $('clock').textContent = `${String(Math.floor(hh)).padStart(2, '0')}:${String(Math.floor((hh % 1) * 60)).padStart(2, '0')}`;
  $('vehname').textContent = mode === 'drive' ? active.spec.name : 'Berjalan kaki';
  $('hint').textContent = mode === 'walk'
    ? (nearPickup ? 'E — ambil parcel' : currentDrop && currentDrop.inZone && carrying ? 'Jalan ke pintu, tekan E untuk hantar' : 'Q — naik kenderaan · V — pandangan')
    : (carrying ? 'Bawa parcel ke anak panah hijau · E — turun · V — pandangan' : 'WASD memandu · S brek · E turun · V pandangan · H hon');
  // minimap
  drawMinimap();
  // arrow to target
  drawArrow();
}

const mm = $('minimap');
const mctx = mm.getContext('2d');
function drawMinimap() {
  const W = mm.width, H = mm.height;
  const B = world.bounds;
  const sc = W / (B.max - B.min);
  mctx.clearRect(0, 0, W, H);
  mctx.fillStyle = 'rgba(10,14,18,0.85)';
  mctx.fillRect(0, 0, W, H);
  const P = CFG.PITCH, RW = CFG.ROAD_W;
  mctx.strokeStyle = 'rgba(120,140,150,0.7)';
  mctx.lineWidth = Math.max(1.5, RW * sc);
  for (let i = 0; i <= CFG.N; i++) {
    const p = (i * P - B.min) * sc;
    mctx.beginPath(); mctx.moveTo(p, 0); mctx.lineTo(p, H); mctx.stroke();
    mctx.beginPath(); mctx.moveTo(0, p); mctx.lineTo(W, p); mctx.stroke();
  }
  const px = mode === 'drive' ? active.x : player.x;
  const pz = mode === 'drive' ? active.z : player.z;
  const cx = (px - B.min) * sc, cz = (pz - B.min) * sc;
  // hub
  mctx.fillStyle = '#1f9d55';
  mctx.fillRect((hub.x - B.min) * sc - 3, (hub.z - B.min) * sc - 3, 6, 6);
  // dest
  if (currentDrop) {
    const dx = (currentDrop.dest.door.x - B.min) * sc, dz = (currentDrop.dest.door.z - B.min) * sc;
    mctx.fillStyle = '#00ff88';
    mctx.beginPath(); mctx.arc(dx, dz, 3.5, 0, 7); mctx.fill();
  }
  // petrol
  mctx.fillStyle = '#ff9d2e';
  for (const p of world.petrol) { mctx.beginPath(); mctx.arc((p.x - B.min) * sc, (p.z - B.min) * sc, 2.5, 0, 7); mctx.fill(); }
  // player
  mctx.save(); mctx.translate(cx, cz); mctx.rotate(-(mode === 'drive' ? active.yaw : player.yaw));
  mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4, 5); mctx.lineTo(-4, 5); mctx.closePath(); mctx.fill();
  mctx.restore();
}

const arr = $('arrow');
const actx = arr.getContext('2d');
function drawArrow() {
  const W = arr.width, H = arr.height;
  actx.clearRect(0, 0, W, H);
  let tx, tz;
  if (currentDrop) { tx = currentDrop.dest.door.x; tz = currentDrop.dest.door.z; }
  else { tx = hub.x; tz = hub.z; }
  const px = mode === 'drive' ? active.x : player.x;
  const pz = mode === 'drive' ? active.z : player.z;
  const yaw = mode === 'drive' ? active.yaw : player.yaw;
  const dx = tx - px, dz = tz - pz;
  const dist = Math.hypot(dx, dz);
  const ang = Math.atan2(dx, dz) - yaw; // 0 = forward
  actx.save();
  actx.translate(W / 2, H / 2);
  actx.rotate(-ang);
  actx.fillStyle = currentDrop ? '#00ff88' : '#1f9d55';
  actx.beginPath();
  actx.moveTo(0, -H * 0.42);
  actx.lineTo(W * 0.28, H * 0.15);
  actx.lineTo(0, 0);
  actx.lineTo(-W * 0.28, H * 0.15);
  actx.closePath(); actx.fill();
  actx.restore();
  $('arrowDist').textContent = Math.round(dist) + ' m';
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  mm.width = mm.clientWidth * dpr; mm.height = mm.clientHeight * dpr;
  arr.width = arr.clientWidth * dpr; arr.height = arr.clientHeight * dpr;
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  actx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

$('btnStart').addEventListener('click', () => { startGame(); });
$('menu').addEventListener('click', (e) => { if (e.target.id === 'menu') startGame(); });

// PWA: daftar service worker
if ('serviceWorker' in navigator) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// debug hooks
window.__game = {
  state, world, traffic, vehicles, camera, scene, renderer,
  get player() { return player; },
  get active() { return active; },
  get activeType() { return activeType; },
  get mode() { return mode; },
  get frames() { return frameCount; },
  setActive(type) { active.place(0, 0, 0); active = vehicles[type]; activeType = type; },
  press(k) { keys[k] = true; },
  release(k) { keys[k] = false; },
  interact, exitVehicle, switchVehicle, startDelivery, completeDelivery,
  forceCarry(v) { carrying = v; player.parcel.visible = v; },
  setDay(v) { dayT = v; },
  setRain(v) { weather.rain = v; weather.target = v; weather.timer = 9999; },
  get money() { return money; },
  get order() { return order; },
  get currentDrop() { return currentDrop; },
  get carrying() { return carrying; },
  get inPetrol() { return inPetrol; },
  get night() { return night; },
  get weather() { return weather; },
  startGame,
};
pickup = spawnPickup();
$('orderTitle').textContent = 'Ambil parcel di hub';
$('orderAddr').textContent = 'Tekan E untuk ambil parcel';
$('orderTime').textContent = '—';
requestAnimationFrame(frame);
