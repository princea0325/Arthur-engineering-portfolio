# FitTrack: Workouts, Calories & Weather

A phone-friendly web app built for one goal: **lose 45 lb (270 → 225) and pass a fitness test of push-ups, sit-ups and a 1.5-mile run.**

- 🍽️ **Calorie tracking.** Search by food name, **scan a barcode**, or **photograph a nutrition label** (the app reads it with OCR).
- 💪 **Workout generator.** Gym or home. Strength, low-impact cardio (swimming, elliptical, long incline treadmill walks, bike), test prep, and recovery, with **sauna cooldowns and stretches**.
- 📈 **A 4-phase plan** that builds from low-impact work to jogging intervals to your full 1.5-mile run, with push-up and sit-up progressions.
- 💧 **Water tracking.** One-tap cup/bottle buttons, undo, and a goal that rises on workout and hot days.
- ⏱️ **Rest timer.** Starts when you tap a finished set; beeps, vibrates and keeps the screen awake.
- 🧥 **What to wear.** Outfit advice for heading out or an outdoor workout, plus a gym bag checklist.
- 🍽️ **Recipes.** 40 original, lighter takes on tacos, sopes, burritos, asada/pastor/adobada plates, Alfredo and meat-sauce pastas, grilled plates, burgers, hot dogs and Caesar salads (plus breakfasts and occasional desserts). Nutrition is calculated from the ingredients; a daily feed rotates picks so lunches and dinners don't repeat within 10 days. One tap to log a recipe or add its ingredients to the shopping list.
- 🛒 **Shopping list.** Check items off as you shop. Grouped by store section in walking order, with one-tap healthy staples.
- 🌦️ **Weather forecast** with a "bad weather for heading out" warning that also swaps outdoor walks for indoor options.
- 📊 **Progress.** Weight chart, fitness test log, and workouts completed.

No accounts and no servers: your data stays in your browser on your device.

---

## Run it on your computer

Browsers block some features (camera, JavaScript modules) on pages opened straight from a file, so serve the folder with a tiny local web server:

```bash
cd fitness-tracker
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Put it on your phone (GitHub Pages)

The camera only works on **https** pages. GitHub Pages hosts this for free over https:

1. On GitHub, open the repository → **Settings → Pages**.
2. Under "Build and deployment", choose **Deploy from a branch**, pick your branch and the `/ (root)` folder, then **Save**.
3. After a minute your app is at `https://<your-username>.github.io/<repo-name>/fitness-tracker/`.
4. Open that on your phone → Share → **Add to Home Screen**. It now opens like an app.

> Pages on a **private** repository needs a paid GitHub plan. Otherwise make the repo public, or use another free static host (Netlify, Cloudflare Pages).

---

## How the code is organized (start here to learn)

```
fitness-tracker/
├── index.html            Page skeleton: header, <main>, tab bar, pop-up dialogs
├── css/styles.css        All the looks (light + dark mode via CSS variables)
├── manifest.webmanifest  Lets you "Add to Home Screen"
└── js/
    ├── app.js            Starts the app; the "router" that switches screens on #hash
    ├── storage.js        Saves/loads everything in localStorage; backups
    ├── calc.js           Calorie math (Mifflin-St Jeor BMR → TDEE → target)
    ├── workouts.js       Exercise library + workout generator + 4-phase plan
    ├── weather.js        Open-Meteo forecast + "bad weather" rules
    ├── food-api.js       Open Food Facts search + barcode lookup
    ├── foods-db.js       Built-in list of ~75 common foods (works offline)
    ├── scanner.js        Camera barcode scanning + label OCR (Tesseract.js)
    ├── label-parser.js   Turns messy OCR text into calories/protein/carbs/fat
    ├── recipes/          Recipe data, ingredient nutrition, and the daily feed rotation
    ├── shopping.js       Shopping list logic: store-section guessing, add/duplicate rules, grouping
    ├── hydration.js      Water goal and totals
    ├── outfit.js         What to wear for the weather + gym bag checklist
    ├── timer.js          Rest timer (timestamp-based, survives screen changes)
    ├── ui.js             Shared helpers (escaping, bars, rings, icons)
    └── views/            One file per screen: today, food, shopping, workout, weather, progress, settings
```

**Suggested reading order:** `storage.js` → `calc.js` → `app.js` → `views/today.js` → `workouts.js` → the rest.

### Key ideas used

| Idea | Where | What it means |
|---|---|---|
| Separation of concerns | the whole `js/` folder | Each file has one job, so it's easy to find and change things |
| Pure functions | `calc.js`, `label-parser.js` | Numbers in → numbers out, no side effects, so easy to test |
| Router | `app.js` | The URL `#hash` decides which screen is drawn |
| State + re-render | `ctx.save()` | Change the data, save it, redraw the screen from the data |
| `fetch` + `async/await` | `weather.js`, `food-api.js` | Ask a web service for data without freezing the page |
| Escaping (XSS defense) | `ui.js` `esc()` | Text from the internet can't inject code into the page |
| Lazy loading | `scanner.js` | Big libraries (OCR, ZXing) download only when you first use them |
| Seeded randomness | `workouts.js` `rng()` | Same day = same workout; "Shuffle" changes the seed |

### The calorie math

1. **BMR** (Mifflin-St Jeor, men): `10×kg + 6.25×cm − 5×age + 5`
2. **TDEE** = BMR × activity factor (1.375 = lightly active)
3. **Target** = TDEE − (lb per week × 3500 ÷ 7). Never below 1500 (men) / 1200 (women).

At 270 lb, 74.5″, age 30, lightly active, 1.5 lb/week: BMR ≈ 2,262 → TDEE ≈ 3,110 → **≈ 2,360 kcal/day**. That puts 225 lb about 30 weeks away. Set your real age in ⚙️ Settings; the target also updates as your weight drops.

### Ideas to build next (good practice projects)

- Water intake tracker (add a field to `state`, a card on Today)
- Copy yesterday's meals to today in one tap
- A rest timer between sets on the Workout screen
- Steps from your phone's health app

---

## Tests

```bash
node fitness-tracker/tests/run-tests.mjs        # logic: label parsing, calorie math, workouts
node fitness-tracker/tests/browser-test.cjs     # whole app in headless Chrome (needs Playwright)
node fitness-tracker/tests/sw-test.cjs          # updates arrive + offline mode (service worker)
```

The browser test replaces the weather, food, and OCR services with fake responses, so it runs without internet.

## Data sources & credits

- Weather: [Open-Meteo](https://open-meteo.com/) (free, no key)
- Packaged foods & barcodes: [Open Food Facts](https://world.openfoodfacts.org/) (open database)
- Common foods: approximate values based on USDA FoodData Central
- Barcode reading: [ZXing](https://github.com/zxing-js/browser) (fallback when the browser has no built-in detector)
- Label OCR: [Tesseract.js](https://tesseract.projectnaptha.com/)

> ⚕️ This app gives general fitness and nutrition estimates, not medical advice. Check with your doctor before starting a new diet or exercise program, and before using a sauna if you have heart or blood-pressure concerns.
