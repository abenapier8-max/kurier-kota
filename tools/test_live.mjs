import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  defaultViewport: { width: 1280, height: 720 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
page.on('requestfailed', r => errs.push('REQFAIL ' + r.url()));

await page.goto('https://abenapier8-max.github.io/kurier-kota/', { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.__game, { timeout: 90000 });
await page.evaluate(() => window.__game.startGame());
await new Promise(r => setTimeout(r, 2500));
const f1 = await page.evaluate(() => window.__game.frames);
await page.evaluate(() => window.__game.press('KeyW'));
await new Promise(r => setTimeout(r, 3000));
await page.evaluate(() => window.__game.release('KeyW'));
const r = await page.evaluate(() => {
  const g = window.__game;
  return {
    frames: g.frames,
    speed: +g.active.speed.toFixed(2),
    pos: [+g.active.x.toFixed(1), +g.active.z.toFixed(1)],
    cars: g.traffic.cars.length,
    carsMoving: g.traffic.cars.filter(c => c.speed > 1).length,
    money: g.money,
    sw: !!navigator.serviceWorker,
  };
});
await page.screenshot({ path: 'tools/shot_live.png' });
console.log(JSON.stringify({ f1, ...r, errs }, null, 2));
await browser.close();
