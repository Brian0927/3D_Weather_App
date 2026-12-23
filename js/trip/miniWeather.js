// 城市上方的小型天氣模型。尺寸以「螢幕像素」設計，globe.js 會依鏡頭距離縮放。
import * as THREE from 'three';

const DROPS = 12;
const lambert = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: emissive, flatShading: true });
const puff = new THREE.IcosahedronGeometry(1, 1);
const flake = new THREE.IcosahedronGeometry(1.5, 0);
const streak = new THREE.CylinderGeometry(0.55, 0.55, 6, 4);
const pinGeo = new THREE.CylinderGeometry(0.7, 0.7, 1, 6).translate(0, 0.5, 0);
const dotGeo = new THREE.SphereGeometry(3.2, 16, 10);
const ringGeo = new THREE.RingGeometry(7, 9, 32).rotateX(-Math.PI / 2);

export const ICON_Y = 40;    // 天氣模型中心離地高度

export class MiniWeather {
  constructor() {
    this.group = new THREE.Group();
    this.icon = new THREE.Group();
    this.icon.position.y = ICON_Y;
    const pin = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
    pin.scale.y = ICON_Y - 8;
    this.pin = pin;
    this.dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: '#ffd166' }));
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffd166', transparent: true, depthTest: false }));
    this.ring.visible = false;
    this.group.add(pin, this.dot, this.ring, this.icon);
    this.drops = null;
    this.set(null);
  }

  /** category 為 null 表示還沒有資料；ghost 表示統計值（半透明），不是預報 */
  set(category, ghost = false) {
    if (category === this.category && ghost === this.ghost) return;
    this.category = category; this.ghost = ghost;
    this.icon.traverse((o) => o.material?.dispose());
    this.icon.clear();
    this.drops?.dispose();
    this.drops = null;
    this.pin.visible = this.icon.visible = !!category;
    if (!category) return;

    if (category === 'clear' || category === 'partly') {
      const sun = new THREE.Mesh(puff, lambert('#ffc53d', 0.55));
      sun.scale.setScalar(category === 'clear' ? 10 : 8);
      if (category === 'partly') sun.position.set(6, 6, -4);
      this.icon.add(sun);
    }
    if (category !== 'clear') {
      const dark = category === 'storm' || category === 'rain';
      const color = dark ? '#7d8da3' : category === 'partly' || category === 'snow' ? '#e3edf7' : '#b4c2d1';
      const mat = lambert(color, 0.12);
      const flat = category === 'fog' ? 0.4 : 0.75;
      for (const [x, y, z, r] of [[-7, 0, 1, 6.5], [0, 2.5, 0, 8.5], [8, 0, 1, 6]]) {
        const m = new THREE.Mesh(puff, mat);
        m.position.set(x, y, z); m.scale.set(r, r * flat, r);
        this.icon.add(m);
      }
    }
    if (category === 'storm') {
      const bolt = new THREE.Mesh(new THREE.ConeGeometry(2.6, 13, 3), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      bolt.position.set(1, -11, 3); bolt.rotation.x = Math.PI;
      this.icon.add(bolt);
    }
    if (['snow', 'rain', 'drizzle', 'storm'].includes(category)) {
      const snow = category === 'snow';
      this.drops = new THREE.InstancedMesh(snow ? flake : streak, new THREE.MeshBasicMaterial({ color: snow ? '#ffffff' : '#8fd0ff' }),
        category === 'drizzle' ? DROPS / 2 : DROPS);
      this.drops.frustumCulled = false;
      this.icon.add(this.drops);
    }
    if (ghost) this.icon.traverse((o) => { if (o.material) { o.material.transparent = true; o.material.opacity = 0.62; } });
    this.update(0);
  }

  update(t) {
    if (!this.drops) return;
    const snow = this.category === 'snow';
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.drops.count; i++) {
      const seed = (i * 0.618) % 1;
      const fall = (t * (snow ? 0.35 : 1.3) + seed) % 1;
      const x = ((i * 0.37) % 1) * 22 - 11 + (snow ? Math.sin(t * 1.5 + i) * 1.5 : 0);
      m.makeTranslation(x, -4 - fall * (ICON_Y - 10), ((i * 0.71) % 1) * 10 - 5);
      this.drops.setMatrixAt(i, m);
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }
}
