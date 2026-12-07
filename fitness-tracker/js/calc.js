// calc.js — the math behind your calorie target. Pure functions: numbers in, numbers out.
// "Pure" means they don't touch the page or storage, which makes them easy to test.

const LB_TO_KG = 0.453592;
const IN_TO_CM = 2.54;
const KCAL_PER_LB_FAT = 3500;

// Mifflin-St Jeor: resting calories burned per day (BMR).
export function bmr({ weightLb, heightIn, age, sex }) {
  const kg = weightLb * LB_TO_KG;
  const cm = heightIn * IN_TO_CM;
  const base = 10 * kg + 6.25 * cm - 5 * age;
  return sex === 'female' ? base - 161 : base + 5;
}

// Total daily energy expenditure = BMR × activity factor.
export function tdee(p) {
  return bmr(p) * p.activity;
}

// Daily calorie target for the chosen weekly loss, never below a safe floor.
export function calorieTarget(p) {
  const deficit = (p.lossPerWeekLb * KCAL_PER_LB_FAT) / 7;
  const floor = p.sex === 'female' ? 1200 : 1500;
  return Math.max(floor, Math.round((tdee(p) - deficit) / 10) * 10);
}

// Protein helps keep muscle while losing fat: ~0.8 g per lb of GOAL weight.
export function macroTargets(p, kcal) {
  const protein = Math.round(p.goalWeightLb * 0.8);
  const fat = Math.round((kcal * 0.28) / 9);               // ~28% of calories from fat
  const carbs = Math.round((kcal - protein * 4 - fat * 9) / 4); // the rest from carbs
  return { protein, carbs: Math.max(carbs, 0), fat };
}

export function bmi(weightLb, heightIn) {
  return (703 * weightLb) / (heightIn * heightIn);
}

// Rough weeks to goal at the chosen rate.
export function weeksToGoal(currentLb, goalLb, perWeek) {
  return Math.max(0, Math.ceil((currentLb - goalLb) / perWeek));
}

// "mm:ss" <-> seconds helpers for the 1.5-mile run.
export function fmtTime(sec) {
  if (sec == null || isNaN(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function parseTime(str) {
  const m = String(str).trim().match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
