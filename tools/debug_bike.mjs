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
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--mute-audio'],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game, { timeout: 60000 });
await page.evaluate(() => window.__game.startGame());
await new Promise(r => setTimeout(r, 1000));

const r = await page.evaluate(() => {
  const g = window.__game;
  const a = g.active;
  const hub = g.world.hub;
  const out = { hub: { ...hub }, start: { x: a.x, z: a.z, yaw: a.yaw, speed: a.speed } };
  // probe collide ahead
  out.probeAhead = [];
  for (let d = 0; d <= 30; d += 3) {
    const x = a.x + Math.sin(a.yaw) * d, z = a.z + Math.cos(a.yaw) * d;
    out.probeAhead.push([d, !!g.world.collide(x, z, a.spec.width, a.spec.length)]);
  }
  // find colliders near hub
  out.nearCols = g.world.colliders.filter(c => Math.abs((c.x1 + c.x2) / 2 - hub.x) < 30 && Math.abs((c.z1 + c.z2) / 2 - hub.z) < 30).map(c => ({ ...c }));
  // step simulation manually 60 ticks
  let t = 0;
  for (let i = 0; i < 60; i++) {
    a.update(0.016, { throttle: 1, steer: 0, brake: 0 }, g.world);
  }
  out.afterManual = { x: a.x, z: a.z, speed: a.speed, fuel: a.fuel };
  return out;
});
console.log(JSON.stringify(r, null, 2));
await browser.close();
server.close();
