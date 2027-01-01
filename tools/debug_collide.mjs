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
  defaultViewport: { width: 800, height: 600 },
});
const page = await browser.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game, { timeout: 60000 });

const r = await page.evaluate(() => {
  const g = window.__game;
  const W = g.world;
  const hits = W.colliders.filter(c => 6 > c.x1 && 6 < c.x2 && 40 > c.z1 && 40 < c.z2);
  const near = W.colliders.filter(c => 6 > c.x1 - 6 && 6 < c.x2 + 6 && 40 > c.z1 - 6 && 40 < c.z2 + 6);
  return {
    hits, near: near.slice(0, 5),
    bounds: W.bounds,
    collide: W.collide(6, 40, 1.95, 5.1),
    collideBike: W.collide(6, 40, 0.62, 2.05),
    vehiclePos: Object.fromEntries(Object.keys(g.vehicles).map(k => [k, [g.vehicles[k].x, g.vehicles[k].z]])),
    activeType: g.activeType,
  };
});
console.log(JSON.stringify(r, null, 2));
await browser.close();
server.close();
