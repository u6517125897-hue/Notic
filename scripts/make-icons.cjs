// Renders the SVG app icons to the PNG sizes iOS and Android expect.
// Usage: node scripts/make-icons.cjs   (uses the pre-installed Playwright Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const pub = path.join(__dirname, '..', 'public');
const jobs = [
  ['icon.svg', 'apple-touch-icon.png', 180, false],
  ['icon.svg', 'icon-192.png', 192, false],
  ['icon.svg', 'icon-512.png', 512, false],
  ['icon-maskable.svg', 'icon-maskable-512.png', 512, true],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [src, out, size, fullBleed] of jobs) {
    let svg = fs.readFileSync(path.join(pub, src), 'utf8');
    // iOS rounds corners itself and shows transparency as black: draw a square, full-bleed background.
    if (!fullBleed) svg = svg.replace(/<rect width="512" height="512" rx="96"/, '<rect width="512" height="512"');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:#0A231C">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(pub, out), omitBackground: false, clip: { x: 0, y: 0, width: size, height: size } });
    console.log('wrote', out);
  }
  await browser.close();
})();
