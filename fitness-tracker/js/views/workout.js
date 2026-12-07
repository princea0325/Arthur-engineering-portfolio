// views/workout.js — today's workout, gym or home, with a weekly plan.
import { todayISO } from '../storage.js';
import { generateWorkout, programWeek, programPhase, PHASES, WEEKLY_SCHEDULE, TYPE_LABELS } from '../workouts.js';
import { esc, toast, daySeed } from '../ui.js';

export const title = 'Workout';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function render(ctx, el) {
  const s = ctx.state;
  const ui = ctx.workoutUI;
  const location = s.settings.location;
  const dow = new Date().getDay();
  const scheduled = WEEKLY_SCHEDULE[dow];
  const type = ui.type || scheduled;
  const week = programWeek(s.profile.startDate);
  const lastTest = [...s.tests].sort((a, b) => a.date.localeCompare(b.date)).pop();
  const bad = !!ctx.weather.data?.bad;

  const w = generateWorkout({
    type, location, week,
    seed: daySeed(todayISO()) + ui.shuffle,
    badWeather: bad,
    maxes: lastTest ? { pushups: lastTest.pushups, situps: lastTest.situps } : null,
    goalRunSeconds: s.testGoals.runSeconds,
    long: !ui.type && dow === 6, // Saturday = longer cardio
  });
  const done = s.workoutsDone.some(d => d.date === todayISO());
  const phase = programPhase(week);

  el.innerHTML = `
    <section class="card">
      <div class="segmented" role="group" aria-label="Where are you training?">
        <button data-loc="gym" class="${location === 'gym' ? 'on' : ''}">🏋️ Gym</button>
        <button data-loc="home" class="${location === 'home' ? 'on' : ''}">🏠 Home</button>
      </div>
      <div class="chips">
        <button data-type="" class="${!ui.type ? 'on' : ''}">Today's plan</button>
        ${Object.entries(TYPE_LABELS).map(([k, v]) => `<button data-type="${k}" class="${ui.type === k ? 'on' : ''}">${v}</button>`).join('')}
      </div>
    </section>

    ${bad ? `<div class="alert warn">⚠️ Bad weather (${esc(ctx.weather.data.reasons.join(', '))}) — outdoor options are replaced with indoor ones.</div>` : ''}

    <section class="card workout">
      <div class="row between">
        <div><h2>${esc(w.title)}</h2><div class="muted small">${esc(w.subtitle)} · ~${w.minutes} min</div></div>
        <button class="ghost small" id="shuffle" aria-label="Shuffle exercises">🔀 Shuffle</button>
      </div>
      ${w.sections.map((sec, si) => `
        <h3>${esc(sec.title)}</h3>
        ${sec.note ? `<p class="muted small">${esc(sec.note)}</p>` : ''}
        <ul class="checklist">
          ${sec.items.map((it, ii) => `<li><label><input type="checkbox" id="ex-${si}-${ii}">
            <span><strong>${esc(it.name)}</strong><br><span class="small">${esc(it.detail)}</span></span></label></li>`).join('')}
        </ul>`).join('')}
      <button class="${done ? 'ghost' : 'primary'} block" id="mark-done">${done ? '✅ Done today (tap to undo)' : 'Mark workout complete'}</button>
    </section>

    <section class="card">
      <h2>This week</h2>
      <ul class="schedule">
        ${WEEKLY_SCHEDULE.map((t, i) => `<li class="${i === dow ? 'today' : ''}"><span>${DAYS[i]}</span><span>${TYPE_LABELS[t]}${i === 6 ? ' (long)' : ''}</span></li>`).join('')}
      </ul>
    </section>

    <section class="card">
      <h2>Your road to the test</h2>
      <ol class="phases">
        ${PHASES.map(p => `<li class="${p.num === phase.num ? 'current' : p.num < phase.num ? 'past' : ''}">
          <strong>Phase ${p.num}: ${p.name}</strong> <span class="muted small">weeks ${p.weeks[0]}${p.weeks[1] > 100 ? '+' : '–' + p.weeks[1]}</span><br>
          <span class="small">${p.focus}</span></li>`).join('')}
      </ol>
      <p class="muted small">Joint pain (not just muscle soreness) during jogging? Go back to the elliptical or swimming for a week. That's the plan working, not failing.</p>
    </section>`;

  el.querySelectorAll('[data-loc]').forEach(b => b.onclick = () => { s.settings.location = b.dataset.loc; ctx.save(); });
  el.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { ui.type = b.dataset.type || null; ui.shuffle = 0; ctx.render(); });
  el.querySelector('#shuffle').onclick = () => { ui.shuffle++; ctx.render(); };
  el.querySelector('#mark-done').onclick = () => {
    const today = todayISO();
    if (done) s.workoutsDone = s.workoutsDone.filter(d => d.date !== today);
    else { s.workoutsDone.push({ date: today, title: w.title }); toast('Workout logged. Great job! 💪'); }
    ctx.save();
  };
}
