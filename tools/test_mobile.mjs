import puppeteer from 'puppeteer-core';

const browser = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await browser.newPage();
await page.emulate({
  viewport: { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const errs = [];
page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
await page.goto('https://abenapier8-max.github.io/kurier-kota/', { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => window.__game, { timeout: 90000 });
await page.evaluate(() => window.__game.startGame());
await new Promise(r => setTimeout(r, 2000));

// tap the up button via touch
const box = await page.evaluate(() => {
  const b = document.querySelector('[data-k="up"]').getBoundingClientRect();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width };
});
await page.touchscreen.touchStart(box.x, box.y);
await new Promise(r => setTimeout(r, 2500));
await page.touchscreen.touchEnd();
const r = await page.evaluate(() => {
  const g = window.__game;
  return {
    speed: +g.active.speed.toFixed(2),
    pos: [+g.active.x.toFixed(1), +g.active.z.toFixed(1)],
    touchVisible: getComputedStyle(document.getElementById('touch')).display,
    hudVisible: document.getElementById('hud').classList.contains('show'),
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  };
});
await page.screenshot({ path: 'tools/shot_mobile.png' });
console.log(JSON.stringify({ box, ...r, errs }, null, 2));
await browser.close();
