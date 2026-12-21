// Renders the source images @capacitor/assets turns into the Android and iOS
// app icons and splash screens. Output goes to assets/.
// Usage: node scripts/make-native-assets.cjs && npx @capacitor/assets generate
// (uses the pre-installed Playwright Chromium)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'assets');
fs.mkdirSync(out, { recursive: true });

const NAVY = '#0A231C';
// The glyph from public/icon-maskable.svg: ring, tide curve, low-water dot.
const glyph =
  '<circle cx="256" cy="256" r="150" fill="none" stroke="#D4B26A" stroke-width="7"/>' +
  '<path d="M140 272c31 0 31-52 62-52s31 78 54 78 31-78 54-78 31 52 62 52" fill="none" stroke="#8ED9CF" stroke-width="13" stroke-linecap="round"/>' +
  '<circle cx="256" cy="298" r="13" fill="#D4B26A"/>';

const svg = (size, { bg, glyphScale = 1 }) => {
  const g = 512 * glyphScale;
  const off = (size - g) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    (bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : '') +
    `<g transform="translate(${off} ${off}) scale(${glyphScale})">${glyph}</g></svg>`;
};

const jobs = [
  // Square, full bleed: iOS rounds the corners itself.
  ['icon-only.png', 1024, { bg: NAVY, glyphScale: 2.2 }],
  // Android adaptive icon layers: the glyph stays inside the 66/108 safe circle.
  ['icon-foreground.png', 1024, { glyphScale: 2 }],
  ['icon-background.png', 1024, { bg: NAVY, glyphScale: 0 }],
  ['splash.png', 2732, { bg: NAVY, glyphScale: 1.6 }],
  ['splash-dark.png', 2732, { bg: NAVY, glyphScale: 1.6 }],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, size, opts] of jobs) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg(size, opts)}</body></html>`);
    await page.screenshot({ path: path.join(out, name), omitBackground: !opts.bg, clip: { x: 0, y: 0, width: size, height: size } });
    console.log('wrote assets/' + name);
  }
  await browser.close();
})();
