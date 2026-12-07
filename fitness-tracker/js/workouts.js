// workouts.js — generates workouts for the gym or home, and progresses them week by week
// toward the goal: push-ups, sit-ups and a 1.5-mile run.
//
// How it works:
//   1. Your "program week" (weeks since you started) decides the PHASE (difficulty).
//   2. The workout TYPE (strength / cardio / test prep / recovery) decides the structure.
//   3. A small random generator (seeded by the date) picks exercises, so you get
//      variety, but the same day always shows the same workout unless you hit "Shuffle".

// ---------- Phases ----------
export const PHASES = [
  { num: 1, name: 'Foundation', weeks: [1, 4],   cardioMin: 30, sets: 2, reps: '10–12',
    focus: 'Build the habit. Low-impact cardio, learn the movements, protect your joints.' },
  { num: 2, name: 'Build',      weeks: [5, 8],   cardioMin: 40, sets: 3, reps: '10–12',
    focus: 'Longer cardio, harder push-up/sit-up variations, add a little weight.' },
  { num: 3, name: 'Walk–Jog',   weeks: [9, 14],  cardioMin: 45, sets: 3, reps: '8–12',
    focus: 'Introduce jogging intervals, full push-ups and full sit-ups.' },
  { num: 4, name: 'Test Ready', weeks: [15, 999], cardioMin: 45, sets: 4, reps: '8–10',
    focus: 'Continuous 1.5-mile runs, goal-pace intervals, timed 1-minute practice.' },
];

export function programPhase(week) {
  return PHASES.find(p => week >= p.weeks[0] && week <= p.weeks[1]) || PHASES[0];
}

export function programWeek(startDateISO, today = new Date()) {
  const start = new Date(startDateISO + 'T00:00:00');
  const days = Math.floor((today - start) / 86400000);
  return Math.max(1, Math.floor(days / 7) + 1);
}

// Default weekly schedule (0 = Sunday). Two strength, three cardio, one test-prep, one recovery.
export const WEEKLY_SCHEDULE = ['recovery', 'strength', 'cardio', 'test', 'strength', 'cardio', 'cardio'];
export const TYPE_LABELS = {
  strength: 'Strength', cardio: 'Low-impact cardio', test: 'Test prep', recovery: 'Recovery & mobility'
};

// ---------- Seeded random (so a day's workout is stable) ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick(arr, n, rand) {
  const copy = [...arr];
  const out = [];
  while (copy.length && out.length < n) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
  return out;
}
const at = loc => ex => ex.where.includes(loc);

// ---------- Exercise library ----------
const STRENGTH = {
  legs: [
    { name: 'Leg press machine', where: ['gym'], tip: 'Feet shoulder-width, lower until knees ~90°.' },
    { name: 'Goblet squat to bench', where: ['gym'], tip: 'Hold a dumbbell at your chest, sit back to the bench, stand up.' },
    { name: 'Chair sit-to-stand', where: ['home'], tip: 'Sit down slowly (3 sec), stand without using your hands.' },
    { name: 'Step-ups (stair or sturdy step)', where: ['home', 'gym'], tip: 'Hold a rail if needed. Drive through the front heel.' },
    { name: 'Wall sit', where: ['home', 'gym'], tip: 'Hold 20–45 sec instead of reps. Knees over ankles.', timed: true },
  ],
  hinge: [
    { name: 'Dumbbell Romanian deadlift', where: ['gym'], tip: 'Soft knees, push hips back, flat back.' },
    { name: 'Glute bridge', where: ['home', 'gym'], tip: 'Squeeze glutes at the top for 2 seconds.' },
    { name: 'Hip thrust machine', where: ['gym'], tip: 'Chin tucked, ribs down, full hip extension.' },
    { name: 'Backpack good-morning', where: ['home'], tip: 'Wear a loaded backpack, hinge at hips with a flat back.' },
  ],
  push: [
    { name: 'Chest press machine', where: ['gym'], tip: 'Handles at mid-chest. Builds push-up strength safely.' },
    { name: 'Dumbbell bench press', where: ['gym'], tip: 'Lower to the sides of your chest, elbows ~45°.' },
    { name: 'Seated dumbbell shoulder press', where: ['gym'], tip: 'Back supported, press straight overhead.' },
    { name: 'Pike push-up against a counter', where: ['home'], tip: 'Hips high, lower head toward the counter.' },
    { name: 'Floor tricep dips off a chair', where: ['home'], tip: 'Keep hips close to the chair, small range at first.' },
  ],
  pull: [
    { name: 'Lat pulldown', where: ['gym'], tip: 'Pull the bar to your upper chest, squeeze shoulder blades.' },
    { name: 'Seated cable row', where: ['gym'], tip: 'Tall chest, pull handle to your belly button.' },
    { name: 'One-arm dumbbell row', where: ['gym'], tip: 'Hand and knee on a bench, pull the dumbbell to your hip.' },
    { name: 'Backpack row', where: ['home'], tip: 'Load a backpack with books, hinge forward, row it to your ribs.' },
    { name: 'Towel door row', where: ['home'], tip: 'Towel around a closed door\'s handles, lean back, pull yourself in.' },
  ],
  core: [
    { name: 'Plank (on knees or full)', where: ['home', 'gym'], tip: 'Hold 20–45 sec. Squeeze glutes, don\'t let hips sag.', timed: true },
    { name: 'Bird-dog', where: ['home', 'gym'], tip: 'Opposite arm and leg out, pause 2 sec, switch.' },
    { name: 'Farmer carry', where: ['gym'], tip: 'Heavy dumbbells, walk tall for 40 steps.' },
    { name: 'Suitcase carry (grocery bag/jug)', where: ['home'], tip: 'Carry weight in ONE hand, stay upright, switch sides.' },
    { name: 'Side plank (knees down)', where: ['home', 'gym'], tip: 'Hold 15–30 sec each side.', timed: true },
  ],
};

// Push-up / sit-up progressions by phase — these are the "test prep" moves.
const PUSHUP_LADDER = {
  1: { name: 'Incline push-ups (wall or kitchen counter)', detail: 'Body straight like a plank. Lower chest to the edge.' },
  2: { name: 'Incline push-ups (bench / sturdy chair) or knee push-ups', detail: 'Lower the incline as it gets easy.' },
  3: { name: 'Full push-ups (drop to knees when form breaks)', detail: 'Chest to fist height, elbows ~45°, body in one line.' },
  4: { name: 'Full push-ups — test standard', detail: 'Practice the exact test standard: full lockout, chest to depth.' },
};
const SITUP_LADDER = {
  1: { name: 'Crunches + dead bugs', detail: 'Crunch: lift shoulder blades only. Dead bug: low back pressed to the floor.' },
  2: { name: 'Partial sit-ups, feet anchored', detail: 'Hook feet under a couch/bench. Curl up halfway, lower slowly.' },
  3: { name: 'Full sit-ups, feet anchored', detail: 'Fingers lightly on ears or arms crossed, elbows to thighs.' },
  4: { name: 'Full sit-ups — test standard', detail: 'Practice the exact test standard and cadence.' },
};

const CARDIO = [
  { id: 'swim', name: 'Swimming', where: ['gym'], low: true,
    how: p => `Easy freestyle/breaststroke laps. Rest at the wall whenever you need. Goal: ${p.cardioMin} min of moving time. Kickboard laps count!` },
  { id: 'elliptical', name: 'Elliptical', where: ['gym'], low: true,
    how: p => `5 min easy, then ${p.cardioMin - 10} min at a pace where you can talk in short sentences (RPE 5–6/10). Every 5 min do 1 min harder. 5 min easy to finish.` },
  { id: 'incline', name: 'Long incline treadmill walk', where: ['gym'], low: true,
    how: p => `${p.cardioMin} min at 2.8–3.4 mph, incline ${p.num === 1 ? '3–5%' : p.num === 2 ? '5–8%' : '8–12%'}. Don't hold the rails — swing your arms.` },
  { id: 'bike', name: 'Recumbent or upright bike', where: ['gym'], low: true,
    how: p => `${p.cardioMin} min steady. Cadence 70–90 rpm, resistance you can sustain.` },
  { id: 'row', name: 'Rowing machine (easy)', where: ['gym'], low: true,
    how: p => `${Math.min(25, p.cardioMin)} min: legs → body → arms. Smooth strokes, ~20–24 per minute. Finish on the bike or elliptical.` },
  { id: 'walk', name: 'Brisk outdoor walk', where: ['home'], low: true, outdoor: true,
    how: p => `${p.cardioMin + 10} min brisk walk — fast enough that talking is a bit harder. Add hills if you have them.` },
  { id: 'circuit', name: 'Indoor low-impact cardio circuit', where: ['home'], low: true,
    how: p => `${Math.round(p.cardioMin / 5)} rounds of 5 min: 1 min marching in place (high knees), 1 min step-ups on a stair, 1 min standing knee drives, 1 min shadow boxing, 1 min side step-touches.` },
  { id: 'stairs', name: 'Indoor stair walking', where: ['home'], low: true,
    how: p => `Walk up and down your stairs at a steady pace: ${Math.round(p.cardioMin / 3)} min on, 1 min rest, ×3. Hold the rail.` },
];

export const STRETCHES = [
  { name: 'Standing calf stretch (wall)', detail: '30 sec each leg' },
  { name: 'Standing quad stretch (hold a wall)', detail: '30 sec each leg' },
  { name: 'Seated hamstring stretch', detail: '30 sec each leg — reach toward your toes, back flat' },
  { name: 'Half-kneeling hip flexor stretch', detail: '30 sec each side — squeeze the back glute' },
  { name: 'Figure-4 glute stretch (lying or seated)', detail: '30 sec each side' },
  { name: 'Doorway chest stretch', detail: '30 sec — great after push-ups' },
  { name: 'Child\'s pose', detail: '45 sec — breathe into your back' },
  { name: 'Cat-cow', detail: '10 slow reps' },
  { name: 'Knee-to-chest (lying)', detail: '30 sec each side' },
  { name: 'Cross-body shoulder stretch', detail: '30 sec each arm' },
  { name: 'Lying spinal twist', detail: '30 sec each side' },
];

const WARMUP = [
  { name: 'Easy walk or march in place', detail: '3–5 min' },
  { name: 'Arm circles', detail: '10 forward, 10 back' },
  { name: 'Hip circles', detail: '10 each direction' },
  { name: 'Bodyweight good-mornings', detail: '10 reps' },
  { name: 'Leg swings (hold a wall)', detail: '10 each leg' },
];

function sauna(location) {
  if (location === 'gym') {
    return {
      title: 'Sauna cooldown',
      note: 'Only if you feel good. Skip it if you have heart or blood-pressure issues unless your doctor has OK\'d it.',
      items: [
        { name: 'Drink 16–24 oz of water first', detail: 'Sweat losses in a sauna are real.' },
        { name: 'Sauna 10–15 min max', detail: 'Sit on a lower bench at first. Leave right away if dizzy or nauseous.' },
        { name: 'Cool shower 1–2 min', detail: 'Then sit and rest for a few minutes before driving.' },
      ],
    };
  }
  return {
    title: 'Warm-down (home "sauna")',
    items: [{ name: 'Warm shower or bath, 10 min', detail: 'Relaxes muscles; then drink a big glass of water.' }],
  };
}

function strengthWork(phase, location, rand, maxes) {
  const pickOne = group => pick(STRENGTH[group].filter(at(location)), 1, rand)[0];
  const moves = ['legs', 'pull', 'hinge', 'push', 'core'].map(pickOne).filter(Boolean);
  return moves.map(m => ({
    name: m.name, sets: phase.sets,
    detail: `${phase.sets} × ${m.timed ? '20–45 sec' : phase.reps} · ${m.tip}`,
  }));
}

// Test prep: sets are based on your last logged max (≈60%), or a phase default.
function testPrep(phase, maxes) {
  const pu = PUSHUP_LADDER[phase.num];
  const su = SITUP_LADDER[phase.num];
  const puReps = maxes?.pushups ? Math.max(3, Math.round(maxes.pushups * 0.6)) : [10, 10, 6, 10][phase.num - 1];
  const suReps = maxes?.situps ? Math.max(5, Math.round(maxes.situps * 0.6)) : [12, 12, 12, 15][phase.num - 1];
  const sets = phase.num >= 3 ? 4 : 3;
  const items = [
    { name: pu.name, sets, detail: `${sets} × ${puReps} · ${pu.detail} Rest 60–90 sec.` },
    { name: su.name, sets, detail: `${sets} × ${suReps} · ${su.detail} Rest 60 sec.` },
  ];
  if (phase.num === 4) {
    items.push({ name: '1-minute timed practice', detail: 'Set a timer: max push-ups in 1 min, rest 3 min, max sit-ups in 1 min. Log it on the Progress tab.' });
  }
  return items;
}

// Walk → jog → run progression for the 1.5-mile run.
export function runPlan(phase, week, location, goalSeconds, badWeather) {
  const indoor = location === 'gym' || badWeather;
  const where = indoor ? 'treadmill (1% incline)' : 'flat outdoor route or track';
  if (phase.num === 1) return { name: `1.5-mile walk for time — ${where}`, detail: 'Walk 1.5 miles as fast as you comfortably can and log your time. This is your baseline.' };
  if (phase.num === 2) return { name: `Power-walk intervals — ${where}`, detail: '5 min easy, then 8 × (1 min very fast walk / 1 min easy). 5 min easy. Then walk 1.5 mi for time every other week.' };
  if (phase.num === 3) {
    const ladder = [[1, 2], [1, 2], [2, 2], [3, 2], [4, 1], [5, 1]];
    const [jog, walk] = ladder[Math.min(ladder.length - 1, week - 9)];
    return { name: `Walk–jog intervals — ${where}`, detail: `5 min walk warm-up, then 6 rounds of: jog ${jog} min (slow — you should be able to talk) / walk ${walk} min. 5 min walk cool-down. Joint pain? Swap for the elliptical.` };
  }
  const lap = goalSeconds / 6; // 1.5 mi ≈ 6 laps of a 400 m track
  const m = Math.floor(lap / 60), s = Math.round(lap % 60);
  return { name: `Goal-pace run — ${where}`, detail: `Warm up 10 min. Then 4–6 × 400 m (¼ mile) at goal pace (${m}:${String(s).padStart(2, '0')} per lap), walking 2 min between. Every 2nd week: run the full 1.5 mi for time and log it.` };
}

export function cardioPlan({ location, week, seed, badWeather, long }) {
  const phase = programPhase(week);
  const rand = rng(seed);
  let options = CARDIO.filter(at(location));
  if (badWeather) options = options.filter(c => !c.outdoor);
  const choice = pick(options, 1, rand)[0];
  const p = { ...phase, cardioMin: phase.cardioMin + (long ? 15 : 0) };
  return { name: choice.name, detail: choice.how(p), id: choice.id };
}

function stretches(rand, n = 6) {
  return pick(STRETCHES, n, rand).map(s => ({ name: s.name, detail: s.detail }));
}

/**
 * Build one workout.
 * @param {object} o
 * @param {'strength'|'cardio'|'test'|'recovery'} o.type
 * @param {'gym'|'home'} o.location
 * @param {number} o.week       program week (1, 2, 3…)
 * @param {number} o.seed       any number — same seed = same workout
 * @param {boolean} o.badWeather  true = keep you indoors
 * @param {object} o.maxes      last logged {pushups, situps}
 * @param {number} o.goalRunSeconds
 */
export function generateWorkout({ type, location = 'gym', week = 1, seed = 1, badWeather = false, maxes = null, goalRunSeconds = 900, long = false }) {
  const phase = programPhase(week);
  const rand = rng(seed * 7919 + week);
  const sections = [];
  let minutes = 0;

  if (type === 'strength') {
    sections.push({ title: 'Warm-up', items: pick(WARMUP, 3, rand) });
    sections.push({ title: 'Strength circuit', rest: true, note: `Do each move once, then repeat the circuit ${phase.sets}×. Rest 60–90 sec between moves. Pick a weight where the last 2 reps are hard but clean.`, items: strengthWork(phase, location, rand, maxes) });
    sections.push({ title: 'Test prep: push-ups & sit-ups', rest: true, items: testPrep(phase, maxes) });
    sections.push({ title: 'Cooldown stretches', items: stretches(rand, 5) });
    minutes = 45 + phase.num * 5;
  } else if (type === 'cardio') {
    const c = cardioPlan({ location, week, seed, badWeather, long });
    sections.push({ title: 'Warm-up', items: [{ name: 'Easy pace on the same machine / walk', detail: '5 min, gradually speeding up' }] });
    sections.push({ title: long ? 'Long low-impact cardio' : 'Low-impact cardio', items: [{ name: c.name, detail: c.detail }] });
    sections.push({ title: 'Cooldown stretches', items: stretches(rand, 6) });
    sections.push(sauna(location));
    minutes = phase.cardioMin + (long ? 15 : 0) + 20;
  } else if (type === 'test') {
    sections.push({ title: 'Warm-up', items: pick(WARMUP, 4, rand) });
    sections.push({ title: 'Run training (1.5-mile goal)', items: [runPlan(phase, week, location, goalRunSeconds, badWeather)] });
    sections.push({ title: 'Test prep: push-ups & sit-ups', rest: true, items: testPrep(phase, maxes) });
    sections.push({ title: 'Cooldown stretches', items: stretches(rand, 6) });
    if (location === 'gym') sections.push(sauna(location));
    minutes = 50;
  } else {
    sections.push({ title: 'Easy movement', items: [{ name: badWeather || location === 'gym' ? 'Easy walk on treadmill or bike' : 'Easy outdoor walk', detail: '20–30 min, conversational pace' }] });
    sections.push({ title: 'Mobility', items: [{ name: 'Cat-cow', detail: '10 reps' }, { name: 'Hip circles', detail: '10 each way' }, { name: 'Bird-dog', detail: '8 each side, slow' }, { name: 'Glute bridge', detail: '2 × 12' }] });
    sections.push({ title: 'Full stretch routine', items: stretches(rand, 8) });
    if (location === 'gym') sections.push(sauna(location));
    minutes = 45;
  }

  return {
    title: `${TYPE_LABELS[type]} · ${location === 'gym' ? 'Gym' : 'Home'}`,
    subtitle: `Week ${week} · Phase ${phase.num}: ${phase.name}`,
    phase, minutes, sections, type,
  };
}
