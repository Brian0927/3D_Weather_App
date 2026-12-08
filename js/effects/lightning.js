// 閃電：鋸齒折線（面向相機的帶狀網格，含外圈光暈）+ 閃光包絡曲線。
// 幾何只在每次打雷時重建一次（< 200 頂點）。
import * as THREE from 'three';

const MAX_PTS = 64;           // 主幹 + 分支的總節點上限
const VERTS = MAX_PTS * 4;    // 每節點：核心 2 + 光暈 2

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();
const _side = new THREE.Vector3();

export class Lightning {
  constructor({ radius, height }) {
    this.radius = radius;
    this.height = height;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(VERTS * 3);
    this.col = new Float32Array(VERTS * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(MAX_PTS * 12), 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry = g;
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    this.mesh.name = 'fx-lightning';

    this.enabled = 0;           // 0..1 由 WeatherFX 平滑控制
    this.next = 2 + Math.random() * 3;
    this.t = 99;                // 距上次打雷的秒數
    this.flash = 0;             // 0..1 目前閃光強度（給環境光與天空用）
    this.boltDuration = 0.32;
    this.hold = false;          // 測試用：設為秒數可把閃電凍結在該時間點
  }

  /** 立即打一道雷 */
  strike(camera) {
    this._build(camera);
    this.t = 0;
    this.next = 2 + Math.random() * 4;
  }

  update(dt, camera) {
    this.t += dt;
    if (this.enabled > 0.5) {
      this.next -= dt;
      if (this.next <= 0) this.strike(camera);
    }
    const t = typeof this.hold === "number" ? this.hold : this.t;
    // 雙脈衝閃光：0–80ms 主閃、短暫變暗、120–200ms 次閃，之後衰減
    let f = 0;
    if (t < 0.08) f = 1;
    else if (t < 0.12) f = 0.35;
    else if (t < 0.2) f = 0.85;
    else f = 0.85 * Math.exp(-(t - 0.2) / 0.08);
    if (t > 0.6) f = 0;
    this.flash = f;
    const boltA = t < this.boltDuration ? (t < 0.08 || t > 0.12 ? 1 : 0.45) * (1 - Math.max(0, t - 0.2) / (this.boltDuration - 0.2)) : 0;
    this.material.opacity = boltA;
    this.mesh.visible = boltA > 0.01;
  }

  _build(camera) {
    const H = this.height, R = this.radius;
    // 起點：高空，角度朝向相機那半邊比較容易看見
    const camAng = Math.atan2(camera.position.z, camera.position.x);
    // 直式手機畫面水平視角窄：落點集中在塔後方左右兩側（避開被塔正好擋住）
    const off = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.6);
    const ang = camAng + Math.PI + off;
    const toTower = Math.random() < 0.3;
    const endR = toTower ? 0 : 4 + Math.random() * (R - 4.8);
    const end = toTower ? new THREE.Vector3(0, 10, 0)
      : new THREE.Vector3(Math.cos(ang) * endR, 0, Math.sin(ang) * endR);
    const sr = Math.min(R - 1, Math.hypot(end.x, end.z) + (Math.random() - 0.5) * 3);
    const sa = toTower ? ang : Math.atan2(end.z, end.x) + (Math.random() - 0.5) * 0.5;
    const start = new THREE.Vector3(Math.cos(sa) * Math.abs(sr), H - 0.2, Math.sin(sa) * Math.abs(sr));

    const paths = [];
    const main = jagged(start, end, 16, 0.55);
    paths.push({ pts: main, w: 0.045, glow: 0.4 });
    // 1–2 條分支
    const nb = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let b = 0; b < nb; b++) {
      const i0 = 3 + Math.floor(Math.random() * 6);
      const from = main[i0];
      const len = 2 + Math.random() * 3;
      _d.subVectors(end, start).normalize();
      const dir = new THREE.Vector3(_d.x + (Math.random() - 0.5) * 1.6, _d.y * 0.7, _d.z + (Math.random() - 0.5) * 1.6).normalize();
      const to = from.clone().addScaledVector(dir, len);
      to.y = Math.max(to.y, 0.5);
      paths.push({ pts: jagged(from, to, 6, 0.35), w: 0.025, glow: 0.2 });
    }

    // 寫入帶狀網格
    const idx = this.geometry.index.array;
    let v = 0, ii = 0;
    const camPos = camera.position;
    for (const p of paths) {
      const n = p.pts.length;
      if (v / 4 + n > MAX_PTS) break;
      const base = v;
      for (let i = 0; i < n; i++) {
        _a.copy(p.pts[Math.max(0, i - 1)]);
        _b.copy(p.pts[Math.min(n - 1, i + 1)]);
        _d.subVectors(_b, _a).normalize();
        _v.subVectors(camPos, p.pts[i]).normalize();
        _side.crossVectors(_d, _v).normalize();
        const taper = 1 - (i / (n - 1)) * 0.5;
        const P = p.pts[i];
        const w = p.w * taper, gw = p.glow * taper;
        // 核心
        setV(this.pos, v, P, _side, w); setC(this.col, v, 1, 1, 1);
        setV(this.pos, v + 1, P, _side, -w); setC(this.col, v + 1, 1, 1, 1);
        // 光暈
        setV(this.pos, v + 2, P, _side, gw); setC(this.col, v + 2, 0.05, 0.07, 0.2);
        setV(this.pos, v + 3, P, _side, -gw); setC(this.col, v + 3, 0.05, 0.07, 0.2);
        v += 4;
      }
      // 光暈中間用核心頂點：三角形 core(+)–glow(+) 外緣漸暗
      for (let i = 0; i < n - 1; i++) {
        const a = base + i * 4, b = a + 4;
        // 核心條
        idx[ii++] = a; idx[ii++] = a + 1; idx[ii++] = b;
        idx[ii++] = b; idx[ii++] = a + 1; idx[ii++] = b + 1;
        // 外側光暈 +
        idx[ii++] = a; idx[ii++] = b; idx[ii++] = a + 2;
        idx[ii++] = a + 2; idx[ii++] = b; idx[ii++] = b + 2;
        // 外側光暈 -
        idx[ii++] = a + 1; idx[ii++] = a + 3; idx[ii++] = b + 1;
        idx[ii++] = b + 1; idx[ii++] = a + 3; idx[ii++] = b + 3;
      }
    }
    // 核心頂點顏色偏藍白；光暈外緣為黑（加法混合 = 透明），由 GPU 內插出柔邊
    for (let i = 0; i < v; i += 4) {
      setC(this.col, i, 0.95, 0.97, 1.0);
      setC(this.col, i + 1, 0.95, 0.97, 1.0);
    }
    this.geometry.setDrawRange(0, ii);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.index.needsUpdate = true;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

function jagged(a, b, n, amp) {
  const pts = [];
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  dir.normalize();
  const p1 = new THREE.Vector3(1, 0, 0);
  if (Math.abs(dir.x) > 0.9) p1.set(0, 0, 1);
  const u = new THREE.Vector3().crossVectors(dir, p1).normalize();
  const w = new THREE.Vector3().crossVectors(dir, u).normalize();
  let ou = 0, ow = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    if (i > 0 && i < n) {
      ou += (Math.random() - 0.5) * amp * 2 * (len / 16);
      ow += (Math.random() - 0.5) * amp * 2 * (len / 16);
      ou *= 0.8; ow *= 0.8;
      p.addScaledVector(u, ou).addScaledVector(w, ow);
    }
    pts.push(p);
  }
  return pts;
}

function setV(arr, i, P, side, s) {
  arr[i * 3] = P.x + side.x * s;
  arr[i * 3 + 1] = P.y + side.y * s;
  arr[i * 3 + 2] = P.z + side.z * s;
}
function setC(arr, i, r, g, b) {
  arr[i * 3] = r; arr[i * 3 + 1] = g; arr[i * 3 + 2] = b;
}
