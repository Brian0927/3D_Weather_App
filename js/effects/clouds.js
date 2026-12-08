// 低多邊形雲：每一層一個 InstancedMesh（一朵雲 = 數顆二十面體 puff），
// 沿風向漂移，在工作空間圓柱內循環，靠近邊界時縮小淡出。
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function rand(a, b) { return a + Math.random() * (b - a); }

export class CloudLayer {
  /**
   * @param {object} o
   * @param {number} o.count   最大雲朵數
   * @param {number} o.radius  工作空間半徑
   * @param {[number,number]} o.yRange 高度範圍
   * @param {number} o.spread  雲中心分布半徑
   * @param {[number,number]} o.size  雲朵大小
   * @param {number} o.flatten puff 垂直壓扁比例
   * @param {boolean} o.castShadow
   */
  constructor({ count, radius, yRange, spread, size, flatten = 0.6, puffs = [4, 6], castShadow = false, opacity = 0.95 }) {
    this.radius = radius;
    this.count = count;
    this.flatten = flatten;
    this.clouds = [];
    let total = 0;
    for (let i = 0; i < count; i++) {
      const n = Math.round(rand(puffs[0], puffs[1]));
      const s = rand(size[0], size[1]);
      const list = [];
      for (let j = 0; j < n; j++) {
        const t = n === 1 ? 0 : j / (n - 1) - 0.5;
        list.push({
          ox: t * s * 2.2 + rand(-0.2, 0.2) * s,
          oy: (1 - Math.abs(t) * 1.6) * s * 0.35 + rand(-0.1, 0.1) * s,
          oz: rand(-0.35, 0.35) * s,
          r: s * (0.55 + (1 - Math.abs(t)) * 0.5) * rand(0.85, 1.1),
          rot: rand(0, Math.PI * 2),
        });
      }
      // 雲心：均勻分布在 spread 圓盤內（用黃金角避免擠在一起）
      const a = i * 2.399963 + rand(-0.3, 0.3);
      const rr = Math.sqrt((i + 0.5) / count) * spread;
      this.clouds.push({
        u: Math.cos(a) * rr, v: Math.sin(a) * rr,
        y: rand(yRange[0], yRange[1]),
        yaw: rand(0, Math.PI * 2),
        speedMul: rand(0.8, 1.2),
        size: s,
        puffs: list,
        presence: 0,
        start: total,
      });
      total += n;
    }
    this.total = total;

    const geo = new THREE.IcosahedronGeometry(1, 1);
    // 每顆 puff 的淡入淡出係數（instanced attribute），在 shader 內乘到 alpha
    this.fade = new Float32Array(total);
    this.fadeAttr = new THREE.InstancedBufferAttribute(this.fade, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFade', this.fadeAttr);
    this.material = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0x000000,
      flatShading: true,
      transparent: true,
      opacity,
    });
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aFade;\nvarying float vFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = aFade;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vFade;');
    };
    this.material.customProgramCacheKey = () => 'fx-cloud-fade';
    this.mesh = new THREE.InstancedMesh(geo, this.material, total);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'fx-clouds';
    this.offset = 0; // 沿風向累積距離
    this.target = 0; // 目標雲朵數（可為小數）
  }

  /** dt 秒、wind = {x, z} 單位向量、speed 單位/秒 */
  update(dt, windDir, speed) {
    const R = this.radius;
    const span = R * 2.4;
    this.offset += speed * dt;
    const k = 1 - Math.exp(-dt / 0.6);
    // 風向座標系：w = 順風方向、c = 側向
    const wx = windDir.x, wz = windDir.z;
    const cx = -wz, cz = wx;
    let visible = false;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      const want = Math.max(0, Math.min(1, this.target - i));
      c.presence += (want - c.presence) * k;
      // 雲在風向軸上的位置，循環於 [-span/2, span/2]
      let w = c.u + this.offset * c.speedMul;
      w = ((w + span / 2) % span + span) % span - span / 2;
      const px = wx * w + cx * c.v;
      const pz = wz * w + cz * c.v;
      const r = Math.hypot(px, pz) + c.size * 1.2;
      const edge = THREE.MathUtils.smoothstep(R, R - 2.5, r);
      const f = c.presence * edge;
      if (f > 0.01) visible = true;
      const cosY = Math.cos(c.yaw), sinY = Math.sin(c.yaw);
      for (let j = 0; j < c.puffs.length; j++) {
        const p = c.puffs[j];
        _p.set(
          px + p.ox * cosY - p.oz * sinY,
          c.y + p.oy,
          pz + p.ox * sinY + p.oz * cosY,
        );
        const rr = f > 0.01 ? p.r * (0.6 + 0.4 * f) : 0;
        this.fade[c.start + j] = f;
        _s.set(rr, rr * this.flatten, rr);
        _q.setFromAxisAngle(_up, p.rot);
        _m.compose(_p, _q, _s);
        this.mesh.setMatrixAt(c.start + j, _m);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fadeAttr.needsUpdate = true;
    this.mesh.visible = visible;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
