// Uji fizik: kelajuan maksimum, pusing, brek, jarak berhenti
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(process.cwd());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, r));
const port = server.address().port;
const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=800,600', '--mute-audio'],
  defaultViewport: { width: 800, height: 600 },
});
const page = await browser.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game, { timeout: 60000 });

const res = await page.evaluate(() => {
  const g = window.__game;
  const W = g.world;
  const out = {};
  for (const type of ['bike', 'van', 'truck']) {
    // move other vehicles far away so they don't block the test lane
    for (const k in g.vehicles) if (k !== type) g.vehicles[k].place(1000, 1000, 0);
    const v = g.vehicles[type];
    g.setActive(type);
    v.place(6, 40, 0);
    v.fuel = 1;
    let t = 0, vmax = 0;
    for (let i = 0; i < 60 * 20; i++) {
      v.update(1 / 60, { throttle: 1, steer: 0, brake: 0 }, W);
      t += 1 / 60;
      vmax = Math.max(vmax, v.speed);
      if (v.speed > v.spec.maxSpeed * 0.97) break;
    }
    const t100 = t;
    // turn test: 5s of right steer (reset first)
    v.place(6, 40, 0);
    v.fuel = 1;
    for (let i = 0; i < 60 * 3; i++) v.update(1 / 60, { throttle: 1, steer: 0, brake: 0 }, W);
    for (let i = 0; i < 60 * 5; i++) v.update(1 / 60, { throttle: 1, steer: 1, brake: 0 }, W);
    const dyaw = v.yaw;
    // brake test from speed
    v.place(6, 100, 0);
    v.speed = 0;
    v.fuel = 1;
    for (let i = 0; i < 60 * 12; i++) v.update(1 / 60, { throttle: 1, steer: 0, brake: 0 }, W);
    const vBefore = v.speed;
    const zBefore = v.z;
    let bt = 0;
    while (v.speed > 0.5 && bt < 20) { v.update(1 / 60, { throttle: 0, steer: 0, brake: 1 }, W); bt += 1 / 60; }
    out[type] = {
      vmax: +vmax.toFixed(2), maxKmh: +(vmax * 3.6).toFixed(1),
      timeToTop: +t100.toFixed(1),
      yawAfter5sTurn: +dyaw.toFixed(2),
      brakeFrom: +(vBefore * 3.6).toFixed(1),
      brakeDistance: +(Math.abs(v.z - zBefore)).toFixed(1),
      brakeTime: +bt.toFixed(1),
      damage: +v.damage.toFixed(2),
      fuelAfter: +v.fuel.toFixed(3),
    };
  }
  return out;
});
console.log(JSON.stringify(res, null, 2));
await browser.close();
server.close();
