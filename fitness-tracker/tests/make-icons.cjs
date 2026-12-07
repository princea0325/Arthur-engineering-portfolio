// Generates the PNG app icons from an SVG design, using headless Chromium.
// Run:  node fitness-tracker/tests/make-icons.cjs
//
// Why PNGs? iPhones ignore SVG for home-screen icons, and Android prefers PNGs.
// Square, full-bleed backgrounds: the phone rounds the corners itself.
const { chromium } = require('playwright');
const path = require('path');

const OUT = path.join(__dirname, '..', 'icons');

// The dumbbell, drawn on a 512×512 grid. `scale` shrinks it toward the center:
// "maskable" icons need everything important inside the middle ~80% circle.
const icon = (scale = 1) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a7fe6"/><stop offset="1" stop-color="#1557a8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="#fff">
    <rect x="80"  y="206" width="52" height="100" rx="14"/>
    <rect x="132" y="160" width="48" height="192" rx="14"/>
    <rect x="180" y="238" width="152" height="36" rx="12"/>
    <rect x="332" y="160" width="48" height="192" rx="14"/>
    <rect x="380" y="206" width="52" height="100" rx="14"/>
  </g>
</svg>`;

const ICONS = [
  { file: 'apple-touch-icon.png', size: 180, scale: 0.9 },  // iPhone / iPad home screen
  { file: 'icon-192.png', size: 192, scale: 0.9 },          // Android home screen
  { file: 'icon-512.png', size: 512, scale: 0.9 },          // Android splash screen / install
  { file: 'icon-maskable-512.png', size: 512, scale: 0.7 }, // Android adaptive (cropped) icons
];

(async () => {
  const browser = await chromium.launch();
  for (const { file, size, scale } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0">${icon(scale).replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
    await page.screenshot({ path: path.join(OUT, file), clip: { x: 0, y: 0, width: size, height: size } });
    await page.close();
    console.log(`made icons/${file} (${size}×${size})`);
  }
  await browser.close();
})();
