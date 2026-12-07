// views/recipes.js — the "Recipes" side of the Food tab: today's picks, browsing, and a recipe page.
import { todayISO } from '../storage.js';
import { RECIPES, CATEGORIES } from '../recipes/recipes.js';
import { recipeNutrition, shoppingItems } from '../recipes/nutrition.js';
import { todaysPicks, reshuffle } from '../recipes/feed.js';
import { addItem } from '../shopping.js';
import { calorieTarget } from '../calc.js';
import { esc, fmt, $, toast, totals, latestWeight, icon } from '../ui.js';

const NUTRITION = Object.fromEntries(RECIPES.map(r => [r.id, recipeNutrition(r)]));
const byId = id => RECIPES.find(r => r.id === id);
const SLOT_LABELS = { dinner: 'Dinner', lunch: 'Lunch', breakfast: 'Breakfast', dessert: 'Treat' };

function recipeState(s) {
  return (s.recipes ||= { favorites: [], hidden: [], history: {}, today: null });
}

// Today's feed (see todaysPicks in recipes/feed.js). Saves quietly if history changed.
export function todaysFeed(ctx) {
  const { feed, changed } = todaysPicks(RECIPES, recipeState(ctx.state), todayISO());
  if (changed) ctx.persist();
  return feed;
}

function newIdeas(ctx, feed) {
  reshuffle(recipeState(ctx.state), feed);
  ctx.save();
}

// A short preview with one recipe from each category in turn (not six tacos in a row).
function mixedPreview(list, n) {
  const groups = Object.keys(CATEGORIES).map(c => list.filter(r => r.cat === c)).filter(g => g.length);
  const out = [];
  for (let i = 0; out.length < n && groups.some(g => g[i]); i++) {
    for (const g of groups) if (g[i] && out.length < n) out.push(g[i]);
  }
  return out;
}

function remainingKcal(ctx) {
  const s = ctx.state;
  const target = calorieTarget({ ...s.profile, weightLb: latestWeight(s) });
  return Math.round(target - totals(s.foodLog[todayISO()] || []).kcal);
}

function fitBadge(kcal, left) {
  return kcal <= left
    ? `<span class="fit ok">${icon('check')} Fits your ${fmt(left)} left</span>`
    : `<span class="fit over">${fmt(kcal - Math.max(0, left))} over what's left</span>`;
}

function card(r, ctx, { slot = '', left = Infinity } = {}) {
  const n = NUTRITION[r.id];
  const fav = recipeState(ctx.state).favorites.includes(r.id);
  return `<button class="recipe-card" data-recipe="${r.id}">
    <span class="recipe-tile cat-${r.cat}" aria-hidden="true">${CATEGORIES[r.cat].emoji}</span>
    <span class="recipe-info">
      ${slot ? `<span class="recipe-slot">${slot}</span>` : ''}
      <strong>${esc(r.name)}${fav ? ' <span class="fav-dot" aria-label="favorite">♥</span>' : ''}</strong>
      <span class="small muted">${fmt(n.kcal)} kcal · ${n.protein} g protein · ${r.time} min</span>
      ${Number.isFinite(left) ? fitBadge(n.kcal, left) : ''}
    </span>
  </button>`;
}

// The switch at the top of the Food tab.
export function modeSwitch(ctx) {
  const mode = ctx.foodUI.mode;
  return `<div class="segmented food-mode" role="tablist" aria-label="Food">
    <button data-food-mode="log" class="${mode === 'log' ? 'on' : ''}" role="tab" aria-selected="${mode === 'log'}">Log</button>
    <button data-food-mode="recipes" class="${mode === 'recipes' ? 'on' : ''}" role="tab" aria-selected="${mode === 'recipes'}">Recipes</button>
  </div>`;
}
export function bindModeSwitch(ctx, el) {
  el.querySelectorAll('[data-food-mode]').forEach(b => b.onclick = () => { ctx.foodUI.mode = b.dataset.foodMode; ctx.render(); });
}

export function renderRecipes(ctx, el) {
  const s = ctx.state;
  const R = recipeState(s);
  const ui = (ctx.recipeUI ||= { cat: 'all', q: '', showAll: false });
  const feed = todaysFeed(ctx);
  const left = remainingKcal(ctx);

  const visible = RECIPES.filter(r => {
    if (ui.cat === 'hidden') return R.hidden.includes(r.id);
    if (R.hidden.includes(r.id)) return false;
    if (ui.cat === 'fav') return R.favorites.includes(r.id);
    if (ui.cat !== 'all' && r.cat !== ui.cat) return false;
    return !ui.q || r.name.toLowerCase().includes(ui.q.toLowerCase());
  });

  const collapsed = ui.cat === 'all' && !ui.q && !ui.showAll && visible.length > 6;

  el.innerHTML = `
    ${modeSwitch(ctx)}
    <section class="card">
      <div class="row between">
        <h2>${icon('food')} Today's picks</h2>
        <button class="soft small" id="new-ideas">${icon('shuffle')} New ideas</button>
      </div>
      <p class="muted small">Lighter takes on the food you love. Fresh picks every day, and no lunch or dinner repeats within 10 days. You have <strong>${fmt(Math.max(0, left))} kcal</strong> left today.</p>
      <div class="recipe-list">
        ${['dinner', 'lunch', 'breakfast', 'dessert'].filter(k => feed[k]).map(k => card(feed[k], ctx, { slot: SLOT_LABELS[k], left })).join('')}
      </div>
    </section>

    <section class="card">
      <h2>Browse recipes</h2>
      <input type="search" id="recipe-search" placeholder="Search recipes (e.g. alfredo, tacos)" value="${esc(ui.q)}" aria-label="Search recipes">
      <div class="chips">
        <button data-cat="all" class="${ui.cat === 'all' ? 'on' : ''}">All</button>
        <button data-cat="fav" class="${ui.cat === 'fav' ? 'on' : ''}">♥ Favorites</button>
        ${Object.entries(CATEGORIES).map(([k, c]) => `<button data-cat="${k}" class="${ui.cat === k ? 'on' : ''}">${c.emoji} ${c.label}</button>`).join('')}
        ${R.hidden.length ? `<button data-cat="hidden" class="${ui.cat === 'hidden' ? 'on' : ''}">Hidden (${R.hidden.length})</button>` : ''}
      </div>
      <div class="recipe-list" id="recipe-results">
        ${(collapsed ? mixedPreview(visible, 6) : visible).map(r => card(r, ctx)).join('') || `<p class="muted small">${ui.cat === 'fav' ? 'Tap ♥ on a recipe to save it here.' : 'No recipes match.'}</p>`}
      </div>
      ${collapsed ? `<button class="soft block" id="show-all">Show all ${visible.length} recipes</button>` : ''}
    </section>`;

  bindModeSwitch(ctx, el);
  el.querySelector('#show-all')?.addEventListener('click', () => { ui.showAll = true; ctx.render(); });
  el.querySelector('#new-ideas').onclick = () => { newIdeas(ctx, feed); toast('Fresh ideas for today'); };
  el.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { ui.cat = b.dataset.cat; ctx.render(); });
  const search = el.querySelector('#recipe-search');
  search.oninput = () => {
    ui.q = search.value;
    const results = el.querySelector('#recipe-results');
    const q = ui.q.toLowerCase();
    results.innerHTML = RECIPES.filter(r => !R.hidden.includes(r.id) && (ui.cat === 'all' || r.cat === ui.cat || (ui.cat === 'fav' && R.favorites.includes(r.id))) && r.name.toLowerCase().includes(q))
      .map(r => card(r, ctx)).join('') || '<p class="muted small">No recipes match.</p>';
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-recipe]');
    if (b) openRecipe(ctx, byId(b.dataset.recipe));
  });
}

// ---------- The full recipe page (a pop-up dialog) ----------
export function openRecipe(ctx, r) {
  const s = ctx.state;
  const R = recipeState(s);
  const n = NUTRITION[r.id];
  const left = remainingKcal(ctx);
  const fav = R.favorites.includes(r.id);
  const hidden = R.hidden.includes(r.id);
  const q = encodeURIComponent(r.search);
  const defaultMeal = r.cat === 'breakfast' ? 'Breakfast' : r.cat === 'dessert' ? 'Snack' : new Date().getHours() < 15 ? 'Lunch' : 'Dinner';

  const dlg = $('#recipe-dialog');
  dlg.querySelector('#recipe-body').innerHTML = `
    <div class="recipe-hero cat-${r.cat}"><span aria-hidden="true">${CATEGORIES[r.cat].emoji}</span>
      <button class="icon-btn recipe-close" data-act="close" aria-label="Close">✕</button></div>
    <div class="stack">
      <div>
        <div class="muted small">${CATEGORIES[r.cat].label} · ${r.time} min · makes ${r.serves} servings</div>
        <h2 class="recipe-title">${esc(r.name)}</h2>
      </div>
      <div class="nutri">
        <div><strong>${fmt(n.kcal)}</strong><span>kcal</span></div>
        <div><strong>${n.protein}g</strong><span>protein</span></div>
        <div><strong>${n.carbs}g</strong><span>carbs</span></div>
        <div><strong>${n.fat}g</strong><span>fat</span></div>
      </div>
      <div class="muted small center">per serving · ${fitBadge(n.kcal, left)}</div>
      <div class="tip">${icon('check')}<span><strong>Why it's lighter:</strong> ${esc(r.lighter)}</span></div>

      <div class="log-row">
        <select id="r-servings" aria-label="Servings">
          ${[0.5, 1, 1.5, 2].map(v => `<option value="${v}" ${v === 1 ? 'selected' : ''}>${v} serving${v === 1 ? '' : 's'}</option>`).join('')}
        </select>
        <select id="r-meal" aria-label="Meal">
          ${['Breakfast', 'Lunch', 'Dinner', 'Snack'].map(m => `<option ${m === defaultMeal ? 'selected' : ''}>${m}</option>`).join('')}
        </select>
        <button class="primary log-btn" data-act="log">${icon('plus')} Log it</button>
      </div>
      <div class="recipe-actions">
        <button class="soft" data-act="shop">${icon('cart')} Add to list</button>
        <button class="soft" data-act="fav" aria-pressed="${fav}">${fav ? '♥ Saved' : '♡ Save'}</button>
        <button class="soft" data-act="hide">${hidden ? 'Show again' : 'Not for me'}</button>
      </div>

      <h3>Ingredients</h3>
      <ul class="bullets">${r.ingredients.map(i => `<li>${esc(i[2])}</li>`).join('')}</ul>
      <h3>Steps</h3>
      <ol class="steps">${r.steps.map(st => `<li>${esc(st)}</li>`).join('')}</ol>

      <h3>Compare more versions</h3>
      <div class="row">
        <a class="btn soft grow" href="https://cooking.nytimes.com/search?q=${q}" target="_blank" rel="noopener">NYT Cooking ↗</a>
        <a class="btn soft grow" href="https://www.allrecipes.com/search?q=${q}" target="_blank" rel="noopener">Allrecipes ↗</a>
      </div>
      <p class="muted small">Nutrition is calculated from the ingredient amounts above using USDA values. It's an estimate: brands and portions vary.</p>
    </div>`;

  dlg.querySelector('#recipe-body').onclick = e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'close') return dlg.close();
    if (act === 'log') {
      const servings = Number(dlg.querySelector('#r-servings').value);
      const meal = dlg.querySelector('#r-meal').value;
      (s.foodLog[todayISO()] ||= []).push({ name: r.name, serving: '1 serving (recipe)', kcal: n.kcal, protein: n.protein, carbs: n.carbs, fat: n.fat, servings, meal });
      dlg.close(); ctx.save(); toast(`Logged ${r.name}`);
    }
    if (act === 'shop') {
      let list = s.shoppingList, added = 0;
      for (const name of shoppingItems(r)) {
        const res = addItem(list, name);
        if (res.status !== 'duplicate') added++;
        list = res.list;
      }
      s.shoppingList = list; ctx.persist();
      toast(added ? `Added ${added} item${added === 1 ? '' : 's'} to your shopping list` : 'Already on your list');
    }
    if (act === 'fav') {
      R.favorites = fav ? R.favorites.filter(id => id !== r.id) : [...R.favorites, r.id];
      ctx.save(); openRecipe(ctx, r);
      toast(fav ? 'Removed from favorites' : 'Saved to favorites ♥');
    }
    if (act === 'hide') {
      R.hidden = hidden ? R.hidden.filter(id => id !== r.id) : [...R.hidden, r.id];
      dlg.close(); ctx.save();
      toast(hidden ? 'It’s back in your recipes' : 'Got it, you won’t see that one again');
    }
  };
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
