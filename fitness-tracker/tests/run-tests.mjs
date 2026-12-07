// Run with:  node fitness-tracker/tests/run-tests.mjs
// A tiny test runner: each test calls check() and we print PASS/FAIL.
import { parseNutritionLabel } from '../js/label-parser.js';
import { bmr, calorieTarget, bmi, parseTime, fmtTime } from '../js/calc.js';
import { generateWorkout, programPhase, cardioPlan } from '../js/workouts.js';
import { guessCategory, addItem, groupForStore, STAPLES } from '../js/shopping.js';
import { waterTotal, waterGoal, DEFAULT_GOAL_OZ } from '../js/hydration.js';
import { outfitAdvice, gymBag } from '../js/outfit.js';
import { fmtClock } from '../js/timer.js';
import { RECIPES } from '../js/recipes/recipes.js';
import { INGREDIENTS } from '../js/recipes/ingredients.js';
import { recipeNutrition, shoppingItems } from '../js/recipes/nutrition.js';
import { dailyFeed, recordShown, todaysPicks, reshuffle } from '../js/recipes/feed.js';

let failed = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`}`);
}

// --- Nutrition label parsing ---
const clean = `Nutrition Facts
8 servings per container
Serving size 2/3 cup (55g)
Amount per serving
Calories 230
Total Fat 8g 10%
Saturated Fat 1g 5%
Sodium 160mg 7%
Total Carbohydrate 37g 13%
Dietary Fiber 4g 14%
Protein 3g`;
const r1 = parseNutritionLabel(clean);
check('clean label: calories', r1.kcal, 230);
check('clean label: fat', r1.fat, 8);
check('clean label: carbs', r1.carbs, 37);
check('clean label: protein', r1.protein, 3);
check('clean label: serving', r1.serving, '2/3 cup (55g)');
check('clean label: servings/container', r1.servingsPerContainer, 8);

// Typical OCR mistakes: "g" read as "9", O instead of 0, "Calories from Fat" line
const messy = `Serving Size: 1 bar (4Og)
Calories from Fat 70
Calories 19O
Total Fat 89
Total Carbohydrate 249
Protein 1O9`;
const r2 = parseNutritionLabel(messy);
check('messy label: calories (O->0, skip "from Fat")', r2.kcal, 190);
check('messy label: fat ("89" means 8g)', r2.fat, 8);
check('messy label: carbs ("249" means 24g)', r2.carbs, 24);
check('messy label: protein ("1O9" means 10g)', r2.protein, 10);

const noCal = parseNutritionLabel('Total Fat 10g\nTotal Carb 20g\nProtein 30g');
check('missing calories gets estimated from macros', noCal.kcal, 290);

// --- Calorie math (age 30 male, your height/weight) ---
const p = { weightLb: 270, heightIn: 74.5, age: 30, sex: 'male', activity: 1.375, lossPerWeekLb: 1.5 };
check('BMR ≈ 2262', Math.round(bmr(p)), 2262);
check('daily target ≈ 2360', calorieTarget(p), 2360);
check('BMI 270 lb @ 74.5in ≈ 34.2', Math.round(bmi(270, 74.5) * 10) / 10, 34.2);
check('target never below 1500 for men', calorieTarget({ ...p, weightLb: 150, lossPerWeekLb: 2, activity: 1.2 }), 1500);
check('parseTime 14:30', parseTime('14:30'), 870);
check('fmtTime 870', fmtTime(870), '14:30');

// --- Workouts ---
check('week 1 is phase 1', programPhase(1).num, 1);
check('week 10 is phase 3', programPhase(10).num, 3);
const w = generateWorkout({ type: 'strength', location: 'home', week: 1, seed: 1 });
check('home strength workout has warm-up, main, cooldown', w.sections.map(s => s.title), ['Warm-up', 'Strength circuit', 'Test prep: push-ups & sit-ups', 'Cooldown stretches']);
check('home workouts never use gym machines', w.sections.flatMap(s => s.items).some(i => /machine|cable|lat pulldown|leg press/i.test(i.name)), false);
const gc = generateWorkout({ type: 'cardio', location: 'gym', week: 2, seed: 3 });
check('gym cardio ends with sauna cooldown', gc.sections.some(s => /sauna/i.test(s.title)), true);
const bad = cardioPlan({ location: 'home', week: 2, seed: 0, badWeather: true });
check('bad weather removes outdoor walks', /outdoor/i.test(bad.name), false);

// --- Shopping list ---
const cats = Object.fromEntries(['Bananas', 'Chicken breast', 'Greek yogurt', 'Peanut butter', 'Chicken broth',
  'Eggplant', 'Eggs', 'Graham crackers', 'Steak', 'Frozen broccoli', 'Hamburger buns', 'Sparkling water',
  'Canned tuna', 'Paper towels'].map(n => [n, guessCategory(n)]));
check('section guesses', cats, {
  'Bananas': 'Produce', 'Chicken breast': 'Meat & Seafood', 'Greek yogurt': 'Dairy & Eggs', 'Peanut butter': 'Pantry',
  'Chicken broth': 'Pantry', 'Eggplant': 'Produce', 'Eggs': 'Dairy & Eggs', 'Graham crackers': 'Pantry',
  'Steak': 'Meat & Seafood', 'Frozen broccoli': 'Frozen', 'Hamburger buns': 'Bakery & Grains',
  'Sparkling water': 'Drinks', 'Canned tuna': 'Pantry', 'Paper towels': 'Other' });
check('every staple gets a real section', STAPLES.filter(n => guessCategory(n) === 'Other'), []);
let L = addItem([], '  eggs ', '1 dozen').list;
check('add trims the name and keeps qty', [L[0].name, L[0].qty], ['eggs', '1 dozen']);
check('same item twice (any case) is a duplicate', addItem(L, 'EGGS').status, 'duplicate');
L = L.map(i => ({ ...i, checked: true }));
const again = addItem(L, 'Eggs');
check('re-adding a bought item puts it back on the list', [again.status, again.list.length, again.list[0].checked], ['unchecked', 1, false]);
check('empty name is ignored', addItem([], '   ').status, 'empty');
L = ['Steak', 'Apples', 'Milk', 'Soda'].reduce((acc, n) => addItem(acc, n).list, []);
L[1] = { ...L[1], checked: true };
check('groups follow store order and hide checked items', groupForStore(L).map(g => g.category), ['Meat & Seafood', 'Dairy & Eggs', 'Drinks']);

// --- Water ---
check('water total adds drinks', waterTotal([8, 16.9, 8]), 32.9);
check('water total of nothing is 0', waterTotal(), 0);
check('default goal (men) is 100 oz', DEFAULT_GOAL_OZ.male, 100);
check('workout day + hot day add 16 oz each', waterGoal(100, { workoutDay: true, hot: true }), 132);

// --- Outfits ---
const cold = outfitAdvice({ feelsF: 28, code: 3, precipProb: 0, windMph: 5, uv: 1, isDay: true }, 'out');
check('28°F heading out = very cold, winter coat', [cold.label, cold.items[0]], ['Very cold', 'Insulated winter coat']);
const coldWalk = outfitAdvice({ feelsF: 28, code: 3, precipProb: 0, windMph: 5, uv: 1, isDay: true }, 'walk');
check('same day for a walk: dress ~15°F warmer (43°F = chilly)', [coldWalk.effectiveF, coldWalk.label], [43, 'Chilly']);
const rain = outfitAdvice({ feelsF: 62, code: 63, precipProb: 80, windMph: 18, uv: 2, isDay: true }, 'out');
check('rain + wind add a rain jacket and windproof layer', rain.extras.some(e => /rain jacket/i.test(e)) && rain.extras.some(e => /windproof/i.test(e)), true);
const sunny = outfitAdvice({ feelsF: 88, code: 0, precipProb: 0, windMph: 3, uv: 8, isDay: true }, 'walk');
check('hot sunny walk: wicking tee + sunscreen', [sunny.label, sunny.extras.some(e => /sunscreen/i.test(e))], ['Hot', true]);
const night = outfitAdvice({ feelsF: 55, code: 1, precipProb: 0, windMph: 3, uv: 0, isDay: false }, 'walk');
check('night walk: reflective clothing, no sunscreen', [night.extras.some(e => /reflective/i.test(e)), night.extras.some(e => /sunscreen/i.test(e))], [true, false]);
const storm = outfitAdvice({ feelsF: 70, code: 95, precipProb: 90, windMph: 10, uv: 0, isDay: true }, 'walk');
check('thunderstorm: warns against outdoor workout', /skip the outdoor workout/i.test(storm.warning), true);
const swimDay = { sections: [{ title: 'Low-impact cardio', items: [{ name: 'Swimming', detail: '' }] }, { title: 'Sauna cooldown', items: [] }] };
const bag = gymBag(swimDay);
check('swim + sauna day bag has swimsuit, goggles, flip-flops, extra towel',
  ['Swimsuit', 'Goggles', 'Flip-flops for the locker room', 'Extra towel for the sauna'].every(i => bag.includes(i)), true);
check('regular gym bag has no swimsuit', gymBag({ sections: [{ title: 'Strength', items: [{ name: 'Leg press', detail: '' }] }] }).includes('Swimsuit'), false);

// --- Rest timer display ---
check('timer shows 1:30 for 90 s', fmtClock(90), '1:30');
check('timer rounds up (89.2 s -> 1:30)', fmtClock(89.2), '1:30');
check('timer shows 0:05', fmtClock(4.1), '0:05');

// --- Workout sets for the rest timer ---
const ws = generateWorkout({ type: 'strength', location: 'gym', week: 6, seed: 2 });
check('strength + test prep sections are marked for rest', ws.sections.filter(s => s.rest).map(s => s.title), ['Strength circuit', 'Test prep: push-ups & sit-ups']);
check('strength exercises carry their set count', ws.sections[1].items.every(i => i.sets === 3), true);

// --- Recipes: nutrition ---
check('every recipe ingredient has nutrition data', RECIPES.flatMap(r => r.ingredients.filter(([k]) => !INGREDIENTS[k]).map(([k]) => `${r.id}:${k}`)), []);
check('recipe ids are unique', new Set(RECIPES.map(r => r.id)).size, RECIPES.length);
const mains = RECIPES.filter(r => r.meal.includes('dinner') || r.meal.includes('lunch'));
const outOfRange = (list, lo, hi, minP) => list.map(r => ({ id: r.id, ...recipeNutrition(r) }))
  .filter(n => n.kcal < lo || n.kcal > hi || n.protein < minP).map(n => `${n.id} ${n.kcal}kcal ${n.protein}gP`);
check('every main is 400–700 kcal with ≥ 20 g protein', outOfRange(mains, 400, 700, 20), []);
check('every breakfast is 300–550 kcal with ≥ 20 g protein', outOfRange(RECIPES.filter(r => r.cat === 'breakfast'), 300, 550, 20), []);
check('every dessert is ≤ 250 kcal', outOfRange(RECIPES.filter(r => r.cat === 'dessert'), 0, 250, 0), []);
check('nutrition math: 100 g chicken breast in a 1-serving recipe = 120 kcal',
  recipeNutrition({ id: 't', serves: 1, ingredients: [['chicken breast', 100, '']] }).kcal, 120);
check('shopping list skips pantry staples (oil, spices)',
  shoppingItems(RECIPES.find(r => r.id === 'carne-asada-tacos')).some(n => /oil|spice/i.test(n)), false);

// --- Recipes: the daily feed over 60 days ---
{
  let history = {}; const last = {}; let minGap = Infinity, sameCat = 0, desserts = 0, stable = true;
  for (let i = 0; i < 60; i++) {
    const d = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    const f = dailyFeed(RECIPES, { date: d, history });

    for (const k of ['dinner', 'lunch']) {
      if (last[f[k].id] != null) minGap = Math.min(minGap, i - last[f[k].id]);
      last[f[k].id] = i;
    }
    if (f.dinner.cat === f.lunch.cat) sameCat++;
    if (f.dessert) desserts++;
    history = recordShown(history, f, d);
  }
  check('feed: no lunch/dinner repeats within 10 days (60-day simulation)', minGap >= 10, true);
  check('feed: lunch and dinner are never the same cuisine', sameCat, 0);
  check('feed: desserts only occasionally (~2 per week)', desserts >= 14 && desserts <= 20, true);
}
{
  // The app's helper: redraws during the day must show the same picks, every day.
  const R = { history: {}, favorites: [], hidden: [], today: null };
  let stable = true, last = {}, minGap = Infinity;
  for (let i = 0; i < 60; i++) {
    const d = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    const a = todaysPicks(RECIPES, R, d).feed;
    const b = todaysPicks(RECIPES, R, d).feed;   // redraw
    const c = todaysPicks(RECIPES, R, d).feed;   // another redraw
    if ([b, c].some(x => x.dinner !== a.dinner || x.lunch !== a.lunch || x.breakfast !== a.breakfast)) stable = false;
    for (const k of ['dinner', 'lunch']) { if (last[a[k].id] != null) minGap = Math.min(minGap, i - last[a[k].id]); last[a[k].id] = i; }
  }
  check('feed: same picks on every redraw during the day', stable, true);
  check('feed (app helper): no repeats within 10 days', minGap >= 10, true);
  const R2 = { history: {}, favorites: [], hidden: [], today: null };
  const first = todaysPicks(RECIPES, R2, '2027-05-05').feed;
  reshuffle(R2, first);
  const second = todaysPicks(RECIPES, R2, '2027-05-05').feed;
  check('"New ideas" swaps picks and frees the skipped ones', second.dinner !== first.dinner && R2.history[first.dinner.id] === undefined, true);
}
{
  const f0 = dailyFeed(RECIPES, { date: '2027-03-03' });
  const f1 = dailyFeed(RECIPES, { date: '2027-03-03', seed: 1, avoid: Object.values(f0).filter(Boolean).map(r => r.id) });
  check('"New ideas" gives different dinner and lunch', f1.dinner !== f0.dinner && f1.lunch !== f0.lunch, true);
  const hidden = RECIPES.filter(r => r.cat === 'mexican').map(r => r.id);
  const noMex = Array.from({ length: 20 }, (_, i) => dailyFeed(RECIPES, { date: `2027-04-${String(i + 1).padStart(2, '0')}`, hidden }));
  check('"Not for me" recipes never appear', noMex.some(f => [f.dinner, f.lunch].some(r => r.cat === 'mexican')), false);
}

console.log(failed ? `\n${failed} test(s) FAILED` : '\nAll tests passed ✔');
process.exit(failed ? 1 : 0);
