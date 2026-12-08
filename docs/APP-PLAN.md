# App 化方案比較（2026-12）

**結論：分兩步走。** 先用現有網頁做 PWA（已完成，可「加到主畫面」並離線開啟），驗證使用者反應；要上架 App Store／Google Play 時，用 **Capacitor 8** 把同一份網頁包成原生 app，程式幾乎不用改。

## 方案比較

| 方案 | 要改多少程式 | 上架商店 | 3D 效能 | 學習成本 | 適合時機 |
|---|---|---|---|---|---|
| **PWA**（已做） | 0 | 不行（使用者從瀏覽器加到主畫面） | 同瀏覽器 | 無 | 現在：免費、立即可用 |
| **Capacitor 8** | 很少：加設定檔、icon、啟動畫面 | iOS + Android 都可 | 同 WebView（與 Safari/Chrome 接近） | 低：需 Xcode（Mac）與 Android Studio | 下一步：正式上架 |
| React Native + expo-gl / react-three-fiber | 中：UI 全部重寫成 React Native | 可 | 接近原生 | 中高 | 需要大量原生功能時 |
| Unity | 全部重寫（C#） | 可 | 最好，且可做 AR | 高 | 未來想做 AR 或複雜互動時 |

## 已查證

- Capacitor 8 是目前主版本，8.5 於 2026-07-31 發布：[Ionic blog](https://ionic.io/blog/capacitor-8-5-released)、[Support Policy](https://capacitorjs.com/docs/v8/main/reference/support-policy)。
- iOS 16.4 起，加到主畫面的網頁 app 支援 Web Push：[WebKit blog](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)。Safari 仍不支援自動跳出安裝提示（`beforeinstallprompt`），要教使用者「分享 → 加入主畫面」：[Apple 論壇](https://developer.apple.com/forums/thread/807603)。

## 待查證／待決定

- 上架費用：Apple Developer Program 一般為每年 USD 99、Google Play 一次性 USD 25，**請以官方頁面為準**（[Apple 會員說明](https://developer.apple.com/programs/whats-included/)）。
- iOS 打包需要 Mac + Xcode。若沒有 Mac，可考慮雲端建置服務（費用另計）。
- 若 app 有廣告或收費，Open-Meteo 免費版不適用（限非商業），要改付費方案或換資料來源。

## Capacitor 包裝步驟（預估半天）

1. `npm init -y && npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android`
2. `npx cap init 天際天氣 tw.example.skyweather --web-dir .`（正式時把網頁檔移到 `www/`）
3. `npx cap add ios && npx cap add android`，`npx cap open ios` 用 Xcode 跑模擬器。
4. 加 app icon、啟動畫面，在實機測 FPS 與電量。
