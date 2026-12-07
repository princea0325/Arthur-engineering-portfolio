// Service worker test: updates arrive, and the app works offline.
// Runs a small web server on localhost INSIDE this script (service workers need
// https or localhost), then drives Chromium against it.
// Run:  node fitness-tracker/tests/sw-test.cjs
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let versionOverride = null; // pretend a new version was published

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  let body = fs.readFileSync(file);
  if (rel === 'js/version.js' && versionOverride) body = `export const APP_VERSION = '${versionOverride}';\n`;
  // Like GitHub Pages: let browsers reuse files for 10 minutes.
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
  res.end(body);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://localhost:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  const context = await browser.newContext();
  let page = await context.newPage();
  // Note: no context.route() here — Playwright turns OFF the browser cache when routing is on,
  // and this test is all about the cache. Outside requests (weather, food) simply fail; that's fine.

  const results = [];
  const check = (name, ok) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
  const settingsVersion = async () => {
    await page.goto(base + '#settings');
    await page.waitForSelector('#app-version');
    return page.textContent('#app-version');
  };

  await page.goto(base);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 }).catch(() => {});
  await page.reload();
  check('Service worker installs and controls the app', await page.evaluate(() => !!navigator.serviceWorker.controller));
  const v1 = await settingsVersion();
  check('Settings shows the app version', v1.includes('FitTrack version'));

  // Publish a "new version" while the browser still has the old file cached for 10 minutes.
  // Then "close and reopen the app": a brand-new tab opening the link (NOT a reload —
  // reloads make browsers double-check files, but a fresh launch from the home screen doesn't).
  versionOverride = 'TEST-NEW-VERSION';
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(base + '#settings');
  await reopened.waitForSelector('#app-version');
  check('After an update, reopening the app loads the new version (no stale cache)',
    (await reopened.textContent('#app-version')).includes('TEST-NEW-VERSION'));
  page = reopened;

  // Go offline: the app should still open from the saved copies.
  await context.setOffline(true);
  await page.goto(base);
  await page.waitForSelector('.ring-num', { timeout: 5000 }).catch(() => {});
  check('App still opens with no internet', await page.isVisible('.ring-num'));
  await page.click('a[data-tab="food"]');
  await page.click('[data-food-mode="recipes"]');
  check('Recipes work offline too', await page.isVisible('.recipe-card'));
  await context.setOffline(false);

  await browser.close();
  server.close();
  const failed = results.filter(r => !r).length;
  console.log(failed ? `\n${failed} service worker check(s) FAILED` : '\nAll service worker checks passed ✔');
  process.exit(failed ? 1 : 0);
})();
