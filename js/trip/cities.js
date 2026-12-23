// 日本行會用到的城市。這個 repo 是公開的：只放城市名稱與座標，
// 日期、住宿、班機一律不寫在這裡（旅行日期由使用者輸入，只存在瀏覽器）。
// side：地圖標籤放在標記的哪一側，避免相鄰城市互相蓋住。
export const CITIES = [
  { id: 'kanazawa',  name: '金澤',   area: '石川縣', lat: 36.5624, lon: 136.6562, side: 'left' },
  { id: 'takaoka',   name: '高岡',   area: '富山縣，雨晴海岸', lat: 36.8150, lon: 137.0400, side: 'top' },
  { id: 'toyama',    name: '富山',   area: '富山縣', lat: 36.7016, lon: 137.2129, side: 'right' },
  { id: 'shirakawa', name: '白川鄉', area: '岐阜縣，合掌村', lat: 36.2578, lon: 136.9070, side: 'left' },
  { id: 'takayama',  name: '高山',   area: '岐阜縣，飛驒', lat: 36.1417, lon: 137.2595, side: 'bottom' },
  { id: 'hirayu',    name: '平湯溫泉', area: '岐阜縣，奧飛驒', lat: 36.1892, lon: 137.5513, side: 'right' },
  { id: 'nagoya',    name: '名古屋', area: '愛知縣', lat: 35.1703, lon: 136.9000, side: 'right' },
];
