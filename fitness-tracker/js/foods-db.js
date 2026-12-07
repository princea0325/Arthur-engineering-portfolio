// foods-db.js — common foods with approximate nutrition (based on USDA FoodData Central).
// Each entry is ONE serving: [name, serving description, kcal, protein g, carbs g, fat g]
// Values are rounded averages — packaged foods vary, so scan the label when you can.

const RAW = [
  // Proteins
  ['Chicken breast, grilled', '4 oz cooked', 187, 35, 0, 4],
  ['Chicken thigh, skinless', '4 oz cooked', 237, 30, 0, 12],
  ['Ground beef 90% lean', '4 oz cooked', 247, 30, 0, 13],
  ['Ground beef 80% lean', '4 oz cooked', 307, 29, 0, 20],
  ['Ground turkey 93% lean', '4 oz cooked', 220, 28, 0, 11],
  ['Steak, sirloin', '4 oz cooked', 230, 34, 0, 9],
  ['Salmon, baked', '4 oz cooked', 233, 25, 0, 14],
  ['Tilapia, baked', '4 oz cooked', 145, 30, 0, 3],
  ['Shrimp, cooked', '4 oz', 112, 27, 0, 1],
  ['Tuna, canned in water', '1 can (5 oz drained)', 120, 26, 0, 1],
  ['Egg, large', '1 egg', 72, 6, 0, 5],
  ['Egg whites', '1/2 cup', 63, 13, 1, 0],
  ['Turkey deli meat', '2 oz', 60, 10, 2, 1],
  ['Bacon', '2 slices', 86, 6, 0, 7],
  ['Tofu, firm', '1/2 cup', 181, 22, 4, 11],
  ['Protein shake (whey)', '1 scoop', 120, 24, 3, 1],
  // Dairy
  ['Greek yogurt, plain nonfat', '1 cup (227 g)', 133, 23, 8, 0],
  ['Milk, 2%', '1 cup', 122, 8, 12, 5],
  ['Milk, skim', '1 cup', 83, 8, 12, 0],
  ['Cheddar cheese', '1 oz', 114, 7, 0, 9],
  ['Cottage cheese, low fat', '1/2 cup', 92, 12, 5, 3],
  ['String cheese', '1 stick', 80, 7, 1, 6],
  // Grains & starches
  ['White rice, cooked', '1 cup', 205, 4, 45, 0],
  ['Brown rice, cooked', '1 cup', 218, 5, 46, 2],
  ['Oatmeal, cooked', '1 cup', 166, 6, 28, 4],
  ['Pasta, cooked', '1 cup', 220, 8, 43, 1],
  ['Bread, whole wheat', '1 slice', 80, 4, 14, 1],
  ['Bread, white', '1 slice', 75, 2, 14, 1],
  ['Bagel, plain', '1 medium', 277, 11, 55, 1],
  ['Tortilla, flour (8")', '1 tortilla', 146, 4, 25, 4],
  ['Tortilla, corn', '1 tortilla', 52, 1, 11, 1],
  ['Potato, baked', '1 medium', 161, 4, 37, 0],
  ['Sweet potato, baked', '1 medium', 103, 2, 24, 0],
  ['French fries', 'medium order', 365, 4, 48, 17],
  ['Cereal (e.g. corn flakes)', '1 cup', 100, 2, 24, 0],
  // Fruit
  ['Banana', '1 medium', 105, 1, 27, 0],
  ['Apple', '1 medium', 95, 0, 25, 0],
  ['Orange', '1 medium', 62, 1, 15, 0],
  ['Strawberries', '1 cup', 49, 1, 12, 0],
  ['Blueberries', '1 cup', 84, 1, 21, 0],
  ['Grapes', '1 cup', 104, 1, 27, 0],
  ['Watermelon', '1 cup', 46, 1, 12, 0],
  // Vegetables
  ['Broccoli, cooked', '1 cup', 55, 4, 11, 1],
  ['Green beans', '1 cup', 44, 2, 10, 0],
  ['Salad greens', '2 cups', 15, 1, 3, 0],
  ['Carrots', '1 cup', 52, 1, 12, 0],
  ['Corn', '1 cup', 143, 5, 31, 2],
  ['Mixed vegetables', '1 cup', 118, 5, 24, 0],
  ['Avocado', '1/2 avocado', 120, 1, 6, 11],
  ['Black beans', '1/2 cup', 114, 8, 20, 0],
  // Fats, snacks, extras
  ['Peanut butter', '2 tbsp', 188, 8, 6, 16],
  ['Almonds', '1 oz (23 nuts)', 164, 6, 6, 14],
  ['Olive oil', '1 tbsp', 119, 0, 0, 14],
  ['Butter', '1 tbsp', 102, 0, 0, 12],
  ['Ranch dressing', '2 tbsp', 129, 0, 2, 13],
  ['Mayonnaise', '1 tbsp', 94, 0, 0, 10],
  ['Potato chips', '1 oz', 152, 2, 15, 10],
  ['Popcorn, air popped', '3 cups', 93, 3, 19, 1],
  ['Granola bar', '1 bar', 120, 2, 20, 4],
  ['Dark chocolate', '1 oz', 170, 2, 13, 12],
  ['Ice cream, vanilla', '1/2 cup', 137, 2, 16, 7],
  // Meals & fast food (typical)
  ['Pizza, pepperoni', '1 large slice', 313, 13, 36, 13],
  ['Cheeseburger', '1 single', 303, 15, 33, 12],
  ['Burrito, chicken', '1 burrito', 600, 32, 70, 20],
  ['Chicken sandwich, fried', '1 sandwich', 440, 28, 40, 19],
  ['Chicken nuggets', '6 pieces', 270, 14, 16, 17],
  ['Sub sandwich, turkey 6"', '1 sub', 280, 18, 46, 4],
  // Drinks
  ['Soda, regular', '12 oz can', 140, 0, 39, 0],
  ['Orange juice', '1 cup', 112, 2, 26, 0],
  ['Sports drink', '20 oz bottle', 140, 0, 36, 0],
  ['Beer, regular', '12 oz', 153, 2, 13, 0],
  ['Beer, light', '12 oz', 103, 1, 6, 0],
  ['Coffee with cream & sugar', '12 oz', 70, 1, 9, 3],
  ['Latte, 2% milk', '16 oz', 190, 13, 19, 7],
];

export const COMMON_FOODS = RAW.map(([name, serving, kcal, protein, carbs, fat]) => ({
  name, serving, kcal, protein, carbs, fat, source: 'common'
}));
