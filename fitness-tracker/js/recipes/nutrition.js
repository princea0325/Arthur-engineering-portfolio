// recipes/nutrition.js — calculates nutrition from ingredient weights.
//
// For each ingredient:   grams / 100 × (nutrition per 100 g)
// Add them all up, then divide by the number of servings.

import { INGREDIENTS } from './ingredients.js';

export function recipeNutrition(recipe) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const [key, grams] of recipe.ingredients) {
    const info = INGREDIENTS[key];
    if (!info) throw new Error(`Unknown ingredient "${key}" in ${recipe.id}`);
    const [kcal, protein, carbs, fat] = info;
    const f = grams / 100;
    total.kcal += kcal * f; total.protein += protein * f; total.carbs += carbs * f; total.fat += fat * f;
  }
  const per = n => Math.round(n / recipe.serves);
  return { kcal: per(total.kcal), protein: per(total.protein), carbs: per(total.carbs), fat: per(total.fat) };
}

// Ingredients worth putting on a shopping list (skips pantry staples like oil and spices).
export function shoppingItems(recipe) {
  const names = recipe.ingredients
    .map(([key]) => INGREDIENTS[key])
    .filter(info => info && !info[4]?.pantry)
    .map(info => info[4].shop);
  return [...new Set(names)];
}
