// recipes/feed.js — picks "Today's picks" so meals rotate and rarely repeat.
//
// Rules:
//  • Same picks all day (the date seeds the randomness); "New ideas" reshuffles.
//  • A lunch/dinner main isn't shown again for 10 days; breakfasts and desserts for 4 days.
//    (If everything is "too recent", we fall back to whatever was shown longest ago.)
//  • Lunch and dinner come from DIFFERENT categories (no tacos twice in one day).
//  • Desserts show up "occasionally": Wednesdays and Saturdays.
//  • Favorites get a nudge so they come back sooner; "Not for me" recipes never appear.

const COOLDOWN = { main: 10, breakfast: 4, dessert: 4 };
const DESSERT_DAYS = new Set([3, 6]); // Wednesday, Saturday

function rng(seed) { // small seeded random generator (same as workouts.js)
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const dayNumber = iso => Math.floor(Date.parse(iso + 'T00:00:00Z') / 864e5);
const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);

// Score candidates and return { fresh: [...best first], all: [...] }.
function rank(candidates, { date, history, favorites, cooldown, rand, avoidCats = [], avoid = [] }) {
  const scored = candidates.map(r => {
    const last = history[r.id];
    const age = last ? daysBetween(last, date) : Infinity;
    // Shown earlier TODAY counts as available (so the feed is stable on reload).
    // "avoid" = already on screen today, so "New ideas" really gives new ideas.
    const tooRecent = (age > 0 && age < cooldown) || avoid.includes(r.id);
    let score = rand();
    if (favorites.includes(r.id)) score += 0.35;
    if (!last) score += 0.15;                       // never seen: try something new
    if (avoidCats.includes(r.cat)) score -= 10;     // different cuisine from the other meal
    return { r, score, tooRecent, age };
  });
  return { fresh: scored.filter(s => !s.tooRecent).sort((a, b) => b.score - a.score), all: scored };
}

function pickOne(candidates, opts) {
  const { fresh, all } = rank(candidates, opts);
  if (fresh.length) return fresh[0].r;
  // Everything was shown recently: take the one shown longest ago,
  // still preferring a different cuisine from the other meal.
  const avoidCats = opts.avoidCats || [];
  const otherCat = all.filter(s => !avoidCats.includes(s.r.cat));
  const pool = otherCat.length ? otherCat : all;
  return pool.sort((a, b) => b.age - a.age || b.score - a.score)[0]?.r || null;
}

/**
 * @param {Array} recipes
 * @param {object} o  { date: 'YYYY-MM-DD', seed, history: {id: lastShownDate}, favorites: [], hidden: [], avoid: [] }
 * @returns {{ dinner, lunch, breakfast, dessert }}  recipe objects (dessert may be null)
 */
export function dailyFeed(recipes, { date, seed = 0, history = {}, favorites = [], hidden = [], avoid = [] }) {
  const rand = rng(dayNumber(date) * 31 + seed * 7919);
  const ok = recipes.filter(r => !hidden.includes(r.id));
  const ctx = { date, history, favorites, rand, avoid };

  // Choose dinner and lunch TOGETHER: walk down the best dinners until one leaves
  // a fresh lunch from a different cuisine.
  const dinners = ok.filter(r => r.meal.includes('dinner'));
  const lunches = ok.filter(r => r.meal.includes('lunch'));
  const ranked = rank(dinners, { ...ctx, cooldown: COOLDOWN.main }).fresh;
  let dinner = null, lunch = null;
  for (const { r } of ranked) {
    const options = rank(lunches.filter(l => l !== r && l.cat !== r.cat), { ...ctx, cooldown: COOLDOWN.main }).fresh;
    if (options.length) { dinner = r; lunch = options[0].r; break; }
  }
  if (!dinner) { // rare: fall back to the simple rules
    dinner = pickOne(dinners, { ...ctx, cooldown: COOLDOWN.main });
    lunch = pickOne(lunches.filter(l => l !== dinner), { ...ctx, cooldown: COOLDOWN.main, avoidCats: dinner ? [dinner.cat] : [] });
  }
  const breakfast = pickOne(ok.filter(r => r.meal.includes('breakfast')), { ...ctx, cooldown: COOLDOWN.breakfast });
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
  const dessert = DESSERT_DAYS.has(weekday)
    ? pickOne(ok.filter(r => r.meal.includes('dessert')), { ...ctx, cooldown: COOLDOWN.dessert })
    : null;
  return { dinner, lunch, breakfast, dessert };
}

/**
 * Today's picks for the app, using saved recipe memory R = { history, favorites, hidden, today }.
 *
 * Important: picks are always calculated from your history as it was BEFORE today
 * (R.today.prev remembers the old dates). Otherwise, recording today's picks would
 * change their scores and the feed would reshuffle itself every time the screen redraws.
 * Returns { feed, changed } — changed = history was updated and should be saved.
 */
export function todaysPicks(recipes, R, date) {
  if (R.today?.date !== date) R.today = { date, seed: 0, avoid: [], prev: {} };
  const before = { ...R.history };
  for (const [id, old] of Object.entries(R.today.prev)) { if (old) before[id] = old; else delete before[id]; }
  const feed = dailyFeed(recipes, { date, seed: R.today.seed, history: before, favorites: R.favorites, hidden: R.hidden, avoid: R.today.avoid });
  let changed = false;
  for (const r of Object.values(feed)) {
    if (r && R.history[r.id] !== date) {
      if (!(r.id in R.today.prev)) R.today.prev[r.id] = R.history[r.id] ?? null;
      R.history[r.id] = date;
      changed = true;
    }
  }
  return { feed, changed };
}

// "New ideas": skip what's on screen, and give those recipes back their old dates,
// so skipping a recipe today doesn't lock it out for 10 days.
export function reshuffle(R, feed) {
  for (const r of Object.values(feed)) {
    if (!r) continue;
    R.today.avoid.push(r.id);
    const old = R.today.prev[r.id];
    if (old) R.history[r.id] = old; else delete R.history[r.id];
    delete R.today.prev[r.id];
  }
  R.today.seed++;
}

// Remember what was shown, so tomorrow's feed avoids it.
export function recordShown(history, feed, date) {
  const next = { ...history };
  for (const r of Object.values(feed)) if (r) next[r.id] = date;
  return next;
}
