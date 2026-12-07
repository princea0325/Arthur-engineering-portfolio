// weather.js — forecast from Open-Meteo (free, no account or API key needed).
// Docs: https://open-meteo.com/en/docs
//
// `fetch(url)` asks a web server for data; `await` waits for the reply without
// freezing the page. The reply is JSON, which becomes a normal JS object.

// WMO weather codes -> words + emoji.
const CODES = {
  0: ['Clear', '☀️'], 1: ['Mostly clear', '🌤️'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁️'],
  45: ['Fog', '🌫️'], 48: ['Freezing fog', '🌫️'],
  51: ['Light drizzle', '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Heavy drizzle', '🌧️'],
  56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'],
  61: ['Light rain', '🌦️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'],
  66: ['Freezing rain', '🌧️'], 67: ['Freezing rain', '🌧️'],
  71: ['Light snow', '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'], 77: ['Snow grains', '🌨️'],
  80: ['Rain showers', '🌦️'], 81: ['Rain showers', '🌧️'], 82: ['Violent showers', '⛈️'],
  85: ['Snow showers', '🌨️'], 86: ['Heavy snow showers', '❄️'],
  95: ['Thunderstorm', '⛈️'], 96: ['Thunderstorm + hail', '⛈️'], 99: ['Thunderstorm + hail', '⛈️'],
};
export const describe = code => CODES[code] || ['Unknown', '🌡️'];

const STORM = new Set([82, 95, 96, 99]);
const FREEZING = new Set([48, 56, 57, 66, 67]);

// Decide whether a given hour is bad for heading out. Returns a list of reasons.
export function badWeatherReasons({ code, tempF, feelsF, precipProb, windMph }) {
  const r = [];
  if (STORM.has(code)) r.push('thunderstorms');
  if (FREEZING.has(code)) r.push('icy conditions');
  if (code >= 71 && code <= 86 && code !== 80 && code !== 81) r.push('snow');
  if (precipProb >= 60 && !r.length) r.push(`${precipProb}% chance of rain`);
  if ((feelsF ?? tempF) <= 25) r.push(`feels like ${Math.round(feelsF ?? tempF)}°F`);
  if ((feelsF ?? tempF) >= 90) r.push(`heat — feels like ${Math.round(feelsF ?? tempF)}°F`);
  if (windMph >= 25) r.push(`wind ${Math.round(windMph)} mph`);
  return r;
}

export async function getForecast(lat, lon) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: lat, longitude: lon,
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation,is_day',
    hourly: 'temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m,uv_index,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch',
    timezone: 'auto', forecast_days: 5,
  });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Weather service error (${res.status})`);
  const d = await res.json();

  // Next 12 hours starting from the current hour.
  const nowHour = d.current.time.slice(0, 13);
  const start = Math.max(0, d.hourly.time.findIndex(t => t.slice(0, 13) === nowHour));
  const hours = d.hourly.time.slice(start, start + 12).map((t, i) => {
    const j = start + i;
    return {
      time: t, code: d.hourly.weather_code[j], tempF: d.hourly.temperature_2m[j],
      feelsF: d.hourly.apparent_temperature[j], precipProb: d.hourly.precipitation_probability[j] ?? 0,
      windMph: d.hourly.wind_speed_10m[j],
      uv: d.hourly.uv_index?.[j] ?? 0, isDay: d.hourly.is_day ? d.hourly.is_day[j] === 1 : true,
    };
  });

  const days = d.daily.time.map((t, i) => ({
    date: t, code: d.daily.weather_code[i], hiF: d.daily.temperature_2m_max[i], loF: d.daily.temperature_2m_min[i],
    precipProb: d.daily.precipitation_probability_max[i] ?? 0, windMph: d.daily.wind_speed_10m_max[i],
  }));

  const current = {
    code: d.current.weather_code, tempF: d.current.temperature_2m, feelsF: d.current.apparent_temperature,
    windMph: d.current.wind_speed_10m, precipProb: hours[0]?.precipProb ?? 0,
    uv: hours[0]?.uv ?? 0, isDay: d.current.is_day == null ? true : d.current.is_day === 1,
  };

  // "Bad" if now OR any of the next 3 hours (your trip there and back) is bad.
  const reasons = [...new Set([current, ...hours.slice(0, 3)].flatMap(badWeatherReasons))];
  return { current, hours, days, bad: reasons.length > 0, reasons, fetchedAt: Date.now() };
}

// City/ZIP search -> coordinates (Open-Meteo geocoding).
// The service matches on the city name only, so for "Springfield, IL" we search
// "Springfield" and then rank results whose state/country matches "IL" first.
const US_STATES = { AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',DC:'District of Columbia' };

export async function searchPlace(query) {
  const [city, region = ''] = query.split(',').map(x => x.trim());
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&format=json&name=${encodeURIComponent(city)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Place search failed');
  const d = await res.json();
  const want = (US_STATES[region.toUpperCase()] || region).toLowerCase();
  const score = p => !want ? 0 : [p.admin1, p.country, p.country_code].some(v => v && v.toLowerCase().startsWith(want)) ? -1 : 0;
  return (d.results || [])
    .sort((a, b) => score(a) - score(b))
    .slice(0, 6)
    .map(p => ({ name: [p.name, p.admin1, p.country_code].filter(Boolean).join(', '), lat: p.latitude, lon: p.longitude }));
}

// Ask the browser for your GPS location (the browser shows a permission prompt).
export function myLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location not supported'));
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ name: 'My location', lat: pos.coords.latitude, lon: pos.coords.longitude }),
      err => reject(new Error(err.message || 'Location permission denied')),
      { timeout: 10000, maximumAge: 30 * 60 * 1000 }
    );
  });
}
