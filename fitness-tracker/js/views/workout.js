// views/workout.js — today's workout (gym or home), set tracking, rest timer, gym bag.
import { todayISO } from '../storage.js';
import { generateWorkout, programWeek, programPhase, PHASES, WEEKLY_SCHEDULE, TYPE_LABELS } from '../workouts.js';
import { outfitAdvice, gymBag } from '../outfit.js';
import { startRest } from '../timer.js';
import { esc, toast, daySeed, icon } from '../ui.js';

export const title = 'Workout';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const REST_PRESETS = [30, 60, 90, 120];
const restLabel = s => ({ 30: '30 sec', 60: '1 min', 90: '1½ min', 120: '2 min' }[s] || `${s} sec`);

export function render(ctx, el) {
  const s = ctx.state;
  const ui = ctx.workoutUI;
  const location = s.settings.location;
  const dow = new Date().getDay();
  const type = ui.type || WEEKLY_SCHEDULE[dow];
  const week = programWeek(s.profile.startDate);
  const lastTest = [...s.tests].sort((a, b) => a.date.localeCompare(b.date)).pop();
  const wx = ctx.weather.data;
  const bad = !!wx?.bad;
  const seed = daySeed(todayISO()) + ui.shuffle;

  const w = generateWorkout({
    type, location, week, seed, badWeather: bad,
    maxes: lastTest ? { pushups: lastTest.pushups, situps: lastTest.situps } : null,
    goalRunSeconds: s.testGoals.runSeconds,
    long: !ui.type && dow === 6, // Saturday = longer cardio
  });

  // Remember what you've checked off for THIS workout today (survives screen redraws).
  const key = [todayISO(), type, location, seed, bad].join('|');
  if (ui.progress?.key !== key) ui.progress = { key, done: {} };
  const done = ui.progress.done;

  const doneToday = s.workoutsDone.some(d => d.date === todayISO());
  const phase = programPhase(week);
  const outdoor = /outdoor/i.test(JSON.stringify(w.sections));
  const walkFit = outdoor && wx ? outfitAdvice(wx.current, 'walk') : null;
  const bag = location === 'gym' ? gymBag(w, { hot: (wx?.current.feelsF ?? 0) >= 85 }) : null;

  const itemHtml = (it, si, ii, restSection) => {
    const id = `${si}-${ii}`;
    if (restSection && it.sets) {
      const setsDone = Array.from({ length: it.sets }, (_, k) => !!done[`${id}-${k}`]);
      const complete = setsDone.every(Boolean);
      return `<li class="ex ${complete ? 'complete' : ''}">
        <div class="ex-text"><strong>${esc(it.name)}</strong><span class="small">${esc(it.detail)}</span></div>
        <div class="sets" role="group" aria-label="Sets for ${esc(it.name)}">
          ${setsDone.map((d, k) => `<button class="set ${d ? 'on' : ''}" data-set="${id}-${k}" aria-pressed="${d}" aria-label="Set ${k + 1}${d ? ' done' : ''}">${d ? icon('check') : k + 1}</button>`).join('')}
        </div>
      </li>`;
    }
    return `<li class="ex ${done[id] ? 'complete' : ''}"><label class="ex-check">
      <input type="checkbox" data-check="${id}" ${done[id] ? 'checked' : ''}>
      <span class="ex-text"><strong>${esc(it.name)}</strong><span class="small">${esc(it.detail)}</span></span></label></li>`;
  };

  el.innerHTML = `
    <section class="card">
      <div class="segmented" role="group" aria-label="Where are you training?">
        <button data-loc="gym" class="${location === 'gym' ? 'on' : ''}">Gym</button>
        <button data-loc="home" class="${location === 'home' ? 'on' : ''}">Home</button>
      </div>
      <div class="chips">
        <button data-type="" class="${!ui.type ? 'on' : ''}">Today's plan</button>
        ${Object.entries(TYPE_LABELS).map(([k, v]) => `<button data-type="${k}" class="${ui.type === k ? 'on' : ''}">${v}</button>`).join('')}
      </div>
    </section>

    ${bad ? `<div class="alert warn">${icon('alert')}<span>Bad weather (${esc(wx.reasons.join(', '))}): outdoor options are swapped for indoor ones.</span></div>` : ''}

    <section class="card timer-card">
      <div class="row between">
        <h2>${icon('timer')} Rest timer</h2>
        <label class="switch"><input type="checkbox" id="auto-rest" ${s.settings.autoRest ? 'checked' : ''}><span>Auto-start after a set</span></label>
      </div>
      <div class="chips presets">
        ${REST_PRESETS.map(sec => `<button data-rest="${sec}" class="${s.settings.restSeconds === sec ? 'on' : ''}">${restLabel(sec)}</button>`).join('')}
      </div>
      <p class="muted small">Tap a time to start now. Tap a numbered set bubble when you finish a set and your rest starts automatically.</p>
    </section>

    <section class="card workout">
      <div class="row between">
        <div><h2>${esc(w.title)}</h2><div class="muted small">${esc(w.subtitle)} · ~${w.minutes} min</div></div>
        <button class="soft small" id="shuffle">${icon('shuffle')} Shuffle</button>
      </div>
      ${w.sections.map((sec, si) => `
        <h3>${esc(sec.title)}</h3>
        ${sec.note ? `<p class="muted small">${esc(sec.note)}</p>` : ''}
        <ul class="exercises">${sec.items.map((it, ii) => itemHtml(it, si, ii, sec.rest)).join('')}</ul>`).join('')}
      <button class="${doneToday ? 'soft' : 'primary'} block" id="mark-done">${doneToday ? `${icon('check')} Done today (tap to undo)` : 'Mark workout complete'}</button>
    </section>

    ${walkFit ? `<section class="card">
      <h2>${icon('shirt')} Dress for your outdoor walk</h2>
      <p class="muted small">Feels like ${Math.round(wx.current.feelsF)}°F. You'll warm up, so dress as if it's ~${walkFit.effectiveF}°F.</p>
      ${walkFit.warning ? `<div class="alert warn">${icon('alert')}<span>${esc(walkFit.warning)}</span></div>` : ''}
      <ul class="bullets">${[...walkFit.items, ...walkFit.extras].map(i => `<li>${esc(i)}</li>`).join('')}</ul>
    </section>` : ''}

    ${bag ? `<section class="card">
      <h2>${icon('bag')} Gym bag</h2>
      <ul class="exercises">${bag.map((b, i) => `<li class="ex ${done['bag-' + i] ? 'complete' : ''}"><label class="ex-check">
        <input type="checkbox" data-check="bag-${i}" ${done['bag-' + i] ? 'checked' : ''}><span class="ex-text">${esc(b)}</span></label></li>`).join('')}</ul>
    </section>` : ''}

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

  // Rest timer controls
  el.querySelectorAll('[data-rest]').forEach(b => b.onclick = () => {
    const sec = Number(b.dataset.rest);
    s.settings.restSeconds = sec;
    startRest(sec);
    ctx.save();
  });
  el.querySelector('#auto-rest').onchange = e => { s.settings.autoRest = e.target.checked; ctx.save(); };

  // Plain checkboxes (warm-up, stretches, cardio, gym bag)
  el.querySelectorAll('[data-check]').forEach(c => c.onchange = () => {
    done[c.dataset.check] = c.checked;
    c.closest('.ex').classList.toggle('complete', c.checked);
  });

  // Set bubbles: mark a set done, then start the rest timer (unless that was the last set).
  el.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    const id = b.dataset.set;
    done[id] = !done[id];
    if (done[id] && s.settings.autoRest) {
      const [si] = id.split('-').map(Number);
      const sec = w.sections[si];
      const total = sec.items.reduce((n, it) => n + (it.sets || 0), 0);
      const finished = sec.items.reduce((n, it, ii) => n + Array.from({ length: it.sets || 0 }, (_, k) => done[`${si}-${ii}-${k}`]).filter(Boolean).length, 0);
      if (finished < total) startRest(s.settings.restSeconds);
      else toast(`${sec.title} complete! 💪`);
    }
    ctx.render();
  });

  el.querySelector('#mark-done').onclick = () => {
    const today = todayISO();
    if (doneToday) s.workoutsDone = s.workoutsDone.filter(d => d.date !== today);
    else { s.workoutsDone.push({ date: today, title: w.title }); toast('Workout logged. Great job! 💪'); }
    ctx.save();
  };
}
