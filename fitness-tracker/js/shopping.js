// shopping.js — shopping list logic (no page code here, so it's easy to test).
//
// Each item: { id, name, qty, category, checked }

// Store sections, in a typical walking order through a grocery store.
export const CATEGORIES = [
  'Produce', 'Meat & Seafood', 'Dairy & Eggs', 'Bakery & Grains', 'Pantry', 'Frozen', 'Drinks', 'Other',
];

// Specific phrases checked FIRST, because a general keyword would get them wrong:
// "peanut butter" contains "butter" (Dairy) and "chicken broth" contains "chicken" (Meat).
const PHRASES = [
  [/\bfrozen\b|ice cream|popsicle/, 'Frozen'],
  [/peanut butter|almond butter|\bbroth\b|\bsoup\b|\bcanned\b|bouillon|pizza sauce/, 'Pantry'],
  [/almond milk|oat milk|soy milk/, 'Dairy & Eggs'],
  [/eggplant/, 'Produce'],
  [/\b(hamburger|hot dog|sandwich) (buns?|rolls?)/, 'Bakery & Grains'],
];

// Keywords that hint at a section. The first section with a matching word wins.
const KEYWORDS = {
  'Produce': ['apple', 'banana', 'orange', 'berr', 'grape', 'melon', 'lemon', 'lime', 'avocado', 'tomato',
    'lettuce', 'salad', 'greens', 'spinach', 'kale', 'broccoli', 'carrot', 'celery', 'cucumber', 'pepper',
    'onion', 'garlic', 'potato', 'mushroom', 'zucchini', 'squash', 'cabbage', 'green bean', 'corn on', 'fruit',
    'vegetable', 'veggie', 'herb', 'cilantro', 'peach', 'pear', 'pineapple', 'mango', 'kiwi', 'cherr'],
  'Meat & Seafood': ['chicken', 'beef', 'steak', 'turkey', 'pork', 'ham', 'bacon', 'sausage', 'salmon', 'tuna steak',
    'tilapia', 'cod', 'shrimp', 'fish', 'lamb', 'deli', 'ground'],
  'Dairy & Eggs': ['milk', 'yogurt', 'cheese', 'butter', 'egg', 'cream', 'cottage', 'kefir'],
  'Bakery & Grains': ['bread', 'bagel', 'tortilla', 'bun', 'roll', 'muffin', 'english muffin', 'pita', 'wrap'],
  'Drinks': ['water', 'soda', 'juice', 'coffee', 'tea', 'sports drink', 'seltzer', 'sparkling', 'beer', 'electrolyte'],
  'Pantry': ['rice', 'pasta', 'oat', 'cereal', 'bean', 'lentil', 'peanut butter', 'almond', 'nut', 'oil', 'vinegar',
    'sauce', 'salsa', 'spice', 'salt', 'flour', 'sugar', 'honey', 'can', 'tuna', 'soup', 'broth', 'chip', 'popcorn',
    'granola', 'bar', 'protein powder', 'whey', 'dressing', 'mayo', 'mustard', 'ketchup', 'quinoa', 'cracker'],
};

export function guessCategory(name) {
  const n = ` ${name.toLowerCase()} `;
  for (const [re, cat] of PHRASES) if (re.test(n)) return cat;
  for (const [cat, words] of Object.entries(KEYWORDS)) {
    // \b = "word boundary": "ham" matches "ham slices" but not "graham crackers".
    if (words.some(w => new RegExp(`\\b${w}`).test(n))) return cat;
  }
  return 'Other';
}

// Foods that fit a high-protein, calorie-controlled plan. One tap to add.
export const STAPLES = [
  'Chicken breast', 'Ground turkey 93% lean', 'Eggs', 'Greek yogurt, plain', 'Cottage cheese',
  'Broccoli', 'Salad greens', 'Bananas', 'Berries', 'Oatmeal', 'Brown rice', 'Sweet potatoes',
  'Canned tuna', 'Black beans', 'Whole wheat bread', 'Frozen mixed vegetables', 'Water / sparkling water',
];

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * Add an item to the list. Returns { list, status }:
 *   'added'      — new item
 *   'unchecked'  — it was already bought (checked), so we put it back on the to-buy list
 *   'duplicate'  — it's already on the list, nothing changed
 */
export function addItem(list, name, qty = '', category = null) {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return { list, status: 'empty' };
  const existing = list.find(i => i.name.toLowerCase() === clean.toLowerCase());
  if (existing) {
    if (!existing.checked) return { list, status: 'duplicate' };
    return { list: list.map(i => (i === existing ? { ...i, checked: false, qty: qty || i.qty } : i)), status: 'unchecked' };
  }
  const item = { id: newId(), name: clean, qty: qty.trim(), category: category || guessCategory(clean), checked: false };
  return { list: [...list, item], status: 'added' };
}

// Group the NOT-yet-bought items by section, in store order; skip empty sections.
export function groupForStore(list) {
  return CATEGORIES
    .map(cat => ({ category: cat, items: list.filter(i => !i.checked && i.category === cat) }))
    .filter(g => g.items.length);
}
