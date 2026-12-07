// label-parser.js — turns messy OCR text from a US "Nutrition Facts" label into numbers.
//
// Example OCR text:
//   "Serving size 2/3 cup (55g)  Calories 230  Total Fat 8g  ...  Total Carbohydrate 37g  Protein 3g"
//
// We use regular expressions ("regex"): patterns that describe text.
//   \s*      = any amount of whitespace
//   (\d+)    = capture one or more digits
//   [:.]?    = an optional colon or period

// OCR commonly confuses letters and digits. Fix the usual suspects when they
// appear next to numbers: O->0, l/I->1, S->5, B->8.
function cleanDigits(s) {
  return s
    .replace(/(?<=\d)[oO]|[oO](?=\d)/g, '0')
    .replace(/(?<=\d)[lI|]|[lI|](?=\d)/g, '1')
    .replace(/(?<=\d)S|S(?=\d)/g, '5');
}

// Grams values: "8g", "8 g", "8.5g". OCR often reads the "g" as "9", so "8g" -> "89".
// Returns a list of CANDIDATE readings: ["89"] could really be 89 or 8.
// We decide later, using the calorie cross-check.
function gramCandidates(text, labelRegex) {
  const re = new RegExp(labelRegex.source + String.raw`[^\d\n]{0,12}(\d+(?:\.\d+)?)\s*(mg|g)?`, 'i');
  const m = text.match(re);
  if (!m) return null;
  const raw = m[1];
  const unit = (m[2] || '').toLowerCase();
  if (unit === 'mg') return [Number(raw) / 1000];
  if (!unit && raw.length >= 2 && raw.endsWith('9') && !raw.includes('.')) {
    return [Number(raw.slice(0, -1)), Number(raw)]; // likely misread "g" first
  }
  return [Number(raw)];
}

// Pick the fat/carbs/protein combination whose calories (9/4/4 per gram) best match
// the label's calories. With no calories to compare, prefer the first (likely) reading.
function bestCombo(fatC, carbC, proC, kcal) {
  const opts = c => c || [null];
  let best = null, bestErr = Infinity;
  for (const f of opts(fatC)) for (const c of opts(carbC)) for (const p of opts(proC)) {
    const err = kcal == null ? 0 : Math.abs((f || 0) * 9 + (c || 0) * 4 + (p || 0) * 4 - kcal);
    if (err < bestErr) { bestErr = err; best = { fat: f, carbs: c, protein: p }; }
  }
  return best;
}

export function parseNutritionLabel(ocrText) {
  const text = cleanDigits(ocrText.replace(/\r/g, ''));
  const result = { kcal: null, fat: null, carbs: null, protein: null, serving: null, servingsPerContainer: null };

  // Calories: "Calories 230" (avoid "Calories from Fat 70")
  const cal = text.match(/calories(?!\s*from)[^\d\n]{0,10}(\d{1,4})/i);
  if (cal) result.kcal = Number(cal[1]);

  const combo = bestCombo(
    gramCandidates(text, /total\s*fat/),
    gramCandidates(text, /total\s*carb\w*/),
    gramCandidates(text, /protein/),
    result.kcal
  );
  Object.assign(result, combo);

  const serving = text.match(/serving\s*size\s*[:.]?\s*([^\n]{1,40})/i);
  if (serving) result.serving = serving[1].trim().replace(/\s+/g, ' ');

  const spc = text.match(/(\d+(?:\.\d+)?)\s*servings?\s*per\s*container/i)
           || text.match(/servings?\s*per\s*container\s*[:.]?\s*(?:about\s*)?(\d+(?:\.\d+)?)/i);
  if (spc) result.servingsPerContainer = Number(spc[1]);

  // Sanity check: calories ≈ 4·protein + 4·carbs + 9·fat. If calories weren't found
  // but the macros were, estimate calories from them.
  if (result.kcal == null && [result.fat, result.carbs, result.protein].every(v => v != null)) {
    result.kcal = Math.round(result.protein * 4 + result.carbs * 4 + result.fat * 9);
    result.kcalEstimated = true;
  }
  return result;
}
