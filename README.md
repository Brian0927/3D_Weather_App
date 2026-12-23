# 天際天氣｜3D 地標即時天氣

手機網頁：用可旋轉、縮放的 3D 低多邊形地標，呈現該地點的即時天氣（晴、多雲、陰、霧、小雨、大雨、雷雨、雪，含日夜）。

地標：台北 101、高雄 85 大樓、台中七期高樓群。

## 試用

- 線上版（GitHub Pages）：https://brian0927.github.io/3D_Weather_App/
- 網址參數：`?l=taipei101|sky85|taichung7`、`&demo=rain`（預覽特效）、`&night=1|0`

- 日本行天氣地球：https://brian0927.github.io/3D_Weather_App/japan.html ，說明見 `docs/JAPAN-GLOBE.md`

本機：在 repo 根目錄執行 `python3 -m http.server 8000`，開 http://localhost:8000 。

## 技術

- 純靜態網站，無建置步驟。Three.js r187 放在 `vendor/three/`（MIT）。
- 天氣資料：[Open-Meteo](https://open-meteo.com/)（免金鑰，CC BY 4.0，限非商業使用）。
- 模型全部程式生成，無外部模型檔，無授權疑慮。

## 文件

- `docs/ARCHITECTURE.md`：模組分工與介面
- `docs/APP-PLAN.md`：PWA 與 Capacitor 上架方案比較
- `docs/JAPAN-GLOBE.md`：日本行天氣地球的資料來源、判斷規則與維護方式
- `docs/data-research.md`：天氣 API 比較、天氣代碼分類、地標資料與來源
