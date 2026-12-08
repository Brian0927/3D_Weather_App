// 台北 101（508 m）程序化低多邊形模型
// 尺寸依 docs/data-research.md §3.1；樓層分段高度、基座寬度為推估值。

export function buildTaipei101(THREE, kit) {
  const H = 508;
  kit.glass('glass101', { color: 0x7db5ad, roughness: 0.3, metalness: 0.3, winW: 3.0, floorH: 4.2 });
  kit.solid('frame101', { color: 0x4f6f6c, roughness: 0.5, metalness: 0.3 });
  kit.solid('gold', { color: 0xc9a54a, roughness: 0.35, metalness: 0.6 });
  kit.solid('spire', { color: 0xb9c2c4, roughness: 0.4, metalness: 0.5 });
  kit.glass('mallGlass', { color: 0x9fb4bc, roughness: 0.3, metalness: 0.2, winW: 4, floorH: 6, night: 0.8 });
  kit.solid('mallRoof', { color: 0xd6d9d4, roughness: 0.6 });
  kit.glass('city', { color: 0xb3aea4, roughness: 0.8, metalness: 0.05, winW: 3.5, floorH: 3.6, night: 0.5 });
  kit.solid('road', { color: 0x4a4d52, roughness: 0.9, kind: 'road' });
  kit.solid('park', { color: 0x6f9a55, roughness: 0.95, kind: 'park' });
  kit.solid('plaza', { color: 0xb8b2a6, roughness: 0.85, kind: 'road' });
  kit.solid('tree', { color: 0x4f8a3e, roughness: 0.9 });
  kit.solid('trunk', { color: 0x6b4f35, roughness: 0.9 });
  kit.solid('beacon', { color: 0xff3020, emissive: 0xff2010, night: 3, day: 0.4 });
  kit.solid('crownLight', { color: 0xd8e4e2, emissive: 0xfff0c0, night: 1.2, day: 0 });

  // ---- 地面、道路、廣場 ----
  kit.ground(H * 0.9);
  const R = H * 0.9;
  // 信義路（南，東西向）、松智路（東，南北向）、市府路（西）、松廉路（北）
  kit.box('road', R * 2 * 0.98, 0.6, 26, 0, 0, 95);
  kit.box('road', 22, 0.6, R * 2 * 0.98, 105, 0, 0);
  kit.box('road', 22, 0.6, R * 2 * 0.98, -105, 0, 0);
  kit.box('road', R * 2 * 0.9, 0.6, 18, 0, 0, -150);
  kit.box('plaza', 170, 0.9, 150, 0, 0, 0);

  // ---- 塔基：向上收窄的截頭方錐（約 1–25 層）----
  const baseTop = 100;
  kit.frustum('glass101', 62, 46, baseTop, 0, 0, 0);
  kit.box('frame101', 50, 3, 50, 0, baseTop - 1.5, 0);

  // ---- 基座與主塔交接處的古錢幣飾（每面一枚，含方孔）----
  const coinY = 86, coinR = 12;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const faceHalf = 31 - (31 - 23) * (coinY / baseTop); // 該高度的半寬
    const dx = Math.sin(a), dz = Math.cos(a);
    kit.add('gold', new THREE.CylinderGeometry(coinR, coinR, 2.2, 16), {
      x: dx * (faceHalf + 1.4), y: coinY, z: dz * (faceHalf + 1.4), rx: Math.PI / 2, rz: 0, ry: a,
    });
    kit.add('frame101', new THREE.BoxGeometry(6, 6, 1.2), {
      x: dx * (faceHalf + 2.6), y: coinY, z: dz * (faceHalf + 2.6), ry: a,
    });
  }

  // ---- 8 節「花開富貴」倒梯形節段，每節 8 層 ----
  const segH = 34, segB = 41, segT = 52;
  let y = baseTop;
  for (let i = 0; i < 8; i++) {
    kit.frustum('glass101', segB, segT, segH - 1.6, 0, y, 0);
    // 節頂外挑的分段線
    kit.box('frame101', segT + 1.2, 1.6, segT + 1.2, 0, y + segH - 1.6, 0);
    // 每節四角的如意飾（小斜塊），強化鋸齒輪廓
    for (let c = 0; c < 4; c++) {
      const a = Math.PI / 4 + (c * Math.PI) / 2;
      const rr = (segT / 2) * Math.SQRT2 - 1;
      kit.add('gold', new THREE.BoxGeometry(2.2, 6, 2.2), {
        x: Math.sin(a) * rr, y: y + segH - 5, z: Math.cos(a) * rr, ry: a,
      });
    }
    y += segH;
  }
  // y = 372

  // ---- 上部較細的塔頂段（91–101 層）----
  kit.frustum('glass101', 30, 34, 18, 0, y, 0); y += 18;
  kit.box('frame101', 35, 1.5, 35, 0, y, 0); y += 1.5;
  kit.frustum('glass101', 26, 28, 18, 0, y, 0); y += 18;
  kit.box('frame101', 29, 1.5, 29, 0, y, 0); y += 1.5;
  kit.frustum('glass101', 20, 22, 20, 0, y, 0); y += 20;
  kit.frustum('crownLight', 22, 14, 6, 0, y, 0); y += 6;
  kit.frustum('frame101', 14, 10, y < 449 ? 449 - y : 2, 0, y, 0); y = 449;

  // ---- 尖塔（≈ 59 m）----
  kit.add('spire', new THREE.CylinderGeometry(3.2, 4.2, 22, 8), { y: y + 11 });
  kit.add('spire', new THREE.CylinderGeometry(1.8, 2.6, 22, 8), { y: y + 33 });
  kit.add('spire', new THREE.CylinderGeometry(0.4, 1.2, 15, 6), { y: y + 51.5 });
  kit.add('beacon', new THREE.OctahedronGeometry(1.6), { y: H - 0.5 });
  kit.add('beacon', new THREE.OctahedronGeometry(1.8), { y: 449 + 2 });

  // ---- 101 購物中心：曲面屋頂的低矮裙樓（北側）----
  const mallZ = -62, mallW = 150, mallD = 46, mallH = 26;
  kit.box('mallGlass', mallW, mallH, mallD, -20, 0, mallZ);
  // 半圓柱旋轉成東西向的拱形屋頂（先縮放再旋轉：sx→弧高、sz→半深）
  kit.add('mallRoof', new THREE.CylinderGeometry(1, 1, mallW, 12, 1, false, 0, Math.PI), {
    x: -20, y: mallH, z: mallZ, rz: Math.PI / 2, sx: 12, sz: mallD / 2,
  });
  kit.box('mallGlass', 46, mallH + 8, 70, -95 + 18, 0, -25);

  // ---- 周邊低矮街廓 ----
  kit.cityBlocks(R, [[-130, 130, -100, 70]]);

  // 樹：沿信義路與廣場
  for (let x = -R * 0.85; x < R * 0.85; x += 24) {
    if (Math.abs(x) < 20) continue;
    kit.tree(x, 78, 9);
    kit.tree(x, 112, 9);
  }
  for (let z = -60; z < 70; z += 22) {
    kit.tree(72, z, 8);
    if (z > -30) kit.tree(-72, z, 8);
  }

  return kit.finish('taipei101');
}
