# 架構與模組介面（各 agent 共用合約）

純靜態網站（GitHub Pages），無建置步驟。Three.js r187 已放在 `vendor/three/`，用 import map 載入：

```html
<script type="importmap">
{ "imports": { "three": "./vendor/three/three.module.js",
               "three/addons/": "./vendor/three/addons/" } }
</script>
```

只能用 `three` 與 `three/addons/controls/OrbitControls.js`。不要引入其他 CDN 或套件。

## 座標與尺度

- 地標模型以「公尺」建模，原點在地面中心，+Y 向上，+Z 朝鏡頭（南方）。
- `main.js` 會把模型群組等比縮放到最高點 = **10 單位**，並放在場景原點。
- 天氣特效工作空間：半徑 `bounds.radius = 9`、高度 `bounds.height = 16`（場景單位）。地面在 y = 0。
- 相機：PerspectiveCamera fov 45，預設位置 (14, 8, 18) 看向 (0, 5, 0)，OrbitControls 限制不能鑽到地面以下。

## 檔案分工

| 檔案 | 負責 | 說明 |
|---|---|---|
| `index.html`, `css/style.css`, `js/ui.js` | UI agent | 版面、控制列、資訊卡 |
| `js/landmarks/*.js` | 建模 agent | 三個程序化低多邊形地標 |
| `js/effects/weatherFx.js` | 動畫 agent | 天空、光源、霧、雲、雨、雷、雪 |
| `js/weather.js`, `js/main.js` | 整合（主控） | 抓天氣、分類、場景組裝 |

## 天氣類別（`category` 字串）

`clear` 晴、`partly` 多雲、`overcast` 陰、`fog` 霧、`drizzle` 小雨、`rain` 大雨、`storm` 雷雨、`snow` 雪。
WMO 代碼對應見 `docs/data-research.md` §2 與 `js/weather.js`。

## 介面

### js/landmarks/index.js
```js
export const LANDMARKS = [
  { id: 'taipei101', name: '台北 101', area: '台北市信義區', lat: 25.0336, lon: 121.5647,
    heightM: 508, build: (THREE) => THREE.Group },
  { id: 'sky85', ... }, { id: 'taichung7', ... }
];
```
`build()` 回傳的 Group：
- 含地面底座（圓形或方形地塊，半徑約等於模型高度的 0.9 倍，公尺單位），底座材質名稱 `ground`。
- `group.userData.setNight(isNight: boolean)`：切換窗戶燈光（emissive）。
- `group.userData.setWet(wetness: 0..1)`：下雨時讓地面與玻璃更暗更亮面（調 roughness / color）。
- 全部用 `MeshStandardMaterial`，`flatShading: true`，mesh 設 `castShadow` / `receiveShadow`。
- 手機效能：每個地標總三角面 < 30k，不用貼圖檔（可用程式產生的 CanvasTexture）。

### js/effects/weatherFx.js
```js
export class WeatherFX {
  constructor({ scene, renderer, camera, bounds: { radius: 9, height: 16 } })
  set({ category, isDay, cloudCover, windSpeed, windDir, visibility, precipitation }) // 平滑過渡約 1.5 秒
  update(dt, elapsed)          // 每幀呼叫
  setQuality('high' | 'low')   // 低階手機減少粒子
  dispose()
}
```
WeatherFX 自己擁有：場景背景（天空漸層）、太陽／月光方向光（含陰影）、半球環境光、`scene.fog`、雲、雨、雪、閃電、星星。地標模組不加任何光源。
windSpeed 單位 km/h、windDir 為度（氣象慣例：風的來向，0 = 北風）、visibility 單位 m、cloudCover %。

### js/ui.js
```js
export function initUI({ landmarks, onSelectLandmark(id), onPreviewWeather(category | null), onToggleDayNight(isDay | null) })
  // 回傳：
  { showLoading(), showWeather(info), showError(message), setActiveLandmark(id) }
```
`info` = `{ landmarkName, area, category, categoryLabel, emoji, temperature, humidity, windSpeed, windDir, precipitation, isDay, time, isPreview }`。
UI 必須：
- 有 `<div id="scene">` 讓 main.js 放 canvas（全螢幕底層）。
- 地標切換（3 個）、天氣資訊卡、「預覽天氣」選單（8 種＋「即時」）讓使用者看各種特效、日／夜切換（自動/日/夜）。
- 頁面顯示 `Weather data by Open-Meteo.com` 連結（CC BY 4.0 要求）。
- 手機直式優先，觸控友善，不擋住模型中央。
