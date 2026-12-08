// 台中七期重劃區高樓群（最高 225 m）程序化低多邊形模型
// 位置依 docs/data-research.md §3.3 的相對方位壓縮排列（西：NTC；北偏西：台中商銀；東北：聯聚中雍；
// 南：豐邑雙塔）。富邦新市政、聯聚瑞和、富宇東方之冠無座標，為補位推估，並避開預設鏡頭視線。

export function buildTaichung7(THREE, kit) {
  const H = 225, R = H * 0.9;
  kit.glass('glassTCB', { color: 0x8fc0d8, roughness: 0.25, metalness: 0.35, winW: 3.0, floorH: 4.6 });
  kit.glass('glassBox', { color: 0xbfe6f2, roughness: 0.15, metalness: 0.3, winW: 4, floorH: 4, night: 1.4 });
  kit.glass('glassLM', { color: 0x7f8f9e, roughness: 0.3, metalness: 0.3, winW: 3.0, floorH: 4.0 });
  kit.glass('glassA', { color: 0x9aa9b4, roughness: 0.35, metalness: 0.25, winW: 3.2, floorH: 4.2 });
  kit.glass('glassB', { color: 0xc9c2b4, roughness: 0.6, metalness: 0.1, winW: 3.4, floorH: 3.6, night: 0.9 });
  kit.glass('glassC', { color: 0x6f8798, roughness: 0.3, metalness: 0.3, winW: 3.2, floorH: 4.3 });
  kit.solid('frameT', { color: 0x5e6b76, roughness: 0.5, metalness: 0.3 });
  kit.solid('white', { color: 0xe4e2dc, roughness: 0.6 });
  kit.solid('crownT', { color: 0xa9b4bd, roughness: 0.4, metalness: 0.5, emissive: 0xfff1cc, night: 0.5 });
  kit.glass('city', { color: 0xb8b1a5, roughness: 0.8, metalness: 0.05, winW: 3.5, floorH: 3.4, night: 0.5 });
  kit.solid('road', { color: 0x4a4d52, roughness: 0.9, kind: 'road' });
  kit.solid('park', { color: 0x6f9a55, roughness: 0.95, kind: 'park' });
  kit.solid('tree', { color: 0x4f8a3e, roughness: 0.9 });
  kit.solid('trunk', { color: 0x6b4f35, roughness: 0.9 });
  kit.solid('beacon', { color: 0xff3020, emissive: 0xff2010, night: 3, day: 0.4 });

  kit.ground(R, 0x8b8f87);

  // ---- 道路格網（七期為棋盤街廓）與綠帶 ----
  for (const z of [-140, -35, 50, 145]) kit.box('road', R * 1.95, 0.5, 12, 0, 0, z);
  for (const x of [-175, -100, 85, 180]) kit.box('road', 12, 0.5, R * 1.95, x, 0, 0);
  kit.box('park', 26, 0.8, R * 1.6, -10, 0, 10, 0.35);       // 草悟道式的帶狀綠園道（斜向）
  kit.box('park', 120, 0.8, 70, 25, 0, -2);                    // 市政公園
  for (let i = -6; i <= 6; i++) {
    const t = i * 24;
    kit.tree(-10 + Math.sin(0.35) * t + 6, 10 + Math.cos(0.35) * t, 7);
    kit.tree(-10 + Math.sin(0.35) * t - 6, 10 + Math.cos(0.35) * t + 4, 6);
  }
  for (let i = 0; i < 14; i++) kit.tree(-30 + kit.rng() * 110, -30 + kit.rng() * 56, 6);

  // ---- 台中商銀新總行（225 m）：水晶切面雙塔 + 懸浮玻璃盒 ----
  {
    const cx = -60, cz = -88, gap = 22, dia = 34, top = 205;
    for (const s of [-1, 1]) {
      const x = cx + s * (gap / 2 + dia / 2);
      kit.frustum('glassTCB', dia, dia * 0.94, top, x, 0, cz, 8, Math.PI / 8);
      // 水晶狀斜切冠頂
      kit.frustum('crownT', dia * 0.94, dia * 0.3, H - top, x + s * 3, top, cz, 8, Math.PI / 8);
      kit.add('frameT', new THREE.CylinderGeometry(dia * 0.49, dia * 0.49, 2, 8), { x, y: top, z: cz, ry: Math.PI / 8 });
      kit.add('beacon', new THREE.OctahedronGeometry(1.3), { x: x + s * 3, y: H + 0.5, z: cz });
    }
    for (const [y, h] of [[52, 12], [108, 14], [160, 12], [192, 10]]) {
      kit.box('glassBox', gap + 14, h, 24, cx, y, cz);
      kit.box('frameT', gap + 16, 1.2, 25, cx, y - 1.2, cz);
    }
  }

  // ---- 聯聚中雍 The Landmark（192 m）：四角圓弧的細長板樓 ----
  {
    const x = 118, z = -62;
    kit.roundedSlab('glassLM', 52, 22, 9, 186, x, 0, z, -0.25);
    kit.roundedSlab('frameT', 50, 20, 8, 6, x, 186, z, -0.25);
    kit.add('beacon', new THREE.OctahedronGeometry(1.2), { x, y: 192.5, z });
  }

  // ---- 國家商貿中心 NTC（165.65 m，尖頂 169.6）：矩形板樓 ----
  {
    const x = -150, z = 5;
    kit.box('glassC', 26, 160, 60, x, 0, z, 0.05);
    kit.box('frameT', 28, 5.6, 62, x, 160, z, 0.05);
    kit.add('crownT', new THREE.CylinderGeometry(0.4, 1.4, 10, 6), { x, y: 170.6, z });
  }

  // ---- 豐邑 A8 市政核心 Global Strategy Center（169.5 m）----
  {
    const x = -62, z = 78;
    kit.box('glassA', 34, 160, 40, x, 0, z);
    kit.box('frameT', 30, 9.5, 36, x, 160, z);
    kit.box('white', 34, 1.5, 40, x, 158.5, z);
  }

  // ---- 豐邑市政都心廣場 City Center Plaza（161.3 m，尖頂 176.3 m）----
  {
    const x = -18, z = 104;
    kit.box('glassA', 34, 152, 34, x, 0, z);
    kit.frustum('white', 34, 26, 9.3, x, 152, z);
    kit.frustum('crownT', 18, 2, 15, x, 161.3, z);
  }

  // ---- 補位住宅塔（位置推估）----
  // 聯聚瑞和 Plato Palace（172.8 m）：方塔 + 方錐冠
  {
    const x = 92, z = -150;
    kit.box('glassB', 30, 160, 30, x, 0, z);
    kit.frustum('crownT', 30, 6, 12.8, x, 160, z);
  }
  // 富邦新市政 Taichung Condominium Tower（165.3 m）：階梯冠
  {
    const x = -128, z = 88;
    kit.box('glassB', 28, 150, 36, x, 0, z);
    kit.box('white', 22, 8, 30, x, 150, z);
    kit.box('white', 14, 7.3, 22, x, 158, z);
  }
  // 富宇東方之冠 Oriental Crown（165.2 m）：頂部皇冠框架
  {
    const x = 158, z = 40;
    kit.roundedSlab('glassA', 32, 32, 6, 152, x, 0, z, 0, 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      kit.box('crownT', 3, 13.2, 3, x + Math.sin(a) * 13, 152, z + Math.cos(a) * 13);
    }
    kit.add('crownT', new THREE.TorusGeometry(13.5, 1.2, 4, 8), { x, y: 164, z, rx: Math.PI / 2, rz: Math.PI / 8 });
  }

  // ---- 台中市政府（低矮參考地景）----
  kit.box('white', 70, 32, 40, 45, 0, -10, 0.1);
  kit.box('frameT', 84, 2.5, 50, 45, 32, -10, 0.1);

  // ---- 低矮街廓 ----
  kit.cityBlocks(R, [
    [-95, -20, -120, -55], [90, 145, -90, -35], [-170, -130, -30, 40], [-90, 10, 50, 135],
    [70, 115, -170, -130], [-150, -105, 65, 110], [135, 180, 18, 62], [-40, 120, -45, 35],
  ], { step: 46, maxH: 45, minH: 8 });

  return kit.finish('taichung7');
}
