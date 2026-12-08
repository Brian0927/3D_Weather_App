// 地標清單 + 共用建模工具（kit）
// 每個 build(THREE) 回傳 THREE.Group：公尺單位、原點在地面中心、+Y 向上、+Z 朝南（鏡頭）。
// 介面見 docs/ARCHITECTURE.md。模組本身不 import three，由呼叫端傳入 THREE。

import { buildTaipei101 } from './taipei101.js';
import { buildSky85 } from './sky85.js';
import { buildTaichung7 } from './taichung7.js';

export const LANDMARKS = [
  {
    id: 'taipei101', name: '台北 101', area: '台北市信義區',
    lat: 25.0336, lon: 121.5647, heightM: 508,
    build: (THREE) => buildTaipei101(THREE, createKit(THREE, 101)),
  },
  {
    id: 'sky85', name: '高雄 85 大樓', area: '高雄市苓雅區',
    lat: 22.61167, lon: 120.3, heightM: 378,
    build: (THREE) => buildSky85(THREE, createKit(THREE, 85)),
  },
  {
    id: 'taichung7', name: '台中七期高樓群', area: '台中市西屯區',
    lat: 24.1615, lon: 120.639, heightM: 225,
    build: (THREE) => buildTaichung7(THREE, createKit(THREE, 7)),
  },
];

// ---------------------------------------------------------------------------
// 共用工具
// ---------------------------------------------------------------------------

/** 可重現的亂數（mulberry32） */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CELLS = 8;        // 每張窗格貼圖 8 欄 × 8 層
const TEX = 256;        // 貼圖像素

/** 產生白天窗格（map）與夜間燈光（emissiveMap）兩張 CanvasTexture */
function makeWindowTextures(THREE, rng) {
  const cell = TEX / CELLS;
  const day = document.createElement('canvas');
  const night = document.createElement('canvas');
  day.width = day.height = night.width = night.height = TEX;
  const d = day.getContext('2d');
  const n = night.getContext('2d');
  d.fillStyle = '#7d8792';            // 窗框／樓板
  d.fillRect(0, 0, TEX, TEX);
  n.fillStyle = '#000';
  n.fillRect(0, 0, TEX, TEX);
  for (let r = 0; r < CELLS; r++) {
    // 整層同一亮度帶，讓樓層看起來有連續感
    const floorLit = rng();
    for (let c = 0; c < CELLS; c++) {
      const x = c * cell + 3, y = r * cell + 4, w = cell - 6, h = cell - 11;
      const v = 190 + rng() * 50;
      d.fillStyle = `rgb(${v - 12 | 0},${v | 0},${v + 14 | 0})`;
      d.fillRect(x, y, w, h);
      // 窗戶上方淡淡的天空反光
      d.fillStyle = 'rgba(255,255,255,0.18)';
      d.fillRect(x, y, w, h * 0.35);
      const p = rng();
      if (p < 0.12 + floorLit * 0.38) {
        const b = 0.55 + rng() * 0.45;
        const warm = rng() < 0.8;
        n.fillStyle = warm
          ? `rgb(${255 * b | 0},${200 * b | 0},${120 * b | 0})`
          : `rgb(${200 * b | 0},${220 * b | 0},${255 * b | 0})`;
        n.fillRect(x, y, w, h);
      } else if (p < 0.8) {
        n.fillStyle = 'rgb(18,14,10)';
        n.fillRect(x, y, w, h);
      }
    }
  }
  const mk = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: mk(day), emissiveMap: mk(night) };
}

/**
 * 建模工具：依材質收集幾何，結束時每種材質合併成一個 mesh（少 draw call）。
 * 玻璃材質用世界座標投影 UV，讓窗格大小與建築尺寸無關（一格 ≈ winW × floorH 公尺）。
 */
export function createKit(THREE, seed = 1) {
  const rng = makeRng(seed);
  const tex = makeWindowTextures(THREE, rng);
  const mats = new Map();   // key -> { mat, kind, tile, base }
  const parts = new Map();  // key -> BufferGeometry[]
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();

  function register(key, mat, kind, extra = {}) {
    mat.name = key;
    mats.set(key, {
      mat, kind, ...extra,
      base: { color: mat.color.clone(), roughness: mat.roughness, metalness: mat.metalness },
    });
    parts.set(key, []);
    return mat;
  }

  const kit = {
    THREE, rng,

    /** 有窗格的玻璃帷幕；winW/floorH 為單一窗格的公尺尺寸 */
    glass(key, { color = 0x88aacc, roughness = 0.35, metalness = 0.25, winW = 3.2, floorH = 4.2,
      night = 1.0, emissive = 0xffffff } = {}) {
      const mat = new THREE.MeshStandardMaterial({
        color, roughness, metalness, flatShading: true,
        map: tex.map, emissiveMap: tex.emissiveMap, emissive, emissiveIntensity: 0,
      });
      return register(key, mat, 'glass', { tile: [winW * CELLS, floorH * CELLS], night });
    },

    /** 無貼圖材質。kind: 'ground'|'road'|'park'|'water'|'solid'|'light'|'glow' */
    solid(key, { color = 0x999999, roughness = 0.8, metalness = 0, kind = 'solid', emissive = 0x000000,
      night = 0, day = 0 } = {}) {
      const mat = new THREE.MeshStandardMaterial({
        color, roughness, metalness, flatShading: true, emissive, emissiveIntensity: day,
      });
      return register(key, mat, kind, { night, day });
    },

    /** 加入幾何（會被複製並套用變換）。t: {x,y,z, rx,ry,rz, sx,sy,sz} */
    add(key, geo, t = {}) {
      if (!parts.has(key)) throw new Error('unknown material ' + key);
      e.set(t.rx || 0, t.ry || 0, t.rz || 0);
      q.setFromEuler(e);
      v.set(t.x || 0, t.y || 0, t.z || 0);
      s.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
      m4.compose(v, q, s);
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.applyMatrix4(m4);
      parts.get(key).push(g);
      geo.dispose();
      return kit;
    },

    /** 長方體，y 為底面高度 */
    box(key, w, h, d, x = 0, y = 0, z = 0, ry = 0) {
      return kit.add(key, new THREE.BoxGeometry(w, h, d), { x, y: y + h / 2, z, ry });
    },

    /** 截頭方錐／多角柱：wb、wt 為底／頂邊長（四邊形時）或外接直徑（其他邊數），y 為底 */
    frustum(key, wb, wt, h, x = 0, y = 0, z = 0, sides = 4, ry = 0) {
      const k = sides === 4 ? Math.SQRT2 / 2 : 0.5;
      const g = new THREE.CylinderGeometry(wt * k, wb * k, h, sides, 1, false, sides === 4 ? Math.PI / 4 : 0);
      return kit.add(key, g, { x, y: y + h / 2, z, ry });
    },

    /** 長方形截頭錐（寬深分開），y 為底 */
    taper(key, wb, db, wt, dt, h, x = 0, y = 0, z = 0, ry = 0) {
      const g = new THREE.BoxGeometry(1, h, 1, 1, 1, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const top = p.getY(i) > 0;
        p.setX(i, p.getX(i) * (top ? wt : wb));
        p.setZ(i, p.getZ(i) * (top ? dt : db));
      }
      return kit.add(key, g, { x, y: y + h / 2, z, ry });
    },

    /** 圓角矩形平面向上擠出 */
    roundedSlab(key, w, d, r, h, x = 0, y = 0, z = 0, ry = 0, seg = 3) {
      const sh = new THREE.Shape();
      const hw = w / 2, hd = d / 2;
      sh.moveTo(-hw + r, -hd);
      sh.lineTo(hw - r, -hd); sh.quadraticCurveTo(hw, -hd, hw, -hd + r);
      sh.lineTo(hw, hd - r); sh.quadraticCurveTo(hw, hd, hw - r, hd);
      sh.lineTo(-hw + r, hd); sh.quadraticCurveTo(-hw, hd, -hw, hd - r);
      sh.lineTo(-hw, -hd + r); sh.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: seg });
      g.rotateX(-Math.PI / 2);
      return kit.add(key, g, { x, y, z, ry });
    },

    /** 低多邊形樹（樹冠 + 樹幹），材質 'tree' / 'trunk' 需先建立 */
    tree(x, z, size = 8) {
      const hgt = size * (0.8 + kit.rng() * 0.5);
      kit.add('trunk', new THREE.CylinderGeometry(size * 0.08, size * 0.12, hgt * 0.4, 4), { x, y: hgt * 0.2, z });
      kit.add('tree', new THREE.IcosahedronGeometry(size * 0.5, 0),
        { x, y: hgt * 0.4 + size * 0.4, z, ry: kit.rng() * 3, sy: 1.2 });
      return kit;
    },

    /** 在地塊上隨機放置低矮街廓（材質 'city'），避開 exclude 矩形 [x0,x1,z0,z1] */
    cityBlocks(R, exclude = [], { step = 62, maxH = 70, minH = 10 } = {}) {
      for (let gx = -R; gx <= R; gx += step) {
        for (let gz = -R; gz <= R; gz += step) {
          const x = gx + (rng() - 0.5) * 14, z = gz + (rng() - 0.5) * 14;
          if (Math.hypot(x, z) > R * 0.86) continue;
          if (exclude.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
          // 鏡頭方向（+X +Z）前景放矮一點，避免擋住主體
          const front = x > 0 && z > 0 ? 0.5 : 1;
          const w = step * (0.35 + rng() * 0.35), d = step * (0.35 + rng() * 0.35);
          const h = (minH + rng() * rng() * maxH) * front;
          kit.box('city', w, h, d, x, 0, z, (rng() - 0.5) * 0.1);
        }
      }
      return kit;
    },

    /** 圓形地面底座，頂面在 y = 0，材質名稱 'ground' */
    ground(radius, color = 0x8a8f86) {
      if (!mats.has('ground')) kit.solid('ground', { color, roughness: 0.95, kind: 'ground' });
      kit.add('ground', new THREE.CylinderGeometry(radius, radius * 1.01, 4, 48), { y: -2 });
      return kit;
    },

    /** 合併並輸出 Group，附 setNight / setWet */
    finish(name) {
      const group = new THREE.Group();
      group.name = name;
      let tris = 0;
      for (const [key, list] of parts) {
        if (!list.length) continue;
        const info = mats.get(key);
        const geo = mergeWithUV(THREE, list, info.tile);
        list.forEach((g) => g.dispose());
        tris += geo.attributes.position.count / 3;
        const mesh = new THREE.Mesh(geo, info.mat);
        mesh.name = key;
        const flat = info.kind === 'ground' || info.kind === 'road' || info.kind === 'park' || info.kind === 'water';
        mesh.castShadow = !flat;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      let night = false;
      group.userData.triangles = tris;
      group.userData.setNight = (isNight) => {
        night = !!isNight;
        for (const info of mats.values()) {
          if (info.kind === 'glass') info.mat.emissiveIntensity = night ? info.night : 0;
          else if (info.night || info.day) info.mat.emissiveIntensity = night ? info.night : info.day;
        }
      };
      group.userData.setWet = (w) => {
        w = Math.min(1, Math.max(0, +w || 0));
        for (const info of mats.values()) {
          const { mat, base, kind } = info;
          if (kind === 'ground' || kind === 'road' || kind === 'park') {
            mat.color.copy(base.color).multiplyScalar(1 - 0.5 * w);
            mat.roughness = base.roughness + (0.3 - base.roughness) * w;
            mat.metalness = base.metalness + 0.1 * w;
          } else if (kind === 'glass') {
            mat.color.copy(base.color).multiplyScalar(1 - 0.2 * w);
            mat.roughness = base.roughness * (1 - 0.6 * w);
            mat.metalness = base.metalness + (0.5 - base.metalness) * w * 0.5;
          } else if (kind === 'solid') {
            mat.color.copy(base.color).multiplyScalar(1 - 0.2 * w);
            mat.roughness = base.roughness * (1 - 0.35 * w);
          }
        }
      };
      group.userData.setNight(false);
      return group;
    },
  };
  return kit;
}

/** 合併非索引幾何；tile = [u公尺, v公尺] 時以面法線做世界座標投影 UV */
function mergeWithUV(THREE, list, tile) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  let o = 0;
  const tu = tile ? tile[0] : 30, tv = tile ? tile[1] : 30;
  for (const g of list) {
    const p = g.attributes.position.array;
    pos.set(p, o * 3);
    for (let i = 0; i < p.length; i += 9) {
      // 面法線
      const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2];
      const bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const hl = Math.hypot(nx, nz);
      const vi = (o + i / 3) * 2;
      for (let k = 0; k < 3; k++) {
        const x = p[i + k * 3], y = p[i + k * 3 + 1], z = p[i + k * 3 + 2];
        if (Math.abs(ny) > 0.75 || hl < 1e-4) {
          // 屋頂／底面：對到窗框（不發光）的位置
          uv[vi + k * 2] = 0.002; uv[vi + k * 2 + 1] = 0.002;
        } else {
          uv[vi + k * 2] = (x * -nz + z * nx) / hl / tu;
          uv[vi + k * 2 + 1] = y / tv;
        }
      }
    }
    o += g.attributes.position.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
