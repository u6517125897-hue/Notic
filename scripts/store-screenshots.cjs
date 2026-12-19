// Store screenshots from the real app with live forecast data (Agadir).
// Usage: npm run build && npx vite preview --port 4173 &   then
//        node scripts/store-screenshots.cjs [http://localhost:4173/]
// Writes store/screenshots/<device>/NN-<screen>.png and store/play-feature-graphic.png.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const url = process.argv[2] || 'http://localhost:4173/';
// Today at 10:30 UTC (morning in Agadir) unless SHOT_TIME is given, e.g. SHOT_TIME=2027-01-05T10:30:00Z.
const SHOT_TIME = new Date(process.env.SHOT_TIME || new Date().toISOString().slice(0, 10) + 'T10:30:00Z');
const out = path.join(__dirname, '..', 'store');

// Pixel sizes the stores accept: App Store 6.9" iPhone and 13" iPad, Google Play phone (9:16).
const DEVICES = [
  { dir: 'iphone-6.9', viewport: { width: 430, height: 932 }, scale: 3, mobile: true },
  { dir: 'ipad-13', viewport: { width: 1032, height: 1376 }, scale: 2, mobile: true },
  { dir: 'android-phone', viewport: { width: 360, height: 640 }, scale: 3, mobile: true },
];

const SHOTS = [
  ['overview', async (p) => nav(p, 'Overview')],
  ['tides', async (p) => nav(p, 'Tides')],
  ['planner', async (p) => nav(p, 'Planner')],
  ['charts', async (p) => { await nav(p, 'Marine'); await p.getByRole('tab', { name: 'Charts' }).click(); }],
  ['surf', async (p) => { await nav(p, 'Marine'); await p.getByRole('tab', { name: 'Surf' }).click(); }],
  ['fishing', async (p) => { await nav(p, 'Marine'); await p.getByRole('tab', { name: 'Fishing' }).click(); }],
];

async function nav(p, label) {
  await p.locator('nav.rail').getByRole('button', { name: label }).click();
}

async function settle(p) {
  await p.waitForLoadState('networkidle').catch(() => undefined);
  await p.waitForTimeout(1200);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(200);
}

(async () => {
  const browser = await chromium.launch();
  for (const d of DEVICES) {
    const dir = path.join(out, 'screenshots', d.dir);
    fs.mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.scale, isMobile: d.mobile, hasTouch: true, timezoneId: 'Africa/Casablanca', locale: 'en-GB' });
    const p = await ctx.newPage();
    // Daytime in Agadir, so the surf and fishing views show daylight ratings.
    // The forecast data is still live; only the app's clock is moved forward.
    await p.clock.setSystemTime(SHOT_TIME);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(url);
    await p.getByRole('button', { name: 'Agadir, Morocco' }).click();
    await p.locator('.loc-name', { hasText: 'Agadir' }).waitFor({ timeout: 30000 });
    await settle(p);
    let i = 1;
    for (const [name, go] of SHOTS) {
      await go(p);
      await settle(p);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) console.log(`WARNING ${d.dir} ${name}: page is ${over}px wider than the screen`);
      const file = path.join(dir, `${String(i++).padStart(2, '0')}-${name}.png`);
      await p.screenshot({ path: file });
      console.log('wrote', path.relative(out, file));
    }
    if (errors.length) console.log(d.dir, 'page errors:', errors);
    await ctx.close();
  }

  // Google Play feature graphic, 1024 × 500.
  const p = await browser.newPage({ viewport: { width: 1024, height: 500 } });
  const icon = fs.readFileSync(path.join(__dirname, '..', 'public', 'icon-maskable.svg'), 'utf8').replace(/<rect[^>]*\/>/, '').replace('<svg ', '<svg width="300" height="300" ');
  await p.setContent(`<html><body style="margin:0;width:1024px;height:500px;background:linear-gradient(120deg,#071521 0%,#0B1F2D 60%,#102B3B 100%);display:flex;align-items:center;gap:40px;padding:0 70px;box-sizing:border-box;font-family:Georgia,serif;color:#F4F6F7">
    ${icon}
    <div><div style="font-size:64px;letter-spacing:.5px">Luxury Marine</div>
    <div style="font:500 26px/1.4 -apple-system,Segoe UI,Roboto,sans-serif;color:#AEBBC5;margin-top:14px">When is low tide, how long does it last,<br>and when does the water come back?</div>
    <div style="width:80px;height:3px;background:#D6B779;margin-top:26px"></div></div></body></html>`);
  await p.screenshot({ path: path.join(out, 'play-feature-graphic.png') });
  fs.copyFileSync(path.join(__dirname, '..', 'public', 'icon-512.png'), path.join(out, 'play-icon-512.png'));
  console.log('wrote play-feature-graphic.png, play-icon-512.png');
  await browser.close();
})();
