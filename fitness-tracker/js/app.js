// app.js — starts the app and switches between screens ("views").
//
// The URL hash (#today, #food, …) says which screen to show. When you tap a tab,
// the hash changes, the browser fires a "hashchange" event, and we draw that view.

import { load, save, todayISO } from './storage.js';
import { getForecast } from './weather.js';
import { $, $$, icon } from './ui.js';
import { initTimer } from './timer.js';
import * as today from './views/today.js';
import * as food from './views/food.js';
import * as workout from './views/workout.js';
import * as weather from './views/weather.js';
import * as progress from './views/progress.js';
import * as settings from './views/settings.js';
import * as shopping from './views/shopping.js';

const VIEWS = { today, food, shopping, workout, weather, progress, settings };

// `ctx` (context) is handed to every view: the data plus a few shared actions.
const ctx = {
  state: load(),
  foodDate: todayISO(),
  foodUI: { mode: 'log' },                 // Food tab: 'log' or 'recipes'
  workoutUI: { type: null, shuffle: 0 },  // null = "today's scheduled workout"
  weather: { data: null, loading: false, error: null },

  // Save to the device, then redraw the current screen.
  save() { save(this.state); render(); },
  // Save WITHOUT redrawing (for background bookkeeping, like the recipe feed history).
  persist() { save(this.state); },
  render: () => render(),

  // Fetch the forecast (at most every 30 min unless forced).
  async loadWeather(force = false) {
    const place = this.state.settings.weatherPlace;
    const w = this.weather;
    if (!place || w.loading) return;
    if (!force && w.data && Date.now() - w.data.fetchedAt < 30 * 60 * 1000 && w.place === place.name) return;
    w.loading = true; w.error = null; render();
    try {
      w.data = await getForecast(place.lat, place.lon);
      w.place = place.name;
    } catch (e) {
      w.error = e.message;
    } finally {
      w.loading = false; render();
    }
  },
};

function currentTab() {
  const tab = location.hash.slice(1);
  return VIEWS[tab] ? tab : 'today';
}

let lastTab = null;
function render() {
  const tab = currentTab();
  const view = VIEWS[tab];
  $('#page-title').textContent = view.title;
  $('#topbar-extra').innerHTML = tab === 'settings'
    ? '<a href="#today" class="icon-btn" aria-label="Close settings">✕</a>'
    : `<a href="#settings" class="icon-btn" aria-label="Settings">${icon('gear')}</a>`;
  $$('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  // Give each draw a FRESH container. Event listeners attached to the old one are
  // thrown away with it, so they never pile up when the screen is redrawn.
  const container = document.createElement('div');
  // Fade in only when you switch screens: redraws on the same screen (tapping a set,
  // adding water) should update instantly instead of flashing.
  container.className = tab === lastTab ? 'view-inner' : 'view-inner enter';
  lastTab = tab;
  $('#view').replaceChildren(container);
  view.render(ctx, container);
}

// Fill in the tab bar's line icons.
$$('[data-icon]').forEach(s => { s.innerHTML = icon(s.dataset.icon); });
initTimer();

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
render();
ctx.loadWeather();
