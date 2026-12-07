// ui.js — small helpers shared by every screen.

// Escape text before putting it into HTML (prevents XSS: text that sneaks in code).
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

export const fmt = n => Math.round(n).toLocaleString();
export const fmt1 = n => (Math.round(n * 10) / 10).toLocaleString();

// A horizontal progress bar. value/max, optional label shown on the right.
export function bar(value, max, { cls = '', label = '' } = {}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return `<div class="bar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="${Math.round(max)}" aria-valuenow="${Math.round(value)}">
    <div class="bar-fill" style="width:${pct}%"></div></div>${label ? `<div class="bar-label">${label}</div>` : ''}`;
}

// Sum calories/macros for a list of food entries.
export function totals(entries) {
  return entries.reduce((t, e) => {
    t.kcal += e.kcal * e.servings; t.protein += e.protein * e.servings;
    t.carbs += e.carbs * e.servings; t.fat += e.fat * e.servings;
    return t;
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

export function niceDate(iso, opts = { weekday: 'short', month: 'short', day: 'numeric' }) {
  return new Date(iso + 'T00:00:00').toLocaleDateString(undefined, opts);
}

export function latestWeight(state) {
  const w = [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).pop();
  return w ? w.lb : state.profile.startWeightLb;
}

// A simple day-number seed, so "today's workout" is the same all day.
export function daySeed(iso) {
  return Number(iso.replaceAll('-', '')) % 100000;
}
