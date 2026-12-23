// 日本行天氣地球：狀態、資料與側欄畫面
import { CITIES } from './cities.js';
import { createGlobe } from './globe.js';
import { fetchForecasts, fetchClimate, lastForecastDate, FORECAST_DAYS } from './tripWeather.js';
import { suggestOutfit } from './outfit.js';
import { todayInJapan, parseTrip, formatDate, addDays, isDate, daysBetween } from './dates.js';
import { CATEGORY_INFO } from '../weather.js';

const DATES_KEY = 'trip:dates';
const $ = (id) => document.getElementById(id);
const body = $('body');
const panel = $('panel');

/** 小型 DOM 工具：h('p', { class: 'x' }, '文字', 子節點) */
function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return n;
}
const deg = (v) => (v === null || v === undefined ? '–' : `${Math.round(v) || 0}°`);   // || 0：避免出現 -0
const num = (v, d = 0) => (v ?? 0).toFixed(d);

// ---------- 狀態 ----------
function loadDates() {
  const ids = CITIES.map((c) => c.id);
  const fromUrl = parseTrip(location.hash, ids);
  if (fromUrl) {
    localStorageSet(fromUrl);
    history.replaceState(null, '', location.pathname + location.search);   // 不把日期留在網址列
    return fromUrl;
  }
  try {
    const saved = JSON.parse(localStorage.getItem(DATES_KEY) || '{}');
    return Object.fromEntries(Object.entries(saved).filter(([id, d]) => ids.includes(id) && isDate(d)));
  } catch { return {}; }
}
function localStorageSet(dates) {
  try { localStorage.setItem(DATES_KEY, JSON.stringify(dates)); } catch { /* 無痕模式：這次有效就好 */ }
}

let today = todayInJapan();
const state = {
  dates: loadDates(),
  mode: 'forecast',
  city: null,
  day: 0,                    // 預報模式選到第幾天
  forecast: { status: 'loading' },
  climate: {},               // `${cityId}|${date}` → { status, data }
};
if (Object.keys(state.dates).length) state.mode = 'trip';

let globe = null;

// ---------- 資料 ----------
async function loadForecast() {
  state.forecast = { status: 'loading' };
  render();
  try { state.forecast = { status: 'ready', data: await fetchForecasts(CITIES) }; }
  catch (err) { console.warn('forecast failed', err); state.forecast = { status: 'error' }; }
  render();
}

const inForecastRange = (date) => date >= today && date <= lastForecastDate(today);

/** 旅行日期超出預報範圍的城市，依日期分組抓歷年同期 */
async function loadClimate() {
  const groups = new Map();
  for (const c of CITIES) {
    const date = state.dates[c.id];
    if (!date || date < today || inForecastRange(date)) continue;
    const cur = state.climate[`${c.id}|${date}`];
    if (cur && cur.status !== 'error') continue;
    state.climate[`${c.id}|${date}`] = { status: 'loading' };
    groups.set(date, [...(groups.get(date) ?? []), c]);
  }
  if (!groups.size) return;
  render();
  await Promise.all([...groups].map(async ([date, cities]) => {
    let result;
    try { result = await fetchClimate(cities, date, today); }
    catch (err) { console.warn('climate failed', err); }
    for (const c of cities) {
      state.climate[`${c.id}|${date}`] = result ? { status: 'ready', data: result[c.id] } : { status: 'error' };
    }
    render();
  }));
}

/**
 * 某城市在目前模式下要顯示的資料。
 * kind：forecast 實際預報／climate 歷年統計／loading／error／nodate／past
 */
function pick(id, dayIndex = 0) {
  const fc = state.forecast;
  if (state.mode === 'forecast') {
    if (fc.status !== 'ready') return { kind: fc.status };
    const { days, now } = fc.data[id];
    const day = days[Math.min(dayIndex, days.length - 1)];
    return day ? { kind: 'forecast', day, days, now } : { kind: 'error' };
  }
  const date = state.dates[id];
  if (!date) return { kind: 'nodate' };
  if (date < today) return { kind: 'past', date };
  if (inForecastRange(date)) {
    if (fc.status !== 'ready') return { kind: fc.status, date };
    const day = fc.data[id].days.find((d) => d.date === date);
    return day ? { kind: 'forecast', day, date } : { kind: 'error', date };
  }
  const cl = state.climate[`${id}|${date}`] ?? { status: 'loading' };
  return cl.status === 'ready' ? { kind: 'climate', data: cl.data, date } : { kind: cl.status, date };
}

// ---------- 畫面 ----------
const TAGS = { forecast: '實際預報', climate: '歷年同期，不是預報' };
const tag = (kind) => h('span', { class: `tag tag-${kind}` }, TAGS[kind]);
const emoji = (cat) => h('span', { class: 'wx', role: 'img', 'aria-label': CATEGORY_INFO[cat].label }, CATEGORY_INFO[cat].emoji);

function retry() {
  if (state.forecast.status === 'error') loadForecast();
  if (state.mode === 'trip') loadClimate();
}
const errorBox = () => h('div', { class: 'notice' },
  h('p', {}, '連不上天氣服務。請檢查網路，再試一次。'),
  h('button', { type: 'button', class: 'btn', onclick: retry }, '重試'));

function dateInput(label, value, onpick) {
  return h('label', { class: 'date' }, h('span', {}, label), h('input', {
    type: 'date', value, min: today, max: addDays(today, 365),
    onchange: (e) => { if (isDate(e.target.value) && e.target.value >= today) onpick(e.target.value); },
  }));
}
function setDates(patch) {
  state.dates = { ...state.dates, ...patch };
  localStorageSet(state.dates);
  render();
  loadClimate();
}

function listView() {
  const trip = state.mode === 'trip';
  const picks = CITIES.map((c) => [c, pick(c.id)]);
  const kinds = new Set(picks.map(([, p]) => p.kind));
  const values = [...new Set(CITIES.map((c) => state.dates[c.id]))];
  const same = values.length === 1 ? values[0] : null;
  return [
    trip && h('div', { class: 'trip-date' },
      dateInput(same || kinds.has('nodate') ? '旅行日期' : '改成同一天', same,
        (d) => setDates(Object.fromEntries(CITIES.map((c) => [c.id, d])))),
      h('p', { class: 'dim' }, '點進城市可以各自設定日期。日期只存在這台裝置。')),
    trip && kinds.has('climate') && h('p', { class: 'key' }, tag('climate'),
      ` 預報只到 ${formatDate(lastForecastDate(today))}，更晚的日期顯示過去 10 年同期的平均。`),
    kinds.has('error') && errorBox(),
    h('ul', { class: 'cities' }, picks.map(([c, p]) => h('li', {}, h('button', {
      type: 'button', 'data-city': c.id, onclick: () => selectCity(c.id),
    },
    h('span', { class: 'city-name' }, c.name),
    h('span', { class: 'city-date dim' }, trip && p.date ? formatDate(p.date) : ''),
    ...rowValue(p))))),
  ];
}
function rowValue(p) {
  if (p.kind === 'forecast') return [emoji(p.day.category), temps(p.day.min, p.day.max)];
  if (p.kind === 'climate') return [emoji(p.data.category), temps(p.data.min, p.data.max, true)];
  const text = { loading: '載入中', nodate: '未設日期', past: '日期已過', error: '沒有資料' }[p.kind];
  return [h('span'), h('span', { class: 'dim' }, text)];
}
const temps = (min, max, ghost) => h('span', { class: `temps${ghost ? ' is-ghost' : ''}` },
  h('span', { class: 'lo' }, deg(min)), ' ', h('span', { class: 'hi' }, deg(max)));

function outfitView(w) {
  const o = suggestOutfit(w);
  return h('section', { class: 'outfit' },
    h('h3', {}, '建議穿著'),
    h('p', { class: 'outfit-title' }, o.title),
    h('dl', {}, o.layers.map((l) => h('div', {}, h('dt', {}, l.part), h('dd', {}, l.item)))),
    o.tips.map((t) => h('p', { class: 'dim' }, t)));
}

function forecastView(d) {
  const far = daysBetween(today, d.date) > 7;
  const facts = [
    `體感 ${deg(d.feelsMin)} 到 ${deg(d.feelsMax)}`,
    d.precipProb !== null && `降水機率 ${num(d.precipProb)}%`,
    (d.snow ?? 0) > 0 ? `降雪 ${num(d.snow, 1)} 公分` : `降水 ${num(d.precip, 1)} 毫米`,
    `最大風速 ${num(d.wind)} 公里/時`,
  ].filter(Boolean);
  return [
    h('div', { class: 'headline' }, emoji(d.category),
      h('div', {}, h('p', { class: 'when' }, `${formatDate(d.date)} ${CATEGORY_INFO[d.category].label}`), temps(d.min, d.max))),
    h('p', { class: 'tagline' }, tag('forecast'), far && ' 一週以後的預報誤差較大，出發前再看一次。'),
    h('ul', { class: 'facts' }, facts.map((f) => h('li', {}, f))),
    outfitView({ ...d, snowy: d.category === 'snow' || (d.snow ?? 0) >= 0.5, wet: (d.precip ?? 0) >= 1 || (d.precipProb ?? 0) >= 50 }),
  ];
}

function climateView(s, date) {
  const tenths = (r) => `10 天約有 ${Math.round(r * 10)} 天`;
  const appears = addDays(date, 1 - FORECAST_DAYS);
  return [
    h('div', { class: 'headline is-climate' }, emoji(s.category),
      h('div', {}, h('p', { class: 'when' }, `${formatDate(date)} 前後的平均`), temps(s.min, s.max, true))),
    h('p', { class: 'tagline' }, tag('climate'), ` 這天的實際預報從 ${formatDate(appears)} 開始看得到。`),
    h('ul', { class: 'facts' },
      h('li', {}, `下雪：${tenths(s.snowRate)}`),
      h('li', {}, `下雨或下雪：${tenths(s.wetRate)}`),
      h('li', {}, `最冷到過 ${deg(s.coldest)}，最暖到過 ${deg(s.hottest)}`),
      h('li', {}, `統計自過去 ${s.years} 年同日前後 3 天，共 ${s.samples} 天`)),
    outfitView({ ...s, snowy: s.snowRate >= 0.3, wet: s.wetRate >= 0.4 }),
  ];
}

function detailView(city) {
  const p = pick(city.id, state.day);
  const content = {
    forecast: () => forecastView(p.day),
    climate: () => climateView(p.data, p.date),
    loading: () => h('p', { class: 'notice' }, '天氣資料載入中'),
    error: errorBox,
    nodate: () => h('p', { class: 'notice' }, '選一個旅行日期，就會顯示那天的天氣和穿著。'),
    past: () => h('p', { class: 'notice' }, '這個日期已經過了，請選新的日期。'),
  }[p.kind]();
  return [
    h('div', { class: 'detail-head' },
      h('button', { type: 'button', class: 'back', id: 'back', onclick: () => selectCity(null) }, '所有城市'),
      h('h2', {}, city.name), h('p', { class: 'dim' }, city.area)),
    state.mode === 'trip' && dateInput(`到${city.name}的日期`, state.dates[city.id], (d) => setDates({ [city.id]: d })),
    p.now && h('p', { class: 'now-line' }, emoji(p.now.category), ` 現在 ${deg(p.now.temp)}，體感 ${deg(p.now.feels)}`),
    p.days && h('div', { class: 'days', id: 'days', role: 'group', 'aria-label': '選擇日期' }, p.days.map((d, i) => h('button', {
      type: 'button', 'data-day': i, 'aria-pressed': String(d === p.day), onclick: () => { state.day = i; render(); },
    }, h('span', {}, i ? formatDate(d.date).replace(/（(.)）/, ' $1') : '今天'), emoji(d.category), temps(d.min, d.max)))),
    content,
  ];
}

function syncGlobe() {
  if (!globe) return;
  const map = {};
  for (const c of CITIES) {
    const p = pick(c.id, state.city ? state.day : 0);
    if (p.kind === 'forecast') map[c.id] = { category: p.day.category, text: `${deg(p.day.min)} ${deg(p.day.max)}` };
    if (p.kind === 'climate') map[c.id] = { category: p.data.category, text: `${deg(p.data.min)} ${deg(p.data.max)}`, ghost: true };
  }
  globe.setWeather(map);
}

function render() {
  // 重畫後保留捲動位置與鍵盤焦點
  const scroll = body.scrollTop, strip = $('days')?.scrollLeft ?? 0;
  const f = body.contains(document.activeElement) ? document.activeElement : null;
  const focus = f && (f.dataset.day !== undefined ? `[data-day="${f.dataset.day}"]`
    : f.dataset.city ? `[data-city="${f.dataset.city}"]` : f.type === 'date' ? 'input[type=date]' : null);
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode));
  const city = CITIES.find((c) => c.id === state.city);
  body.replaceChildren(...(city ? detailView(city) : listView()).flat().filter(Boolean));
  panel.classList.toggle('has-city', !!city);
  body.scrollTop = scroll;
  if ($('days')) $('days').scrollLeft = strip;
  if (focus) body.querySelector(focus)?.focus({ preventScroll: true });
  syncGlobe();
}

function selectCity(id) {
  const from = state.city;
  state.city = id;
  state.day = 0;
  render();
  body.scrollTop = 0;
  (id ? $('back') : body.querySelector(`[data-city="${from}"]`))?.focus({ preventScroll: true });
  globe?.select(id);
  updateEarthButton();
}

for (const b of document.querySelectorAll('[data-mode]')) {
  b.addEventListener('click', () => {
    state.mode = b.dataset.mode;
    body.scrollTop = 0;
    render();
    if (state.mode === 'trip') loadClimate();
  });
}

// ---------- 地球 ----------
const earthBtn = $('earth-btn');
function updateEarthButton() { if (globe) earthBtn.textContent = globe.isFar() ? '回到日本' : '看整顆地球'; }
earthBtn.addEventListener('click', () => { if (globe.isFar()) globe.showJapan(); else globe.showEarth(); updateEarthButton(); });

function updateInsets() {
  const r = panel.getBoundingClientRect();
  const docked = r.top <= 0 && r.width < innerWidth;      // 桌機與橫向手機是左側欄
  globe?.setInsets(docked
    ? { top: 0, right: 0, bottom: 0, left: Math.round(r.right) }
    : { top: 56, right: 0, bottom: Math.round(innerHeight - r.top), left: 0 });
}

async function initGlobe() {
  try {
    globe = await createGlobe({ container: $('globe'), labels: $('pins'), cities: CITIES, onSelect: selectCity });
  } catch (err) {
    // 沒有 WebGL 或地圖檔載入失敗時，清單與穿著建議照常可用
    console.warn('globe failed', err);
    document.body.classList.add('no-globe');
    return;
  }
  updateInsets();
  syncGlobe();
  globe.start();
  if (state.city) globe.select(state.city);
  new ResizeObserver(updateInsets).observe(panel);
  addEventListener('resize', updateInsets);
  for (const ev of ['wheel', 'pointerup']) $('globe').addEventListener(ev, updateEarthButton);
  $('pins').addEventListener('click', updateEarthButton);
  earthBtn.hidden = false;
}

render();
initGlobe();
loadForecast();
if (state.mode === 'trip') loadClimate();

// 分頁放著跨日或過久，回來時更新
let loadedAt = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || Date.now() - loadedAt < 30 * 60 * 1000) return;
  loadedAt = Date.now();
  today = todayInJapan();
  loadForecast();
  if (state.mode === 'trip') loadClimate();
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
