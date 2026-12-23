# 日本行天氣地球（japan.html）

在 3D 地球上標出旅行城市，點一下看天氣與建議穿著。純靜態，沿用本站的 Three.js 與樣式。

## 隱私

這個 repo 與網站都是公開的，所以程式碼只放城市名稱與座標。旅行日期由使用者輸入，存在該裝置的 localStorage。

也可以用網址一次帶入各城市日期：`japan.html#trip=takayama:2030-02-01,nagoya:2030-02-04`。
`#` 後面的內容不會送到伺服器，頁面讀完也會從網址列移除。查天氣時，座標與日期會送到 Open-Meteo。
請不要把真實行程的網址寫進 repo、issue 或 PR。

## 兩種資料

| | 實際預報 | 歷年同期 |
|---|---|---|
| 什麼時候用 | 日期在今天起 16 天內 | 日期更晚 |
| 來源 | Open-Meteo Forecast API | Open-Meteo Historical API（再分析資料，非測站觀測） |
| 內容 | 當天預報 | 過去 10 年同日前後 3 天，共 70 天的平均與比例 |
| 畫面 | 實心黃色標籤 | 虛線藍色標籤，地圖上的天氣模型半透明 |
| 快取 | 30 分鐘 | 不過期（以最近一年的區間為鍵，跨年會自動重算） |

下雪天：當天降雪 0.5 公分以上。雨雪天：當天降水 1 毫米以上。
歷年同期的圖示：下雪天達四成顯示雪，否則雨雪天達四成顯示小雨，其餘顯示多雲。
API 文件：<https://open-meteo.com/en/docs>、<https://open-meteo.com/en/docs/historical-weather-api>

## 穿著建議

`js/trip/outfit.js`。以「體感最低 × 0.6 ＋ 體感最高 × 0.4」對照六個級距（-5、2、8、14、20°C），再依雨雪與風調整鞋子、配件和提醒。門檻是自訂的經驗值，不是官方標準。

## 檔案

| 檔案 | 負責 |
|---|---|
| `js/trip/cities.js` | 城市清單（增減城市只改這裡） |
| `js/trip/dates.js` | 日期運算、網址行程解析 |
| `js/trip/tripWeather.js` | 預報與歷年同期 |
| `js/trip/outfit.js` | 穿著規則 |
| `js/trip/terrain.js`、`miniWeather.js`、`globe.js` | 地球表面、城市上的天氣模型、鏡頭與手勢 |
| `js/trip/main.js` | 狀態與側欄畫面 |
| `tools/build-geo.py` | 重新產生 `data/geo/`，平常不用跑 |

測試：`node --test tests/*.mjs`

精細地形只涵蓋東經 135–139 度、北緯 34–38 度。新增範圍外的城市要改 `tools/build-geo.py` 的 `NEAR` 並重跑。

## 地圖資料

- 海岸線、縣界、湖泊：[Natural Earth](https://www.naturalearthdata.com/)，公有領域。
- 地形：[Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)。SRTM 與 GMTED2010 terrain data courtesy of the U.S. Geological Survey；Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration。標示要求見 [tilezen/joerd](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。
- 高度放大 5 倍，顏色只代表海拔。
