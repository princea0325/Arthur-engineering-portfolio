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
    uv_index: hours.map(() => 1),
    is_day: hours.map(() => 1),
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
  // reducedMotion: the fake clock used for timer tests would freeze fade-in animations mid-way
  // in screenshots. A separate check below proves the fade-in finishes on a real clock.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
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

  await page.clock.install();
  await page.goto('http://app.test/index.html');
  await page.waitForSelector('.ring-num');
  check('Today screen shows calorie target', (await page.textContent('.hero-card .ring-num')).trim() === '2,360');

  // Water: 8 + 16.9 + 8 = 32.9 oz, then undo the last cup
  await page.click('.water-btn[data-oz="8"]');
  await page.click('.water-btn[data-oz="16.9"]');
  await page.click('.water-btn[data-oz="8"]');
  check('Water adds up (33 of goal)', (await page.textContent('.water-amount')).includes('33'));
  await page.click('#water-undo');
  check('Water undo removes the last drink', (await page.textContent('.water-amount')).includes('25'));

  // Weather: search "Springfield, IL" -> Illinois should be ranked first
  await page.click('a[data-tab="weather"]');
  await page.fill('input[name="q"]', 'Springfield, IL');
  await page.click('#place-form button');
  await page.waitForSelector('#place-results button');
  check('Place search ranks the matching state first', (await page.textContent('#place-results button')).includes('Illinois'));
  await page.click('#place-results button');
  await page.waitForSelector('.hours .hour');
  check('Bad-weather warning shown for rain', (await page.textContent('main')).includes('Heads up before you leave'));
  check('Outfit card suggests a rain jacket on a rainy day', (await page.textContent('.outfit')).toLowerCase().includes('rain jacket'));
  await page.click('.outfit [data-mode="walk"]');
  check('Outdoor-workout mode dresses ~15°F warmer', (await page.textContent('.outfit')).includes('dress as if'));
  await shot('3-weather');

  // Today with weather
  await page.click('a[data-tab="today"]');
  await page.fill('#quick-weigh input', '268.4');
  await page.click('#quick-weigh button');
  await page.waitForTimeout(100);
  check('Weigh-in updates current weight', (await page.textContent('.stats')).includes('268.4'));
  check('Today shows a dinner idea that opens the recipe', await page.isVisible('#dinner-idea'));
  await page.click('#dinner-idea');
  await page.waitForSelector('#recipe-dialog[open]');
  await page.click('[data-act="close"]');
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

  // Recipes
  await page.click('a[data-tab="food"]');
  await page.click('[data-food-mode="recipes"]');
  await page.waitForSelector('.recipe-card');
  const slots = await page.$$eval('.recipe-slot', s => s.map(x => x.textContent));
  check("Today's picks include dinner, lunch and breakfast", ['Dinner', 'Lunch', 'Breakfast'].every(x => slots.includes(x)));
  check('Recipe cards show a fits-your-day badge', (await page.$$('.fit')).length >= 3);
  await shot('9a-recipes');
  const firstPick = await page.textContent('.recipe-card strong');
  await page.click('#new-ideas');
  await page.waitForTimeout(100);
  check('"New ideas" changes the picks', (await page.textContent('.recipe-card strong')) !== firstPick);
  await page.click('[data-cat="pasta"]');
  check('Category filter shows only pasta', (await page.$$eval('#recipe-results .recipe-tile', t => t.every(x => x.classList.contains('cat-pasta')))));
  await page.fill('#recipe-search', 'alfredo');
  check('Recipe search finds Alfredo', (await page.textContent('#recipe-results')).includes('Chicken Alfredo'));
  await page.click('#recipe-results .recipe-card');
  await page.waitForSelector('#recipe-dialog[open]');
  const dlgText = await page.textContent('#recipe-dialog');
  check('Recipe page shows nutrition, ingredients and steps', dlgText.includes('protein') && dlgText.includes('Ingredients') && dlgText.includes('Steps'));
  check('Recipe page links to NYT Cooking and Allrecipes searches',
    (await page.getAttribute('#recipe-dialog a[href*="cooking.nytimes.com/search"]', 'href')).includes('alfredo')
    && !!(await page.$('#recipe-dialog a[href*="allrecipes.com/search"]')));
  await shot('9-recipe');
  await page.click('[data-act="fav"]');
  check('Favorite a recipe', (await page.textContent('[data-act="fav"]')).includes('Saved'));
  await page.click('[data-act="shop"]');
  await page.selectOption('#r-meal', 'Dinner');
  await page.click('[data-act="log"]');
  await page.waitForSelector('#recipe-dialog', { state: 'hidden' });
  await page.click('[data-cat="fav"]');
  check('Favorites filter shows the saved recipe', (await page.textContent('#recipe-results')).includes('Alfredo'));
  await page.click('[data-food-mode="log"]');
  check('Logging a recipe adds it to the food log', (await page.textContent('main')).includes('Lighter Chicken Alfredo'));
  await page.click('a[data-tab="shopping"]');
  await page.waitForSelector('#add-item');
  check('Recipe ingredients added to shopping list', (await page.textContent('main')).includes('Parmesan cheese'));
  await page.click('a[data-tab="food"]');
  await page.click('[data-food-mode="recipes"]');
  await page.click('[data-cat="all"]');
  await page.fill('#recipe-search', 'chili dogs');
  await page.click('#recipe-results .recipe-card');
  await page.click('[data-act="hide"]');
  await page.fill('#recipe-search', 'chili dogs');
  check('"Not for me" hides a recipe', !(await page.textContent('#recipe-results')).includes('Chili Dogs'));
  await page.fill('#recipe-search', '');
  await page.click('[data-food-mode="log"]');

  // Rest timer: tapping a set bubble auto-starts rest
  await page.click('a[data-tab="workout"]');
  await page.click('button[data-type="strength"]');
  await page.click('button[data-loc="gym"]');
  await page.click('.set[data-set="1-0-0"]');
  await page.waitForSelector('#rest-timer:not([hidden])');
  check('Finishing a set starts the 90 s rest timer', (await page.textContent('#rest-timer .rt-time')).trim() === '1:30');
  check('Set bubble shows as done', await page.isVisible('.set[data-set="1-0-0"].on'));
  await page.click('#rest-timer [data-rt="plus"]');
  check('+15 adds time', (await page.textContent('#rest-timer .rt-time')).trim() === '1:45');
  await page.clock.fastForward(60000);
  check('Timer counts down (1 min later: 0:45)', (await page.textContent('#rest-timer .rt-time')).trim() === '0:45');
  await page.click('a[data-tab="food"]');
  check('Timer keeps running on other screens', await page.isVisible('#rest-timer'));
  await page.click('a[data-tab="workout"]');
  await shot('4b-rest-timer');
  await page.clock.fastForward(50000);
  check('"Rest over" shows when time is up', (await page.textContent('#rest-timer')).includes('Rest over'));
  await page.clock.fastForward(10000);
  check('Finished timer hides itself', await page.isHidden('#rest-timer'));
  await page.click('button[data-rest="60"]');
  check('Preset starts a 1:00 timer', (await page.textContent('#rest-timer .rt-time')).trim() === '1:00');
  await page.click('#rest-timer [data-rt="close"]');
  check('Timer can be stopped', await page.isHidden('#rest-timer'));
  await page.click('#auto-rest');
  await page.click('.set[data-set="1-0-1"]');
  check('Auto-start can be turned off', await page.isHidden('#rest-timer'));
  await page.click('#auto-rest');
  check('Gym bag checklist shown at the gym', (await page.textContent('main')).includes('Gym bag'));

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
  await page.click('a[data-tab="shopping"]');
  await page.waitForSelector('#add-item');
  const shopCount = (await page.$$('.shop-item')).length;
  await page.reload();
  await page.waitForSelector('main .card');
  await page.click('a[data-tab="progress"]');
  await page.waitForSelector('#weight-chart svg');
  check('Data survives a page reload', (await page.textContent('main')).includes('19:30'));
  await page.click('a[data-tab="shopping"]');
  await page.waitForSelector('#add-item');
  check('Shopping list survives a page reload', shopCount > 3 && (await page.$$('.shop-item')).length === shopCount);

  // Dark mode screenshot
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.click('a[data-tab="today"]');
  await shot('7-today-dark');

  for (; expectedFails > 0; expectedFails--) {
    const i = errors.indexOf('Failed to load resource: net::ERR_FAILED');
    if (i >= 0) errors.splice(i, 1);
  }
  // Real clock + animations on: switching screens must fade in fully (not stay transparent).
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await ctx2.newPage();
  await p2.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.host !== 'app.test') return route.abort();
    const file = path.join(ROOT, url.pathname);
    return route.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'text/plain', body: fs.readFileSync(file) });
  });
  await p2.goto('http://app.test/index.html');
  await p2.click('a[data-tab="workout"]');
  await p2.waitForTimeout(600);
  check('Screen fade-in completes on a real clock', (await p2.$eval('.view-inner', e => getComputedStyle(e).opacity)) === '1');
  await p2.click('.set[data-set="1-0-0"]').catch(() => p2.click('[data-check]'));
  check('Redraw on the same screen does not re-play the fade', !(await p2.$eval('.view-inner', e => e.classList.contains('enter'))));
  await ctx2.close();

  check('No JavaScript errors in the console', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  fs.unlinkSync(png);
  await browser.close();
  const failed = results.filter(r => !r).length;
  console.log(failed ? `\n${failed} browser check(s) FAILED` : '\nAll browser checks passed ✔');
  process.exit(failed ? 1 : 0);
})();
