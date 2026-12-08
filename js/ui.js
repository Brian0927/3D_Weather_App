// UI 層：資訊卡、地標切換、天氣預覽、日夜切換（介面見 docs/ARCHITECTURE.md）
import { CATEGORY_INFO } from './weather.js';

const CATEGORY_ORDER = ['clear', 'partly', 'overcast', 'fog', 'drizzle', 'rain', 'storm', 'snow'];
const DIRS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];

const $ = (id) => document.getElementById(id);

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 氣象慣例：風的來向（0 = 北風） → 「東北風」 */
export function windDirText(deg) {
  if (!isNum(deg)) return '';
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return `${DIRS[i]}風`;
}

/** "2026-12-08T14:15"（台北時間）→ 「14:15 觀測」；不是今天則加日期 */
function formatTime(t) {
  if (!t) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(t));
  if (!m) return String(t);
  const [, y, mo, d, h, mi] = m;
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = fmt.format(now); // YYYY-MM-DD
  const prefix = today === `${y}-${mo}-${d}` ? '' : `${Number(mo)}/${Number(d)} `;
  return `${prefix}${h}:${mi} 觀測`;
}

function fmtNum(v, digits = 0) {
  return isNum(v) ? (digits ? v.toFixed(digits) : String(Math.round(v))) : '—';
}

export function initUI({ landmarks = [], onSelectLandmark, onPreviewWeather, onToggleDayNight } = {}) {
  const card = $('wx-card');
  const el = {
    place: $('wx-place'), area: $('wx-area'), badge: $('wx-badge'),
    emoji: $('wx-emoji'), temp: $('wx-temp'), label: $('wx-label'),
    hum: $('wx-hum'), wind: $('wx-wind'), rain: $('wx-rain'), time: $('wx-time'),
    err: $('wx-err'), retry: $('wx-retry'),
    lm: $('lm-switch'), chips: $('wx-chips'), dn: $('dn-switch'), hint: $('hint'),
  };

  let currentId = landmarks[0]?.id ?? null;
  let state = 'loading';
  let previewCat = null; // null = 即時

  const call = (fn, ...args) => { if (typeof fn === 'function') fn(...args); };

  function setState(s) {
    state = s;
    card.dataset.state = s;
    card.setAttribute('aria-busy', s === 'loading' ? 'true' : 'false');
  }

  function setPlace(name, area) {
    el.place.textContent = name || '—';
    el.area.textContent = area || '';
  }

  // ── 地標切換 ──
  const lmButtons = new Map();
  for (const lm of landmarks) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = lm.id;
    b.textContent = lm.name;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      if (lm.id === currentId && state !== 'error') return;
      setActiveLandmark(lm.id);
      call(onSelectLandmark, lm.id);
    });
    el.lm.appendChild(b);
    lmButtons.set(lm.id, b);
  }

  function setActiveLandmark(id) {
    currentId = id;
    for (const [bid, b] of lmButtons) b.setAttribute('aria-pressed', String(bid === id));
    const lm = landmarks.find((l) => l.id === id);
    if (lm) setPlace(lm.name, lm.area);
  }

  // ── 天氣預覽 chips ──
  const chipButtons = new Map();
  function addChip(cat, emoji, label) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip glass';
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = `<span class="chip-emoji" aria-hidden="true"></span><span class="chip-label"></span>`;
    b.firstChild.textContent = emoji;
    b.lastChild.textContent = label;
    b.addEventListener('click', () => {
      setPreviewChip(cat, true, true);
      call(onPreviewWeather, cat);
    });
    el.chips.appendChild(b);
    chipButtons.set(cat, b);
  }
  addChip(null, '📍', '即時');
  chipButtons.get(null).classList.add('chip-live');
  for (const cat of CATEGORY_ORDER) {
    const info = CATEGORY_INFO[cat] || { label: cat, emoji: '' };
    addChip(cat, info.emoji, info.label);
  }

  function setPreviewChip(cat, reveal = false, smooth = false) {
    previewCat = cat;
    for (const [c, b] of chipButtons) b.setAttribute('aria-pressed', String(c === cat));
    const b = chipButtons.get(cat);
    if (reveal && b) {
      // 只捲動 chip 列本身，不影響頁面
      const row = el.chips;
      const left = b.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2;
      row.scrollTo({ left: Math.max(0, left), behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
    }
  }
  setPreviewChip(null);

  // ── 日夜 ──
  const dnMap = { auto: null, day: true, night: false };
  el.dn.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dn]');
    if (!b) return;
    for (const x of el.dn.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
    call(onToggleDayNight, dnMap[b.dataset.dn]);
  });

  // ── 重試 ──
  el.retry.addEventListener('click', () => {
    if (currentId != null) call(onSelectLandmark, currentId);
  });

  // ── 操作提示：第一次與場景互動後淡出 ──
  const scene = $('scene');
  const hideHint = () => {
    el.hint.classList.add('is-hidden');
    scene.removeEventListener('pointerdown', hideHint);
    scene.removeEventListener('wheel', hideHint);
  };
  scene.addEventListener('pointerdown', hideHint, { passive: true });
  scene.addEventListener('wheel', hideHint, { passive: true });
  setTimeout(hideHint, 12000);

  // ── 對外 API ──
  function showLoading() {
    setState('loading');
  }

  function showWeather(info = {}) {
    const cat = info.category;
    const ci = CATEGORY_INFO[cat] || {};
    if (info.landmarkName) setPlace(info.landmarkName, info.area);

    el.emoji.textContent = info.emoji || ci.emoji || '';
    el.label.textContent = info.categoryLabel || ci.label || '';
    const hasTemp = isNum(info.temperature);
    el.temp.innerHTML = hasTemp ? `${fmtNum(info.temperature)}<span class="unit">°C</span>` : '';
    el.temp.parentElement.parentElement.classList.toggle('no-temp', !hasTemp);
    el.hum.textContent = isNum(info.humidity) ? `${fmtNum(info.humidity)}%` : '—';

    if (isNum(info.windSpeed)) {
      const dir = windDirText(info.windDir);
      // 箭頭指向風「吹往」的方向（來向 + 180°）
      const arrow = isNum(info.windDir)
        ? `<span class="wind-arrow" aria-hidden="true" style="--rot:${(info.windDir + 180) % 360}deg">↑</span>`
        : '';
      el.wind.innerHTML = `${arrow}<span class="wind-dir"></span><span class="wind-spd"></span>`;
      el.wind.querySelector('.wind-dir').textContent = dir;
      el.wind.querySelector('.wind-spd').textContent = `${fmtNum(info.windSpeed)} km/h`;
    } else {
      el.wind.textContent = '—';
    }

    el.rain.textContent = isNum(info.precipitation) ? `${fmtNum(info.precipitation, info.precipitation % 1 ? 1 : 0)} mm` : '—';

    const isPreview = !!info.isPreview;
    el.badge.hidden = !isPreview;
    card.classList.toggle('is-preview', isPreview);
    el.time.textContent = isPreview
      ? '特效預覽，非實際天氣・點「即時」返回'
      : formatTime(info.time);

    // 讓 chip 狀態與 main.js 同步（例如切換地標時 main.js 重設成即時）
    const want = isPreview ? (cat ?? previewCat) : null;
    setPreviewChip(want, want !== previewCat);
    setState('ready');
  }

  function showError(message) {
    el.err.textContent = message || '請檢查網路連線後再試一次。';
    el.badge.hidden = true;
    setState('error');
  }

  setActiveLandmark(currentId);
  setState('loading');

  return { showLoading, showWeather, showError, setActiveLandmark };
}

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
