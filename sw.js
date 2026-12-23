// 離線快取：程式與模型都在本地，天氣 API 一律走網路
const VERSION = 'v2';
const ASSETS = ["./", "./css/style.css", "./index.html", "./js/effects/clouds.js", "./js/effects/lightning.js", "./js/effects/precipitation.js", "./js/effects/sky.js", "./js/effects/weatherFx.js", "./js/landmarks/index.js", "./js/landmarks/sky85.js", "./js/landmarks/taichung7.js", "./js/landmarks/taipei101.js", "./js/main.js", "./js/ui.js", "./js/weather.js", "./japan.html", "./css/trip.css", "./js/trip/cities.js", "./js/trip/dates.js", "./js/trip/globe.js", "./js/trip/main.js", "./js/trip/miniWeather.js", "./js/trip/outfit.js", "./js/trip/terrain.js", "./js/trip/tripWeather.js", "./data/geo/meta.json", "./data/geo/shapes.json", "./data/geo/wide.bin", "./data/geo/near.bin", "./vendor/three/addons/controls/OrbitControls.js", "./vendor/three/three.core.js", "./vendor/three/three.module.js",  "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;          // Open-Meteo 等外部請求不攔
  // 網路優先（拿到新版就更新快取），離線才用快取
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request)));
});
