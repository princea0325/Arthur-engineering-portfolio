// views/today.js — the home dashboard.
import { todayISO } from '../storage.js';
import { calorieTarget, macroTargets, bmi } from '../calc.js';
import { programWeek, programPhase, WEEKLY_SCHEDULE, TYPE_LABELS } from '../workouts.js';
import { describe } from '../weather.js';
import { outfitAdvice } from '../outfit.js';
import { DEFAULT_GOAL_OZ, QUICK_ADDS, waterTotal, waterGoal, ozToCups } from '../hydration.js';
import { esc, fmt, fmt1, bar, totals, latestWeight, toast, icon, ring, greeting, niceDate } from '../ui.js';
import { todaysFeed, openRecipe } from './recipes.js';
import { recipeNutrition } from '../recipes/nutrition.js';
import { CATEGORIES } from '../recipes/recipes.js';

export const title = 'Today';

export function render(ctx, el) {
  const s = ctx.state, p = s.profile;
  const today = todayISO();
  const weight = latestWeight(s);
  const target = calorieTarget({ ...p, weightLb: weight });
  const macros = macroTargets(p, target);
  const t = totals(s.foodLog[today] || []);
  const left = target - t.kcal;

  const week = programWeek(p.startDate);
  const phase = programPhase(week);
  const type = WEEKLY_SCHEDULE[new Date().getDay()];
  const doneToday = s.workoutsDone.some(w => w.date === today);

  const w = ctx.weather;
  const hot = (w.data?.current.feelsF ?? 0) >= 85;
  const waterLog = s.water[today] || [];
  const drank = waterTotal(waterLog);
  const goalOz = waterGoal(p.waterGoalOz ?? DEFAULT_GOAL_OZ[p.sex], { workoutDay: type !== 'recovery', hot });

  const lost = p.startWeightLb - weight;
  const toLose = p.startWeightLb - p.goalWeightLb;

  let weatherHtml;
  if (!s.settings.weatherPlace) weatherHtml = `<p class="muted">Set your location to see the forecast and what to wear.</p><a class="btn soft" href="#weather">Set location</a>`;
  else if (w.loading && !w.data) weatherHtml = `<p class="muted">Loading forecast…</p>`;
  else if (w.error && !w.data) weatherHtml = `<p class="error">${esc(w.error)}</p>`;
  else if (w.data) {
    const [label, emoji] = describe(w.data.current.code);
    const fit = outfitAdvice(w.data.current, 'out');
    weatherHtml = `
      <a href="#weather" class="weather-row">
        <span class="weather-emoji" aria-hidden="true">${emoji}</span>
        <span class="grow"><span class="big">${Math.round(w.data.current.tempF)}°</span>
          <span class="muted"> ${esc(label)} · feels ${Math.round(w.data.current.feelsF)}°</span></span>
        <span class="chev" aria-hidden="true">›</span>
      </a>
      <div class="tip">${icon('shirt')}<span><strong>Wear:</strong> ${esc([...fit.items.slice(0, 2), ...fit.extras.slice(0, 1)].join(', '))}</span></div>
      ${w.data.bad
        ? `<div class="alert warn">${icon('alert')}<span><strong>Not great for heading out:</strong> ${esc(w.data.reasons.join(', '))}. An indoor workout is a good call.</span></div>`
        : `<div class="alert ok">${icon('check')}<span>Good to head out.</span></div>`}`;
  }

  const idea = todaysFeed(ctx).dinner;
  const ideaN = idea ? recipeNutrition(idea) : null;

  el.innerHTML = `
    <div class="hello">
      <div class="muted">${esc(niceDate(today, { weekday: 'long', month: 'long', day: 'numeric' }))}</div>
      <div class="hello-title">${greeting()} 👋</div>
    </div>

    <section class="card hero-card">
      ${ring(Math.min(t.kcal, target), target, {
        cls: left < 0 ? 'over' : '',
        center: `<div class="ring-num">${fmt(Math.abs(left))}</div><div class="ring-sub">${left < 0 ? 'kcal over' : 'kcal left'}</div>`,
      })}
      <div class="hero-side">
        <div><div class="label">Eaten</div><div class="val">${fmt(t.kcal)}</div></div>
        <div><div class="label">Target</div><div class="val">${fmt(target)}</div></div>
      </div>
      <div class="macros">
        <div><span class="label">Protein</span>${bar(t.protein, macros.protein, { cls: 'protein' })}<span class="small">${fmt(t.protein)}<span class="muted"> / ${macros.protein} g</span></span></div>
        <div><span class="label">Carbs</span>${bar(t.carbs, macros.carbs, { cls: 'carbs' })}<span class="small">${fmt(t.carbs)}<span class="muted"> / ${macros.carbs} g</span></span></div>
        <div><span class="label">Fat</span>${bar(t.fat, macros.fat, { cls: 'fat' })}<span class="small">${fmt(t.fat)}<span class="muted"> / ${macros.fat} g</span></span></div>
      </div>
      <a href="#food" class="btn primary block">${icon('plus')} Log food</a>
    </section>

    <section class="card water-card">
      <div class="row between">
        <h2>${icon('drop', 'tint-water')} Water</h2>
        <span class="small muted">${fmt1(ozToCups(drank))} of ${fmt1(ozToCups(goalOz))} cups</span>
      </div>
      <div class="water-top">
        ${ring(drank, goalOz, { size: 92, stroke: 10, cls: 'water', center: `<div class="ring-num sm">${Math.round(Math.min(100, drank / goalOz * 100))}%</div>` })}
        <div class="grow">
          <div class="water-amount"><strong>${fmt(drank)}</strong> <span class="muted">/ ${goalOz} oz</span></div>
          <div class="small muted">${drank >= goalOz ? 'Goal reached. Nice hydration! 🎉'
            : `${fmt(goalOz - drank)} oz to go${type !== 'recovery' ? ' · workout day +16 oz' : ''}${hot ? ' · hot day +16 oz' : ''}`}</div>
        </div>
      </div>
      <div class="water-btns">
        ${QUICK_ADDS.map(q => `<button class="water-btn" data-oz="${q.oz}"><strong>${q.label}</strong><span>${q.sub}</span></button>`).join('')}
      </div>
      ${waterLog.length ? `<button class="link-btn" id="water-undo">${icon('undo')} Undo last (${fmt1(waterLog.at(-1))} oz)</button>` : ''}
    </section>

    ${idea ? `<section class="card">
      <div class="row between"><h2>${icon('food')} Dinner idea</h2><a href="#food" id="more-recipes" class="small">More recipes ›</a></div>
      <button class="recipe-card" id="dinner-idea">
        <span class="recipe-tile cat-${idea.cat}" aria-hidden="true">${CATEGORIES[idea.cat].emoji}</span>
        <span class="recipe-info"><strong>${esc(idea.name)}</strong>
          <span class="small muted">${fmt(ideaN.kcal)} kcal · ${ideaN.protein} g protein · ${idea.time} min</span></span>
      </button>
    </section>` : ''}

    <section class="card">
      <div class="row between">
        <h2>${icon('dumbbell')} Today's workout</h2>
        <span class="pill">Week ${week} · ${esc(phase.name)}</span>
      </div>
      <p class="big-ish">${esc(TYPE_LABELS[type])}</p>
      <p class="muted small">${esc(phase.focus)}</p>
      ${doneToday ? `<div class="alert ok">${icon('check')}<span>Workout done today. Nice work!</span></div>` : ''}
      <a href="#workout" class="btn ${doneToday ? 'soft' : 'primary'} block">${doneToday ? 'View workouts' : 'Start workout'}</a>
    </section>

    <section class="card"><h2>${icon('cloud')} Weather</h2>${weatherHtml}</section>

    <section class="card">
      <h2>${icon('chart')} Weight goal</h2>
      <div class="stats">
        <div><div class="stat">${fmt1(weight)}</div><div class="label">current</div></div>
        <div><div class="stat">${fmt1(Math.max(0, lost))}</div><div class="label">lost</div></div>
        <div><div class="stat">${fmt1(Math.max(0, weight - p.goalWeightLb))}</div><div class="label">to go</div></div>
        <div><div class="stat">${bmi(weight, p.heightIn).toFixed(1)}</div><div class="label">BMI</div></div>
      </div>
      ${bar(Math.max(0, lost), toLose, { cls: 'good', label: `${Math.round(Math.max(0, lost) / toLose * 100)}% of the way to ${p.goalWeightLb} lb` })}
      <form id="quick-weigh" class="row">
        <input name="lb" type="number" inputmode="decimal" step="0.1" min="50" max="700" placeholder="Today's weight (lb)" aria-label="Today's weight in pounds" required>
        <button class="primary">Log</button>
      </form>
    </section>`;

  el.querySelector('#dinner-idea')?.addEventListener('click', () => openRecipe(ctx, idea));
  el.querySelector('#more-recipes')?.addEventListener('click', () => { ctx.foodUI.mode = 'recipes'; });

  el.querySelectorAll('[data-oz]').forEach(b => b.onclick = () => {
    const oz = Number(b.dataset.oz);
    (s.water[today] ||= []).push(oz);
    ctx.save();
    const total = waterTotal(s.water[today]);
    toast(total >= goalOz && total - oz < goalOz ? 'Water goal reached! 💧🎉' : `+${fmt1(oz)} oz water`);
  });
  el.querySelector('#water-undo')?.addEventListener('click', () => { s.water[today].pop(); ctx.save(); });

  el.querySelector('#quick-weigh').addEventListener('submit', e => {
    e.preventDefault();
    const lb = Number(new FormData(e.target).get('lb'));
    s.weights = s.weights.filter(x => x.date !== today).concat({ date: today, lb });
    ctx.save();
    toast(`Logged ${lb} lb`);
  });
}
