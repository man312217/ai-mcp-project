const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [,, mode = 'preview', w = '1920', frames = '90'] = process.argv;
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const W = +w, H = Math.round(W * 9 / 16);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', m => console.log('console:', m.text())); page.on('pageerror', e => console.log('err:', e.message));
  await page.goto(`http://localhost:8765/index.html?w=${W}`);
  await page.waitForFunction('window.ready === true', null, { timeout: 60000 });
  const out = path.join(__dirname, mode === 'preview' ? 'preview' : 'frames'); fs.mkdirSync(out, { recursive: true });
  const ts = mode === 'preview' ? [0, 0.35, 0.65, 0.85, 1] : [...Array(+frames).keys()].map(i => i / (+frames - 1));
  for (let i = 0; i < ts.length; i++) {
    const t0 = Date.now();
    const data = await page.evaluate(t => { window.renderAt(t); return document.querySelector('canvas').toDataURL('image/png'); }, ts[i]);
    fs.writeFileSync(path.join(out, `f${String(i).padStart(4, '0')}.png`), Buffer.from(data.split(',')[1], 'base64'));
    if (i % 10 === 0) console.log('frame', i, Date.now() - t0, 'ms');
  }
  await browser.close();
})();
