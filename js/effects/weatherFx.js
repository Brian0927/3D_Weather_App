// WeatherFX：天空、光源、霧、雲、雨、雪、閃電、星星（介面見 docs/ARCHITECTURE.md）
//
//   const fx = new WeatherFX({ scene, renderer, camera, bounds: { radius: 9, height: 16 } });
//   fx.set({ category, isDay, cloudCover, windSpeed, windDir, visibility, precipitation });
//   fx.update(dt, elapsed);   // 每幀
//   fx.setQuality('high' | 'low');
//   fx.dispose();
//
// 所有數值（顏色、強度、密度）都以指數平滑趨近目標，約 1.5 秒完成過渡。
import * as THREE from 'three';
import { Sky } from './sky.js';
import { CloudLayer } from './clouds.js';
import { Rain, Snow } from './precipitation.js';
import { Lightning } from './lightning.js';

// ---- 各類別外觀（docs/data-research.md §2） ----------------------------------
// sky: [天頂, 地平線]；sun: 主光強度；hemi: 半球光強度；shadow: 陰影濃度 0..1
// fog: FogExp2 基礎濃度；cover: 預設雲量 %；low: 低雲層 0..1；rain/snow: 粒子密度 0..1
const DAY = {
  clear:    { sky: ['#4A90D9', '#BFE3FF'], sun: 3.0, sunColor: '#FFF1DC', hemi: 1.15, hemiSky: '#CFE6FF', hemiGround: '#6B6558', shadow: 1.0,  fog: 0.0035, cover: 8,   low: 0,    cloud: '#FFFFFF', cloudEm: 0.18, rain: 0, snow: 0, glow: 1.0 },
  partly:   { sky: ['#5B9BDB', '#CDE5F6'], sun: 2.5, sunColor: '#FFF1DC', hemi: 1.3,  hemiSky: '#D3E4F5', hemiGround: '#666258', shadow: 0.85, fog: 0.005,  cover: 50,  low: 0,    cloud: '#FFFFFF', cloudEm: 0.2,  rain: 0, snow: 0, glow: 0.7 },
  overcast: { sky: ['#8E99A6', '#B7BFC8'], sun: 0.55, sunColor: '#E8ECF0', hemi: 2.0, hemiSky: '#C9CFD6', hemiGround: '#5E5F60', shadow: 0.25, fog: 0.012,  cover: 100, low: 1,    cloud: '#C4CAD2', cloudEm: 0.3, rain: 0, snow: 0, glow: 0 },
  fog:      { sky: ['#B9BFC5', '#C9CED3'], sun: 0.35, sunColor: '#EEF0F2', hemi: 2.1, hemiSky: '#D6DADE', hemiGround: '#77797B', shadow: 0.12, fog: 0.042,  cover: 70,  low: 0.5,  cloud: '#C9CED3', cloudEm: 0.25, rain: 0, snow: 0, glow: 0 },
  drizzle:  { sky: ['#7A8490', '#A5ADB6'], sun: 0.45, sunColor: '#E3E8EE', hemi: 1.65, hemiSky: '#B5BDC6', hemiGround: '#4F5256', shadow: 0.2, fog: 0.016,  cover: 90,  low: 0.6,  cloud: '#97A0AA', cloudEm: 0.2, rain: 0.3, snow: 0, glow: 0 },
  rain:     { sky: ['#4E5660', '#6E7781'], sun: 0.3,  sunColor: '#D5DCE4', hemi: 1.25, hemiSky: '#8E98A3', hemiGround: '#3C3F44', shadow: 0.1,  fog: 0.024,  cover: 100, low: 0.85, cloud: '#6E7680', cloudEm: 0.12, rain: 1.0, snow: 0, glow: 0 },
  storm:    { sky: ['#34363F', '#4A4E5A'], sun: 0.18, sunColor: '#C9CCE0', hemi: 0.95, hemiSky: '#6E7180', hemiGround: '#2C2D33', shadow: 0.05, fog: 0.028,  cover: 100, low: 1,    cloud: '#4A4D58', cloudEm: 0.07, rain: 1.0, snow: 0, glow: 0, lightning: 1 },
  snow:     { sky: ['#AAB3BE', '#DDE2E7'], sun: 0.7,  sunColor: '#F0F4F8', hemi: 1.9, hemiSky: '#E2E8EE', hemiGround: '#8A8E93', shadow: 0.3,  fog: 0.018,  cover: 90,  low: 0.5,  cloud: '#D0D5DB', cloudEm: 0.15, rain: 0, snow: 1.0, glow: 0 },
};
// 夜間：覆寫顏色與強度（其他沿用白天）
const NIGHT = {
  clear:    { sky: ['#0B1A33', '#1E2F55'], sun: 0.55, sunColor: '#9DB4E0', hemi: 0.45, hemiSky: '#3A4C78', hemiGround: '#14161C', shadow: 0.7, cloud: '#4A5570', cloudEm: 0.3, stars: 1 },
  partly:   { sky: ['#0E1C33', '#25334F'], sun: 0.4,  sunColor: '#9DB4E0', hemi: 0.45, hemiSky: '#3A4A6C', hemiGround: '#14161C', shadow: 0.55, cloud: '#4A5570', cloudEm: 0.3, stars: 0.65 },
  overcast: { sky: ['#15191F', '#1F252D'], sun: 0.12, sunColor: '#8A97AD', hemi: 0.5,  hemiSky: '#38404C', hemiGround: '#121316', shadow: 0.15, cloud: '#3A414B', cloudEm: 0.3 },
  fog:      { sky: ['#20252A', '#2E343A'], sun: 0.1,  sunColor: '#8A97AD', hemi: 0.55, hemiSky: '#454C55', hemiGround: '#17181A', shadow: 0.1, cloud: '#3A4048', cloudEm: 0.3 },
  drizzle:  { sky: ['#12161B', '#1F252C'], sun: 0.1,  sunColor: '#8A97AD', hemi: 0.45, hemiSky: '#36404B', hemiGround: '#111215', shadow: 0.1, cloud: '#323942', cloudEm: 0.3 },
  rain:     { sky: ['#0B0E12', '#171B21'], sun: 0.08, sunColor: '#8A97AD', hemi: 0.38, hemiSky: '#2D3540', hemiGround: '#0D0E10', shadow: 0.05, cloud: '#2A3038', cloudEm: 0.28 },
  storm:    { sky: ['#06070A', '#111319'], sun: 0.05, sunColor: '#8A97AD', hemi: 0.32, hemiSky: '#272A36', hemiGround: '#0B0B0E', shadow: 0.05, cloud: '#262833', cloudEm: 0.25 },
  snow:     { sky: ['#1A2332', '#38445A'], sun: 0.25, sunColor: '#A9BCDD', hemi: 0.6,  hemiSky: '#4C5A73', hemiGround: '#1E2229', shadow: 0.25, cloud: '#505B70', cloudEm: 0.3 },
};

const SUN_DIR = new THREE.Vector3(-0.62, 0.72, 0.32).normalize();   // 日光從西南側上方（陰影落在畫面右後方）
const MOON_LIGHT_DIR = new THREE.Vector3(-0.35, 0.8, 0.45).normalize();
const TAU = 0.45; // 平滑時間常數（秒）→ 約 1.4 秒到 95%

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'sunColor', 'hemiSky', 'hemiGround', 'cloud', 'cloudEmissive', 'rainColor'];
const NUM_KEYS = ['sun', 'hemi', 'shadow', 'fog', 'cloudCount', 'lowCount', 'rain', 'splash', 'snow', 'stars', 'moon', 'glow',
  'lightning', 'rainSpeed', 'rainLength', 'rainOpacity', 'windX', 'windZ', 'cloudSpeed', 'night'];

export class WeatherFX {
  constructor({ scene, renderer, camera, bounds = { radius: 9, height: 16 } }) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.bounds = { radius: bounds.radius ?? 9, height: bounds.height ?? 16 };
    this.quality = 'high';
    this._initialized = false;

    const R = this.bounds.radius, H = this.bounds.height;
    this.root = new THREE.Group();
    this.root.name = 'WeatherFX';
    scene.add(this.root);

    // 陰影設定（PCF + radius = 柔和陰影；r187 已移除 PCFSoftShadowMap）
    if (renderer) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
    }

    // ---- 天空 ----
    this.sky = new Sky({ starCount: 3000 });
    this.root.add(this.sky.group);

    // ---- 光源 ----
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.root.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    const ext = Math.hypot(R, H * 0.4) + 1.5;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
    sc.near = 1; sc.far = 80;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.target.position.set(0, H * 0.25, 0);
    this.root.add(this.sun, this.sun.target);
    this._sunDir = new THREE.Vector3().copy(SUN_DIR);

    // ---- 霧 ----
    this.fog = new THREE.FogExp2(0xbfe3ff, 0.004);
    this._prevFog = scene.fog;
    this._prevBackground = scene.background;
    scene.fog = this.fog;
    scene.background = new THREE.Color(0xbfe3ff);

    // ---- 雲 ----
    this.clouds = new CloudLayer({
      count: 14, radius: R, yRange: [11.8, 14.6], spread: R * 0.8,
      size: [1.0, 1.7], flatten: 0.62, puffs: [4, 6], castShadow: true, opacity: 0.96,
    });
    this.lowClouds = new CloudLayer({
      count: 12, radius: R, yRange: [8.6, 10.6], spread: R * 0.72,
      size: [1.1, 1.8], flatten: 0.45, puffs: [4, 6], castShadow: false, opacity: 0.82,
    });
    this.root.add(this.clouds.mesh, this.lowClouds.mesh);

    // ---- 降水 ----
    this.rain = new Rain({ maxDrops: 5000, maxSplashes: 360, radius: R - 0.3, height: H });
    this.snow = new Snow({ maxFlakes: 3000, radius: R - 0.3, height: H });
    this.root.add(this.rain.mesh, this.rain.splashes, this.snow.points);

    // ---- 閃電 ----
    this.lightning = new Lightning({ radius: R, height: H });
    this.root.add(this.lightning.mesh);

    // ---- 狀態 ----
    this.cur = this._makeState();
    this.tgt = this._makeState();
    this._windUnit = new THREE.Vector3(1, 0, 0);
    this._tmpColor = new THREE.Color();
    this._flashCol = new THREE.Color(0xdfe6ff);

    this.set({ category: 'clear', isDay: true });
    this._initialized = false;   // 第一次由外部呼叫 set() 時直接套用，不從預設晴天淡入
    this.setQuality('high');
    this._apply(0);
  }

  _makeState() {
    const s = {};
    for (const k of COLOR_KEYS) s[k] = new THREE.Color();
    for (const k of NUM_KEYS) s[k] = 0;
    return s;
  }

  /** 設定天氣；所有視覺參數約 1.5 秒平滑過渡（第一次呼叫直接套用） */
  set({ category = 'clear', isDay = true, cloudCover, windSpeed = 8, windDir = 225, visibility, precipitation = 0 } = {}) {
    const cat = DAY[category] ? category : 'overcast';
    const day = isDay !== false;
    const p = { ...DAY[cat], ...(day ? {} : NIGHT[cat]) };
    const t = this.tgt;

    t.skyTop.set(p.sky[0]);
    t.skyHorizon.set(p.sky[1]);
    t.sunColor.set(p.sunColor);
    t.hemiSky.set(p.hemiSky);
    t.hemiGround.set(p.hemiGround);
    t.cloud.set(p.cloud);
    t.cloudEmissive.set(p.cloud).multiplyScalar(p.cloudEm ?? 0.1);
    t.sun = p.sun;
    t.hemi = p.hemi;
    t.shadow = p.shadow;
    t.glow = day ? p.glow : 0;
    t.stars = day ? 0 : (p.stars ?? 0);
    t.moon = day ? 0 : (cat === 'clear' ? 1 : cat === 'partly' ? 0.8 : cat === 'snow' ? 0.0 : 0);
    t.night = day ? 0 : 1;

    // 雲量 → 雲朵數
    const cover = THREE.MathUtils.clamp(Number.isFinite(cloudCover) ? cloudCover : p.cover, 0, 100);
    let n = (cover / 100) * this.clouds.count;
    if (cat === 'clear') n = Math.min(n, 2);
    if (cat === 'partly') n = THREE.MathUtils.clamp(n, 4, 9);
    if (['overcast', 'drizzle', 'rain', 'storm', 'snow'].includes(cat)) n = Math.max(n, this.clouds.count * 0.85);
    if (cat === 'fog') n = Math.min(n, 6);
    t.cloudCount = n;
    t.lowCount = p.low * this.lowClouds.count;
    // 夜間星星被雲遮：雲量越多越少
    t.stars *= THREE.MathUtils.clamp(1.15 - cover / 100, 0, 1);

    // 霧：依類別基礎濃度，再以能見度修正
    let fog = p.fog;
    const vis = Number.isFinite(visibility) ? visibility : null;
    if (cat === 'fog') {
      fog = vis == null ? p.fog : THREE.MathUtils.clamp(0.055 - (vis / 1000) * 0.022, 0.03, 0.058);
    } else if (vis != null && vis < 10000) {
      fog = Math.max(fog, 0.032 * (1 - vis / 10000));
    }
    t.fog = fog;

    // 降水
    const precip = Math.max(0, precipitation || 0);
    let rain = p.rain;
    if (cat === 'drizzle') rain = THREE.MathUtils.clamp(0.26 + precip * 0.04, 0.26, 0.4);
    if (cat === 'rain') rain = THREE.MathUtils.clamp(0.8 + precip / 25, 0.8, 1);
    t.rain = rain;
    t.splash = cat === 'drizzle' ? 0.4 : rain > 0 ? 1 : 0;
    t.snow = p.snow;
    t.rainSpeed = cat === 'drizzle' ? 15 : 24;
    t.rainLength = cat === 'drizzle' ? 0.38 : 0.7;
    t.rainOpacity = day ? (cat === 'drizzle' ? 0.42 : 0.5) : (cat === 'drizzle' ? 0.3 : 0.36);
    t.rainColor.set(day ? '#D4DCE4' : '#8D9AAA');
    t.lightning = p.lightning ?? 0;

    // 風：氣象慣例 windDir = 風的來向（0 = 北風）；場景 +Z = 南、+X = 東
    const ws = Math.max(0, windSpeed || 0);
    const rad = THREE.MathUtils.degToRad(windDir || 0);
    const toX = -Math.sin(rad), toZ = Math.cos(rad);
    const wv = Math.min(ws * 0.16, 9);       // 雨的水平速度（單位/秒）
    t.windX = toX * wv;
    t.windZ = toZ * wv;
    t.cloudSpeed = 0.15 + Math.min(ws, 60) * 0.018;

    this.category = cat;
    this.isDay = day;

    if (!this._initialized) {
      this._initialized = true;
      this._snap();
    }
  }

  _snap() {
    for (const k of COLOR_KEYS) this.cur[k].copy(this.tgt[k]);
    for (const k of NUM_KEYS) this.cur[k] = this.tgt[k];
    this.clouds.target = this.cur.cloudCount;
    this.lowClouds.target = this.cur.lowCount;
    for (const c of this.clouds.clouds) c.presence = THREE.MathUtils.clamp(this.cur.cloudCount - this.clouds.clouds.indexOf(c), 0, 1);
    for (const c of this.lowClouds.clouds) c.presence = THREE.MathUtils.clamp(this.cur.lowCount - this.lowClouds.clouds.indexOf(c), 0, 1);
  }

  setQuality(q) {
    this.quality = q === 'low' ? 'low' : 'high';
    const high = this.quality === 'high';
    this.rain.setQuality(high);
    this.snow.setQuality(high);
    this.sky.setStarCount(high ? 3000 : 1500);
    const size = high ? 1024 : 512;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    }
    this.sun.shadow.radius = high ? 3 : 2;
  }

  /** 測試／展示用：立即打一道雷 */
  strike() {
    this.lightning.strike(this.camera);
  }

  update(dt, elapsed) {
    const rawDt = Math.max(dt || 0, 0);
    dt = Math.min(rawDt, 0.1);       // 模擬步長上限（切回分頁時避免跳動）
    this._apply(Math.min(rawDt, 1)); // 過渡以實際時間計算
    const pr = this.renderer ? this.renderer.getPixelRatio() : 1;
    const c = this.cur;

    // 風向單位向量給雲用
    const wl = Math.hypot(c.windX, c.windZ);
    if (wl > 1e-3) this._windUnit.set(c.windX / wl, 0, c.windZ / wl);
    this.clouds.target = c.cloudCount;
    this.lowClouds.target = c.lowCount;
    this.clouds.update(dt, this._windUnit, c.cloudSpeed);
    this.lowClouds.update(dt, this._windUnit, c.cloudSpeed * 0.7);

    this.lightning.enabled = c.lightning;
    this.lightning.update(dt, this.camera);
    const flash = this.lightning.flash * Math.min(1, c.lightning * 1.5);

    // 閃電加亮：半球光、天空、霧色
    this.hemi.intensity = c.hemi + flash * (c.night ? 1.3 : 1.8);
    this.sky.uniforms.uFlash.value = flash * (c.night ? 0.38 : 0.35);
    if (flash > 0) {
      this.hemi.color.copy(c.hemiSky).lerp(this._flashCol, Math.min(1, flash));
      this.fog.color.copy(c.skyHorizon).lerp(this._flashCol, flash * 0.35);
    }

    this.rain.uniforms.uTime.value = elapsed;
    this.rain.update(elapsed);
    this.rain.uniforms.uColor.value.copy(c.rainColor).lerp(this._flashCol, flash * 0.6);
    this.snow.update(elapsed, pr);
    this.sky.update(this.camera, elapsed, pr);
  }

  // 平滑趨近並套用到場景物件
  _apply(dt) {
    const k = dt > 0 ? 1 - Math.exp(-dt / TAU) : 0;
    const c = this.cur, t = this.tgt;
    if (k > 0) {
      for (const key of COLOR_KEYS) c[key].lerp(t[key], k);
      for (const key of NUM_KEYS) c[key] += (t[key] - c[key]) * k;
    }

    // 天空
    const su = this.sky.uniforms;
    su.uTop.value.copy(c.skyTop);
    su.uHorizon.value.copy(c.skyHorizon);
    su.uBottom.value.copy(c.skyHorizon).multiplyScalar(0.82);
    su.uSunDir.value.copy(SUN_DIR);
    su.uSunGlow.value = c.glow;
    this.sky.starUniforms.uOpacity.value = c.stars;
    this.sky.moonUniforms.uOpacity.value = c.moon;
    if (this.scene.background && this.scene.background.isColor) this.scene.background.copy(c.skyHorizon);

    // 霧
    this.fog.color.copy(c.skyHorizon);
    this.fog.density = c.fog;

    // 光
    this._sunDir.copy(SUN_DIR).lerp(MOON_LIGHT_DIR, c.night).normalize();
    this.sun.position.copy(this.sun.target.position).addScaledVector(this._sunDir, 30);
    this.sun.color.copy(c.sunColor);
    this.sun.intensity = c.sun;
    this.sun.shadow.intensity = THREE.MathUtils.clamp(c.shadow, 0, 1);
    this.sun.castShadow = c.shadow > 0.03 && c.sun > 0.04;
    this.hemi.color.copy(c.hemiSky);
    this.hemi.groundColor.copy(c.hemiGround);
    this.hemi.intensity = c.hemi;

    // 雲材質
    this.clouds.material.color.copy(c.cloud);
    this.clouds.material.emissive.copy(c.cloudEmissive);
    this.lowClouds.material.color.copy(c.cloud);
    this.lowClouds.material.emissive.copy(c.cloudEmissive);

    // 雨
    const ru = this.rain.uniforms;
    ru.uDensity.value = c.rain;
    ru.uSpeed.value = c.rainSpeed;
    ru.uLength.value = c.rainLength;
    ru.uOpacity.value = c.rainOpacity;
    ru.uWind.value.set(c.windX, c.windZ);
    const sp = this.rain.splashUniforms;
    sp.uDensity.value = c.splash * Math.min(1, c.rain * 2.5);
    sp.uOpacity.value = 0.25 + (1 - c.night) * 0.3;
    sp.uColor.value.copy(c.rainColor);

    // 雪
    const nu = this.snow.uniforms;
    nu.uDensity.value = c.snow;
    nu.uWind.value.set(c.windX * 0.12, c.windZ * 0.12);
    nu.uColor.value.setRGB(1, 1, 1).lerp(this._tmpColor.set('#B9C6DA'), c.night);
  }

  dispose() {
    this.scene.remove(this.root);
    if (this.scene.fog === this.fog) this.scene.fog = this._prevFog ?? null;
    this.scene.background = this._prevBackground ?? null;
    this.sky.dispose();
    this.clouds.dispose();
    this.lowClouds.dispose();
    this.rain.dispose();
    this.snow.dispose();
    this.lightning.dispose();
    if (this.sun.shadow.map) this.sun.shadow.map.dispose();
    this.sun.dispose?.();
    this.hemi.dispose?.();
  }
}
