// 穿著建議：依「體感溫度」與雨雪風的規則式建議。門檻是本專案自訂的經驗值，不是官方標準。

// 由冷到熱，取第一個 體感 <= upTo 的級距
const LEVELS = [
  { upTo: -5, title: '嚴寒，露出的皮膚都要包住', outer: '長版厚羽絨外套', mid: '厚刷毛或羊毛衣', base: '加厚發熱衣', legs: '發熱褲加防風長褲' },
  { upTo: 2, title: '很冷，要穿到羽絨外套', outer: '羽絨外套', mid: '毛衣或刷毛衣', base: '發熱衣', legs: '發熱褲加長褲' },
  { upTo: 8, title: '冷，洋蔥式穿法最方便', outer: '羽絨或厚大衣', mid: '毛衣', base: '薄發熱衣', legs: '厚長褲' },
  { upTo: 14, title: '偏涼，外套不離身', outer: '風衣或鋪棉外套', mid: '薄毛衣或帽T', base: '長袖上衣', legs: '長褲' },
  { upTo: 20, title: '舒適，早晚加件薄外套', outer: '薄外套', mid: null, base: '長袖或短袖上衣', legs: '長褲' },
  { upTo: Infinity, title: '溫暖，穿短袖就好', outer: null, mid: null, base: '短袖上衣', legs: '輕便褲裝' },
];

/**
 * @param {{min:number,max:number,feelsMin:?number,feelsMax:?number,wind:?number,
 *          snowy:boolean, wet:boolean}} w  snowy／wet：當天預報有，或歷年同期常見
 * @returns {{title:string, layers:{part:string,item:string}[], tips:string[]}}
 */
export function suggestOutfit(w) {
  const low = w.feelsMin ?? w.min;
  const high = w.feelsMax ?? w.max;
  // 白天在外的時間多，但清晨和晚上也會走動：取偏冷側
  const feel = low * 0.6 + high * 0.4;
  const lv = LEVELS.find((l) => feel <= l.upTo);

  const layers = [];
  const add = (part, item) => { if (item) layers.push({ part, item }); };
  add('外層', lv.outer);
  add('中層', lv.mid);
  add('內層', lv.base);
  add('下身', lv.legs);
  add('鞋子', w.snowy ? '防水防滑雪靴，配厚襪' : w.wet ? '防水鞋' : low <= 5 ? '包覆性好的鞋，配厚襪' : '好走的鞋');

  const extras = [];
  if (low <= 5) extras.push('毛帽', '圍巾', '手套');
  if (low <= 0) extras.push('暖暖包');
  if (w.snowy || w.wet) extras.push('雨傘');
  add('配件', extras.join('、'));

  const tips = [];
  if (w.snowy) tips.push('路面可能積雪或結冰，外層選防潑水的，走路踩小步。');
  if (low <= 8) tips.push('室內和電車的暖氣強，中層選容易穿脫的。');
  if (high - low >= 10) tips.push('一天內溫差大，靠增減中層來調整。');
  if ((w.wind ?? 0) >= 30) tips.push('風大，外層要防風，雨傘容易開花，可改帶雨衣。');
  return { title: lv.title, layers, tips };
}
