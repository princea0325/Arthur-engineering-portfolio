// views/food.js — log food by name, barcode, or nutrition label photo.
import { todayISO } from '../storage.js';
import { COMMON_FOODS } from '../foods-db.js';
import { searchFoods, lookupBarcode } from '../food-api.js';
import { startBarcodeScan, ocrLabel } from '../scanner.js';
import { parseNutritionLabel } from '../label-parser.js';
import { calorieTarget } from '../calc.js';
import { esc, fmt, $, toast, totals, niceDate, latestWeight } from '../ui.js';
import { renderRecipes, modeSwitch, bindModeSwitch } from './recipes.js';

export const title = 'Food';
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

function defaultMeal() {
  const h = new Date().getHours();
  return h < 11 ? 'Breakfast' : h < 15 ? 'Lunch' : h >= 17 && h < 21 ? 'Dinner' : 'Snack';
}

function shiftDate(iso, days) {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return todayISO(d);
}

// Show the "Add food" pop-up, pre-filled with `food`. Calls onAdd(entry) if confirmed.
function openFoodDialog(food, onAdd, note = '') {
  const dlg = $('#food-dialog');
  const form = $('#food-form');
  form.reset();
  for (const k of ['name', 'serving', 'kcal', 'protein', 'carbs', 'fat']) form.elements[k].value = food[k] ?? (k === 'name' || k === 'serving' ? '' : 0);
  form.elements.servings.value = 1;
  form.elements.meal.value = defaultMeal();
  form.elements.saveCustom.checked = food.source === 'label' || food.source === 'openfoodfacts';
  $('#food-dialog-note').textContent = note;
  dlg.onclose = () => {
    if (dlg.returnValue !== 'add') return;
    const f = new FormData(form);
    const n = k => Number(f.get(k)) || 0;
    onAdd({
      name: f.get('name').trim(), serving: f.get('serving').trim(), kcal: n('kcal'),
      protein: n('protein'), carbs: n('carbs'), fat: n('fat'),
      servings: n('servings') || 1, meal: f.get('meal'), saveCustom: f.get('saveCustom') === 'on',
    });
  };
  dlg.returnValue = '';
  dlg.showModal();
}

function foodRow(f, i, group) {
  return `<li><button class="result" data-group="${group}" data-i="${i}">
    <span><strong>${esc(f.name)}</strong><br><span class="muted small">${esc(f.serving || '')}</span></span>
    <span class="kcal">${fmt(f.kcal)}<small> kcal</small></span></button></li>`;
}

export function render(ctx, el) {
  // The Food tab has two sides: logging what you ate, and recipe ideas.
  if (ctx.foodUI.mode === 'recipes') return renderRecipes(ctx, el);

  const s = ctx.state;
  const date = ctx.foodDate;
  const entries = s.foodLog[date] || [];
  const t = totals(entries);
  const target = calorieTarget({ ...s.profile, weightLb: latestWeight(s) });
  let online = []; // results from Open Food Facts

  el.innerHTML = `
    ${modeSwitch(ctx)}
    <section class="card">
      <div class="row between">
        <button class="ghost small" id="prev-day" aria-label="Previous day">‹</button>
        <strong>${date === todayISO() ? 'Today' : esc(niceDate(date))}</strong>
        <button class="ghost small" id="next-day" aria-label="Next day" ${date >= todayISO() ? 'disabled' : ''}>›</button>
      </div>
      <div class="row between total-line">
        <span>${fmt(t.kcal)} / ${fmt(target)} kcal</span>
        <span class="muted small">P ${fmt(t.protein)}g · C ${fmt(t.carbs)}g · F ${fmt(t.fat)}g</span>
      </div>
    </section>

    <section class="card">
      <form id="search-form" class="row" role="search">
        <input id="search" type="search" placeholder="Search foods (e.g. banana, Cheerios)" autocomplete="off" aria-label="Search foods">
        <button class="primary">Search</button>
      </form>
      <div class="row actions">
        <button class="ghost" id="btn-barcode">📷 Scan barcode</button>
        <button class="ghost" id="btn-label">🏷️ Scan label</button>
        <button class="ghost" id="btn-quick">✏️ Quick add</button>
      </div>
      <input type="file" id="label-file" accept="image/*" capture="environment" hidden>
      <div id="ocr-progress" hidden><p class="muted small">Reading label… <span id="ocr-pct">0</span>%</p><div class="bar"><div class="bar-fill" id="ocr-bar" style="width:0"></div></div></div>
      <div id="results"></div>
    </section>

    ${MEALS.map(meal => {
      const list = entries.map((e, i) => ({ ...e, i })).filter(e => e.meal === meal);
      const mt = totals(list);
      return `<section class="card">
        <div class="row between"><h2>${meal}</h2><span class="muted">${fmt(mt.kcal)} kcal</span></div>
        ${list.length ? `<ul class="entries">${list.map(e => `
          <li><span><strong>${esc(e.name)}</strong><br>
            <span class="muted small">${e.servings !== 1 ? `${e.servings} × ` : ''}${esc(e.serving || 'serving')} · P ${fmt(e.protein * e.servings)} C ${fmt(e.carbs * e.servings)} F ${fmt(e.fat * e.servings)}</span></span>
            <span class="row"><span class="kcal">${fmt(e.kcal * e.servings)}</span>
            <button class="icon-btn" data-del="${e.i}" aria-label="Remove ${esc(e.name)}">🗑️</button></span></li>`).join('')}</ul>`
        : '<p class="muted small">Nothing logged.</p>'}
      </section>`;
    }).join('')}

    ${s.customFoods.length ? `<section class="card"><h2>My foods</h2><ul class="results">${s.customFoods.map((f, i) => foodRow(f, i, 'custom')).join('')}</ul></section>` : ''}
  `;

  bindModeSwitch(ctx, el);

  // ---- adding entries ----
  const addEntry = entry => {
    const { saveCustom, ...clean } = entry;
    (s.foodLog[date] ||= []).push(clean);
    if (saveCustom && !s.customFoods.some(f => f.name === clean.name)) {
      s.customFoods.unshift({ name: clean.name, serving: clean.serving, kcal: clean.kcal, protein: clean.protein, carbs: clean.carbs, fat: clean.fat, source: 'custom' });
    }
    ctx.save();
    toast(`Added ${clean.name}`);
  };

  // ---- search: local results instantly, online results on "Search" ----
  const results = $('#results', el);
  const searchBox = $('#search', el);
  let localMatches = [];
  const showResults = (q, status = '') => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = f => words.every(w => f.name.toLowerCase().includes(w));
    localMatches = words.length ? [...s.customFoods.filter(match), ...COMMON_FOODS.filter(match)].slice(0, 12) : [];
    results.innerHTML = (localMatches.length ? `<h3>Common & my foods</h3><ul class="results">${localMatches.map((f, i) => foodRow(f, i, 'local')).join('')}</ul>` : '')
      + (online.length ? `<h3>Packaged foods (Open Food Facts)</h3><ul class="results">${online.map((f, i) => foodRow(f, i, 'online')).join('')}</ul>` : '')
      + (status ? `<p class="muted small">${esc(status)}</p>` : '');
  };
  searchBox.addEventListener('input', () => { online = []; showResults(searchBox.value); });
  $('#search-form', el).addEventListener('submit', async e => {
    e.preventDefault();
    const q = searchBox.value.trim();
    if (!q) return;
    online = [];
    showResults(q, 'Searching packaged foods online…');
    try {
      online = await searchFoods(q);
      showResults(q, online.length ? '' : 'No packaged foods found online. Try fewer words, or Quick add.');
    } catch {
      showResults(q, 'Online search unavailable right now (offline?). Common foods still work.');
    }
  });
  el.addEventListener('click', e => {
    const btn = e.target.closest('button.result');
    if (btn) {
      const list = { local: localMatches, online, custom: s.customFoods }[btn.dataset.group];
      openFoodDialog(list[Number(btn.dataset.i)], addEntry);
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      s.foodLog[date].splice(Number(del.dataset.del), 1);
      ctx.save();
    }
  });

  // ---- date navigation ----
  $('#prev-day', el).onclick = () => { ctx.foodDate = shiftDate(date, -1); ctx.render(); };
  $('#next-day', el).onclick = () => { ctx.foodDate = shiftDate(date, 1); ctx.render(); };

  // ---- quick add ----
  $('#btn-quick', el).onclick = () => openFoodDialog({ name: searchBox.value.trim() }, addEntry);

  // ---- barcode scanning ----
  $('#btn-barcode', el).onclick = async () => {
    const dlg = $('#scan-dialog');
    const status = $('#scan-status');
    let stop = () => {};
    const handleCode = async code => {
      stop();
      status.textContent = `Found ${code}. Looking it up…`;
      try {
        const product = await lookupBarcode(code);
        dlg.close();
        if (product) openFoodDialog(product, addEntry, `From Open Food Facts (barcode ${code}). Double-check the serving size.`);
        else { toast('Product not in the database — try scanning the label instead'); $('#label-file').click(); }
      } catch {
        status.textContent = 'Lookup failed. Check your internet connection.';
      }
    };
    $('#scan-close').onclick = () => dlg.close();
    $('#manual-barcode').onsubmit = e => { e.preventDefault(); const c = e.target.code.value.trim(); if (c) handleCode(c); };
    dlg.onclose = () => stop();
    status.textContent = 'Starting camera…';
    dlg.showModal();
    try {
      stop = await startBarcodeScan($('#scan-video'), handleCode);
      status.textContent = 'Point the camera at the barcode…';
    } catch (err) {
      status.textContent = `Camera unavailable (${err.message}). You can type the number below.`;
    }
  };

  // ---- nutrition label photo -> OCR -> parse ----
  $('#btn-label', el).onclick = () => $('#label-file', el).click();
  $('#label-file', el).onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const prog = $('#ocr-progress', el);
    prog.hidden = false;
    try {
      const text = await ocrLabel(file, p => {
        $('#ocr-pct', el).textContent = Math.round(p * 100);
        $('#ocr-bar', el).style.width = `${p * 100}%`;
      });
      const r = parseNutritionLabel(text);
      prog.hidden = true;
      const found = ['kcal', 'protein', 'carbs', 'fat'].filter(k => r[k] != null).length;
      openFoodDialog(
        { name: searchBox.value.trim(), serving: r.serving || '', kcal: r.kcal ?? '', protein: r.protein ?? 0, carbs: r.carbs ?? 0, fat: r.fat ?? 0, source: 'label' },
        addEntry,
        found === 4
          ? `Read from the label${r.kcalEstimated ? ' (calories estimated from macros)' : ''}. Please check the numbers, then give it a name.`
          : `Only found ${found} of 4 values. Fill in the rest from the label. Tip: photograph the label flat, close up, in good light.`
      );
    } catch (err) {
      prog.hidden = true;
      toast(err.message);
    }
  };
}
