// hydration.js — water tracking math.
//
// Why 100 oz? The U.S. National Academies suggest ~3.7 L (125 oz) of TOTAL water a day
// for men, ~2.7 L (91 oz) for women. About 20% of that usually comes from food,
// so ~100 oz (men) / ~72 oz (women) to drink is a sensible starting goal.

export const DEFAULT_GOAL_OZ = { male: 100, female: 72 };

// One-tap buttons. 16.9 oz is a standard disposable water bottle.
export const QUICK_ADDS = [
  { oz: 8, label: 'Cup', sub: '8 oz' },
  { oz: 16.9, label: 'Bottle', sub: '16.9 oz' },
  { oz: 24, label: 'Tumbler', sub: '24 oz' },
  { oz: 32, label: 'Large', sub: '32 oz' },
];

// Each day is a list of amounts, e.g. [8, 16.9, 8], so "undo" can remove the last one.
export function waterTotal(entries = []) {
  return Math.round(entries.reduce((a, b) => a + b, 0) * 10) / 10;
}

// Drink more on workout days (sweat) and hot days.
export function waterGoal(baseOz, { workoutDay = false, hot = false } = {}) {
  return baseOz + (workoutDay ? 16 : 0) + (hot ? 16 : 0);
}

export const ozToCups = oz => oz / 8;
export const ozToLiters = oz => oz * 0.0295735;
