# 資料研究：地標 3D 模型 × 即時天氣特效

> 研究日期：2026-12-08｜對象：台灣一般大眾、手機網頁、靜態 GitHub Pages（無後端）
> 標記說明：**【已查證】** 有引用來源；**【推估】** 為推論或估算；**【未查證】** 憑既有知識、本次未能以來源確認。

## 0. 重要限制（請先讀）

- 本次研究環境的對外連線政策**擋下了 `api.open-meteo.com` 與 `opendata.cwa.gov.tw`**（curl 回傳 `CONNECT tunnel failed, response 403`），WebFetch 對 Open-Meteo API 也因 robots 規則拒絕。
- 因此**下方的範例請求 URL 未能實際抓取驗證，範例回應是依官方文件欄位格式整理的「預期格式」，不是實際回應**。開發者第一步請在瀏覽器或本機 curl 實測（見 §5 待確認事項）。

---

## 1. 天氣 API 比較表

| 項目 | Open-Meteo | 中央氣象署 CWA 氣象資料開放平臺 | OpenWeatherMap（參考） |
|---|---|---|---|
| 需要金鑰？ | 否（非商業免費版）。`apikey` 參數僅商業方案使用【已查證¹】 | **是**，需註冊會員取得授權碼（格式 `CWA-XXXXXXXX-...`），以 `Authorization` 參數傳入【已查證³】 | 是【未查證，業界常識】 |
| 瀏覽器 CORS | 廣泛被前端直接呼叫，預期有 `Access-Control-Allow-Origin: *`【未查證：本次無法連線實測】 | 未知【未查證】 | 預期可以【未查證】 |
| 速率限制 | 非商業：600 次/分、5,000 次/時、<10,000 次/日、300,000 次/月；依 IP 與應用計算【已查證¹】 | 官方頁面未載明具體數字，只提醒勿過度請求【已查證³⁴】 | 免費方案有上限【未查證】 |
| 更新頻率 | `current` 取自 15 分鐘解析度模式資料【已查證²】 | 測站逐時資料「每 1 時」更新（O-A0001-001）【已查證⁵】；O-A0003-001 局屬站約每 10 分鐘【未查證】 | — |
| 天氣代碼 | WMO 4677 簡化碼 `weather_code`（0–99）【已查證²】 | 中文文字描述 `Weather`（例如「晴」「陰有雨」），需自行做字串對應【已查證⁵（欄位存在）】 | 自有代碼 |
| 氣溫 / 降水 | `temperature_2m`、`precipitation`、`rain`、`showers`【已查證²】 | `AirTemperature`、`Precipitation`【已查證⁵】 | 有 |
| 雲量 | `cloud_cover`（%）【已查證²】 | 測站資料無雲量欄位【推估】 | 有 |
| 風 | `wind_speed_10m`、`wind_direction_10m`、`wind_gusts_10m`【已查證²】 | `WindSpeed`、`WindDirection`、`PeakGustSpeed`【已查證⁵】 | 有 |
| 能見度 | `visibility`：文件註明所有 hourly 變數皆可作為 current 取得，visibility 是 hourly 變數【已查證²，但需實測 current 是否回傳】 | O-A0001-001 未列；O-A0003-001（局屬站）可能有【未查證】 | 有 |
| 日夜 `is_day` | 有（0/1）【已查證²】 | 無，需自行用日出日落計算【推估】 | 有 sunrise/sunset |
| 授權 / 標示 | 資料採 **CC BY 4.0**；須在顯示資料處附上連結，官方範例：`<a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>`【已查證¹⁶】。**免費版限非商業**：有廣告或訂閱的網站算商業用途【已查證¹】 | 政府資料開放授權條款第 1 版，免費，須**註明出處**（中央氣象署），不得暗示官方背書【已查證⁴⁵】 | 依方案 |

### 建議：**Open-Meteo**（理由）
1. **不需金鑰**：GitHub Pages 是純前端，任何金鑰都會被看到。CWA 授權碼放進前端等於公開，可能被濫用或停權；除非另設代理後端（違反「無後端」前提）。
2. 一次請求就有 `weather_code`、`is_day`、`cloud_cover`、`visibility`、風、降水，可**直接對應視覺特效**；CWA 測站只有中文文字天氣，缺雲量與日夜旗標。
3. 限制寬鬆：3 地標 × 每 15 分鐘刷新，每位使用者每日不到 300 次。
4. 注意：**不可放廣告或訂閱**，否則屬商業用途需付費方案；頁面要放 Open-Meteo 標示連結。
5. 可選的進階做法：用 CWA 資料作為「台灣在地」補充說明需後端或 GitHub Actions 定時抓取後存成靜態 JSON（金鑰放 Actions Secret），目前不建議 MVP 採用。

### 範例請求 URL（Open-Meteo，**未能實測，見 §0**）

共同參數：
`current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&timezone=Asia%2FTaipei`

- 台北 101：
  `https://api.open-meteo.com/v1/forecast?latitude=25.03360&longitude=121.56470&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&timezone=Asia%2FTaipei`
- 高雄 85 大樓：
  `https://api.open-meteo.com/v1/forecast?latitude=22.61167&longitude=120.30000&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&timezone=Asia%2FTaipei`
- 台中七期（樓群中心，推估）：
  `https://api.open-meteo.com/v1/forecast?latitude=24.16150&longitude=120.63900&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,visibility&timezone=Asia%2FTaipei`
- 也可一次查三地：`latitude=25.03360,22.61167,24.16150&longitude=121.56470,120.30000,120.63900`（逗號分隔多座標，回傳陣列）【未查證，需實測】

### 預期回應格式（依文件欄位整理，**非實際回應，數值為示意**）
```json
{
  "latitude": 25.03, "longitude": 121.56, "timezone": "Asia/Taipei", "utc_offset_seconds": 28800,
  "current_units": { "temperature_2m": "°C", "precipitation": "mm", "cloud_cover": "%",
                     "wind_speed_10m": "km/h", "visibility": "m", "weather_code": "wmo code" },
  "current": { "time": "2026-12-08T14:00", "interval": 900,
               "temperature_2m": 21.4, "relative_humidity_2m": 78, "is_day": 1,
               "precipitation": 0.0, "rain": 0.0, "showers": 0.0, "weather_code": 3,
               "cloud_cover": 96, "wind_speed_10m": 11.2, "wind_direction_10m": 45, "visibility": 24140 }
}
```
前端實作建議：快取 10–15 分鐘（localStorage），失敗時退回「晴/日」預設特效並顯示提示。

---

## 2. 天氣型態分類表（Open-Meteo WMO `weather_code` → 視覺特效）

WMO 代碼定義來源：Open-Meteo 文件²【已查證】。分類與視覺建議為設計建議【推估】。

| 類別 | WMO 代碼 | 天空 / 光線（日） | 天空 / 光線（夜，`is_day=0`） | 粒子 / 霧 / 其他 |
|---|---|---|---|---|
| 晴 | 0, 1 | 漸層藍天 #4A90D9→#BFE3FF；強方向光（太陽）、明顯陰影 | 深藍 #0B1A33→#1E2F55；星星粒子、月光弱方向光；大樓燈光開 | 無粒子；霧極淡 |
| 多雲 | 2 | 藍天 + 數片低多邊形雲（緩慢漂移）；陽光略減 | 夜空 + 少量灰雲遮星 | 雲片數量可用 `cloud_cover` 比例決定 |
| 陰 | 3 | 灰白天空 #9AA5B1；環境光為主、陰影弱 | 暗灰 #1C2229；無星 | 低雲層蓋住塔頂（101 尖塔可部分隱沒） |
| 霧 | 45, 48 | 乳白色 #C9CED3；`scene.fog` 濃度高（FogExp2 ≈ 0.02–0.04，依場景比例調） | 灰黑霧、燈光暈開 | 可依 `visibility`（m）連續調整霧濃度 |
| 小雨 | 51, 53, 55, 56, 57, 61, 80 | 灰天空；中等霧 | 暗灰 | 雨線粒子約 1–2k、落速中；地面淡反光 |
| 大雨 | 63, 65, 66, 67, 81, 82 | 深灰 #5E6670；霧加重 | 極暗 | 雨線粒子 4–6k、斜度依 `wind_speed_10m`/`wind_direction_10m`；地面水花 |
| 雷雨 | 95, 96, 97, 99 | 深灰帶紫 #4A4E5A；大雨粒子 | 近黑 | 大雨 + 隨機閃電（環境光瞬間拉高 100–200ms、可加閃電折線）；96/99 可加冰雹粒子 |
| 雪（罕見） | 71, 73, 75, 77, 85, 86 | 淺灰白 | 灰藍 | 白色慢速飄落粒子、左右擺動；屋頂可加薄白 |

補充規則【推估】：
- 代碼 1（大致晴朗）可在「晴」中加 1–2 朵雲。
- 降雨與代碼不一致時（如 code 3 但 `rain>0`），以 `precipitation` 為準升級到小雨。
- 晝夜：直接用 `is_day`；夜間開啟建築窗燈（emissive）與 101/85 夜間照明色。
- 手機效能：粒子用 `THREE.Points` 或 InstancedMesh，粒子數依 `devicePixelRatio` 與 FPS 動態降級。
- 台灣常見組合：午後雷陣雨（95/80–82）、東北季風下台北陰雨（3/51–61）、冬季中南部偶有霧/霾（45），雪幾乎不會出現。

---

## 3. 地標資料表

### 3.1 台北 101
| 項目 | 數值 | 狀態 / 來源 |
|---|---|---|
| 座標 (WGS84) | 25.03360, 121.56470 | 【已查證⁷，原始 4 位小數，第 5 位補 0】 |
| 總高（建築高度，含尖塔） | 508 m（Wikipedia 作 508.2 m） | 【已查證⁷⁸ CTBUH】 |
| 屋頂高 | 449.2 m | 【已查證⁷】 |
| 最高使用樓層 | 438 m | 【已查證⁷⁸】 |
| 樓層 | 地上 101、地下 5 | 【已查證⁷⁸】 |
| 尖塔長度 | ≈ 59 m（508.2 − 449.2） | 【推估：計算值】 |
| 完工 | 2004 | 【已查證⁸】 |

低多邊形建模要點：
- 主塔為 **8 節、每節 8 層** 的倒梯形（每節向上外擴）【已查證⁷】；節與節之間有明顯分段線。
- 下方為向上收窄的方形塔基（基座，約 1–25 層）【推估/未查證樓層範圍】，基座與主塔交接處每面有 **4 個圓形「古錢幣」飾** 【已查證⁷】；外牆有 **如意** 飾（每個至少 8 m）【已查證⁷】。
- 頂部 91–101 層為較細的塔頂段，上接細長尖塔【推估】。
- 旁有曲面屋頂的購物中心裙樓（101 購物中心）【已查證⁷，尺寸未知】。
- 平面近似正方形，塔基邊長約 50–60 m【推估】；外牆綠色玻璃。
- 建議幾何：基座 = 截頭方錐（下寬上窄）；每節 = 截頭方錐（下窄上寬，約 8 層高 ≈ 33 m）× 8；頂部方柱 + 圓錐尖塔。

### 3.2 高雄 85 大樓（舊名東帝士 85 國際廣場）
| 項目 | 數值 | 狀態 / 來源 |
|---|---|---|
| 座標 | 22.61167, 120.30000 | 【已查證⁹】 |
| 總高（含天線） | 378 m | 【已查證⁹¹⁰ CTBUH】 |
| 建築高度（屋頂） | 347.5 m | 【已查證⁹¹⁰】 |
| 最高使用樓層 / 觀景台 | 341 m | 【已查證⁹¹⁰】 |
| 樓層 | 地上 85、地下 5 | 【已查證⁹¹⁰】 |
| 完工 / 設計 | 1997；李祖原建築師事務所 | 【已查證⁹】 |

低多邊形建模要點：
- 外型取「**高**」字：下方為 **兩支各 39 層的分立塔身（雙腳）**，於上方合併成單一中央塔，中間形成大型挑空開口【已查證⁹】。
- 頂部為金字塔形冠頂（83–85 層），其上天線【已查證⁹】。
- 合併段以上逐級退縮（階梯式）至中央塔【推估】；雙腳間距、各段寬度需看照片估算。
- 建議幾何：兩個長方體腳（高 ≈ 39 層 × 4 m ≈ 155 m）+ 橫向連接體 + 中段較寬塊體 + 階梯退縮的中央塔 + 方錐冠頂 + 細圓柱天線。

### 3.3 台中七期重劃區高樓群（西屯區）
七期範圍：東至文心路、西至環中路/河南路、南至大墩四街、北至台灣大道；高樓主要集中在七期北側【已查證¹¹¹²】。

| 建築 | 中文名 | 高度 | 樓層 | 座標 (WGS84) | 平面/外型（低模用） | 狀態 |
|---|---|---|---|---|---|---|
| Taichung Commercial Bank HQ | 台中商銀新總行（台中之鑽） | 225 m | 38 | 24.16444, 120.63806 | **雙塔**，中間以多個懸浮玻璃盒相連（空中花園、泳池）；水晶般切面 | 高度/座標【已查證¹³】；完工狀態來源矛盾（見 §5） |
| The Landmark | 聯聚中雍大廈 | 192 m（屋頂） | 39 | 24.16411, 120.64397 | 細長矩形、四角弧形切角（梳子意象） | 【已查證¹⁴】 |
| City Center Plaza | 豐邑市政都心廣場 | 161.3 m 建築高（尖頂 176.3 m；另一頁作 168 m） | 38 | 24.15889, 120.64028 | 方形塔樓 + 頂部塔冠【外型推估】 | 座標【已查證¹⁵】；高度來源不一致 |
| Global Strategy Center | 豐邑 A8 市政核心 | 169.5 m | 38 | 24.15917, 120.63944 | 方形/矩形塔【推估】 | 【已查證¹⁶】 |
| National Trade Center | NTC 國家商貿中心 | 165.65 m（尖頂 169.6 m） | 34–35 | 24.16194, 120.63194 | 矩形板樓（Aedas 設計）【外型推估】 | 【已查證¹⁷】 |
| Plato Palace | 聯聚瑞和大廈 | 172.8 m | 43 | 未取得 | 住宅塔【推估】 | 高度【已查證¹²】，位置待查 |
| Taichung Condominium Tower | 富邦新市政 | 165.3 m | 41 | 未取得 | 住宅塔【推估】 | 高度【已查證¹²】，位置待查 |
| Oriental Crown | 富宇東方之冠 | 165.2 m | 36–38 | 未取得 | 住宅塔、頂部冠飾【推估】 | 高度【已查證¹²¹⁸】，位置待查 |

佈局建議【推估】：以 (24.16150, 120.63900) 為原點，換算公尺：Δx ≈ Δlon × 101,600 m、Δz ≈ Δlat × 110,900 m（緯度 24°）。依上表座標：NTC 在西側約 −720 m；台中商銀約 −95 m 偏北 +325 m；豐邑兩棟在原點南側約 −290 m；聯聚中雍在東側約 +500 m。後三棟無座標，可在東西軸間補位。可加台中市政府（七期內）作低矮地景參考。
> ⚠ Wikipedia 座標精度有限，建議在 OpenStreetMap 上逐棟核對後再定稿。

---

## 4. 3D 模型來源

| 來源 | 結果 | 授權 |
|---|---|---|
| Sketchfab | 搜尋未找到可下載、明確 CC 授權的台北 101 / 85 大樓 / 七期大樓模型；只找到台北其他建物（如延平北路街屋，CC BY 4.0，110 萬面，不適用）¹⁹ | — |
| Free3D「taipei 101」 | $25、64,611 面、無貼圖，標示 **Editorial Only**＋Royalty Free（條款未明）²⁰ | 不適合公開網站 |
| CGTrader / TurboSquid / RenderHub | 有多個台北 101 付費模型（含 low poly）²¹ | 付費、商用授權各異，且不適合開源 repo 重新散布 |
| 85 大樓、七期大樓 | 未找到可用的免費模型 | — |

**建議：在程式中以 Three.js 程序化生成低多邊形模型**（BoxGeometry / CylinderGeometry / 自訂截頭錐 + flatShading）。
理由：無授權風險、可放入公開 repo；體積小（數 KB）、手機載入快；可與天氣特效共用材質（濕潤反光、夜間窗燈）。
注意：建築外觀本身在台灣著作權法下可能受建築著作保護，但「以繪畫、攝影、錄影等方式重製公開陳列之建築」屬合理使用範圍（著作權法第 58 條）【未查證，非法律意見】；名稱/商標（如「TAIPEI 101」字樣與標誌）避免在 UI 中當作品牌使用。

---

## 5. 待確認事項

1. **實測 Open-Meteo**（本次被環境擋下）：三個範例 URL 是否回 200、`current.visibility` 是否有值、回應 header 是否含 `Access-Control-Allow-Origin: *`、多座標一次查詢的回應格式。
2. Open-Meteo 在台灣使用的模式（best_match 可能為全球模式；可試 `&models=jma_seamless` 比較）與 `weather_code` 是否偏「陰」或低估午後雷雨。
3. 網站是否會有廣告/贊助/訂閱：若有，Open-Meteo 免費版不適用，需改付費方案。
4. 是否需要「中央氣象署」官方資料品牌感：若要，需 GitHub Actions 定時抓 CWA（金鑰放 Secrets）產生靜態 JSON；另需確認 CWA API 的 CORS 與速率限制。
5. 台北 101 精確座標第 5 位小數、基座樓層範圍、平面尺寸（建議以 OSM 建物輪廓核對）。
6. 85 大樓雙腳間距、合併層位置與各段寬度（照片比例估算）。
7. 台中商銀總部完工狀態（Wikipedia 資訊框與內文矛盾）；City Center Plaza 高度 161.3 / 168 / 176.3 m 取哪個。
8. 七期 Plato Palace、富邦新市政、東方之冠的座標與外型。
9. 歸屬標示的 UI 位置：Open-Meteo 連結需放在顯示天氣資料處附近。

---

## 參考來源
1. Open-Meteo Terms：https://open-meteo.com/en/terms
2. Open-Meteo API Docs（WMO 代碼、current 變數）：https://open-meteo.com/en/docs
3. iThome 鐵人賽（CWA 授權碼取得流程）：https://ithelp.ithome.com.tw/articles/10346749
4. 中央氣象署 政府網站資料開放宣告：https://www.cwa.gov.tw/V8/C/information.html
5. 政府資料開放平臺 – 氣象觀測站全測站逐時氣象資料：https://data.gov.tw/dataset/9176 （Swagger：https://opendata.cwa.gov.tw/dist/opendata-swagger.html）
6. Open-Meteo Licence：https://open-meteo.com/en/licence
7. Wikipedia – Taipei 101：https://en.wikipedia.org/wiki/Taipei_101
8. CTBUH Skyscraper Center – Taipei 101：https://www.skyscrapercenter.com/building/taipei-101/117
9. Wikipedia – 85 Sky Tower：https://en.wikipedia.org/wiki/85_Sky_Tower
10. CTBUH – 85 Sky Tower：https://www.skyscrapercenter.com/building/85-sky-tower/338
11. Wikipedia – Taichung's 7th Redevelopment Zone：https://en.wikipedia.org/wiki/Taichung%27s_7th_Redevelopment_Zone
12. Wikipedia – List of tallest buildings in Taichung：https://en.wikipedia.org/wiki/List_of_tallest_buildings_in_Taichung
13. Wikipedia – Taichung Commercial Bank Headquarters：https://en.wikipedia.org/wiki/Taichung_Commercial_Bank_Headquarters
14. Wikiwand – The Landmark (Taichung)：https://wikiwand.com/en/The_Landmark_(Taichung)
15. Wikipedia – City Center Plaza：https://en.wikipedia.org/wiki/City_Center_Plaza
16. Wikipedia – Global Strategy Center：https://en.wikipedia.org/wiki/Global_Strategy_Center
17. Wikipedia – National Trade Center：https://en.wikipedia.org/wiki/National_Trade_Center
18. Wikipedia – List of tallest buildings in Taiwan：https://en.wikipedia.org/wiki/List_of_tallest_buildings_in_Taiwan
19. Sketchfab 範例（非地標）：https://sketchfab.com/3d-models/27217-23-5f7c32575e684780aecaac60fc632f03
20. Free3D – Taipei 101：https://free3d.com/3d-model/taipei-101-5037.html
21. CGTrader – Low poly Taipei 101：https://www.cgtrader.com/3d-models/exterior/skyscraper/low-poly-taipei-101
