// timer.js — the rest timer between sets.
//
// Key idea: we store WHEN rest ends (a timestamp), not "seconds left".
// Every update computes   left = endAt - now.   So the timer stays correct even if the
// phone sleeps or the browser slows the page down — a "count down by 1 each second"
// timer would drift or freeze.
//
// The timer lives outside the screens (in #rest-timer in index.html), so it keeps
// running while you switch tabs.

const T = { endAt: null, total: 0, pausedLeft: null, finishedAt: null };
let tick = null, audio = null, wakeLock = null;
const listeners = new Set();

const el = () => document.getElementById('rest-timer');
// 89.2 seconds left -> "1:30" (round UP, so it never shows 0:00 while time remains)
export function fmtClock(seconds) {
  const s = Math.ceil(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function secondsLeft() {
  if (T.pausedLeft != null) return T.pausedLeft;
  if (!T.endAt) return 0;
  return Math.max(0, (T.endAt - Date.now()) / 1000);
}
export const isRunning = () => T.endAt != null || T.pausedLeft != null;
export const onTimerChange = fn => listeners.add(fn);

// ---------- sound + vibration + keep screen awake ----------
function beep() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(t => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, audio.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.3, audio.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.25);
      o.connect(g).connect(audio.destination);
      o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.3);
    });
  } catch { /* sound not available */ }
}
async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}

// ---------- controls ----------
export function startRest(seconds) {
  // Creating/resuming audio inside a tap is required by browsers before sound can play later.
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* no audio */ }
  T.total = seconds; T.endAt = Date.now() + seconds * 1000; T.pausedLeft = null; T.finishedAt = null;
  keepAwake(true);
  loop();
}
export function pauseResume() {
  if (T.pausedLeft != null) { T.endAt = Date.now() + T.pausedLeft * 1000; T.pausedLeft = null; }
  else if (T.endAt) { T.pausedLeft = secondsLeft(); T.endAt = null; }
  update();
}
export function addSeconds(s) {
  if (T.pausedLeft != null) T.pausedLeft = Math.max(1, T.pausedLeft + s);
  else if (T.endAt) T.endAt = Math.max(Date.now() + 1000, T.endAt + s * 1000);
  T.total = Math.max(T.total + s, secondsLeft());
  update();
}
export function stopTimer() {
  T.endAt = null; T.pausedLeft = null; T.finishedAt = null;
  clearInterval(tick); tick = null;
  keepAwake(false);
  update();
}

function finish() {
  T.endAt = null; T.finishedAt = Date.now();
  navigator.vibrate?.([300, 150, 300]);
  beep();
  keepAwake(false);
}

function loop() {
  clearInterval(tick);
  tick = setInterval(update, 250);
  update();
}

// Draw the floating timer pill.
function update() {
  const box = el();
  if (!box) return;
  if (T.endAt && secondsLeft() <= 0) finish();
  if (T.finishedAt && Date.now() - T.finishedAt > 8000) { stopTimer(); return; }

  const active = isRunning() || T.finishedAt;
  box.hidden = !active;
  document.body.classList.toggle('timer-open', !!active);
  if (!active) { clearInterval(tick); tick = null; listeners.forEach(f => f()); return; }

  const left = secondsLeft();
  const pct = T.total ? (left / T.total) * 100 : 0;
  const done = !!T.finishedAt;
  box.classList.toggle('done', done);
  box.innerHTML = done
    ? `<span class="rt-label">Rest over — next set! 💪</span><button class="rt-btn" data-rt="close" aria-label="Close timer">✕</button>`
    : `<div class="rt-track"><div class="rt-fill" style="width:${pct}%"></div></div>
       <span class="rt-label">Rest</span>
       <span class="rt-time" aria-live="off">${fmtClock(left)}</span>
       <button class="rt-btn" data-rt="minus" aria-label="15 seconds less">−15</button>
       <button class="rt-btn" data-rt="plus" aria-label="15 seconds more">+15</button>
       <button class="rt-btn" data-rt="pause" aria-label="${T.pausedLeft != null ? 'Resume' : 'Pause'}">${T.pausedLeft != null ? '▶' : '❚❚'}</button>
       <button class="rt-btn" data-rt="close" aria-label="Stop timer">✕</button>`;
  listeners.forEach(f => f());
}

export function initTimer() {
  const box = el();
  box.addEventListener('click', e => {
    const a = e.target.closest('[data-rt]')?.dataset.rt;
    if (a === 'minus') addSeconds(-15);
    if (a === 'plus') addSeconds(15);
    if (a === 'pause') pauseResume();
    if (a === 'close') stopTimer();
  });
  // When you come back to the app, refresh immediately (timers pause in the background).
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (isRunning()) keepAwake(true); update(); }
  });
}
