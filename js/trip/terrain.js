// 地球表面：全球底圖（向量）＋日本與中部地區兩層高程網格。
// 貼圖在瀏覽器裡用 canvas 畫出來，資料由 tools/build-geo.py 產生。
import * as THREE from 'three';

export const R = 10;                 // 地球半徑（場景單位）
const EARTH_M = 6371000;
const EXAGGERATION = 5;              // 高度誇張倍率：照實際比例會看不出山
const DEG = Math.PI / 180;

const SEA = '#17375e';
const SHALLOW = '#2c5f8a';
const FOREIGN = '#4a6382';
const COAST = 'rgba(232, 242, 250, 0.75)';
// 高度分層設色（公尺 → 顏色）。只代表海拔，不代表實際積雪。
const TINTS = [
  [0, [110, 143, 128]], [150, [134, 160, 140]], [500, [168, 183, 166]],
  [1100, [205, 212, 206]], [1900, [240, 243, 245]], [3800, [255, 255, 255]],
];

export function toVec(lon, lat, r = R, out = new THREE.Vector3()) {
  const c = Math.cos(lat * DEG);
  return out.set(c * Math.sin(lon * DEG), Math.sin(lat * DEG), c * Math.cos(lon * DEG)).multiplyScalar(r);
}

const lift = (m) => (m / EARTH_M) * R * EXAGGERATION;

async function load(path, type) {
  const res = await fetch(new URL(`../../data/geo/${path}`, import.meta.url));
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res[type]();
}

function makeGrid({ bbox, w, h }, buffer, hMax) {
  const raw = new Uint8Array(buffer);
  const m = Float32Array.from(raw, (v) => (v / 255) ** 2 * hMax);
  const at = (i, j) => m[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))];
  const sample = (lon, lat) => {
    const x = (lon - bbox[0]) / (bbox[2] - bbox[0]) * (w - 1);
    const y = (bbox[3] - lat) / (bbox[3] - bbox[1]) * (h - 1);
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
  };
  return { bbox, w, h, at, sample };
}

function tint(m) {
  let k = 1;
  while (k < TINTS.length - 1 && m > TINTS[k][0]) k++;
  const [a, ca] = TINTS[k - 1], [b, cb] = TINTS[k];
  const t = Math.min(1, Math.max(0, (m - a) / (b - a)));
  return ca.map((v, i) => v + (cb[i] - v) * t);
}

/** 高程網格 → 分層設色加山體陰影（光從西北來） */
function reliefCanvas(g) {
  const c = document.createElement('canvas');
  c.width = g.w; c.height = g.h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(g.w, g.h);
  const cell = (g.bbox[3] - g.bbox[1]) / (g.h - 1) * 111320;   // 每格公尺數
  const k = 5 / (2 * cell);
  for (let j = 0; j < g.h; j++) {
    for (let i = 0; i < g.w; i++) {
      const dx = (g.at(i + 1, j) - g.at(i - 1, j)) * k;
      const dy = (g.at(i, j + 1) - g.at(i, j - 1)) * k;
      const shade = (dx * 0.5 + dy * 0.5 + 0.75) / Math.sqrt(dx * dx + dy * dy + 1) / 0.75;
      const f = 0.42 + 0.58 * Math.min(1.25, Math.max(0, shade));
      const rgb = tint(g.at(i, j));
      const o = (j * g.w + i) * 4;
      // 陰影偏藍，保留冬天的冷色
      img.data[o] = rgb[0] * f; img.data[o + 1] = rgb[1] * (f * 0.94 + 0.06); img.data[o + 2] = rgb[2] * (f * 0.82 + 0.18);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** 一張經緯度投影的畫布；px 為每度像素數 */
function mapCanvas(bbox, px) {
  const c = document.createElement('canvas');
  c.width = Math.round((bbox[2] - bbox[0]) * px);
  c.height = Math.round((bbox[3] - bbox[1]) * px);
  const ctx = c.getContext('2d');
  ctx.lineJoin = 'round';
  // coast 模式略過沿著圖框的線段（那是裁切邊，不是海岸）
  const onEdge = (l, i, k) => [0, 1].some((a) => (l[i + a] === l[k + a]) && (l[i + a] === bbox[a] || l[i + a] === bbox[a + 2]));
  const trace = (lines, close, coast = false) => {
    ctx.beginPath();
    for (const l of lines) {
      for (let i = 0; i < l.length; i += 2) {
        const x = (l[i] - bbox[0]) * px, y = (bbox[3] - l[i + 1]) * px;
        if (i && !(coast && onEdge(l, i, i - 2))) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      if (close) ctx.closePath();
    }
  };
  return { c, ctx, px, trace };
}

function toTexture(canvas, anisotropy) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function paintSea({ c, ctx, px, trace }, land, glowDeg) {
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, c.width, c.height);
  trace(land, false, true);
  ctx.strokeStyle = SHALLOW;
  for (const [w, a] of [[1, 0.18], [0.55, 0.28], [0.22, 0.4]]) {
    ctx.globalAlpha = a; ctx.lineWidth = glowDeg * w * px; ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintWorld(shapes) {
  const m = mapCanvas([-180, -90, 180, 90], 4096 / 360);
  paintSea(m, shapes.world, 1.2);
  m.trace(shapes.world, true);
  m.ctx.fillStyle = FOREIGN;
  m.ctx.fill('evenodd');
  return m.c;
}

function paintRegion(g, land, shapes, px, detailed) {
  const m = mapCanvas(g.bbox, px);
  const { c, ctx, trace } = m;
  paintSea(m, land, 0.32);
  trace(land, true);
  ctx.fillStyle = FOREIGN;
  ctx.fill('evenodd');

  // 地形只畫在日本範圍，再用精細海岸線裁切
  const top = mapCanvas(g.bbox, px);
  top.trace(shapes.japan, true);
  top.ctx.lineWidth = 0.08 * px;
  top.ctx.fill('evenodd'); top.ctx.stroke();
  top.ctx.globalCompositeOperation = 'source-in';
  top.ctx.imageSmoothingQuality = 'high';
  top.ctx.drawImage(reliefCanvas(g), 0, 0, c.width, c.height);
  top.ctx.globalCompositeOperation = 'destination-in';
  top.trace(land, true);
  top.ctx.fill('evenodd');
  ctx.drawImage(top.c, 0, 0);

  if (detailed) {
    trace(shapes.borders, false);
    ctx.strokeStyle = 'rgba(23, 45, 74, 0.45)'; ctx.lineWidth = 2;
    ctx.setLineDash([9, 6]); ctx.stroke(); ctx.setLineDash([]);
    trace(shapes.lakes, true);
    ctx.fillStyle = SHALLOW; ctx.fill('evenodd');
  }
  trace(land, false, true);
  ctx.strokeStyle = COAST; ctx.lineWidth = detailed ? 2.5 : 1.2; ctx.stroke();
  return c;
}

/** 球面上的經緯度矩形網格；hole 範圍留空給更精細的那層 */
function patchGeometry(bbox, nx, ny, radiusAt, hole) {
  const [w, s, e, n] = bbox;
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const uv = new Float32Array((nx + 1) * (ny + 1) * 2);
  const idx = [];
  const v = new THREE.Vector3();
  let p = 0;
  for (let j = 0; j <= ny; j++) {
    const lat = n - (n - s) * j / ny;
    for (let i = 0; i <= nx; i++, p++) {
      const lon = w + (e - w) * i / nx;
      toVec(lon, lat, radiusAt(lon, lat), v).toArray(pos, p * 3);
      uv[p * 2] = i / nx; uv[p * 2 + 1] = 1 - j / ny;
      if (i === nx || j === ny) continue;
      const cx = lon + (e - w) / nx / 2, cy = lat - (n - s) / ny / 2;
      if (hole && cx > hole[0] && cx < hole[2] && cy > hole[1] && cy < hole[3]) continue;
      const a = p, b = p + nx + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function halo() {
  return new THREE.Mesh(new THREE.SphereGeometry(R * 1.07, 96, 64), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV;
      void main() { float f = pow(clamp(-dot(vN, vV), 0.0, 1.0) * 2.4, 2.2);
        gl_FragColor = vec4(0.55, 0.76, 0.98, min(f, 1.0) * 0.6); }`,
  }));
}

/** @returns {Promise<{group: THREE.Group, radiusAt(lon:number, lat:number): number}>} */
export async function buildEarth(anisotropy) {
  const [meta, shapes, wideBuf, nearBuf] = await Promise.all([
    load('meta.json', 'json'), load('shapes.json', 'json'), load('wide.bin', 'arrayBuffer'), load('near.bin', 'arrayBuffer'),
  ]);
  const wide = makeGrid(meta.wide, wideBuf, meta.hMax);
  const near = makeGrid(meta.near, nearBuf, meta.hMax);
  const group = new THREE.Group();
  const add = (geo, canvas) => group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: toTexture(canvas, anisotropy) })));

  add(patchGeometry([-180, -90, 180, 90], 160, 80, () => R - 0.006), paintWorld(shapes));
  add(patchGeometry(wide.bbox, 180, 160, (x, y) => R + lift(wide.sample(x, y)), near.bbox),
    paintRegion(wide, shapes.wide, shapes, 114, false));
  add(patchGeometry(near.bbox, 320, 320, (x, y) => R + lift(near.sample(x, y))),
    paintRegion(near, shapes.near, shapes, 512, true));
  group.add(halo());

  return { group, radiusAt: (lon, lat) => R + lift(near.sample(lon, lat)) };
}
