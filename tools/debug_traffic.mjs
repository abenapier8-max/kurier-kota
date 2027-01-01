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
  defaultViewport: { width: 600, height: 400 },
});
const page = await browser.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game, { timeout: 60000 });

const r = await page.evaluate(() => {
  const g = window.__game;
  const a = g.active;
  let t = 0; const dt = 1 / 30;
  for (let i = 0; i < 30 * 90; i++) { g.traffic.update(dt, t, a); t += dt; }
  const cars = g.traffic.cars;
  const stuck = cars.filter(c => c.speed < 0.05).map(c => ({
    kind: c.kind, x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), dir: c.dir,
    node: [c.nodeI, c.nodeK], pathLen: c.path.length,
    target: c.path[0] ? [+c.path[0].x.toFixed(1), +c.path[0].z.toFixed(1)] : null,
    maxSpeed: +c.maxSpeed.toFixed(1),
    distToTarget: c.path[0] ? +Math.hypot(c.path[0].x - c.pos.x, c.path[0].z - c.pos.z).toFixed(1) : null,
    yaw: +c.yaw.toFixed(2),
  }));
  // distance from road centreline (should be 3)
  const offs = cars.map(c => {
    const P = 132;
    const i = Math.round(c.pos.x / P), k = Math.round(c.pos.z / P);
    const dx = Math.abs(c.pos.x - i * P), dz = Math.abs(c.pos.z - k * P);
    return Math.min(dx, dz);
  });
  return {
    stuckCount: stuck.length,
    stuck: stuck.slice(0, 8),
    laneOffsetMin: +Math.min(...offs).toFixed(2),
    laneOffsetMax: +Math.max(...offs).toFixed(2),
  };
});
console.log(JSON.stringify(r, null, 2));
await browser.close();
server.close();
