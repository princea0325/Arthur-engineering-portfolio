// views/settings.js — your profile, goals, the calorie math, and backups.
import { DEFAULT_STATE, exportBackup, importBackup } from '../storage.js';
import { bmr, tdee, calorieTarget, macroTargets, bmi, weeksToGoal, fmtTime, parseTime } from '../calc.js';
import { esc, fmt, toast, latestWeight } from '../ui.js';
import { DEFAULT_GOAL_OZ } from '../hydration.js';
import { APP_VERSION } from '../version.js';

export const title = 'Settings';

export function render(ctx, el) {
  const s = ctx.state, p = s.profile, g = s.testGoals;
  const weight = latestWeight(s);
  const calc = { ...p, weightLb: weight };
  const target = calorieTarget(calc);
  const mac = macroTargets(p, target);
  const weeks = weeksToGoal(weight, p.goalWeightLb, p.lossPerWeekLb);
  const goalDate = new Date(Date.now() + weeks * 7 * 864e5).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  el.innerHTML = `
    <section class="card">
      <h2>Your numbers</h2>
      <table class="table math">
        <tr><td>BMR (calories burned at rest)</td><td>${fmt(bmr(calc))}</td></tr>
        <tr><td>× activity ${p.activity} = TDEE (daily burn)</td><td>${fmt(tdee(calc))}</td></tr>
        <tr><td>− deficit for ${p.lossPerWeekLb} lb/week</td><td>−${fmt(p.lossPerWeekLb * 500)}</td></tr>
        <tr class="total"><td>Daily calorie target</td><td>${fmt(target)}</td></tr>
        <tr><td>Protein / carbs / fat</td><td>${mac.protein} / ${mac.carbs} / ${mac.fat} g</td></tr>
        <tr><td>Daily water goal (before workout/heat bonus)</td><td>${p.waterGoalOz ?? DEFAULT_GOAL_OZ[p.sex]} oz</td></tr>
        <tr><td>BMI now → at goal</td><td>${bmi(weight, p.heightIn).toFixed(1)} → ${bmi(p.goalWeightLb, p.heightIn).toFixed(1)}</td></tr>
        <tr><td>Estimated goal date</td><td>~${weeks} weeks (${esc(goalDate)})</td></tr>
      </table>
      <p class="muted small">Targets update as you log new weights. Estimates only. Check with your doctor before starting a new diet or exercise program, especially the sauna if you have blood-pressure or heart concerns.</p>
    </section>

    <form class="card stack" id="profile-form">
      <h2>Profile</h2>
      <div class="grid-2">
        <label>Age <input name="age" type="number" min="14" max="99" value="${p.age}" required></label>
        <label>Sex (for the formula)
          <select name="sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
        <label>Height (inches) <input name="heightIn" type="number" step="0.5" value="${p.heightIn}" required></label>
        <label>Starting weight (lb) <input name="startWeightLb" type="number" step="0.1" value="${p.startWeightLb}" required></label>
        <label>Goal weight (lb) <input name="goalWeightLb" type="number" step="0.1" value="${p.goalWeightLb}" required></label>
        <label>Program start date <input name="startDate" type="date" value="${p.startDate}" required></label>
        <label>Activity level
          <select name="activity">
            ${[[1.2, 'Desk job, little exercise'], [1.375, 'Light (1–3 workouts/wk)'], [1.55, 'Moderate (3–5/wk)'], [1.725, 'Very active (6–7/wk)']]
              .map(([v, l]) => `<option value="${v}" ${p.activity === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select></label>
        <label>Weekly loss goal
          <select name="lossPerWeekLb">
            ${[0.5, 1, 1.5, 2].map(v => `<option value="${v}" ${p.lossPerWeekLb === v ? 'selected' : ''}>${v} lb / week</option>`).join('')}
          </select></label>
      </div>
      <div class="grid-2">
        <label>Water goal (oz/day) <input name="waterGoalOz" type="number" min="16" max="250" inputmode="numeric" value="${p.waterGoalOz ?? ''}" placeholder="Auto: ${DEFAULT_GOAL_OZ[p.sex]}"></label>
      </div>
      <h3>Fitness test goals</h3>
      <div class="grid-2">
        <label>Push-ups <input name="pushups" type="number" min="1" value="${g.pushups}"></label>
        <label>Sit-ups <input name="situps" type="number" min="1" value="${g.situps}"></label>
        <label>1.5-mile time (mm:ss) <input name="run" value="${fmtTime(g.runSeconds)}" pattern="\\d{1,2}:\\d{2}"></label>
      </div>
      <button class="primary">Save</button>
    </form>

    <section class="card stack">
      <h2>Backup</h2>
      <p class="muted small">Your data is stored only in this browser on this device. Export a backup now and then, and to move to a new phone.</p>
      <div class="row">
        <button class="ghost" id="export">⬇️ Export backup</button>
        <label class="btn ghost">⬆️ Import backup <input type="file" id="import" accept="application/json" hidden></label>
      </div>
      <button class="danger" id="reset">Erase all data</button>
    </section>
    <p class="muted small center" id="app-version">FitTrack version ${esc(APP_VERSION)}</p>`;

  el.querySelector('#profile-form').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const n = k => Number(f.get(k));
    Object.assign(p, {
      age: n('age'), sex: f.get('sex'), heightIn: n('heightIn'), startWeightLb: n('startWeightLb'),
      goalWeightLb: n('goalWeightLb'), startDate: f.get('startDate'), activity: n('activity'), lossPerWeekLb: n('lossPerWeekLb'),
      waterGoalOz: f.get('waterGoalOz') ? n('waterGoalOz') : null,
    });
    Object.assign(g, { pushups: n('pushups'), situps: n('situps'), runSeconds: parseTime(f.get('run')) ?? g.runSeconds });
    ctx.save(); toast('Saved');
  };
  el.querySelector('#export').onclick = () => exportBackup(s);
  el.querySelector('#import').onchange = async e => {
    try { ctx.state = await importBackup(e.target.files[0]); ctx.save(); toast('Backup restored'); }
    catch { toast('That file is not a valid backup'); }
  };
  el.querySelector('#reset').onclick = () => {
    if (confirm('Erase ALL your data on this device? This cannot be undone.')) { ctx.state = structuredClone(DEFAULT_STATE); ctx.save(); }
  };
}
