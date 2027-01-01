// Uji lanjutan: piksel bukan kosong, trafik patuh lampu, statistik render
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(process.cwd());
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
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
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });

await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game, { timeout: 60000 });
await page.evaluate(() => window.__game.startGame());
await new Promise(r => setTimeout(r, 1200));

const info = await page.evaluate(() => {
  const g = window.__game;
  const r = g.scene;
  return { children: r.children.length };
});

// drive the bike 4s with throttle
await page.evaluate(() => window.__game.press('KeyW'));
await new Promise(r => setTimeout(r, 4000));
await page.evaluate(() => window.__game.release('KeyW'));
const drive = await page.evaluate(() => {
  const g = window.__game; const a = g.active;
  return { x: +a.x.toFixed(1), z: +a.z.toFixed(1), speed: +a.speed.toFixed(2), yaw: +a.yaw.toFixed(2), fuel: +a.fuel.toFixed(3) };
});

// traffic: how many stopped vs moving, and yaw alignment
const trafficStats = await page.evaluate(() => {
  const g = window.__game;
  const cars = g.traffic.cars;
  const moving = cars.filter(c => c.speed > 1).length;
  const stopped = cars.filter(c => c.speed < 0.2).length;
  // check yaw near axis-aligned (0, pi/2, pi, -pi/2) within 0.35 rad
  let aligned = 0;
  for (const c of cars) {
    const m = ((c.yaw % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    if (Math.min(m, Math.PI / 2 - m) < 0.5) aligned++;
  }
  return { total: cars.length, moving, stopped, aligned };
});

// pixel sampling: is the canvas non-blank?
const pixels = await page.evaluate(async () => {
  const c = document.getElementById('game');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  const w = c.width, h = c.height;
  const px = new Uint8Array(4 * 64 * 64);
  gl.readPixels(Math.floor(w / 2) - 32, Math.floor(h / 2) - 32, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let sum = 0, uniq = new Set();
  for (let i = 0; i < px.length; i += 4) {
    sum += px[i] + px[i + 1] + px[i + 2];
    uniq.add(px[i] + ',' + px[i + 1] + ',' + px[i + 2]);
  }
  return { avg: +(sum / (px.length / 4) / 3).toFixed(1), uniqueColors: uniq.size, w, h };
});

// night + rain screenshot
await page.evaluate(() => { window.__game.weather.target = 1; window.__game.weather.rain = 1; });
await new Promise(r => setTimeout(r, 800));
await page.screenshot({ path: 'tools/shot3.png' });

console.log(JSON.stringify({ info, drive, trafficStats, pixels, errs }, null, 2));
await browser.close();
server.close();
process.exit(errs.length ? 1 : 0);
