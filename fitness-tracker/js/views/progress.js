// views/progress.js — weight chart + fitness test tracking.
import { todayISO } from '../storage.js';
import { fmtTime, parseTime } from '../calc.js';
import { esc, fmt1, bar, toast, niceDate } from '../ui.js';

export const title = 'Progress';
const SVG = 'http://www.w3.org/2000/svg';

// ---------- Weight chart (hand-built SVG) ----------
// SVG draws shapes with coordinates. We "scale" data to pixels:
//   x = how far along in time, y = weight (SVG y grows DOWNWARD, so we flip it).
function drawWeightChart(wrap, points, goal) {
  const W = Math.max(280, wrap.clientWidth), H = 240;
  const m = { top: 16, right: 16, bottom: 28, left: 40 };
  const t = points.map(p => new Date(p.date + 'T00:00:00').getTime());
  let t0 = Math.min(...t), t1 = Math.max(...t);
  if (t0 === t1) { t0 -= 7 * 864e5; t1 += 7 * 864e5; }
  const lbs = points.map(p => p.lb).concat(goal);
  const y0 = Math.floor((Math.min(...lbs) - 3) / 5) * 5;
  const y1 = Math.ceil((Math.max(...lbs) + 3) / 5) * 5;
  const x = v => m.left + ((v - t0) / (t1 - t0)) * (W - m.left - m.right);
  const y = v => m.top + (1 - (v - y0) / (y1 - y0)) * (H - m.top - m.bottom);

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Weight over time, from ${points[0].lb} to ${points.at(-1).lb} pounds. Goal ${goal} pounds.`);
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text != null) n.textContent = text;
    svg.appendChild(n);
    return n;
  };

  // Recessive gridlines + y labels every 5 or 10 lb
  const step = (y1 - y0) > 40 ? 10 : 5;
  for (let v = y0; v <= y1; v += step) {
    add('line', { x1: m.left, x2: W - m.right, y1: y(v), y2: y(v), class: 'grid' });
    add('text', { x: m.left - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, v);
  }
  // X labels: first and last date
  add('text', { x: m.left, y: H - 8, class: 'axis' }, niceDate(points[0].date, { month: 'short', day: 'numeric' }));
  if (points.length > 1) add('text', { x: W - m.right, y: H - 8, class: 'axis', 'text-anchor': 'end' }, niceDate(points.at(-1).date, { month: 'short', day: 'numeric' }));

  // Goal line (dashed) with a direct label
  add('line', { x1: m.left, x2: W - m.right, y1: y(goal), y2: y(goal), class: 'goal' });
  add('text', { x: W - m.right, y: y(goal) - 6, class: 'axis', 'text-anchor': 'end' }, `Goal ${goal} lb`);

  // The weight line + markers
  add('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${x(t[i])},${y(p.lb)}`).join(''), class: 'line' });
  points.forEach((p, i) => add('circle', { cx: x(t[i]), cy: y(p.lb), r: 4, class: 'dot' }));

  // Hover layer: crosshair snaps to the nearest weigh-in, tooltip shows the value.
  const cross = add('line', { y1: m.top, y2: H - m.bottom, class: 'crosshair', visibility: 'hidden' });
  const ring = add('circle', { r: 6, class: 'dot-active', visibility: 'hidden' });
  const tip = document.createElement('div');
  tip.className = 'tooltip'; tip.hidden = true;
  const move = e => {
    const r = svg.getBoundingClientRect();
    const px = (e.clientX - r.left) * (W / r.width);
    let best = 0;
    t.forEach((v, i) => { if (Math.abs(x(v) - px) < Math.abs(x(t[best]) - px)) best = i; });
    const p = points[best], cx = x(t[best]), cy = y(p.lb);
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    ring.setAttribute('cx', cx); ring.setAttribute('cy', cy); ring.setAttribute('visibility', 'visible');
    tip.replaceChildren();
    const strong = document.createElement('strong'); strong.textContent = `${p.lb} lb`;
    const small = document.createElement('div'); small.className = 'small muted'; small.textContent = niceDate(p.date);
    tip.append(strong, small);
    tip.hidden = false;
    tip.style.left = `${Math.min(cx * r.width / W, r.width - 110)}px`;
    tip.style.top = `${Math.max(0, cy * r.height / H - 56)}px`;
  };
  const leave = () => { cross.setAttribute('visibility', 'hidden'); ring.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', leave);

  wrap.replaceChildren(svg, tip);
}

export function render(ctx, el) {
  const s = ctx.state, p = s.profile, g = s.testGoals;
  const weights = [...s.weights].sort((a, b) => a.date.localeCompare(b.date));
  // Include your starting weight as the first point if nothing is logged before your start date.
  const points = (!weights.length || weights[0].date > p.startDate)
    ? [{ date: p.startDate, lb: p.startWeightLb }, ...weights] : weights;
  const tests = [...s.tests].sort((a, b) => b.date.localeCompare(a.date));
  const last = {
    pushups: tests.find(x => x.pushups != null)?.pushups,
    situps: tests.find(x => x.situps != null)?.situps,
    run: tests.find(x => x.runSeconds != null)?.runSeconds,
  };
  const best = {
    pushups: Math.max(0, ...tests.map(x => x.pushups ?? 0)),
    situps: Math.max(0, ...tests.map(x => x.situps ?? 0)),
    run: Math.min(Infinity, ...tests.filter(x => x.runSeconds != null).map(x => x.runSeconds)),
  };

  el.innerHTML = `
    <section class="card">
      <h2>Weight</h2>
      <div class="chart" id="weight-chart"></div>
      <form id="weigh-form" class="row">
        <input name="date" type="date" value="${todayISO()}" max="${todayISO()}" aria-label="Date" required>
        <input name="lb" type="number" step="0.1" min="50" max="700" inputmode="decimal" placeholder="lb" aria-label="Weight in pounds" required>
        <button class="primary">Log</button>
      </form>
      <details>
        <summary>All weigh-ins (${weights.length})</summary>
        <table class="table"><thead><tr><th>Date</th><th>Weight</th><th>Change</th><th></th></tr></thead><tbody>
          ${weights.slice().reverse().map((w, i, arr) => {
            const prev = arr[i + 1];
            const diff = prev ? w.lb - prev.lb : null;
            return `<tr><td>${esc(niceDate(w.date))}</td><td>${w.lb} lb</td>
              <td>${diff == null ? '—' : `${diff > 0 ? '+' : ''}${fmt1(diff)}`}</td>
              <td><button class="icon-btn" data-delw="${w.date}" aria-label="Delete weigh-in ${w.date}">🗑️</button></td></tr>`;
          }).join('') || '<tr><td colspan="4" class="muted">No weigh-ins yet.</td></tr>'}
        </tbody></table>
      </details>
    </section>

    <section class="card">
      <h2>Fitness test goals</h2>
      <div class="goal-row"><div class="row between"><strong>Push-ups</strong><span>${last.pushups ?? '—'} / ${g.pushups}</span></div>
        ${bar(last.pushups ?? 0, g.pushups, { cls: 'good' })}</div>
      <div class="goal-row"><div class="row between"><strong>Sit-ups</strong><span>${last.situps ?? '—'} / ${g.situps}</span></div>
        ${bar(last.situps ?? 0, g.situps, { cls: 'good' })}</div>
      <div class="goal-row"><div class="row between"><strong>1.5-mile run</strong><span>${fmtTime(last.run)} → goal ${fmtTime(g.runSeconds)}</span></div>
        ${bar(last.run ? g.runSeconds : 0, last.run || 1, { cls: 'good' })}</div>
      <p class="muted small">Best so far: ${best.pushups || '—'} push-ups · ${best.situps || '—'} sit-ups · ${isFinite(best.run) ? fmtTime(best.run) : '—'} run.
        Change goals in ⚙️ Settings. Test yourself every 2 weeks; your workout reps adjust to your latest numbers.</p>

      <form id="test-form" class="stack">
        <h3>Log a test</h3>
        <div class="grid-2">
          <label>Date <input name="date" type="date" value="${todayISO()}" max="${todayISO()}" required></label>
          <label>Push-ups <input name="pushups" type="number" min="0" inputmode="numeric"></label>
          <label>Sit-ups <input name="situps" type="number" min="0" inputmode="numeric"></label>
          <label>1.5 mi time (mm:ss) <input name="run" placeholder="e.g. 18:45" pattern="\\d{1,2}:\\d{2}"></label>
        </div>
        <button class="primary">Save test</button>
      </form>

      ${tests.length ? `<table class="table"><thead><tr><th>Date</th><th>Push</th><th>Sit</th><th>1.5 mi</th><th></th></tr></thead><tbody>
        ${tests.map((x, i) => `<tr><td>${esc(niceDate(x.date))}</td><td>${x.pushups ?? '—'}</td><td>${x.situps ?? '—'}</td><td>${fmtTime(x.runSeconds)}</td>
          <td><button class="icon-btn" data-delt="${i}" aria-label="Delete test">🗑️</button></td></tr>`).join('')}
      </tbody></table>` : ''}
    </section>

    <section class="card">
      <h2>Workouts completed</h2>
      <p class="big-ish">${s.workoutsDone.length} total · ${s.workoutsDone.filter(d => (Date.now() - new Date(d.date + 'T00:00:00')) < 7 * 864e5).length} in the last 7 days</p>
    </section>`;

  drawWeightChart(el.querySelector('#weight-chart'), points, p.goalWeightLb);

  el.querySelector('#weigh-form').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const date = f.get('date'), lb = Number(f.get('lb'));
    s.weights = s.weights.filter(w => w.date !== date).concat({ date, lb });
    ctx.save(); toast(`Logged ${lb} lb`);
  };
  el.querySelectorAll('[data-delw]').forEach(b => b.onclick = () => {
    s.weights = s.weights.filter(w => w.date !== b.dataset.delw); ctx.save();
  });
  el.querySelector('#test-form').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const n = k => (f.get(k) === '' ? null : Number(f.get(k)));
    const entry = { date: f.get('date'), pushups: n('pushups'), situps: n('situps'), runSeconds: f.get('run') ? parseTime(f.get('run')) : null };
    if (entry.pushups == null && entry.situps == null && entry.runSeconds == null) return toast('Enter at least one result');
    s.tests.push(entry); ctx.save(); toast('Test saved');
  };
  el.querySelectorAll('[data-delt]').forEach(b => b.onclick = () => {
    const x = tests[Number(b.dataset.delt)];
    s.tests = s.tests.filter(t => t !== x); ctx.save();
  });
}
