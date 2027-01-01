// Uji game dalam Chrome headless: tiada error, enjin bergerak, trafik jalan
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(process.cwd());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/`;
console.log('server', url);

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio'],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('requestfailed', r => errors.push('REQFAIL: ' + r.url() + ' ' + (r.failure()?.errorText || '')));

await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => window.__game, { timeout: 60000 });
await page.evaluate(() => window.__game.startGame());
await new Promise(r => setTimeout(r, 1500));

// drive forward 3 seconds
await page.evaluate(() => window.__game.press('KeyW'));
await new Promise(r => setTimeout(r, 3000));
await page.evaluate(() => window.__game.press('KeyD'));
await new Promise(r => setTimeout(r, 1500));
await page.evaluate(() => { window.__game.release('KeyW'); window.__game.release('KeyD'); });

const st = await page.evaluate(() => {
  const g = window.__game;
  const a = g.active;
  const cars = g.traffic.cars;
  const moving = cars.filter(c => c.speed > 0.5).length;
  const peds = g.traffic.peds;
  return {
    frames: g.frames,
    bike: { x: +a.x.toFixed(2), z: +a.z.toFixed(2), yaw: +a.yaw.toFixed(2), speed: +a.speed.toFixed(2), fuel: +a.fuel.toFixed(3) },
    activeType: g.activeType,
    cars: cars.length, carsMoving: moving,
    peds: peds.length,
    colliders: g.world.colliders.length,
    dests: g.world.destinations.length,
    lights: g.world.signaled.size,
    night: +g.night.toFixed(2),
    weather: +g.weather.rain.toFixed(2),
    money: g.money,
    mode: g.mode,
  };
});
console.log(JSON.stringify(st, null, 2));

await page.screenshot({ path: 'tools/shot1.png' });

// test: parcel flow via API
const flow = await page.evaluate(() => {
  const g = window.__game;
  const p = g.player;
  // walk mode at hub
  g.exitVehicle();
  const hub = g.world.hub;
  p.place(hub.x, hub.z, 0);
  g.interact();          // pick parcel
  const carrying = g.carrying;
  g.interact();          // start delivery
  const hasOrder = !!g.order;
  const dest = g.order ? { x: g.order.dest.door.x, z: g.order.dest.door.z } : null;
  return { carrying, hasOrder, dest };
});
console.log('flow1', JSON.stringify(flow));

// teleport near destination, complete
const flow2 = await page.evaluate(() => {
  const g = window.__game;
  const d = g.order.dest.door;
  g.player.place(d.x, d.z, 0);
  // force zone refresh by ticking
  return { at: { x: g.player.x, z: g.player.z } };
});
await new Promise(r => setTimeout(r, 600));
const flow3 = await page.evaluate(() => {
  const g = window.__game;
  g.interact();
  return { money: g.money, orders: g.currentDrop ? g.currentDrop.delivered : null };
});
console.log('flow3', JSON.stringify(flow3));

// vehicle switching + first person + night
await page.evaluate(() => {
  const g = window.__game;
  g.switchVehicle('van');
  g.press('KeyV');
});
await new Promise(r => setTimeout(r, 500));
await page.screenshot({ path: 'tools/shot2.png' });

const errFinal = errors.filter(e => !/favicon/.test(e));
console.log('ERRORS:', errFinal.length ? errFinal.join('\n') : 'NONE');

await browser.close();
server.close();
process.exit(errFinal.length ? 1 : 0);
