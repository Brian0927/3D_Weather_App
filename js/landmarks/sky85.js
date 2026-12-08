// 高雄 85 大樓（含天線 378 m，屋頂 347.5 m）程序化低多邊形模型
// 「高」字造型：兩支分立塔腳（39 層 ≈ 155 m）→ 合併中段 → 階梯退縮 → 中央塔 → 金字塔冠頂 → 天線。
// 各段寬度、退縮高度為依照片推估（docs/data-research.md §3.2）。

export function buildSky85(THREE, kit) {
  const H = 378, R = H * 0.9;
  kit.glass('glass85', { color: 0x5d6f86, roughness: 0.3, metalness: 0.35, winW: 3.2, floorH: 4.0 });
  kit.solid('frame85', { color: 0x48566a, roughness: 0.5, metalness: 0.35 });
  kit.solid('rib85', { color: 0x8c97a6, roughness: 0.45, metalness: 0.4 });
  kit.solid('crown85', { color: 0x6c7c90, roughness: 0.4, metalness: 0.4, emissive: 0xfff2d0, night: 0.25 });
  kit.solid('antenna', { color: 0xc8ccd0, roughness: 0.4, metalness: 0.6 });
  kit.glass('city', { color: 0xb5aea2, roughness: 0.8, metalness: 0.05, winW: 3.5, floorH: 3.6, night: 0.5 });
  kit.solid('road', { color: 0x4a4d52, roughness: 0.9, kind: 'road' });
  kit.solid('plaza', { color: 0xb7b0a3, roughness: 0.85, kind: 'road' });
  kit.solid('park', { color: 0x6f9a55, roughness: 0.95, kind: 'park' });
  kit.solid('water', { color: 0x3d6f86, roughness: 0.15, metalness: 0.2, kind: 'water' });
  kit.solid('tree', { color: 0x4f8a3e, roughness: 0.9 });
  kit.solid('trunk', { color: 0x6b4f35, roughness: 0.9 });
  kit.solid('beacon', { color: 0xff3020, emissive: 0xff2010, night: 3, day: 0.4 });

  // ---- 地面：西側為高雄港水域 ----
  kit.ground(R, 0x8d9088);
  // 水面：以多段長方形近似圓盤西側弓形
  for (let x = -R; x < -150; x += 20) {
    const half = Math.sqrt(Math.max(0, R * R - x * x)) * 0.99;
    kit.box('water', 20.5, 0.5, half * 2, x + 10, 0, 0);
  }
  kit.box('road', 18, 0.6, R * 1.9, -140, 0, 0);          // 沿港道路
  kit.box('road', R * 1.6, 0.6, 22, 40, 0, 90);            // 自強三路（南）
  kit.box('road', 20, 0.6, R * 1.9, 110, 0, 0);            // 東側
  kit.box('plaza', 160, 0.9, 120, -10, 0, 0);

  // ---- 雙腳：各 39 層 ≈ 155 m，中間大型挑空 ----
  const D = 48;              // 進深（南北）
  const legW = 34, gap = 40; // 腳寬、開口寬
  const legX = gap / 2 + legW / 2;
  const legTop = 155;
  for (const sx of [-1, 1]) {
    kit.box('glass85', legW, legTop, D, sx * legX, 0, 0);
    // 外側立面的垂直肋條（加強「腳」的線條）
    for (const dz of [-1, 1]) {
      kit.box('rib85', 3, legTop, 3, sx * (legX + legW / 2 - 1), 0, dz * (D / 2 - 1));
      kit.box('rib85', 3, legTop, 3, sx * (legX - legW / 2 + 1), 0, dz * (D / 2 - 1));
    }
  }
  // 開口頂部的拱樑（「高」字中間的口）
  kit.box('frame85', gap, 8, D - 4, 0, legTop - 8, 0);

  // ---- 合併中段（較寬塊體）----
  const fullW = gap + legW * 2;   // 108 m
  let y = legTop;
  kit.box('frame85', fullW + 2, 2.5, D + 2, 0, y, 0); y += 2.5;
  kit.box('glass85', fullW, 40, D, 0, y, 0); y += 40;

  // ---- 階梯退縮（左右對稱，進深略收）----
  const steps = [
    [86, 46, 34],
    [66, 44, 32],
    [50, 42, 30],
  ];
  for (const [w, d, h] of steps) {
    kit.box('frame85', w + 6, 2, d + 4, 0, y, 0); y += 2;
    kit.box('glass85', w, h, d, 0, y, 0);
    // 兩側角柱
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('rib85', 3, h, 3, sx * (w / 2 - 1), y, sz * (d / 2 - 1));
    y += h;
  }

  // ---- 中央塔（觀景台 ~341 m）----
  kit.box('frame85', 42, 2, 42, 0, y, 0); y += 2;
  const coreTop = 326;
  kit.box('glass85', 36, coreTop - y, 36, 0, y, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    kit.box('rib85', 3.5, coreTop - y, 3.5, sx * 17, y, sz * 17);
  }
  y = coreTop;

  // ---- 金字塔冠頂（至屋頂 347.5 m）----
  kit.box('frame85', 40, 2.5, 40, 0, y, 0); y += 2.5;
  kit.frustum('crown85', 36, 7, 347.5 - y, 0, y, 0);
  y = 347.5;

  // ---- 天線（至 378 m）----
  kit.add('antenna', new THREE.CylinderGeometry(1.6, 2.4, 14, 6), { y: y + 7 });
  kit.add('antenna', new THREE.CylinderGeometry(0.4, 1.2, H - y - 14, 6), { y: y + 14 + (H - y - 14) / 2 });
  kit.add('beacon', new THREE.OctahedronGeometry(1.5), { y: H });
  kit.add('beacon', new THREE.OctahedronGeometry(1.5), { x: -fullW / 2 + 2, y: legTop + 43 });
  kit.add('beacon', new THREE.OctahedronGeometry(1.5), { x: fullW / 2 - 2, y: legTop + 43 });

  // ---- 周邊街廓與樹 ----
  kit.cityBlocks(R, [[-150, 95, -80, 75], [-R, -125, -R, R]], { step: 60, maxH: 60 });
  for (let x = -120; x < R * 0.85; x += 22) {
    if (x > 95 && x < 125) continue;
    kit.tree(x, 72, 8);
    kit.tree(x, 108, 8);
  }
  for (let z = -R * 0.8; z < R * 0.8; z += 26) kit.tree(-128, z, 8);

  return kit.finish('sky85');
}
