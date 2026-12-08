// 整合：場景、相機、地標、天氣特效、UI
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LANDMARKS } from './landmarks/index.js';
import { WeatherFX } from './effects/weatherFx.js';
import { initUI } from './ui.js';
import { fetchWeather, previewWeather, CATEGORY_INFO } from './weather.js';

const MODEL_HEIGHT = 10;          // 模型縮放後最高點（場景單位）
const REFRESH_MS = 10 * 60 * 1000;

const params = new URLSearchParams(location.search);

// ---------- 渲染器與場景 ----------
const container = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 9;
controls.maxDistance = 50;
controls.maxPolarAngle = Math.PI * 0.49;   // 不鑽到地面以下
controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.autoRotateSpeed = 0.6;
controls.addEventListener('start', () => { controls.autoRotate = false; });

// 樓群比單棟寬，鏡頭要拉遠
const CAMERA_ZOOM = { taichung7: 1.4 };

function frameCamera(id) {
  // 直式手機視角較窄：拉遠一點，並讓模型往下避開上方資訊卡
  const aspect = innerWidth / innerHeight;
  const dist = (aspect < 0.8 ? 30 : 24) * (CAMERA_ZOOM[id] ?? 1);
  const dir = new THREE.Vector3(14, 6, 18).normalize();
  controls.target.set(0, aspect < 0.8 ? 6.5 : 5, 0);
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.update();
}
frameCamera();

const fx = new WeatherFX({ scene, renderer, camera, bounds: { radius: 9, height: 16 } });

// ---------- 地標 ----------
let current = null;     // { meta, group }

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const k of ['map', 'emissiveMap', 'roughnessMap']) if (m[k]) m[k].dispose();
      m.dispose();
    }
  });
}

function loadLandmark(id) {
  const meta = LANDMARKS.find((l) => l.id === id) || LANDMARKS[0];
  if (current) { scene.remove(current.group); disposeGroup(current.group); }
  const group = meta.build(THREE);
  const box = new THREE.Box3().setFromObject(group);
  const s = MODEL_HEIGHT / Math.max(box.max.y, 1);
  group.scale.setScalar(s);
  scene.add(group);
  current = { meta, group };
  frameCamera(meta.id);
  return meta;
}

// ---------- 狀態 ----------
const state = {
  live: null,          // 最近一次即時天氣
  preview: null,       // 預覽類別或 null
  dayMode: null,       // null 自動 / true 日 / false 夜
  requestId: 0,
};

function wetness(cat) {
  return { drizzle: 0.5, rain: 1, storm: 1, snow: 0.3, fog: 0.2 }[cat] ?? 0;
}

function apply() {
  if (!current) return;
  const base = state.preview
    ? previewWeather(state.preview, state.live ? state.live.isDay : true)
    : state.live;
  if (!base) return;
  const isDay = state.dayMode === null ? base.isDay : state.dayMode;
  fx.set({ ...base, isDay });
  current.group.userData.setNight?.(!isDay);
  current.group.userData.setWet?.(wetness(base.category));

  const info = CATEGORY_INFO[base.category];
  ui.showWeather({
    landmarkName: current.meta.name,
    area: current.meta.area,
    category: base.category,
    categoryLabel: info.label,
    emoji: !isDay && base.category === 'clear' ? '🌙' : !isDay && base.category === 'partly' ? '☁️' : info.emoji,
    temperature: state.preview ? null : base.temperature,
    humidity: state.preview ? null : base.humidity,
    windSpeed: state.preview ? null : base.windSpeed,
    windDir: state.preview ? null : base.windDir,
    precipitation: state.preview ? null : base.precipitation,
    isDay,
    time: state.preview ? null : base.time,
    isPreview: !!state.preview,
  });
}

async function selectLandmark(id) {
  const meta = loadLandmark(id);
  ui.setActiveLandmark(meta.id);
  state.live = null;
  const req = ++state.requestId;
  if (state.preview) apply(); else ui.showLoading();
  try {
    const data = await fetchWeather(meta);
    if (req !== state.requestId) return;
    state.live = data;
    apply();
  } catch (err) {
    if (req !== state.requestId) return;
    console.warn('weather fetch failed', err);
    if (state.preview) return;
    // 沒有即時資料時仍顯示場景（預設多雲），卡片顯示錯誤與重試
    fx.set({ ...previewWeather('partly', true), isDay: state.dayMode ?? true });
    current.group.userData.setNight?.(state.dayMode === false);
    ui.showError('暫時連不上天氣服務，請檢查網路後重試。');
  }
}

const ui = initUI({
  landmarks: LANDMARKS,
  onSelectLandmark: (id) => selectLandmark(id),
  onPreviewWeather: (cat) => {
    state.preview = cat;
    if (!cat && !state.live) { selectLandmark(current.meta.id); return; }
    apply();
  },
  onToggleDayNight: (mode) => {
    state.dayMode = mode;
    if (state.live || state.preview) apply();
    else {
      fx.set({ ...previewWeather('partly', true), isDay: mode ?? true });
      current.group.userData.setNight?.(mode === false);
    }
  },
});

// 網址參數：?l=sky85&demo=rain&night=1（方便分享與截圖）
const startId = LANDMARKS.some((l) => l.id === params.get('l')) ? params.get('l') : LANDMARKS[0].id;
if (params.get('demo') && CATEGORY_INFO[params.get('demo')]) state.preview = params.get('demo');
if (params.get('night') === '1') state.dayMode = false;
if (params.get('night') === '0') state.dayMode = true;
selectLandmark(startId);

setInterval(() => { if (current && !document.hidden) selectLandmark(current.meta.id); }, REFRESH_MS);

// ---------- 迴圈與效能降級 ----------
const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0, lowQuality = false;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  controls.update();
  fx.update(dt, t);
  renderer.render(scene, camera);

  // 前 2 秒後量 3 秒平均 FPS，太低就降級一次
  if (!lowQuality && t > 2) {
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc > 3) {
      if (fpsFrames / fpsAcc < 40) {
        lowQuality = true;
        fx.setQuality('low');
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
      }
      fpsAcc = 0; fpsFrames = 0;
      if (!lowQuality) lowQuality = 'checked';
    }
  }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (current) frameCamera(current.meta.id);
});

// PWA：可加到主畫面、離線開啟
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
