// storage.js — the app's "memory".
//
// Everything the app remembers (your profile, food log, weigh-ins, workouts)
// lives in one JavaScript object called `state`. We save that object into the
// browser's localStorage as text (JSON) every time something changes, and load
// it back when the app opens. localStorage stays on THIS device/browser only.

const KEY = 'fittrack-v1';

// What a brand-new user starts with. Your numbers are pre-filled.
export const DEFAULT_STATE = {
  profile: {
    heightIn: 74.5,
    startWeightLb: 270,
    goalWeightLb: 225,
    age: 30,          // change in Settings: age affects calorie math
    sex: 'male',      // 'male' | 'female' — used by the calorie formula
    activity: 1.375,  // 1.2 desk job, 1.375 lightly active, 1.55 moderately active
    lossPerWeekLb: 1.5,
    waterGoalOz: null, // null = automatic (100 oz men / 72 oz women)
    startDate: todayISO(),
  },
  // The fitness test you're training for. Edit these to match your real test.
  testGoals: {
    pushups: 30,        // reps
    situps: 35,         // reps
    runSeconds: 15 * 60 // 1.5-mile run in 15:00
  },
  foodLog: {},       // { '2026-12-07': [ {id, name, meal, kcal, protein, carbs, fat, servings} ] }
  customFoods: [],   // foods you saved yourself (from label scans or manual entry)
  weights: [],       // [ {date, lb} ]
  tests: [],         // [ {date, pushups, situps, runSeconds} ]
  workoutsDone: [],  // [ {date, title} ]
  water: {},         // { '2026-12-07': [8, 16.9, 8] } — ounces per drink
  shoppingList: [],  // [ {id, name, qty, category, checked} ]
  recipes: { favorites: [], hidden: [], history: {}, today: null }, // recipe feed memory
  settings: {
    location: 'gym', // 'gym' | 'home'
    restSeconds: 90,   // rest timer default
    autoRest: true,    // start the rest timer when you finish a set
    weatherPlace: null // {name, lat, lon}
  }
};

export function todayISO(d = new Date()) {
  // Local date as YYYY-MM-DD (toISOString would use UTC and can be "tomorrow" at night).
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Merge saved data over the defaults so new fields added in future versions
// of the app still get a value.
function merge(defaults, saved) {
  if (Array.isArray(defaults) || typeof defaults !== 'object' || defaults === null) {
    return saved === undefined ? defaults : saved;
  }
  const out = { ...defaults };
  for (const k of Object.keys(saved || {})) {
    out[k] = k in defaults ? merge(defaults[k], saved[k]) : saved[k];
  }
  return out;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    return merge(structuredClone(DEFAULT_STATE), JSON.parse(raw));
  } catch (e) {
    console.warn('Could not read saved data, starting fresh', e);
    return structuredClone(DEFAULT_STATE);
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

// Backup: download everything as a .json file you can keep or move to another phone.
export function exportBackup(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fittrack-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importBackup(file) {
  const text = await file.text();
  return merge(structuredClone(DEFAULT_STATE), JSON.parse(text));
}
