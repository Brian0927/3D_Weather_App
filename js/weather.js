// 即時天氣：Open-Meteo（免金鑰，CC BY 4.0，需標示出處）
// WMO weather_code → 視覺類別，見 docs/data-research.md §2

const CURRENT_FIELDS = [
  'temperature_2m', 'relative_humidity_2m', 'is_day', 'precipitation', 'rain', 'showers',
  'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_direction_10m', 'visibility',
].join(',');

const CACHE_MS = 10 * 60 * 1000;

export const CATEGORY_INFO = {
  clear:    { label: '晴',   emoji: '☀️' },
  partly:   { label: '多雲', emoji: '⛅' },
  overcast: { label: '陰',   emoji: '☁️' },
  fog:      { label: '霧',   emoji: '🌫️' },
  drizzle:  { label: '小雨', emoji: '🌦️' },
  rain:     { label: '大雨', emoji: '🌧️' },
  storm:    { label: '雷雨', emoji: '⛈️' },
  snow:     { label: '雪',   emoji: '❄️' },
};

const CODE_MAP = [
  [[0, 1], 'clear'],
  [[2], 'partly'],
  [[3], 'overcast'],
  [[45, 48], 'fog'],
  [[51, 53, 55, 56, 57, 61, 80], 'drizzle'],
  [[63, 65, 66, 67, 81, 82], 'rain'],
  [[95, 96, 97, 99], 'storm'],
  [[71, 73, 75, 77, 85, 86], 'snow'],
];

export function classify(code, precipitation = 0) {
  let cat = 'overcast';
  for (const [codes, c] of CODE_MAP) if (codes.includes(code)) { cat = c; break; }
  // 代碼與實測降水不一致時，以降水為準升級（例如 code 3 但有雨）
  if (precipitation > 0 && ['clear', 'partly', 'overcast', 'fog'].includes(cat)) {
    cat = precipitation >= 4 ? 'rain' : 'drizzle';
  }
  return cat;
}

export async function fetchWeather({ lat, lon, id }) {
  const key = `wx:${id}`;
  try {
    const cached = JSON.parse(localStorage.getItem(key) || 'null');
    if (cached && Date.now() - cached.t < CACHE_MS) return cached.data;
  } catch { /* ignore broken cache */ }

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=${CURRENT_FIELDS}&timezone=Asia%2FTaipei`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = await res.json();
  const c = json.current;
  const data = {
    time: c.time,
    temperature: c.temperature_2m,
    humidity: c.relative_humidity_2m,
    isDay: c.is_day === 1,
    precipitation: c.precipitation ?? 0,
    code: c.weather_code,
    cloudCover: c.cloud_cover ?? 0,
    windSpeed: c.wind_speed_10m ?? 0,
    windDir: c.wind_direction_10m ?? 0,
    visibility: c.visibility ?? 20000,
  };
  data.category = classify(data.code, data.precipitation);
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), data })); } catch { /* quota */ }
  return data;
}

// 預覽用的典型參數（使用者手動切換天氣時）
export function previewWeather(category, isDay = true) {
  const base = { time: null, temperature: null, humidity: null, isDay, precipitation: 0,
    code: null, cloudCover: 10, windSpeed: 8, windDir: 45, visibility: 30000, category };
  const tweaks = {
    clear:    {},
    partly:   { cloudCover: 45 },
    overcast: { cloudCover: 95, visibility: 15000 },
    fog:      { cloudCover: 100, visibility: 400 },
    drizzle:  { cloudCover: 90, precipitation: 1, visibility: 8000 },
    rain:     { cloudCover: 100, precipitation: 8, windSpeed: 25, visibility: 3000 },
    storm:    { cloudCover: 100, precipitation: 15, windSpeed: 40, visibility: 2000 },
    snow:     { cloudCover: 100, precipitation: 2, windSpeed: 10, visibility: 2000 },
  };
  return { ...base, ...tweaks[category] };
}
