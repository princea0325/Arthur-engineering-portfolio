// outfit.js — what to wear, based on the weather. Pure functions (weather in → advice out).
//
// Two modes:
//   'out'  = heading out (to the gym, errands): dress for the "feels like" temperature.
//   'walk' = outdoor workout: your body heats up, so dress as if it's ~15°F WARMER.
//            (Runners use +20°F; brisk walking warms you a bit less.)

const RAIN = new Set([51, 53, 55, 61, 63, 65, 80, 81, 82]);
const FREEZING = new Set([48, 56, 57, 66, 67]);
const SNOW = new Set([71, 73, 75, 77, 85, 86]);
const STORM = new Set([95, 96, 99]);

const BANDS = [
  { min: 85, label: 'Hot', out: ['Light, breathable tee', 'Shorts', 'Breathable shoes'],
    walk: ['Moisture-wicking tee (not cotton)', 'Shorts', 'Hat with a brim', 'Extra water — sip every 15 min'] },
  { min: 70, label: 'Warm', out: ['T-shirt', 'Shorts or light pants'],
    walk: ['Moisture-wicking tee', 'Shorts'] },
  { min: 60, label: 'Mild', out: ['T-shirt or light long sleeve', 'Light jacket to carry'],
    walk: ['T-shirt', 'Shorts or light joggers'] },
  { min: 50, label: 'Cool', out: ['Long sleeve shirt', 'Light jacket or hoodie', 'Long pants'],
    walk: ['Long sleeve tee', 'Light joggers or shorts'] },
  { min: 40, label: 'Chilly', out: ['Warm jacket', 'Long pants', 'Light gloves'],
    walk: ['Long sleeve base layer', 'Light jacket or quarter-zip', 'Joggers'] },
  { min: 30, label: 'Cold', out: ['Winter coat', 'Warm hat', 'Gloves', 'Warm socks'],
    walk: ['Base layer + fleece', 'Wind-resistant jacket', 'Hat and gloves', 'Joggers or tights'] },
  { min: -999, label: 'Very cold', out: ['Insulated winter coat', 'Thermal base layer', 'Hat covering your ears', 'Insulated gloves', 'Scarf or neck gaiter'],
    walk: ['Thermal base layer + fleece', 'Insulated jacket', 'Hat, gloves and neck gaiter', 'Wool socks'] },
];

/**
 * @param {object} w  { feelsF, tempF, code, precipProb, windMph, uv, isDay }
 * @param {'out'|'walk'} mode
 * @returns {{ label, effectiveF, items: string[], extras: string[], warning: string|null }}
 */
export function outfitAdvice(w, mode = 'out') {
  const feels = w.feelsF ?? w.tempF;
  const effectiveF = Math.round(feels + (mode === 'walk' ? 15 : 0));
  const band = BANDS.find(b => effectiveF >= b.min);
  const extras = [];
  let warning = null;

  const rainy = RAIN.has(w.code) || (w.precipProb ?? 0) >= 50;
  if (STORM.has(w.code)) {
    warning = mode === 'walk' ? 'Thunderstorms: skip the outdoor workout today and train indoors.' : 'Thunderstorms: wait it out if you can.';
  }
  if (rainy || STORM.has(w.code)) extras.push(mode === 'walk' ? 'Water-resistant jacket with a hood' : 'Rain jacket or umbrella');
  if (rainy && mode === 'walk') extras.push('Water-resistant shoes + a dry pair of socks for after');
  if (SNOW.has(w.code) || FREEZING.has(w.code)) {
    extras.push('Boots or shoes with good grip — watch for ice');
    if (mode === 'walk' && FREEZING.has(w.code)) warning ||= 'Icy conditions: a fall isn\'t worth it. Walk indoors today.';
  }
  if ((w.windMph ?? 0) >= 15) extras.push(`Windproof outer layer (wind ${Math.round(w.windMph)} mph)`);
  if (w.isDay !== false && (w.uv ?? 0) >= 6) extras.push('Sunscreen SPF 30+, sunglasses and a hat (high UV)');
  else if (w.isDay !== false && (w.uv ?? 0) >= 3) extras.push('Sunscreen SPF 30+');
  if (mode === 'walk' && w.isDay === false) extras.push('Bright or reflective clothing, or a clip-on light');
  if (mode === 'walk' && effectiveF <= 32) warning ||= 'Very cold: keep outdoor sessions short, or choose an indoor option.';

  return { label: band.label, effectiveF, items: band[mode], extras, warning };
}

// What to pack for the gym, based on the generated workout.
export function gymBag(workout, { hot = false } = {}) {
  const text = JSON.stringify(workout.sections).toLowerCase();
  const items = ['Gym shoes & workout clothes', 'Water bottle (filled)', 'Small towel', 'Headphones', 'Lock for the locker'];
  if (text.includes('swimming')) items.push('Swimsuit', 'Goggles', 'Swim cap (if your pool requires it)');
  if (text.includes('sauna')) items.push('Extra towel for the sauna');
  if (text.includes('sauna') || text.includes('swimming')) items.push('Flip-flops for the locker room', 'Change of clothes & toiletries');
  if (hot || text.includes('sauna')) items.push('Electrolyte drink or tablet');
  return [...new Set(items)];
}
