// views/today.js — the home dashboard.
import { todayISO } from '../storage.js';
import { calorieTarget, macroTargets, bmi } from '../calc.js';
import { programWeek, programPhase, WEEKLY_SCHEDULE, TYPE_LABELS } from '../workouts.js';
import { describe } from '../weather.js';
import { esc, fmt, fmt1, bar, totals, latestWeight, toast } from '../ui.js';

export const title = 'Today';

export function render(ctx, el) {
  const s = ctx.state, p = s.profile;
  const weight = latestWeight(s);
  const target = calorieTarget({ ...p, weightLb: weight });
  const macros = macroTargets(p, target);
  const t = totals(s.foodLog[todayISO()] || []);
  const left = target - t.kcal;

  const week = programWeek(p.startDate);
  const phase = programPhase(week);
  const type = WEEKLY_SCHEDULE[new Date().getDay()];
  const doneToday = s.workoutsDone.some(w => w.date === todayISO());

  const lost = p.startWeightLb - weight;
  const toLose = p.startWeightLb - p.goalWeightLb;

  const w = ctx.weather;
  let weatherHtml;
  if (!s.settings.weatherPlace) weatherHtml = `<p class="muted">Set your location to see the forecast.</p><a class="btn ghost" href="#weather">Set location</a>`;
  else if (w.loading && !w.data) weatherHtml = `<p class="muted">Loading forecast…</p>`;
  else if (w.error && !w.data) weatherHtml = `<p class="error">${esc(w.error)}</p>`;
  else if (w.data) {
    const [label, icon] = describe(w.data.current.code);
    weatherHtml = `
      <div class="row between">
        <div><div class="big">${icon} ${Math.round(w.data.current.tempF)}°F</div>
        <div class="muted small">${esc(label)} · feels ${Math.round(w.data.current.feelsF)}°</div></div>
        <a href="#weather" class="btn ghost small">Forecast</a>
      </div>
      ${w.data.bad
        ? `<div class="alert warn">⚠️ <strong>Bad weather for heading out:</strong> ${esc(w.data.reasons.join(', '))}. Plan an indoor workout.</div>`
        : `<div class="alert ok">✅ Good to head out.</div>`}`;
  }

  el.innerHTML = `
    <section class="card hero">
      <div class="muted small">Calories left today</div>
      <div class="hero-num ${left < 0 ? 'over' : ''}">${fmt(Math.abs(left))}${left < 0 ? ' over' : ''}</div>
      ${bar(t.kcal, target, { cls: left < 0 ? 'over' : '', label: `${fmt(t.kcal)} eaten of ${fmt(target)} target` })}
      <div class="macros">
        <div><span class="muted small">Protein</span>${bar(t.protein, macros.protein, { label: `${fmt(t.protein)} / ${macros.protein} g` })}</div>
        <div><span class="muted small">Carbs</span>${bar(t.carbs, macros.carbs, { label: `${fmt(t.carbs)} / ${macros.carbs} g` })}</div>
        <div><span class="muted small">Fat</span>${bar(t.fat, macros.fat, { label: `${fmt(t.fat)} / ${macros.fat} g` })}</div>
      </div>
      <a href="#food" class="btn primary block">+ Log food</a>
    </section>

    <section class="card">
      <div class="row between">
        <h2>Today's workout</h2>
        <span class="pill">Week ${week} · ${esc(phase.name)}</span>
      </div>
      <p class="big-ish">${esc(TYPE_LABELS[type])}</p>
      <p class="muted small">${esc(phase.focus)}</p>
      ${doneToday ? '<div class="alert ok">✅ Workout done today. Nice work!</div>' : ''}
      <a href="#workout" class="btn ${doneToday ? 'ghost' : 'primary'} block">${doneToday ? 'View workouts' : 'Start workout'}</a>
    </section>

    <section class="card"><h2>Weather</h2>${weatherHtml}</section>

    <section class="card">
      <h2>Weight goal</h2>
      <div class="stats">
        <div><div class="stat">${fmt1(weight)}</div><div class="muted small">current lb</div></div>
        <div><div class="stat">${fmt1(Math.max(0, lost))}</div><div class="muted small">lost</div></div>
        <div><div class="stat">${fmt1(Math.max(0, weight - p.goalWeightLb))}</div><div class="muted small">to go</div></div>
        <div><div class="stat">${bmi(weight, p.heightIn).toFixed(1)}</div><div class="muted small">BMI</div></div>
      </div>
      ${bar(Math.max(0, lost), toLose, { cls: 'good', label: `${Math.round(Math.max(0, lost) / toLose * 100)}% of the way to ${p.goalWeightLb} lb` })}
      <form id="quick-weigh" class="row">
        <input name="lb" type="number" inputmode="decimal" step="0.1" min="50" max="700" placeholder="Today's weight (lb)" aria-label="Today's weight in pounds" required>
        <button class="primary">Log</button>
      </form>
    </section>`;

  el.querySelector('#quick-weigh').addEventListener('submit', e => {
    e.preventDefault();
    const lb = Number(new FormData(e.target).get('lb'));
    const date = todayISO();
    s.weights = s.weights.filter(x => x.date !== date).concat({ date, lb });
    ctx.save();
    toast(`Logged ${lb} lb`);
  });
}
