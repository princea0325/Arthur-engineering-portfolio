// End-to-end test: drives the real app in headless Chromium with Playwright.
// External services (weather, food database, OCR library) are replaced with fake responses.
// Run:  node fitness-tracker/tests/browser-test.cjs [screenshot-dir]
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv[2] || path.join(ROOT, 'tests', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

// ---- fake API data ----
const now = new Date(); now.setMinutes(0, 0, 0);
const pad = n => String(n).padStart(2, '0');
const isoHour = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
const hours = Array.from({ length: 48 }, (_, i) => new Date(now.getTime() + (i - 2) * 3600e3));
const forecast = {
  current: { time: isoHour(now), temperature_2m: 41, apparent_temperature: 35, weather_code: 63, wind_speed_10m: 12, precipitation: 0.1 },
  hourly: {
    time: hours.map(isoHour),
    temperature_2m: hours.map((_, i) => 40 + (i % 6)),
    apparent_temperature: hours.map((_, i) => 34 + (i % 6)),
    precipitation_probability: hours.map((_, i) => (i < 6 ? 80 : 10)),
    weather_code: hours.map((_, i) => (i < 6 ? 63 : 2)),
    wind_speed_10m: hours.map(() => 10),
  },
  daily: {
    time: [0, 1, 2, 3, 4].map(i => { const d = new Date(now.getTime() + i * 864e5); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }),
    weather_code: [63, 2, 0, 71, 95], temperature_2m_max: [45, 50, 55, 33, 60], temperature_2m_min: [35, 38, 40, 25, 48],
    precipitation_probability_max: [80, 10, 0, 70, 90], wind_speed_10m_max: [15, 8, 5, 20, 30],
  },
};
const offSearch = { products: [
  { code: '016000275287', product_name: 'Cheerios', brands: 'General Mills', serving_size: '1.5 cup (39 g)', nutriments: { 'energy-kcal_serving': 140, proteins_serving: 5, carbohydrates_serving: 29, fat_serving: 2.5 } },
  { code: '1', product_name: 'Honey Nut Cheerios', brands: 'General Mills', nutriments: { 'energy-kcal_100g': 393, proteins_100g: 7, carbohydrates_100g: 79, fat_100g: 5 } },
]};
const offProduct = { status: 1, product: offSearch.products[0] };
const geo = { results: [
  { name: 'Springfield', admin1: 'Missouri', country_code: 'US', country: 'United States', latitude: 37.2, longitude: -93.3 },
  { name: 'Springfield', admin1: 'Illinois', country_code: 'US', country: 'United States', latitude: 39.8, longitude: -89.6 },
]};
const LABEL_TEXT = 'Nutrition Facts\n2 servings per container\nServing size 1 bar (40g)\nCalories 19O\nTotal Fat 89\nTotal Carbohydrate 249\nProtein 1O9';
const fakeTesseract = `window.Tesseract = { recognize: async (img, lang, opts) => {
  for (const p of [0.25, 0.6, 1]) { opts.logger({ status: 'recognizing text', progress: p }); await new Promise(r => setTimeout(r, 30)); }
  return { data: { text: ${JSON.stringify(LABEL_TEXT)} } };
} };`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // Expected: the test blocks the internet, so the ZXing barcode library can't load and the
  // app falls back to typing the barcode. Ignore that one failed download.
  let expectedFails = 0;
  page.on('requestfailed', r => { if (r.url().includes('zxing')) expectedFails++; });

  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const json = body => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (url.host === 'app.test') {
      const file = path.join(ROOT, url.pathname === '/' ? 'index.html' : url.pathname);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'nope' });
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
    }
    if (url.host === 'api.open-meteo.com') return json(forecast);
    if (url.host === 'geocoding-api.open-meteo.com') return json(geo);
    if (url.host === 'world.openfoodfacts.org' && url.pathname.includes('/product/')) return json(offProduct);
    if (url.host === 'world.openfoodfacts.org') return json(offSearch);
    if (url.href.includes('tesseract')) return route.fulfill({ status: 200, contentType: 'text/javascript', body: fakeTesseract });
    return route.abort();
  });

  const results = [];
  const check = (name, ok) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); };
  const shot = name => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });

  await page.goto('http://app.test/index.html');
  await page.waitForSelector('.hero-num');
  check('Today screen shows calorie target', (await page.textContent('.hero-num')).trim() === '2,360');

  // Weather: search "Springfield, IL" -> Illinois should be ranked first
  await page.click('a[data-tab="weather"]');
  await page.fill('input[name="q"]', 'Springfield, IL');
  await page.click('#place-form button');
  await page.waitForSelector('#place-results button');
  check('Place search ranks the matching state first', (await page.textContent('#place-results button')).includes('Illinois'));
  await page.click('#place-results button');
  await page.waitForSelector('.hours .hour');
  check('Bad-weather warning shown for rain', (await page.textContent('main')).includes('Heads up before you leave'));
  await shot('3-weather');

  // Today with weather
  await page.click('a[data-tab="today"]');
  await page.fill('#quick-weigh input', '268.4');
  await page.click('#quick-weigh button');
  await page.waitForTimeout(100);
  check('Weigh-in updates current weight', (await page.textContent('.stats')).includes('268.4'));
  await shot('1-today');

  // Food: local search + add
  await page.click('a[data-tab="food"]');
  await page.fill('#search', 'chicken breast');
  await page.click('button.result[data-group="local"]');
  await page.fill('#food-form input[name="servings"]', '1.5');
  await page.click('#food-form button[value="add"]');
  await page.waitForTimeout(100);
  check('Food entry added with servings (187 × 1.5 = 281)', (await page.textContent('ul.entries')).includes('281'));

  // Food: online search
  await page.fill('#search', 'cheerios');
  await page.click('#search-form button');
  await page.waitForSelector('button.result[data-group="online"]');
  check('Open Food Facts results listed', (await page.textContent('#results')).includes('Cheerios — General Mills'));
  await page.click('button.result[data-group="online"]');
  await page.click('#food-form button[value="add"]');
  await page.waitForTimeout(100);

  // Food: barcode (camera unavailable in headless -> manual entry path)
  await page.click('#btn-barcode');
  await page.waitForTimeout(300);
  await page.fill('#manual-barcode input', '016000275287');
  await page.click('#manual-barcode button');
  await page.waitForSelector('#food-dialog[open]');
  check('Barcode lookup prefills the product', (await page.inputValue('#food-form input[name="kcal"]')) === '140');
  await page.click('#food-form button[value="cancel"]');

  // Food: nutrition label photo -> OCR (fake) -> parsed values
  const png = path.join(SHOTS, '_label.png');
  await page.screenshot({ path: png, clip: { x: 0, y: 0, width: 50, height: 50 } });
  await page.setInputFiles('#label-file', png);
  await page.waitForSelector('#food-dialog[open]');
  const vals = await page.$$eval('#food-form input', els => Object.fromEntries(els.map(e => [e.name, e.value])));
  check('Label OCR parsed calories 190', vals.kcal === '190');
  check('Label OCR parsed fat 8 / carbs 24 / protein 10', vals.fat === '8' && vals.carbs === '24' && vals.protein === '10');
  await page.fill('#food-form input[name="name"]', 'Protein bar');
  await shot('2b-label-dialog');
  await page.click('#food-form button[value="add"]');
  await page.waitForTimeout(100);
  check('Label-scanned food saved to My foods', (await page.textContent('main')).includes('My foods'));
  await shot('2-food');

  // Deleting one entry removes exactly one (regression test for stacked listeners)
  const before = await page.$$eval('ul.entries li', l => l.length);
  await page.click('[data-del]');
  await page.waitForTimeout(100);
  check('Delete removes exactly one entry', (await page.$$eval('ul.entries li', l => l.length)) === before - 1);

  // Shopping list
  await page.click('a[data-tab="shopping"]');
  await page.fill('input[name="itemName"]', 'Peanut butter');
  await page.click('#add-item button');
  check('Cursor returns to the add box after adding', await page.evaluate(() => document.activeElement.name === 'itemName'));
  await page.fill('input[name="itemName"]', 'bananas');
  await page.fill('input[name="qty"]', '6');
  await page.press('input[name="itemName"]', 'Enter');
  await page.click('button[data-staple="Chicken breast"]');
  await page.click('button[data-staple="Greek yogurt, plain"]');
  const sections = await page.$$eval('.shop-group h3', hs => hs.map(h => h.textContent.split(' (')[0].trim()));
  check('Items grouped in store order', JSON.stringify(sections) === JSON.stringify(['Produce', 'Meat & Seafood', 'Dairy & Eggs', 'Pantry']));
  await page.fill('input[name="itemName"]', 'Bananas');
  await page.click('#add-item button');
  check('Duplicate not added twice', (await page.$$('.shop-item')).length === 4);
  await page.click('.shop-item:has-text("bananas") label');
  await page.click('.shop-item:has-text("Chicken breast") label');
  check('Checking off moves items to "In the cart"', (await page.textContent('main')).includes('2 of 4 in the cart')
    && (await page.$$('.shop-item.checked')).length === 2);
  await page.selectOption('.shop-item:has-text("Peanut butter") select', 'Other');
  check('Item section can be changed', (await page.$$eval('.shop-group h3', hs => hs.map(h => h.textContent))).some(t => t.startsWith('Other')));
  await shot('8-shopping');
  await page.click('#uncheck-all');
  check('Uncheck all resets the list for next trip', (await page.$$('.shop-item.checked')).length === 0);
  await page.click('.shop-item:has-text("Greek yogurt") label');
  await page.click('#clear-checked');
  check('Clear checked removes bought items', (await page.$$('.shop-item')).length === 3);

  // Workout
  await page.click('a[data-tab="workout"]');
  await page.click('button[data-type="cardio"]');
  check('Gym cardio includes sauna cooldown', (await page.textContent('.workout')).includes('Sauna'));
  await page.click('button[data-loc="home"]');
  const homeText = await page.textContent('.workout');
  check('Home cardio in bad weather avoids outdoor walk', !homeText.includes('outdoor walk'));
  await page.click('button[data-type="strength"]');
  await page.click('#mark-done');
  await page.waitForTimeout(100);
  check('Workout can be marked done', (await page.textContent('#mark-done')).includes('Done today'));
  await page.click('button[data-loc="gym"]');
  await page.click('button[data-type="test"]');
  await shot('4-workout');

  // Progress
  await page.click('a[data-tab="progress"]');
  await page.fill('#test-form input[name="pushups"]', '12');
  await page.fill('#test-form input[name="situps"]', '20');
  await page.fill('#test-form input[name="run"]', '19:30');
  await page.click('#test-form button');
  await page.waitForTimeout(100);
  check('Fitness test saved', (await page.textContent('main')).includes('19:30'));
  await page.hover('#weight-chart svg', { position: { x: 300, y: 120 } });
  check('Chart tooltip appears on hover', await page.isVisible('.tooltip'));
  await shot('5-progress');

  // Test-prep reps now follow the logged max (60% of 12 = 7)
  await page.click('a[data-tab="workout"]');
  await page.click('button[data-type="test"]');
  check('Test-prep reps adapt to logged max (4 × 7 push-ups)', (await page.textContent('.workout')).includes('× 7'));

  // Settings
  await page.click('a[href="#settings"]');
  await page.fill('input[name="age"]', '40');
  await page.click('#profile-form button');
  await page.waitForTimeout(100);
  check('Settings change recalculates target', !(await page.textContent('.math')).includes('2,360'));
  await shot('6-settings');

  // Reload: data persists
  await page.reload();
  await page.waitForSelector('main .card');
  await page.click('a[data-tab="progress"]');
  await page.waitForSelector('#weight-chart svg');
  check('Data survives a page reload', (await page.textContent('main')).includes('19:30'));
  await page.click('a[data-tab="shopping"]');
  await page.waitForSelector('#add-item');
  check('Shopping list survives a page reload', (await page.$$('.shop-item')).length === 3);

  // Dark mode screenshot
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.click('a[data-tab="today"]');
  await shot('7-today-dark');

  for (; expectedFails > 0; expectedFails--) {
    const i = errors.indexOf('Failed to load resource: net::ERR_FAILED');
    if (i >= 0) errors.splice(i, 1);
  }
  check('No JavaScript errors in the console', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  fs.unlinkSync(png);
  await browser.close();
  const failed = results.filter(r => !r).length;
  console.log(failed ? `\n${failed} browser check(s) FAILED` : '\nAll browser checks passed ✔');
  process.exit(failed ? 1 : 0);
})();
