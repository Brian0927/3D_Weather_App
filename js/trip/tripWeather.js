// 日本行的兩種資料，刻意分開、不互相代替：
//   forecast 實際預報（Open-Meteo Forecast API，今天起 16 天）
//   climate  歷年同期（Open-Meteo Historical API 再分析資料，過去 10 年同日 ±3 天的統計）
import { classify } from '../weather.js';
import { pastWindows, addDays } from './dates.js';

export const FORECAST_DAYS = 16;
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const DAILY = [
  'weather_code', 'temperature_2m_max', 'temperature_2m_min',
  'apparent_temperature_max', 'apparent_temperature_min',
  'precipitation_sum', 'snowfall_sum', 'wind_speed_10m_max',
];
const CURRENT = ['temperature_2m', 'apparent_temperature', 'weather_code', 'precipitation', 'is_day'];
const FORECAST_CACHE_MS = 30 * 60 * 1000;
const SNOW_CM = 0.5;   // 當天降雪達這個量才算「下雪天」
const RAIN_MM = 1;     // 當天降水達這個量才算「有雨雪」

function readCache(key, maxAge = Infinity) {
  try {
    const c = JSON.parse(localStorage.getItem(key) || 'null');
    return c && Date.now() - c.t < maxAge ? c.data : null;
  } catch { return null; }
}
function writeCache(key, data) {
  try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), data })); } catch { /* 空間不足就不快取 */ }
}

async function getJSON(base, cities, params) {
  const q = new URLSearchParams({
    latitude: cities.map((c) => c.lat).join(','),
    longitude: cities.map((c) => c.lon).join(','),
    timezone: 'Asia/Tokyo',
    ...params,
  });
  const res = await fetch(`${base}?${q}`);
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json) ? json : [json];   // 只查一地時回傳物件，多地時回傳陣列
  if (list.length !== cities.length) throw new Error('Open-Meteo 回傳的地點數不符');
  return list;
}

/** Open-Meteo 的 daily 欄位（直排）→ 每日物件；缺溫度的日子略過 */
export function parseDaily(daily) {
  return daily.time.map((date, i) => {
    const v = (k) => daily[k]?.[i] ?? null;
    return {
      date,
      category: classify(v('weather_code')),
      max: v('temperature_2m_max'), min: v('temperature_2m_min'),
      feelsMax: v('apparent_temperature_max'), feelsMin: v('apparent_temperature_min'),
      precip: v('precipitation_sum'), snow: v('snowfall_sum'),
      precipProb: v('precipitation_probability_max'), wind: v('wind_speed_10m_max'),
    };
  }).filter((d) => d.max !== null && d.min !== null);
}

/** 所有城市的預報：{ [cityId]: { now, days } } */
export async function fetchForecasts(cities) {
  const key = 'trip:fc:v1';
  const cached = readCache(key, FORECAST_CACHE_MS);
  if (cached && cities.every((c) => cached[c.id])) return cached;
  const list = await getJSON(FORECAST_URL, cities, {
    current: CURRENT.join(','),
    daily: [...DAILY, 'precipitation_probability_max'].join(','),
    forecast_days: FORECAST_DAYS,
  });
  const out = {};
  cities.forEach((c, i) => {
    const { current: n, daily } = list[i];
    out[c.id] = {
      now: { time: n.time, temp: n.temperature_2m, feels: n.apparent_temperature,
        category: classify(n.weather_code, n.precipitation ?? 0) },
      days: parseDaily(daily),
    };
  });
  writeCache(key, out);
  return out;
}

const mean = (list, k) => {
  const v = list.map((d) => d[k]).filter((x) => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** 多年同期的每日資料 → 統計摘要 */
export function summarize(days, years) {
  if (!days.length) throw new Error('沒有歷年資料');
  const snowRate = days.filter((d) => (d.snow ?? 0) >= SNOW_CM).length / days.length;
  const wetRate = days.filter((d) => (d.precip ?? 0) >= RAIN_MM).length / days.length;
  return {
    years, samples: days.length,
    max: mean(days, 'max'), min: mean(days, 'min'),
    feelsMax: mean(days, 'feelsMax'), feelsMin: mean(days, 'feelsMin'),
    hottest: Math.max(...days.map((d) => d.max)), coldest: Math.min(...days.map((d) => d.min)),
    wind: mean(days, 'wind'),
    snowRate, wetRate,
    category: snowRate >= 0.4 ? 'snow' : wetRate >= 0.4 ? 'drizzle' : 'partly',
  };
}

/** 同一個日期、多個城市的歷年同期：{ [cityId]: summary } */
export async function fetchClimate(cities, date, today) {
  const windows = pastWindows(date, today);
  const key = (c) => `trip:cl:v1:${c.id}:${windows[0].start}`;
  const out = {};
  const missing = [];
  for (const c of cities) {
    const hit = readCache(key(c));
    if (hit) out[c.id] = hit; else missing.push(c);
  }
  if (!missing.length) return out;
  const perYear = await Promise.all(windows.map((w) => getJSON(ARCHIVE_URL, missing, {
    start_date: w.start, end_date: w.end, daily: DAILY.join(','),
  })));
  missing.forEach((c, i) => {
    out[c.id] = summarize(perYear.flatMap((list) => parseDaily(list[i].daily)), windows.length);
    writeCache(key(c), out[c.id]);
  });
  return out;
}

export const lastForecastDate = (today) => addDays(today, FORECAST_DAYS - 1);
