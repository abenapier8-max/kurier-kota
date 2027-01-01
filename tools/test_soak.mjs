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
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  defaultViewport: { width: 900, height: 600 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game, { timeout: 60000 });
await page.evaluate(() => window.__game.startGame());
await new Promise(r => setTimeout(r, 1000));

// simulate 60s of game logic at fixed step inside page (fast)
const res = await page.evaluate(() => {
  const g = window.__game;
  const a = g.active;
  const out = { nan: false, samples: [] };
  let t = 0;
  const dt = 1 / 30;
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 30 * 60; i++) {
    const steer = rnd() < 0.25 ? (rnd() < 0.5 ? 1 : -1) : 0;
    a.update(dt, { throttle: rnd() < 0.8 ? 1 : 0, steer, brake: rnd() < 0.15 ? 1 : 0 }, g.world);
    g.traffic.update(dt, t, a);
    g.traffic.updatePeds(dt);
    t += dt;
    if (Number.isNaN(a.x) || Number.isNaN(a.z) || Number.isNaN(a.yaw) || Number.isNaN(a.speed)) { out.nan = true; break; }
    if (i % 300 === 0) out.samples.push({ t: +(i * dt).toFixed(0), x: +a.x.toFixed(0), z: +a.z.toFixed(0), spd: +a.speed.toFixed(1), dmg: +a.damage.toFixed(2), fuel: +a.fuel.toFixed(3) });
  }
  const cars = g.traffic.cars;
  out.cars = {
    total: cars.length,
    moving: cars.filter(c => c.speed > 1).length,
    stuckAtZero: cars.filter(c => c.speed < 0.05).length,
    nan: cars.filter(c => Number.isNaN(c.pos.x) || Number.isNaN(c.pos.z)).length,
    maxDistFromOrigin: +Math.max(...cars.map(c => Math.hypot(c.pos.x, c.pos.z))).toFixed(0),
  };
  out.peds = {
    total: g.traffic.peds.length,
    nan: g.traffic.peds.filter(p => Number.isNaN(p.x) || Number.isNaN(p.z)).length,
    insideBounds: g.traffic.peds.filter(p => p.x > -20 && p.x < 1080 && p.z > -20 && p.z < 1080).length,
  };
  out.final = { x: +a.x.toFixed(1), z: +a.z.toFixed(1), spd: +a.speed.toFixed(2), fuel: +a.fuel.toFixed(3) };
  return out;
});
console.log(JSON.stringify(res, null, 2));
console.log('ERRORS:', errs.length ? errs.join('\n') : 'NONE');
await browser.close();
server.close();
process.exit(errs.length ? 1 : 0);
