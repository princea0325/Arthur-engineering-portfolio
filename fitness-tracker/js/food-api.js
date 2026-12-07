// food-api.js — talks to Open Food Facts, a free, open database of packaged foods.
// Docs: https://openfoodfacts.github.io/openfoodfacts-server/api/

const BASE = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,brands,serving_size,nutriments';

const num = v => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
const round = v => (v == null ? 0 : Math.round(v * 10) / 10);

// Turn an Open Food Facts product into our app's food shape.
// Prefer "per serving" numbers; fall back to "per 100 g".
export function normalizeProduct(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  const kcal = (suffix) => num(n[`energy-kcal${suffix}`]) ?? (num(n[`energy${suffix}`]) != null ? num(n[`energy${suffix}`]) / 4.184 : null);

  const hasServing = kcal('_serving') != null && p.serving_size;
  const s = hasServing ? '_serving' : '_100g';
  const k = kcal(s);
  if (k == null) return null; // no calorie info: not useful

  return {
    name: [p.product_name, p.brands?.split(',')[0]].filter(Boolean).join(' — ') || 'Unnamed product',
    serving: hasServing ? p.serving_size : '100 g',
    kcal: Math.round(k),
    protein: round(num(n[`proteins${s}`])),
    carbs: round(num(n[`carbohydrates${s}`])),
    fat: round(num(n[`fat${s}`])),
    barcode: p.code,
    source: 'openfoodfacts',
  };
}

export async function searchFoods(query) {
  const url = `${BASE}/cgi/search.pl?search_simple=1&action=process&json=1&page_size=20` +
              `&fields=${FIELDS}&search_terms=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Food search failed (${res.status})`);
  const data = await res.json();
  return (data.products || []).map(normalizeProduct).filter(Boolean);
}

export async function lookupBarcode(code) {
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Barcode lookup failed (${res.status})`);
  const data = await res.json();
  return data.status === 1 ? normalizeProduct({ ...data.product, code }) : null;
}
