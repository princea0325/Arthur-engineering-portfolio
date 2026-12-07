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

// ---------- Line icons ----------
// Each icon is a few SVG path commands on a 24×24 grid. stroke="currentColor"
// means the icon takes the text color around it, so it works in light and dark mode.
const ICONS = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>',
  food: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 21V3c-2 1-3 4-3 7s1 3 3 3"/>',
  cart: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  dumbbell: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 11 3.5 3.5 0 0 0 7 18z"/>',
  chart: '<path d="M4 19h16"/><path d="M5 15l4-4 3 3 6-7"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  drop: '<path d="M12 3s-6 6.5-6 11a6 6 0 0 0 12 0c0-4.5-6-11-6-11z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2h4"/>',
  shirt: '<path d="M8 3l-5 3 2 4 2-1v12h10V9l2 1 2-4-5-3c0 2-1.5 3-4 3s-4-1-4-3z"/>',
  bag: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v4M12 17.5v.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
export function icon(name, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// ---------- Progress ring ----------
// A circle whose outline is only partly drawn. The circle's outline length is 2πr;
// stroke-dasharray "drawn gap" draws `pct` of it and leaves the rest as a gap.
export function ring(value, max, { size = 168, stroke = 14, cls = '', center = '' } = {}) {
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return `<div class="ring ${cls} ${pct === 0 ? 'empty' : ''}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
      <circle class="ring-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"
        stroke-dasharray="${pct * len} ${len}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>
    <div class="ring-center">${center}</div>
  </div>`;
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
