// views/weather.js — forecast with a "should I head out?" verdict.
import { describe, badWeatherReasons, searchPlace, myLocation } from '../weather.js';
import { esc, toast } from '../ui.js';

export const title = 'Weather';

const hourLabel = t => new Date(t).toLocaleTimeString([], { hour: 'numeric' });
const dayLabel = d => new Date(d + 'T00:00:00').toLocaleDateString([], { weekday: 'short' });

export function render(ctx, el) {
  const s = ctx.state;
  const place = s.settings.weatherPlace;
  const w = ctx.weather;
  const d = w.data;

  el.innerHTML = `
    <section class="card">
      <div class="muted small">Location</div>
      <div class="row between"><strong>${place ? esc(place.name) : 'Not set'}</strong>
        ${place ? `<button class="ghost small" id="refresh">↻ Refresh</button>` : ''}</div>
      <form id="place-form" class="row">
        <input name="q" placeholder="City or ZIP code" aria-label="City or ZIP code" required>
        <button class="ghost">Search</button>
      </form>
      <button class="ghost block" id="gps">📍 Use my current location</button>
      <ul class="results" id="place-results"></ul>
    </section>

    ${w.loading ? '<p class="muted center">Loading forecast…</p>' : ''}
    ${w.error ? `<div class="alert warn">${esc(w.error)}</div>` : ''}

    ${d ? `
    <section class="card">
      <div class="row between">
        <div class="hero-num">${describe(d.current.code)[1]} ${Math.round(d.current.tempF)}°</div>
        <div class="right"><strong>${esc(describe(d.current.code)[0])}</strong><br>
          <span class="muted small">Feels ${Math.round(d.current.feelsF)}° · Wind ${Math.round(d.current.windMph)} mph</span></div>
      </div>
      ${d.bad
        ? `<div class="alert warn">⚠️ <strong>Heads up before you leave:</strong> ${esc(d.reasons.join(', '))} in the next few hours. Consider the gym, the pool, or a home workout.</div>`
        : `<div class="alert ok">✅ Looks fine for heading out or an outdoor walk.</div>`}
    </section>

    <section class="card">
      <h2>Next 12 hours</h2>
      <div class="hours">
        ${d.hours.map(h => {
          const bad = badWeatherReasons(h).length > 0;
          return `<div class="hour ${bad ? 'bad' : ''}" title="${esc(describe(h.code)[0])}">
            <div class="small">${hourLabel(h.time)}</div>
            <div class="icon">${describe(h.code)[1]}</div>
            <div><strong>${Math.round(h.tempF)}°</strong></div>
            <div class="small muted">💧${h.precipProb}%</div>
            ${bad ? '<div class="small">⚠️</div>' : ''}
          </div>`;
        }).join('')}
      </div>
    </section>

    <section class="card">
      <h2>5-day forecast</h2>
      <ul class="days">
        ${d.days.map(day => `<li>
          <span class="day">${dayLabel(day.date)}</span>
          <span>${describe(day.code)[1]} <span class="small">${esc(describe(day.code)[0])}</span></span>
          <span class="small muted">💧${day.precipProb}%</span>
          <span><strong>${Math.round(day.hiF)}°</strong> <span class="muted">${Math.round(day.loF)}°</span></span>
        </li>`).join('')}
      </ul>
      <p class="muted small">Forecast data: Open-Meteo.com</p>
    </section>` : ''}`;

  const setPlace = p => { s.settings.weatherPlace = p; ctx.save(); ctx.loadWeather(true); };

  el.querySelector('#place-form').onsubmit = async e => {
    e.preventDefault();
    const list = el.querySelector('#place-results');
    list.innerHTML = '<li class="muted small">Searching…</li>';
    try {
      const places = await searchPlace(e.target.q.value.trim());
      list.innerHTML = places.length
        ? places.map((p, i) => `<li><button class="result" data-i="${i}"><span>${esc(p.name)}</span></button></li>`).join('')
        : '<li class="muted small">No matches. Try "City, State".</li>';
      list.querySelectorAll('button').forEach(b => b.onclick = () => setPlace(places[Number(b.dataset.i)]));
    } catch (err) {
      list.innerHTML = `<li class="muted small">${esc(err.message)}</li>`;
    }
  };
  el.querySelector('#gps').onclick = async () => {
    try { setPlace(await myLocation()); } catch (err) { toast(err.message); }
  };
  el.querySelector('#refresh')?.addEventListener('click', () => ctx.loadWeather(true));
}
