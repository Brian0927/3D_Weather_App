// 日期一律用 'YYYY-MM-DD' 字串，以日本時間為準；運算走 UTC 以避開時區位移。
const DAY = 86400000;
const WEEK = '日一二三四五六';

const toUTC = (iso) => Date.parse(`${iso}T00:00:00Z`);
const toISO = (ms) => new Date(ms).toISOString().slice(0, 10);

export function isDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const ms = toUTC(s);
  return Number.isFinite(ms) && toISO(ms) === s;   // 擋掉 02-30 這種日期
}

export function todayInJapan(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export const addDays = (iso, n) => toISO(toUTC(iso) + n * DAY);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / DAY);

export function formatDate(iso) {
  const d = new Date(toUTC(iso));
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WEEK[d.getUTCDay()]}）`;
}

/** 往前 count 年，每年同一天前後 half 天的區間（最近一年須已過資料延遲期） */
export function pastWindows(iso, today, { count = 10, half = 3, delay = 7 } = {}) {
  const [y, m, d] = iso.split('-').map(Number);
  const out = [];
  for (let year = y; out.length < count; year--) {
    const mid = toISO(Date.UTC(year, m - 1, d));    // 2/29 在平年會落到 3/1
    const end = addDays(mid, half);
    if (daysBetween(end, today) < delay) continue;
    out.push({ start: addDays(mid, -half), end });
  }
  return out;
}

/** 解析網址 #trip=takayama:2030-02-01,nagoya:2030-02-04；看不懂的項目略過 */
export function parseTrip(hash, cityIds) {
  const raw = new URLSearchParams(String(hash).replace(/^#/, '')).get('trip');
  if (!raw) return null;
  const out = {};
  for (const item of raw.split(',')) {
    const [id, date] = item.split(':');
    if (cityIds.includes(id) && isDate(date)) out[id] = date;
  }
  return Object.keys(out).length ? out : null;
}
