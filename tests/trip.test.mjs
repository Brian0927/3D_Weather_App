// 執行：node --test tests/*.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDate, addDays, formatDate, pastWindows, parseTrip, todayInJapan } from '../js/trip/dates.js';
import { parseDaily, summarize, fetchClimate, fetchForecasts } from '../js/trip/tripWeather.js';
import { suggestOutfit } from '../js/trip/outfit.js';

test('日期：驗證、換算與日本時區', () => {
  assert.ok(isDate('2028-02-29'));
  assert.ok(!isDate('2027-02-29'));
  assert.ok(!isDate('2030-2-1'));
  assert.equal(addDays('2030-01-31', 1), '2030-02-01');
  assert.equal(formatDate('2030-02-01'), '2/1（五）');
  assert.equal(todayInJapan(Date.parse('2030-01-01T15:30:00Z')), '2030-01-02');
});

test('歷年區間：略過還沒有資料的年份，跨年也正確', () => {
  const w = pastWindows('2030-01-02', '2029-12-20');
  assert.equal(w.length, 10);
  assert.deepEqual(w[0], { start: '2028-12-30', end: '2029-01-05' });
  assert.equal(w[9].end, '2020-01-05');
  // 剛過完的同期還在資料延遲期內，要跳過
  assert.equal(pastWindows('2030-01-10', '2030-01-15')[0].end, '2029-01-13');
});

test('網址行程：只收認得的城市與有效日期', () => {
  const ids = ['takayama', 'nagoya'];
  assert.deepEqual(parseTrip('#trip=takayama:2030-02-01,xx:2030-02-01,nagoya:bad', ids), { takayama: '2030-02-01' });
  assert.equal(parseTrip('', ids), null);
  assert.equal(parseTrip('#trip=xx:1', ids), null);
});

const daily = (n, o = {}) => ({
  time: Array.from({ length: n }, (_, i) => `2030-01-0${i + 1}`),
  weather_code: Array(n).fill(73), temperature_2m_max: Array(n).fill(2), temperature_2m_min: Array(n).fill(-4),
  apparent_temperature_max: Array(n).fill(-2), apparent_temperature_min: Array(n).fill(-9),
  precipitation_sum: Array(n).fill(5), snowfall_sum: Array(n).fill(4), wind_speed_10m_max: Array(n).fill(12), ...o,
});

test('每日資料：略過缺溫度的日子', () => {
  const d = parseDaily(daily(3, { temperature_2m_max: [1, null, 3] }));
  assert.deepEqual(d.map((x) => x.max), [1, 3]);
  assert.equal(d[0].category, 'snow');
  assert.equal(d[0].precipProb, null);
});

test('歷年摘要：平均、極值與下雪比例', () => {
  const s = summarize(parseDaily(daily(4, {
    temperature_2m_max: [0, 2, 4, 6], temperature_2m_min: [-8, -4, -2, -2], snowfall_sum: [3, 0, 0.5, 0.1],
  })), 1);
  assert.equal(s.max, 3); assert.equal(s.min, -4);
  assert.equal(s.hottest, 6); assert.equal(s.coldest, -8);
  assert.equal(s.snowRate, 0.5); assert.equal(s.category, 'snow');
  assert.throws(() => summarize([], 10));
});

test('穿著：隨體感與雨雪改變', () => {
  const item = (o, part) => o.layers.find((l) => l.part === part)?.item;
  const cold = suggestOutfit({ min: -4, max: 2, feelsMin: -9, feelsMax: -2, wind: 10, snowy: true, wet: true });
  assert.match(item(cold, '外層'), /長版厚羽絨/);
  assert.match(item(cold, '鞋子'), /雪靴/);
  assert.match(item(cold, '配件'), /暖暖包.*雨傘/);
  const mild = suggestOutfit({ min: 16, max: 22, feelsMin: null, feelsMax: null, wind: null, snowy: false, wet: false });
  assert.equal(item(mild, '外層'), '薄外套');
  assert.equal(item(mild, '配件'), undefined);
  assert.equal(item(suggestOutfit({ min: 26, max: 33, snowy: false, wet: false }), '外層'), undefined);
});

test('抓資料：一次查多地，單地回傳物件也能處理', async () => {
  const urls = [];
  globalThis.fetch = async (u) => {
    const url = new URL(u); urls.push(url);
    const n = url.searchParams.get('latitude').split(',').length;
    const one = { current: { time: 't', temperature_2m: 1, apparent_temperature: 0, weather_code: 3, precipitation: 0 }, daily: daily(7) };
    return { ok: true, json: async () => (n > 1 ? Array(n).fill(one) : one) };
  };
  const a = { id: 'a', lat: 1, lon: 2 }, b = { id: 'b', lat: 3, lon: 4 };
  const c = await fetchClimate([a, b], '2030-01-20', '2029-12-23');
  assert.equal(urls.length, 10);
  assert.equal(c.b.samples, 70);
  const f = await fetchForecasts([a]);
  assert.equal(f.a.days.length, 7);
  assert.equal(urls.at(-1).searchParams.get('forecast_days'), '16');
  globalThis.fetch = async () => ({ ok: false, status: 429 });
  await assert.rejects(fetchForecasts([a]), /429/);
});
