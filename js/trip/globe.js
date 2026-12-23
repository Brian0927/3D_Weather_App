// 3D 地球：鏡頭、手勢、城市標記。不處理天氣資料，只負責畫出外面給的狀態。
import * as THREE from 'three';
import { R, buildEarth, toVec } from './terrain.js';
import { MiniWeather, ICON_Y } from './miniWeather.js';

const FOV = 38;
const TAN = Math.tan((FOV / 2) * Math.PI / 180);
const RAD = 180 / Math.PI;
const ALT_MIN = 0.16, ALT_MAX = 30;
const LABEL_ALT = 1.6;             // 比這個高就收起各城市標籤，改顯示一個總標籤
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 靠近地面時鏡頭往南傾斜，才看得出山的高低
const tiltAt = (alt) => 0.75 * (1 - smooth(0.7, 6, alt));

export async function createGlobe({ container, labels, cities, onSelect }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.autoClear = false;
  container.appendChild(renderer.domElement);
  const el = renderer.domElement;

  const scene = new THREE.Scene();
  const overlay = new THREE.Scene();        // 城市標記另外畫一層，才不會被山擋住
  overlay.add(new THREE.HemisphereLight('#ffffff', '#8fa3c0', 1.6));
  const sun = new THREE.DirectionalLight('#fff4dd', 2);
  toVec(110, 60, 30, sun.position);
  overlay.add(sun);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 80);

  const earth = await buildEarth(renderer.capabilities.getMaxAnisotropy());
  scene.add(earth.group);

  const marks = cities.map((city) => {
    const base = toVec(city.lon, city.lat, earth.radiusAt(city.lon, city.lat));
    const normal = base.clone().normalize();
    const wx = new MiniWeather();
    wx.group.position.copy(base);
    wx.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    overlay.add(wx.group);
    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'pin';
    label.dataset.side = city.side;
    label.tabIndex = -1;           // 鍵盤與報讀使用側欄的城市清單
    const name = document.createElement('span'); name.className = 'pin-name'; name.textContent = city.name;
    const temp = document.createElement('span'); temp.className = 'pin-temp';
    label.append(name, temp);
    label.addEventListener('click', () => onSelect(city.id));
    labels.appendChild(label);
    return { city, base, normal, wx, label, temp };
  });
  const cluster = document.createElement('button');
  cluster.type = 'button'; cluster.className = 'pin pin-cluster'; cluster.dataset.side = 'right';
  cluster.textContent = `日本行 ${cities.length} 個地點`;
  cluster.addEventListener('click', () => overview());
  labels.appendChild(cluster);

  // ---------- 鏡頭狀態 ----------
  const box = cities.reduce((b, c) => ({
    w: Math.min(b.w, c.lon), e: Math.max(b.e, c.lon), s: Math.min(b.s, c.lat), n: Math.max(b.n, c.lat),
  }), { w: 180, e: -180, s: 90, n: -90 });
  const center = { lon: (box.w + box.e) / 2, lat: (box.s + box.n) / 2 };
  const clusterPos = toVec(center.lon, center.lat);

  const view = { lon: 121, lat: 24, alt: 27 };   // 開場在台灣上空
  let insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let width = 1, height = 1, flight = null, dirty = true, home = true, selected = null;

  const unitPerPx = (alt = view.alt) => 2 * alt * TAN / height;

  function overviewAlt() {
    const freeW = Math.max(140, width - insets.left - insets.right - 210);     // 兩側留給標籤
    const freeH = Math.max(120, height - insets.top - insets.bottom - (width < 700 ? 80 : 150));
    const kmW = (box.e - box.w) * Math.cos(center.lat / RAD) / RAD * R;
    const kmH = (box.n - box.s) / RAD * R;
    return Math.min(1.4, Math.max(kmW / freeW, kmH / freeH) * height / (2 * TAN));
  }
  const homeView = () => ({ lon: center.lon, lat: center.lat, alt: overviewAlt() });

  function flyTo(to, ms = 1100) {
    if (reduced.matches || !ms) { Object.assign(view, to); flight = null; dirty = true; return; }
    flight = { from: { ...view }, to, ms, t: 0 };
  }
  function overview(ms) { home = true; flyTo(homeView(), ms); }

  // ---------- 手勢 ----------
  const pointers = new Map();
  let pinch = 0;
  const stopFlight = () => { flight = null; home = false; };
  const zoomBy = (f) => { stopFlight(); view.alt = Math.min(ALT_MAX, Math.max(ALT_MIN, view.alt * f)); dirty = true; };
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) pinch = spread();
  });
  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    stopFlight();
    const deg = unitPerPx() / R * RAD / pointers.size;
    view.lat = Math.min(80, Math.max(-80, view.lat + dy * deg / Math.cos(tiltAt(view.alt))));
    view.lon -= dx * deg / Math.cos(view.lat / RAD);
    if (pointers.size === 2) { const s = spread(); if (pinch && s) zoomBy(pinch / s); pinch = s; }
    dirty = true;
  });
  const release = (e) => { pointers.delete(e.pointerId); pinch = 0; };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('wheel', (e) => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * (e.deltaMode ? 0.04 : 0.0014))); }, { passive: false });

  // ---------- 每幀 ----------
  const target = new THREE.Vector3(), up = new THREE.Vector3(), north = new THREE.Vector3(), v = new THREE.Vector3();
  function placeCamera() {
    const lon = view.lon / RAD, lat = view.lat / RAD, tilt = tiltAt(view.alt);
    toVec(view.lon, view.lat, R, target);
    up.copy(target).normalize();
    north.set(-Math.sin(lat) * Math.sin(lon), Math.cos(lat), -Math.sin(lat) * Math.cos(lon));
    camera.position.copy(target).addScaledVector(up, view.alt * Math.cos(tilt)).addScaledVector(north, -view.alt * Math.sin(tilt));
    camera.up.copy(north);
    camera.near = Math.max(0.01, view.alt * 0.1);
    camera.far = view.alt + R * 3;
    camera.lookAt(target);
    camera.setViewOffset(width, height, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, width, height);
    camera.updateMatrixWorld();
  }

  function placeLabel(node, pos, show) {
    v.copy(pos).project(camera);
    const x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height;
    const on = show && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
    node.hidden = !on;
    if (on) node.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  }

  function draw(t) {
    placeCamera();
    const near = view.alt < LABEL_ALT;
    const scale = unitPerPx();
    for (const m of marks) {
      const active = m.city.id === selected;
      m.wx.group.scale.setScalar(scale * (near ? (active ? 1.25 : 1) : 0.6));
      m.wx.icon.visible = m.wx.pin.visible = near && !!m.wx.category;
      m.wx.ring.visible = near && active;
      if (near && !reduced.matches) m.wx.update(t);
      v.copy(m.base).addScaledVector(m.normal, near && m.wx.category ? ICON_Y * scale * (active ? 1.25 : 1) : 0);
      placeLabel(m.label, v.clone(), near);
    }
    const facing = v.copy(camera.position).sub(clusterPos).dot(clusterPos) > 0;
    placeLabel(cluster, clusterPos, !near && facing);
    overlay.visible = facing;
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(overlay, camera);
  }

  function resize() {
    width = container.clientWidth; height = container.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (home && !flight) Object.assign(view, homeView());
    else if (home && flight) flight.to = homeView();
    dirty = true;
  }

  let last = 0;
  renderer.setAnimationLoop((ms) => {
    const dt = Math.min(ms - last, 60); last = ms;
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.ms);
      const k = smooth(0, 1, flight.t), { from, to } = flight;
      view.lon = from.lon + (to.lon - from.lon) * k;
      view.lat = from.lat + (to.lat - from.lat) * k;
      view.alt = Math.exp(Math.log(from.alt) + (Math.log(to.alt) - Math.log(from.alt)) * k);
      if (flight.t === 1) flight = null;
      dirty = true;
    }
    // 沒有動畫在跑時不重畫，省電
    const falling = view.alt < LABEL_ALT && !reduced.matches && marks.some((m) => m.wx.drops);
    if (!dirty && !falling) return;
    dirty = false;
    draw(ms / 1000);
  });

  return {
    start() { resize(); addEventListener('resize', resize); overview(2600); },
    setInsets(i) {
      if (['top', 'right', 'bottom', 'left'].every((k) => i[k] === insets[k])) return;
      insets = i; resize();
    },
    /** { [cityId]: { category, text, ghost } | null } */
    setWeather(map) {
      for (const m of marks) {
        const w = map[m.city.id];
        m.wx.set(w?.category ?? null, w?.ghost);
        m.temp.textContent = w?.text ?? '';
        m.label.classList.toggle('is-ghost', !!w?.ghost);
      }
      dirty = true;
    },
    select(id) {
      selected = id;
      for (const m of marks) m.label.setAttribute('aria-pressed', String(m.city.id === id));
      const c = cities.find((x) => x.id === id);
      if (c) { home = false; flyTo({ lon: c.lon, lat: c.lat, alt: Math.min(0.5, overviewAlt() * 0.75) }); } else overview();
      dirty = true;
    },
    showEarth() { home = false; flyTo({ lon: 132, lat: 28, alt: Math.max(24, 15 * Math.max(1, height / Math.max(1, width - insets.left)) * 1.6) }, 1600); },
    showJapan() { overview(1600); },
    isFar: () => (flight ? flight.to.alt : view.alt) > 6,
  };
}
