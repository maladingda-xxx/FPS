/* ============================================================================
 * 04b · 场景布局、远景、导航网格与寻路
 * ========================================================================== */
const WORLD = {
  playerSpawns: [[0, 0], [4.8, 4.8], [-4.8, 4.8], [4.8, -4.8], [-4.8, -4.8], [0, 5.5], [0, -5.5]],
  enemySpawns: [[-66, 0], [-50, 0], [-32, 0], [32, 0], [50, 0], [66, 0], [0, -66], [0, -46], [0, -30], [0, 30], [0, 46], [0, 66], [-48, 39.6], [-33, 39.2]],
  fireSites: [
    { x: -28, y: 1.35, z: 4.0, scale: 1.5, lightY: 1.5 },
    { x: 21.5, y: 1.32, z: 31.0, scale: 1.38, lightY: 1.5 },
    { x: -16.2, y: 0.85, z: 15.2, scale: 1.0, lightY: 1.2 }
  ],
  chimneys: [{ x: -63.5, y: 29.8, z: -60.5 }, { x: -31.0, y: 33.8, z: -63.0 }],
  barrelSpots: [
    [9.4, 14.6], [-9.4, -15.6], [17.6, -30.2], [-15.2, -24.5], [-15.5, -59.0], [30.5, -27.5], [47.0, -33.5], [25.0, -46.5],
    [33.5, 33.8], [43.5, 18.0], [-41.0, 43.2], [-19.0, 58.0], [5.2, 22.0], [-5.2, -38.0], [-36.0, 15.6], [57.0, 6.6],
    [10.5, 13.7], [8.4, 15.4], [16.8, -31.2], [18.4, -29.2], [32.6, 34.9], [34.4, 32.9], [46.1, -32.8], [-14.2, -23.6], [-40.0, 42.5], [6.1, 21.3]
  ],
  grass: null, distantSmoke: [], skylineMeshes: []
};
let worldExtra = null;   // 非合并物件（招牌、远景）
let navBuilt = false;

function groundBox(b, mat, x1, z1, x2, z2, top, thick = 0.08, uv = 0.2) {
  b.boxB(mat, (x1 + x2) / 2, top - thick, (z1 + z2) / 2, Math.abs(x2 - x1), thick, Math.abs(z2 - z1), { uv, zone: [0, 0] });
}
function paintLine(b, mat, x, z, w, d) { b.box(mat, x, 0.017, z, w, 0.004, d, { uv: 0.5, zone: [x, z] }); }

function layoutGround(b) {
  b.boxB('dirt', 0, -0.34, 0, 184, 0.32, 184, { uv: 0.16, zone: [0, 0] });
  groundBox(b, 'concreteDark', -69, -69, -11.5, -11.5, 0.006, 0.06, 0.17);
  groundBox(b, 'gravel', 11.5, -69, 69.5, -13.4, 0.006, 0.06, 0.2);
  groundBox(b, 'concrete', 11.5, 11.5, 50.5, 50.5, 0.009, 0.06, 0.18);
  groundBox(b, 'sidewalk', -69, 11.5, -11.5, 17.2, 0.066, 0.09, 0.35);
  groundBox(b, 'asphalt', -69.5, 36.5, -11.5, 42.5, 0.015, 0.05, 0.17);
  groundBox(b, 'sidewalk', -69.5, 34.6, -11.5, 36.5, 0.066, 0.09, 0.35);
  groundBox(b, 'sidewalk', -69.5, 42.5, -11.5, 43.6, 0.066, 0.09, 0.35);
  groundBox(b, 'concrete', -47.5, 58.0, -36.5, 66.5, 0.03, 0.06, 0.25);
  groundBox(b, 'concrete', -67, 56.8, -46, 67, 0.02, 0.05, 0.25);

  // 主干道（十字路口）
  groundBox(b, 'asphalt', -8, -74, 8, 74, 0.014, 0.05, 0.14);
  groundBox(b, 'asphalt', -74, -8, -8, 8, 0.014, 0.05, 0.14);
  groundBox(b, 'asphalt', 8, -8, 74, 8, 0.014, 0.05, 0.14);
  for (const sx of [-1, 1]) {
    for (const seg of [[-74, -12], [12, 74]]) groundBox(b, 'sidewalk', sx * 8, seg[0], sx * 11.5, seg[1], 0.066, 0.09, 0.35);
    groundBox(b, 'sidewalk', Math.min(sx * 8, sx * 11.5), Math.min(sx * 8, sx * 11.5), Math.max(sx * 8, sx * 11.5), Math.max(sx * 8, sx * 11.5), 0.066, 0.09, 0.35);
  }
  for (const sz of [-1, 1]) for (const seg of [[-74, -12], [12, 48]]) groundBox(b, 'sidewalk', seg[0], Math.min(sz * 8, sz * 11.5), seg[1], Math.max(sz * 8, sz * 11.5), 0.066, 0.09, 0.35);
  for (const sx of [-1, 1]) {
    b.box('concreteDark', sx * 8.05, 0.045, -43, 0.16, 0.09, 62, { uv: 0.5, zone: [sx * 8, -40] });
    b.box('concreteDark', sx * 8.05, 0.045, 43, 0.16, 0.09, 62, { uv: 0.5, zone: [sx * 8, 40] });
  }
  for (const sz of [-1, 1]) {
    b.box('concreteDark', -41, 0.045, sz * 8.05, 66, 0.09, 0.16, { uv: 0.5, zone: [-40, sz * 8] });
    b.box('concreteDark', 41, 0.045, sz * 8.05, 66, 0.09, 0.16, { uv: 0.5, zone: [40, sz * 8] });
  }
  // 标线
  for (const off of [-0.16, 0.16]) {
    paintLine(b, 'paintYellow', off, -43.5, 0.12, 61); paintLine(b, 'paintYellow', off, 43.5, 0.12, 61);
    paintLine(b, 'paintYellow', -43.5, off, 61, 0.12); paintLine(b, 'paintYellow', 43.5, off, 61, 0.12);
  }
  for (let d = 14; d <= 68; d += 7) {
    for (const s of [-1, 1]) {
      paintLine(b, 'paintWhite', -4, s * d, 0.13, 3); paintLine(b, 'paintWhite', 4, s * d, 0.13, 3);
      paintLine(b, 'paintWhite', s * d, -4, 3, 0.13); paintLine(b, 'paintWhite', s * d, 4, 3, 0.13);
    }
  }
  for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) {
    paintLine(b, 'paintWhite', i * 1.55, s * 10.2, 0.62, 2.9);
    paintLine(b, 'paintWhite', s * 10.2, i * 1.55, 2.9, 0.62);
  }
  for (let x = -64; x <= -18; x += 9) paintLine(b, 'paintWhite', x, 39.5, 3.2, 0.11);
  // 井盖
  for (const [mx, mz] of [[2.6, 12.2], [-3.2, -17], [23, 2.5], [-36, -2.8], [-50, 38.6]]) {
    b.cyl('metalDark', mx, 0.02, mz, 0.44, 0.44, 0.026, 18, { uv: 1 });
    b.torus('metalDark', mx, 0.036, mz, 0.34, 0.022, { rx: Math.PI / 2, ts: 18, rs: 5 });
  }
  // 静态裂纹
  const rng = makeRng(404);
  const cracks = [[0, -3, 6], [-20, -1, 5], [22, 3, 5], [-1, 22, 5], [2, -28, 5.5], [-44, 39.5, 4.5], [40, 0.5, 4.2], [-60, 3, 5], [0, 55, 5], [0, -52, 5], [-56, 37.6, 4], [30, 24, 4], [-34, -38, 5], [40, -33, 4.5], [17, 28, 3.6], [-26, 50, 4]];
  for (const [cx, cz, s] of cracks) b.plane('crackDecal', cx, 0.034, cz, s, s, { rx: -Math.PI / 2, ry: rng() * TAU, uv: 0.5 / s, zone: [cx, cz] });
  // 水洼
  const puddles = [[-3.4, 3.2, 2.2], [4.4, -15.5, 1.7], [-24, 2.2, 2.4], [19, -4.6, 2.1], [-52, 40.6, 2.3], [33.5, 20.5, 1.9], [-2.6, -43, 2.2], [46, -34, 2.6], [-17, 34, 1.6], [3.8, 36, 1.8], [-12.5, 25, 1.5], [12.5, -36, 1.4], [56, 2.4, 1.8], [-58, -3.2, 1.6], [-42, -21, 1.7], [30, 38.5, 1.6]];
  for (const [px, pz, pr] of puddles) b.circle('puddle', px, 0.036, pz, pr, 22, { uv: 0.5, zone: [px, pz] });
}

/* ---------------- 边界围墙 + 带刺铁丝网 ---------------- */
function layoutWalls(b) {
  const H = 4.6, W = 0.75;
  for (const c of [-72, 72]) {
    for (const axis of ['x', 'z']) {
      if (axis === 'x') {
        b.boxB('concrete', 0, 0, c, 144, H, W, { uv: 0.28, zone: [0, c] });
        b.boxB('concreteDark', 0, 0, c, 144, 0.65, W + 0.2, { uv: 0.35, zone: [0, c] });
        b.box('metalDark', 0, H + 0.06, c, 144, 0.14, W + 0.22, { zone: [0, c] });
        for (let x = -72; x <= 72; x += 12) b.boxB('concreteDark', x, 0, c, 0.95, H + 0.45, 0.95, { uv: 0.4, zone: [x, c] });
        for (const [yy, off] of [[H + 0.38, -0.32], [H + 0.64, 0], [H + 0.9, 0.32]]) b.cylBetween('metalDark', -72, yy, c + off, 72, yy, c + off, 0.018, 4);
        for (let x = -71.5; x < 72; x += 1.15) b.torus('metalDark', x, H + 0.64, c + (rngTorus(x) - 0.5) * 0.3, 0.34, 0.016, { ry: Math.PI / 2 + (rngTorus(x + 3) - 0.5) * 0.3, ts: 10, rs: 4, zone: [x, c] });
        addCollider(0, c, 145, 1.0, 6.2, 'concrete', { nav: true });
      } else {
        b.boxB('concrete', c, 0, 0, W, H, 144, { uv: 0.28, zone: [c, 0] });
        b.boxB('concreteDark', c, 0, 0, W + 0.2, 0.65, 144, { uv: 0.35, zone: [c, 0] });
        b.box('metalDark', c, H + 0.06, 0, W + 0.22, 0.14, 144, { zone: [c, 0] });
        for (let z = -72; z <= 72; z += 12) b.boxB('concreteDark', c, 0, z, 0.95, H + 0.45, 0.95, { uv: 0.4, zone: [c, z] });
        for (const [yy, off] of [[H + 0.38, -0.32], [H + 0.64, 0], [H + 0.9, 0.32]]) b.cylBetween('metalDark', c + off, yy, -72, c + off, yy, 72, 0.018, 4);
        for (let z = -71.5; z < 72; z += 1.15) b.torus('metalDark', c + (rngTorus(z) - 0.5) * 0.3, H + 0.64, z, 0.34, 0.016, { ry: (rngTorus(z + 3) - 0.5) * 0.3, ts: 10, rs: 4, zone: [c, z] });
        addCollider(c, 0, 1.0, 145, 6.2, 'concrete', { nav: true });
      }
    }
  }
  if (worldExtra) {
    for (const [sx, sz, ry] of [[-66, -71.4, 0], [66, 71.4, Math.PI], [71.4, -36, -Math.PI / 2], [-71.4, 44, Math.PI / 2]]) {
      addSignMesh(worldExtra, '禁区 · 高压危险', { w: 512, h: 128, bg: '#8a6a10', fg: '#1a1408', borderColor: '#1a1408', seed: 5 }, sx, 2.1, sz, ry, 3.8, 0.95);
    }
  }
}
function rngTorus(v) { return hashInt(Math.floor(v * 10), 77, 909); }

/* ---------------- 工厂区 ---------------- */
function addTriDouble(b, mat, ax, ay, bx, by, cx, cy, ox = 0, oz = 0) {
  for (const rev of [false, true]) {
    const g = new THREE.BufferGeometry();
    const p = rev ? [ax, ay, 0, cx, cy, 0, bx, by, 0] : [ax, ay, 0, bx, by, 0, cx, cy, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
    g.computeVertexNormals();
    if (rev) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
    b.addGeo(mat, sanitizeGeometry(g), ox, 0, oz, 0, 0, 0, 1);
  }
}
function makeChimney(b, x, z, h, rTop, rBase) {
  b.cyl('concreteDark', x, 1.6, z, rBase + 0.45, rBase + 0.7, 3.2, 22, { uv: 0.25 });
  const segs = 4;
  for (let i = 0; i < segs; i++) {
    const t0 = 0.52 + (i / segs) * (h - 0.52), t1 = 0.52 + ((i + 1) / segs) * (h - 0.52);
    const r0 = lerp(rBase, rTop, (t0 - 0.52) / (h - 0.52)), r1 = lerp(rBase, rTop, (t1 - 0.52) / (h - 0.52));
    b.cyl(i === 1 ? 'concrete' : 'concreteDark', x, (t0 + t1) / 2, z, r1, r0, t1 - t0, 22, { uv: 0.25 });
    b.cyl('concreteDark', x, t1, z, r0 + 0.16, r0 + 0.16, 0.22, 22);
  }
  for (let k = 0; k < 2; k++) {
    const yy = h - 2.2 - k * 2.2, rr = lerp(rBase, rTop, (yy - 0.52) / (h - 0.52)) + 0.03;
    b.cyl(k === 0 ? 'paintRed' : 'paintWhite', x, yy, z, rr, rr, 1.05, 22, { open: true, uv: 0.4 });
  }
  b.cyl('metalDark', x, h + 0.35, z, rTop + 0.18, rTop + 0.08, 0.7, 22);
  for (const side of [-0.24, 0.24]) b.cyl('metalDark', x + rBase * 0.86, h / 2 + 0.2, z + 0.9 + side, 0.04, 0.04, h - 0.6, 6);
  for (let yy = 1.2; yy < h - 0.8; yy += 0.55) b.box('metalDark', x + rBase * 0.9, yy, z + 0.95, 0.08, 0.05, 0.56);
  b.torus('metalDark', x, h * 0.72, z, rBase * 0.95, 0.09, { rx: Math.PI / 2, ts: 22 });
  b.torus('metalDark', x, h * 0.72 + 0.95, z, rBase * 0.98, 0.035, { rx: Math.PI / 2, ts: 22 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.box('metalDark', x + Math.cos(a) * rBase * 0.97, h * 0.72 + 0.48, z + Math.sin(a) * rBase * 0.97, 0.055, 0.95, 0.055); }
  b.sphere('lampRed', x, h + 0.85, z, 0.2, 10, 8);
  b.cyl('metalDark', x, h + 0.72, z, 0.05, 0.05, 0.3, 6);
  addCollider(x, z, (rBase + 0.7) * 2, (rBase + 0.7) * 2, h, 'concrete', { nav: true });
}
function makeDecorBarrel(b, x, z, mat = 'contBlue') {
  b.cyl(mat, x, 0.46, z, 0.3, 0.3, 0.9, 14, { uv: 0.6 });
  b.cyl('metalDark', x, 0.31, z, 0.315, 0.315, 0.045, 14);
  b.cyl('metalDark', x, 0.62, z, 0.315, 0.315, 0.045, 14);
  b.cyl('metalDark', x, 0.92, z, 0.3, 0.28, 0.035, 14);
  addCollider(x, z, 0.66, 0.66, 0.93, 'metal', { nav: true });
}

function layoutFactory(b, extra) {
  const fx = -42, fz = -44, fw = 32, fd = 20, H = 8.6;
  b.boxB('brickBrown', fx, 0, fz, fw, H, fd, { uv: 0.26 });
  addCollider(fx, fz, fw + 0.4, fd + 0.4, H + 3.5, 'brick', { nav: true });
  b.boxB('concreteDark', fx, 0, fz, fw + 0.5, 1.25, fd + 0.5, { uv: 0.3 });
  for (let i = 0; i <= 6; i++) {
    const px = fx - fw / 2 + i * (fw / 6);
    b.boxB('concrete', px, 0, fz + fd / 2 + 0.16, 0.62, H, 0.34, { uv: 0.5 });
    b.boxB('concrete', px, 0, fz - fd / 2 - 0.16, 0.62, H, 0.34, { uv: 0.5 });
  }
  b.box('concrete', fx, H - 0.05, fz + fd / 2 + 0.12, fw + 0.4, 0.5, 0.36, { uv: 0.5 });
  b.box('concrete', fx, H - 0.05, fz - fd / 2 - 0.12, fw + 0.4, 0.5, 0.36, { uv: 0.5 });
  // 正面大卷帘门
  for (const sx of [-1, 1]) faceBox(b, 'concreteDark', fx, fz, 0, sx * 2.15, 2.9, fd / 2 + 0.14, 0.45, 5.8, 0.4);
  faceBox(b, 'shutter', fx, fz, 0, -2.15, 2.6, fd / 2 + 0.08, 4.0, 5.2, 0.09, { uv: 0.42 });
  faceBox(b, 'glassBroken', fx, fz, 0, 2.15, 2.6, fd / 2 + 0.04, 4.0, 5.2, 0.06);
  faceBox(b, 'shutter', fx, fz, 0, 2.15, 4.7, fd / 2 + 0.13, 4.0, 1.0, 0.08, { uv: 0.42 });
  faceBox(b, 'concreteDark', fx, fz, 0, 0, 5.55, fd / 2 + 0.22, 5.4, 0.4, 0.55, { uv: 0.5 });
  faceBox(b, 'metalDark', fx, fz, 0, 0, 6.9, fd / 2 + 0.12, 9.4, 0.14, 0.3);
  faceBox(b, 'lampWarm', fx, fz, 0, 0, 6.3, fd / 2 + 0.35, 1.2, 0.14, 0.18);
  // 侧面高窗
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) addWindow(b, fx, fz, side * Math.PI / 2, -fw / 2 + 4.4 + i * 5.8, 6.2, fd / 2, 2.6, 1.55, i % 3 === 0 ? 'broken' : (i % 3 === 1 ? 'glass' : 'boarded'), { frameMat: 'metalDark' });
    for (let i = 0; i < 4; i++) addWindow(b, fx, fz, side * Math.PI / 2, -fw / 2 + 6 + i * 6.6, 3.0, fd / 2, 1.8, 1.3, i === 2 ? 'glass' : 'boarded', { frameMat: 'metalDark' });
  }
  faceBox(b, 'concreteDark', fx, fz, 0, 0, 7.5, fd / 2 + 0.1, 10, 1.1, 0.18);
  if (extra) addSignMesh(extra, '红星重型机械厂', { w: 1024, h: 128, bg: '#3a1510', fg: '#f2d6a0', borderColor: '#f2d6a0', scale: 0.62, seed: 12, sub: 'HONGXING HEAVY MACHINERY · 1984' }, fx, 7.5, fz + fd / 2 + 0.2, 0, 9.6, 0.95);
  // 锯齿屋顶
  const tooth = fw / 4;
  for (let i = 0; i < 4; i++) {
    const x0 = fx - fw / 2 + i * tooth, x1 = x0 + tooth;
    const yLow = H + 0.35, yHigh = H + 3.3, rise = yHigh - yLow, slopeLen = Math.hypot(tooth, rise), ang = Math.atan2(rise, tooth);
    b.box('roofRust', (x0 + x1) / 2, (yLow + yHigh) / 2, fz, slopeLen + 0.15, 0.22, fd + 1.1, { rz: ang, uv: 0.3, zone: [x0, fz] });
    b.box('glassBroken', x1 - 0.1, (H + 0.3 + yHigh) / 2 - 0.2, fz, 0.1, yHigh - H - 0.45, fd - 0.8, { zone: [x1, fz] });
    for (let k = 0; k <= 6; k++) b.box('metalDark', x1 - 0.03, (H + 0.25 + yHigh - 0.15) / 2, fz - fd / 2 + 0.4 + k * (fd - 0.8) / 6, 0.16, yHigh - H - 0.4, 0.13);
    b.box('metalDark', x1 - 0.02, H + 0.22, fz, 0.2, 0.18, fd - 0.6);
    b.box('metalDark', x1 - 0.02, yHigh - 0.12, fz, 0.26, 0.2, fd + 0.8);
    for (const zz of [fz - fd / 2 - 0.04, fz + fd / 2 + 0.04]) addTriDouble(b, 'concreteDark', x0 - fx, H + 0.2, x1 - fx, H + 0.2, x1 - fx, yHigh, fx, zz);
  }
  for (let i = 0; i < 4; i++) {
    const vx = fx - fw / 2 + 4 + i * 8;
    b.box('metalGrey', vx, H + 2.5, fz - 5, 1.6, 0.55, 1.1, { ry: 0.2, uv: 0.6 });
    b.cyl('metalGrey', vx, H + 2.95, fz - 5, 0.42, 0.42, 0.65, 10, { ry: 0.2 });
    b.cone('metalDark', vx, H + 3.38, fz - 5, 0.5, 0.3, 10);
  }
  // 外墙管道与配电箱
  for (const [px, pz, ph] of [[fx - 14.5, fz + fd / 2 + 0.3, 5.2], [fx + 14.6, fz + fd / 2 + 0.3, 4.1]]) {
    b.cyl('metalDark', px, ph / 2 + 0.4, pz, 0.11, 0.11, ph, 8);
    b.box('metalGrey', px + 0.55, 1.7, pz, 0.9, 1.25, 0.32, { uv: 0.7 });
    b.box('metalDark', px + 0.55, 1.7, pz + 0.17, 0.62, 0.85, 0.04);
    b.cyl('metalDark', px + 0.55, 2.95, pz, 0.05, 0.05, 1.4, 6);
  }
  // 附属小屋
  b.boxB('brickRed', fx + 19.5, 0, fz + 5.5, 4.5, 3.3, 4, { uv: 0.4 });
  b.box('concreteDark', fx + 19.5, 3.42, fz + 5.5, 4.9, 0.24, 4.4, { uv: 0.5 });
  b.box('metalDark', fx + 19.5, 1.15, fz + 7.55, 1.0, 2.1, 0.09, { uv: 0.8 });
  addCollider(fx + 19.5, fz + 5.5, 4.7, 4.2, 3.55, 'brick', { nav: true });

  makeChimney(b, -63.5, -60.5, 29.2, 1.45, 2.35);
  makeChimney(b, -31.0, -63.0, 33.2, 1.55, 2.5);

  // 储罐
  makeTank(b, -20.5, -39.0, 3.1, 8.8, { ladderAngle: Math.PI, band: 'paintRed' });
  makeTank(b, -20.3, -50.2, 3.7, 9.8, { ladderAngle: Math.PI + 0.3, band: 'paintYellow' });
  makeTank(b, -20.5, -62.0, 2.7, 8.0, { ladderAngle: Math.PI - 0.2, band: 'paintRed' });
  // 管廊
  const rackX = -24.9;
  for (let z = -63; z <= -29; z += 4.25) {
    b.boxB('concrete', rackX - 0.55, 0, z, 0.34, 4.5, 0.34, { uv: 0.6 });
    b.boxB('concrete', rackX + 0.55, 0, z, 0.34, 4.5, 0.34, { uv: 0.6 });
    b.box('metalDark', rackX, 4.45, z, 1.9, 0.26, 0.3);
    b.box('metalDark', rackX, 3.45, z, 1.7, 0.2, 0.24);
    addCollider(rackX, z, 1.5, 0.42, 4.5, 'concrete', { nav: true });
  }
  for (const [dx, yy, rr, mat] of [[-0.55, 4.76, 0.2, 'steel'], [0, 4.8, 0.24, 'metalGrey'], [0.55, 4.74, 0.17, 'metalDark'], [-0.3, 3.72, 0.15, 'metalGrey'], [0.35, 3.7, 0.13, 'steel']]) {
    b.cyl(mat, rackX + dx, yy, -46, rr, rr, 35, 10, { rx: Math.PI / 2, uv: 0.6 });
  }
  for (const [tx, tz, ty] of [[-20.5, -39, 4.74], [-20.3, -50.2, 4.74], [-20.5, -62, 4.74]]) {
    b.cylBetween('metalGrey', rackX + 0.55, ty, tz, tx - 2.5, ty + 0.4, tz, 0.15, 8);
    b.cyl('metalGrey', tx - 2.5, ty - 0.3, tz, 0.15, 0.15, 0.9, 8);
  }
  // 厂区杂物
  makeCrate(b, -61.5, 0, -37.5, 1.2, 0.2);
  makeCrate(b, -60.2, 0, -37.6, 0.9, -0.1);
  makeCrate(b, -61.4, 1.2, -37.5, 0.8, 0.5);
  makePalletStack(b, -25.5, -30.0, 5, 0.25);
  makeTireStack(b, -59.5, -30.5, 5);
  makeTireStack(b, -62.2, -30.8, 3);
  makeRubble(b, -34, -30.8, 1.5, 14, 71);
  makeRubble(b, -66, -24, 1.3, 12, 72);
  for (const [bx, bz] of [[-60.5, -33.2], [-59.6, -33.7], [-15.8, -44.0], [-16.3, -44.6], [-15.9, -45.2], [-64, -32.5]]) makeDecorBarrel(b, bx, bz, 'contBlue');
  if (extra) {
    addGraffitiPlane(extra, '禁止入内', '#d6c23c', 21, fx + 6.5, 2.1, fz + fd / 2 + 0.36, 0, 4.6, 2.3);
    addGraffitiPlane(extra, '废墟', '#d94a34', 25, -57.62, 2.4, -45.5, Math.PI / 2, 4.2, 2.1);
  }
}

/* ---------------- 集装箱堆场 ---------------- */
function layoutContainers(b, extra) {
  const C20 = 6.06, C40 = 12.19, L20 = 2.62;
  const add40 = (x, z, lvl, mat, ry = 0) => makeContainer(b, x, z, 0.03 + lvl * L20, C40, ry, mat);
  const add20 = (x, z, lvl, mat, ry = 0, flip = false) => makeContainer(b, x, z, 0.03 + lvl * L20, C20, ry, mat, { flip });
  add40(22.5, -19, 0, 'contBlue'); add40(22.5, -19, 1, 'contTeal'); add40(22.5, -19, 2, 'contGreen');
  add20(33.6, -19, 0, 'contOrange');
  add40(43.5, -19, 0, 'contRed'); add40(43.5, -19, 1, 'contOrange');
  add20(54.0, -19, 0, 'contTeal'); add20(54.0, -19, 1, 'contWhite');
  add20(63.5, -19, 0, 'contGrey');
  add40(22.5, -39, 0, 'contGreen'); add40(22.5, -39, 1, 'contRed'); add40(22.5, -39, 2, 'contGrey');
  add20(33.5, -39, 0, 'contBlue');
  add40(43.5, -39, 0, 'contOrange'); add40(43.5, -39, 1, 'contTeal');
  add40(56.5, -39, 0, 'contWhite'); add40(56.5, -39, 1, 'contBlue');
  add40(22.5, -59, 0, 'contRed'); add40(22.5, -59, 1, 'contGrey');
  add20(34.5, -59, 0, 'contOrange'); add20(34.5, -59, 1, 'contGreen');
  add40(45.5, -59, 0, 'contTeal'); add40(45.5, -59, 1, 'contBlue'); add40(45.5, -59, 2, 'contWhite');
  add20(56.5, -59, 0, 'contRed'); add20(56.5, -59, 1, 'contOrange');
  add20(65.2, -62.5, 0, 'contGreen', Math.PI / 2);
  add20(30.5, -29.5, 0, 'contWhite');
  add20(46.5, -29.0, 0, 'contTeal', Math.PI / 2);
  add20(60.0, -29.5, 0, 'contRed');
  add20(26.0, -49.5, 0, 'contBlue');
  add20(40.0, -48.0, 0, 'contGreen');
  add20(52.0, -48.5, 0, 'contOrange');
  add20(64.0, -49.0, 0, 'contBlue');
  add20(18.5, -52.5, 0, 'contGrey', Math.PI / 2);
  addFenceLine(b, 13.0, -67.4, 13.0, -13.2, [[-34, -26]]);
  addFenceLine(b, 13.0, -67.4, 68.8, -67.4, []);
  addFenceLine(b, 68.8, -67.4, 68.8, -13.2, []);
  addFenceLine(b, 13.0, -13.2, 68.8, -13.2, [[36, 44]]);
  makePalletStack(b, 16.2, -16.2, 4, 0.2);
  makePalletStack(b, 38.8, -24.5, 3, 1.1);
  makeCrate(b, 39.6, 0, -24.9, 1.1, 0.3);
  makeTireStack(b, 61.5, -24.0, 4);
  makeTireStack(b, 62.3, -24.8, 2);
  makeRubble(b, 66.6, -53.5, 1.2, 10, 88);
  for (const [x, z, ry] of [[17.5, -44.5, 0.4], [18.4, -45.4, 1.7]]) {
    const ox = 0.36 * Math.sin(ry), oz = 0.36 * Math.cos(ry);
    b.cyl('woodDark', x, 0.78, z, 0.82, 0.82, 0.12, 16, { rx: Math.PI / 2, ry, uv: 0.6 });
    b.cyl('woodDark', x + 2 * ox, 0.78, z + 2 * oz, 0.82, 0.82, 0.12, 16, { rx: Math.PI / 2, ry, uv: 0.6 });
    b.cyl('cable', x + ox, 0.78, z + oz, 0.58, 0.58, 0.68, 14, { rx: Math.PI / 2, ry });
    addCollider(x + ox, z + oz, 1.2, 1.2, 1.56, 'wood', { nav: true });
  }
  if (extra) addSignMesh(extra, '鸿运集装箱码头', { w: 512, h: 128, bg: '#152535', fg: '#ffd28a', borderColor: '#ffd28a', seed: 31, sub: 'CONTAINER DEPOT · 07' }, 36.2, 3.85, -13.05, 0, 4.8, 1.15);
}
/** 链环铁丝网围栏 */
function addFenceLine(b, x1, z1, x2, z2, gaps = []) {
  const alongX = Math.abs(x2 - x1) > 0.01;
  const a0 = alongX ? Math.min(x1, x2) : Math.min(z1, z2), a1 = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
  const fixed = alongX ? z1 : x1, H = 3.05;
  let segs = [[a0, a1]];
  for (const [ga, gb] of gaps) {
    const ns = [];
    for (const [s, e] of segs) { if (gb <= s || ga >= e) { ns.push([s, e]); continue; } if (ga > s) ns.push([s, ga]); if (gb < e) ns.push([gb, e]); }
    segs = ns;
  }
  for (const [s, e] of segs) {
    const len = e - s, mid = (s + e) / 2, cx = alongX ? mid : fixed, cz = alongX ? fixed : mid;
    if (alongX) b.plane('chainlink', cx, H / 2 + 0.08, cz, len, H - 0.15, { uv: 1.15, zone: [cx, cz] });
    else b.plane('chainlink', cx, H / 2 + 0.08, cz, len, H - 0.15, { uv: 1.15, ry: Math.PI / 2, zone: [cx, cz] });
    if (alongX) { b.cyl('metalDark', cx, H + 0.02, cz, 0.045, 0.045, len, 6, { rz: Math.PI / 2 }); b.cyl('metalDark', cx, 0.18, cz, 0.04, 0.04, len, 6, { rz: Math.PI / 2 }); }
    else { b.cyl('metalDark', cx, H + 0.02, cz, 0.045, 0.045, len, 6, { rx: Math.PI / 2 }); b.cyl('metalDark', cx, 0.18, cz, 0.04, 0.04, len, 6, { rx: Math.PI / 2 }); }
    const nP = Math.max(1, Math.round(len / 3.2));
    for (let i = 0; i <= nP; i++) {
      const t = s + (i / nP) * len, px = alongX ? t : fixed, pz = alongX ? fixed : t;
      b.cyl('metalDark', px, H / 2 + 0.15, pz, 0.065, 0.075, H + 0.3, 7);
      b.box('metalDark', px, H + 0.33, pz, 0.15, 0.08, 0.15, { ry: alongX ? 0 : Math.PI / 2 });
    }
    addCollider(cx, cz, alongX ? len : 0.2, alongX ? 0.2 : len, H + 0.05, 'metal', { nav: true });
  }
  for (const [ga, gb] of gaps) for (const t of [ga, gb]) {
    const px = alongX ? t : fixed, pz = alongX ? fixed : t;
    b.boxB('concreteDark', px, 0, pz, 0.55, H + 0.5, 0.55, { uv: 0.5 });
    b.box('paintYellow', px, 1.15, pz, 0.6, 0.16, 0.6);
    addCollider(px, pz, 0.58, 0.58, H + 0.5, 'concrete', { nav: true });
  }
}

/* ---------------- 居民街区 ---------------- */
function layoutResidential(b, extra) {
  const S = SHOP_NAMES;
  makeBuilding(b, extra, { x: -54, z: 24, w: 18, d: 14, floors: 4, wall: 'brickRed', trim: 'concrete', frontRy: Math.PI, storefront: true, shops: [S[0], S[1]], fireEscape: true, tank: true, seed: 11,
    graffiti: { ry: Math.PI / 2, lx: 0, lz: 9.15, text: '危险区', color: '#d8c23a', y: 2.3, w: 4.2, h: 2.1, seed: 5 } });
  makeBuilding(b, extra, { x: -29, z: 24, w: 18, d: 14, floors: 5, wall: 'plasterOchre', trim: 'concrete', frontRy: Math.PI, storefront: true, shops: [S[2], S[3]], fireEscape: false, tank: true, seed: 23,
    graffiti: { ry: -Math.PI / 2, lx: 0, lz: 9.15, text: '别回头', color: '#ff5b8a', y: 2.5, w: 4.4, h: 2.2, seed: 7 } });
  makeBuilding(b, extra, { x: -56, z: 50, w: 20, d: 13, floors: 4, wall: 'brickBrown', trim: 'concreteDark', frontRy: Math.PI, storefront: true, shops: [S[4], S[5]], fireEscape: true, tank: false, seed: 31 });
  makeBuilding(b, extra, { x: -28, z: 50, w: 20, d: 13, floors: 3, wall: 'plasterTeal', trim: 'concrete', frontRy: Math.PI, storefront: true, shops: [S[8], S[7]], fireEscape: false, tank: true, seed: 37,
    graffiti: { ry: Math.PI / 2, lx: 0, lz: 10.15, text: '活着', color: '#7fe0ff', y: 2.1, w: 3.8, h: 1.9, seed: 9 } });
  makeBuilding(b, extra, { x: -42, z: 62, w: 8, d: 6, floors: 1, floorH: 3.6, wall: 'plasterGrey', trim: 'concreteDark', frontRy: Math.PI, storefront: true, shops: [S[10]], tank: false, seed: 43 });
  makeBuilding(b, extra, { x: -61, z: 62, w: 9, d: 8, floors: 1, floorH: 3.4, wall: 'brickRed', trim: 'concreteDark', frontRy: 0, storefront: false, tank: false, seed: 47 });
  makeDumpster(b, -41.6, 34.0, 0.05, 'contGreen');
  makeDumpster(b, -42.9, 43.9, Math.PI / 2 - 0.1, 'contBlue');
  makeTrashBin(b, -47.2, 34.0, false); makeTrashBin(b, -48.2, 34.3, true); makeTrashBin(b, -21.0, 34.1, false);
  makeCrate(b, -39.2, 0, 43.2, 1.0, 0.2); makeCrate(b, -39.1, 1.0, 43.2, 0.85, -0.3); makeCrate(b, -37.6, 0, 43.3, 0.9, 0.5);
  makePalletStack(b, -36.9, 44.4, 4, 0.2);
  makePalletStack(b, -58.8, 34.0, 3, 1.4);
  makeTireStack(b, -13.2, 60.5, 5); makeTireStack(b, -14.0, 61.4, 3); makeTireStack(b, -66.4, 35.6, 4);
  makeRubble(b, -22.5, 61.5, 1.8, 18, 55); makeRubble(b, -35.5, 64.8, 1.3, 12, 56); makeRubble(b, -66.0, 45.2, 1.4, 14, 57);
  for (const [bx, bz, ry] of [[-43.5, 58.8, 0.1], [-38.5, 60.0, 1.4]]) {
    b.box('wood', bx, 0.5, bz, 1.8, 0.08, 0.45, { ry, uv: 0.8 });
    b.box('wood', bx - Math.sin(ry) * 0.2, 0.82, bz - Math.cos(ry) * 0.2, 1.8, 0.45, 0.07, { ry, rx: -0.12, uv: 0.8 });
    for (const k of [-0.72, 0.72]) b.box('metalDark', bx + Math.cos(ry) * k, 0.25, bz - Math.sin(ry) * k, 0.08, 0.5, 0.42, { ry });
  }
  const poles = [-62, -46, -30, -14];
  for (const px of poles) makePowerPole(b, px, 35.2, Math.PI / 2, { transformer: px === -46 });
  for (let i = 0; i < poles.length - 1; i++) {
    const x1 = poles[i], x2 = poles[i + 1];
    for (const [dy, dz] of [[7.9, -0.9], [7.9, 0.9], [7.3, -0.75], [7.3, 0.75]]) addWire(b, x1, dy, 35.2 + dz, x2, dy, 35.2 + dz, 0.7 + Math.abs(dz) * 0.3);
  }
}

/* ---------------- 加油站废墟 ---------------- */
function layoutGasStation(b, extra) {
  const cx = 27, cz = 26;
  b.box('concreteDark', cx, 5.55, cz, 15, 0.45, 10, { uv: 0.4, zone: [cx, cz] });
  b.box('metalGrey', cx, 5.86, cz, 15.3, 0.2, 10.3, { uv: 0.4 });
  for (const sz of [-1, 1]) {
    b.box('paintRed', cx, 5.62, cz + sz * 5.16, 15.36, 0.5, 0.06, { zone: [cx, cz] });
    b.box('paintWhite', cx, 5.34, cz + sz * 5.16, 15.36, 0.16, 0.06, { zone: [cx, cz] });
  }
  for (const sx of [-1, 1]) {
    b.box('paintRed', cx + sx * 7.66, 5.62, cz, 0.06, 0.5, 10.36, { zone: [cx, cz] });
    b.box('paintWhite', cx + sx * 7.66, 5.34, cz, 0.06, 0.16, 10.36, { zone: [cx, cz] });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = cx + sx * 6.2, pz = cz + sz * 3.7;
    b.boxB('concrete', px, 0, pz, 0.62, 5.1, 0.62, { uv: 0.5 });
    b.boxB('paintYellow', px, 0, pz, 0.78, 1.05, 0.78, { uv: 0.6 });
    b.boxB('metalDark', px, 1.05, pz, 0.72, 0.08, 0.72);
    addCollider(px, pz, 0.82, 0.82, 5.2, 'concrete', { nav: true });
  }
  for (const lx of [-4.2, 0, 4.2]) for (const lz of [-2.2, 2.2]) b.box(lx === 0 && lz === 2.2 ? 'lampOff' : 'lampWarm', cx + lx, 5.3, cz + lz, 1.4, 0.06, 0.5);
  b.box('roofRust', 34.2, 4.55, 29.2, 4.6, 0.1, 3.2, { rz: 0.42, rx: 0.15, uv: 0.4 });
  b.box('metalDark', 32.4, 3.9, 28.9, 0.12, 4.0, 0.12, { rz: -0.25 });
  for (const ix of [23.5, 30.5]) {
    b.boxB('concrete', ix, 0, cz + 0.2, 1.25, 0.26, 7.4, { uv: 0.5 });
    b.boxB('paintYellow', ix, 0.26, cz + 0.2, 1.3, 0.045, 7.46);
    addCollider(ix, cz + 0.2, 1.35, 7.5, 1.8, 'concrete', { nav: true });
    for (const [dz, broken] of [[-2.1, false], [2.2, ix > 27]]) {
      const pz = cz + 0.2 + dz;
      if (broken) {
        b.rbox('carWhite', ix + 0.5, 0.7, pz + 0.2, 0.78, 1.5, 0.55, 0.06, { rx: 1.15, rz: 0.3, uv: 0.7 });
        b.box('glassBroken', ix + 0.82, 0.72, pz + 0.42, 0.3, 0.3, 0.04, { rx: 1.15, rz: 0.3 });
      } else {
        b.rbox('carWhite', ix, 1.26, pz, 0.78, 1.62, 0.55, 0.06, { uv: 0.7 });
        b.box('carRed', ix, 1.86, pz, 0.8, 0.24, 0.57);
        b.box('glassBroken', ix, 1.45, pz + 0.285, 0.52, 0.42, 0.03);
        b.box('lampCyan', ix, 1.45, pz + 0.305, 0.38, 0.08, 0.02);
        b.box('metalDark', ix, 1.15, pz - 0.285, 0.5, 0.3, 0.03);
        b.cyl('rubber', ix + 0.45, 1.1, pz - 0.1, 0.035, 0.035, 1.0, 6, { rx: 0.4, rz: 0.3 });
        b.box('paintRed', ix + 0.55, 1.25, pz + 0.18, 0.1, 0.3, 0.14, { rz: 0.4 });
      }
    }
  }
  makeBuilding(b, extra, { x: 28, z: 41.2, w: 16, d: 10, floors: 1, floorH: 4.2, wall: 'plasterGrey', trim: 'concreteDark', frontRy: Math.PI, storefront: true, shops: [SHOP_NAMES[9]], tank: false, seed: 61 });
  b.cyl('metalDark', 22.5, 3.0, 36.9, 0.16, 0.2, 6.0, 8);
  b.cyl('metalDark', 31.8, 3.0, 36.9, 0.16, 0.2, 6.0, 8);
  b.box('metalDark', 27.15, 6.75, 36.9, 10.6, 1.5, 0.3);
  if (extra) {
    addSignMesh(extra, '宏运加油站', { w: 1024, h: 160, bg: '#350e08', fg: '#ffd24a', glow: true, glowColor: '#ff5a2a', glowIntensity: 1.15, flicker: true, flickerSpeed: 2.2, borderColor: '#ffd24a', seed: 77, scale: 0.62, sub: 'HONGYUN PETROL · 92# 95# 0#' }, 27.15, 6.75, 37.07, Math.PI, 10.2, 1.3);
    addSignMesh(extra, '宏运加油站', { w: 1024, h: 160, bg: '#350e08', fg: '#ffd24a', glow: true, glowColor: '#ff5a2a', glowIntensity: 1.15, flicker: true, flickerSpeed: 2.2, borderColor: '#ffd24a', seed: 78, scale: 0.62, sub: 'HONGYUN PETROL' }, 27.15, 6.75, 36.73, 0, 10.2, 1.3);
  }
  b.boxB('concreteDark', 16.0, 0, 15.6, 1.1, 0.5, 1.1, { uv: 0.5 });
  b.boxB('metalDark', 16.0, 0.5, 15.6, 0.36, 5.3, 0.36, { uv: 0.6 });
  b.box('metalDark', 16.0, 6.2, 15.6, 2.9, 2.0, 0.34);
  b.box('paintRed', 16.0, 7.25, 15.6, 3.0, 0.3, 0.38);
  addCollider(16.0, 15.6, 1.1, 1.1, 7.2, 'metal', { nav: true });
  if (extra) {
    addSignMesh(extra, '今日油价', { w: 512, h: 128, bg: '#14100c', fg: '#ffd24a', glow: true, glowColor: '#ffb43a', glowIntensity: 1.0, borderColor: '#ffd24a', seed: 79, scale: 0.5 }, 16.0, 6.65, 15.79, 0, 2.65, 0.68);
    addSignMesh(extra, '92# 7.85  95# 8.42', { w: 512, h: 128, bg: '#14100c', fg: '#ff7a4a', glow: true, glowColor: '#ff5a2a', glowIntensity: 1.1, borderColor: '#ff7a4a', seed: 80, scale: 0.36 }, 16.0, 5.85, 15.79, 0, 2.65, 0.68);
    addSignMesh(extra, '今日油价', { w: 512, h: 128, bg: '#14100c', fg: '#ffd24a', glow: true, glowColor: '#ffb43a', glowIntensity: 1.0, borderColor: '#ffd24a', seed: 81, scale: 0.5 }, 16.0, 6.65, 15.41, Math.PI, 2.65, 0.68);
  }
  makeDecorBarrel(b, 44.2, 41.5, 'carRed'); makeDecorBarrel(b, 44.9, 42.1, 'contBlue'); makeDecorBarrel(b, 44.4, 42.8, 'carRed');
  makeTireStack(b, 47.0, 46.2, 6); makeTireStack(b, 43.5, 47.5, 3);
  makeCrate(b, 44.3, 0, 22.4, 1.15, 0.3); makeCrate(b, 45.3, 0, 23.2, 0.9, -0.2);
  makePalletStack(b, 41.2, 15.4, 4, 0.3);
  makeRubble(b, 40.0, 33.8, 1.9, 20, 91); makeRubble(b, 17.0, 45.5, 1.5, 14, 92);
  makeTrashBin(b, 21.0, 44.0, true);
  if (extra) addGraffitiPlane(extra, '别放弃', '#ffd25a', 31, 36.02, 2.2, 43.0, Math.PI / 2, 4.2, 2.1);
}

/* ---------------- 路口、车辆与街道设施 ---------------- */
function layoutIntersection(b, extra) {
  for (const x of [-4.8, -2.1, 0.6]) makeBarrier(b, x, -14.2, 0.06);
  for (const x of [-0.6, 2.1, 4.8]) makeBarrier(b, x, 14.2, -0.06);
  for (const z of [-4.8, -2.1, 0.6]) makeBarrier(b, 14.2, z, Math.PI / 2 + 0.05);
  for (const z of [-0.6, 2.1, 4.8]) makeBarrier(b, -14.2, z, Math.PI / 2 - 0.05);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    makeSandbagWall(b, sx * 12.8, sz * 12.6, 0.1 * sx, 6, 3, { seed: 100 + sx * 3 + sz });
    makeSandbagWall(b, sx * 10.9, sz * 9.7, Math.PI / 2 - 0.15 * sx, 4, 2, { seed: 120 + sx * 3 + sz });
    makeCrate(b, sx * 15.3, 0, sz * 14.6, 0.95, 0.3 * sx);
  }
  makeSandbagWall(b, 6.8, 6.4, 0.6, 4, 2, { seed: 141 });
  makeCrate(b, 7.6, 0, 4.9, 0.85, 0.4);
  makeBarrier(b, -6.4, -5.8, 0.75, 2.2);
  makeCar(b, 3.6, -25.5, 0.07, { mat: 'carBlue' });
  makeCar(b, -3.5, 29.0, -0.05, { mat: 'carGrey', missingWheel: true });
  makeCar(b, 27.0, -4.0, Math.PI / 2 + 0.07, { mat: 'carGreen' });
  makeCar(b, 52.0, 4.0, Math.PI / 2 + 0.16, { mat: 'carRed', taxi: true });
  makeCar(b, -53.0, -3.9, Math.PI / 2 - 0.08, { mat: 'carWhite' });
  makeCar(b, 2.6, 54.0, 0.04, { mat: 'carTaxi', taxi: true });
  makeCar(b, -28.0, 4.0, Math.PI / 2 - 0.1, { burnt: true });
  makeCar(b, 21.5, 31.0, 0.62, { burnt: true });
  makeCar(b, 39.0, 22.0, 2.1, { mat: 'carGrey' });
  makeCar(b, -52.0, 39.5, Math.PI / 2, { mat: 'carBlue' });
  makeCar(b, -24.0, 39.3, Math.PI / 2 + 0.08, { mat: 'carGrey', missingWheel: true });
  for (const [dx, dz, mat] of [[0, 0, 'charred'], [0.62, 0.18, 'charred'], [0.25, 0.58, 'carRed']]) {
    b.cyl(mat, -16.2 + dx, 0.45, 15.2 + dz, 0.3, 0.3, 0.9, 14, { uv: 0.6 });
    b.cyl('metalDark', -16.2 + dx, 0.62, 15.2 + dz, 0.315, 0.315, 0.04, 14);
    b.cyl('metalDark', -16.2 + dx, 0.91, 15.2 + dz, 0.3, 0.28, 0.035, 14);
  }
  addCollider(-15.9, 15.45, 1.35, 1.1, 0.94, 'metal', { nav: true });
  if (extra) addSignMesh(extra, '路口便利店 →', { w: 512, h: 128, bg: '#152535', fg: '#8fe6ff', glow: true, glowColor: '#43d8ff', glowIntensity: 1.2, flicker: true, seed: 44 }, 11.75, 3.2, -12.0, -Math.PI / 2, 2.4, 0.6);
}
function makeBusStop(b, x, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const lb = (mat, cy, lx, lz, w, h, d, o = {}) => { const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c; b.box(mat, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) }); };
  for (const lx of [-1.9, 1.9]) lb('metalDark', 1.3, lx, -0.45, 0.09, 2.6, 0.09);
  lb('metalDark', 2.56, 0, 0, 4.2, 0.1, 1.25, { rx: 0.06 });
  lb('contTeal', 2.5, 0, 0, 4.0, 0.14, 1.1);
  lb('metalDark', 1.45, 0, -0.55, 3.5, 1.9, 0.1);
  lb('glassBroken', 1.45, 0, -0.49, 3.2, 1.6, 0.03);
  lb('woodDark', 0.48, 0, -0.1, 2.4, 0.08, 0.42);
  for (const lx of [-0.95, 0.95]) lb('metalDark', 0.24, lx, -0.1, 0.07, 0.48, 0.4);
  addCollider(x, z, 4.0 * Math.abs(c) + 1.2 * Math.abs(s), 4.0 * Math.abs(s) + 1.2 * Math.abs(c), 2.6, 'metal', { nav: true });
}
function layoutRoadside(b, extra) {
  const zP = 12.05, xsE = [-66, -48, -30, -12, 14, 32, 50, 66];
  for (const px of xsE) makePowerPole(b, px, zP, Math.PI / 2, { transformer: px === -30 || px === 32 });
  for (let i = 0; i < xsE.length - 1; i++) {
    const x1 = xsE[i], x2 = xsE[i + 1];
    for (const [dy, dz] of [[7.9, -0.95], [7.9, 0.95], [7.3, -0.8], [7.3, 0.8], [7.0, 0]]) addWire(b, x1, dy, zP + dz, x2, dy, zP + dz, 0.85 + Math.abs(dz) * 0.35);
  }
  const xP = -11.85, zsE = [-66, -48, -30, 30, 48, 64];
  for (const pz of zsE) makePowerPole(b, xP, pz, 0, { transformer: pz === -48 });
  for (let i = 0; i < zsE.length - 1; i++) {
    if (zsE[i] === -30 && zsE[i + 1] === 30) continue;
    for (const [dy, dx] of [[7.9, -0.9], [7.9, 0.9], [7.3, -0.75], [7.3, 0.75]]) addWire(b, xP + dx, dy, zsE[i], xP + dx, dy, zsE[i + 1], 0.9);
  }
  addWire(b, -11.85, 7.9, -30, -11.85, 7.9, 30, 2.6, 0.028);
  const lamps = [[-46, -10.2, 0], [-22, -10.2, 0], [22, 10.2, Math.PI], [46, 10.2, Math.PI], [26, -10.2, 0], [-36, 10.2, Math.PI], [10.2, -34, Math.PI / 2], [-10.2, 34, -Math.PI / 2], [10.2, 52, Math.PI / 2], [-10.2, -52, -Math.PI / 2], [-56, 34.9, -Math.PI / 2], [-30, 44.3, Math.PI / 2]];
  let li = 0;
  for (const [lx, lz, ry] of lamps) makeStreetLamp(b, lx, lz, ry, li++ !== 5 && li !== 9);
  for (const [sx, sz] of [[-1, -1], [1, 1]]) {
    const tx = sx * 10.9, tz = sz * 14.6;
    b.cyl('metalDark', tx, 2.9, tz, 0.08, 0.11, 5.8, 8);
    b.box('metalDark', tx, 5.6, tz + sz * 0.9, 0.32, 0.95, 0.34);
    b.box(sz > 0 ? 'lampRed' : 'lampOff', tx, 5.85, tz + sz * 1.08, 0.16, 0.16, 0.04);
    b.box('lampOff', tx, 5.58, tz + sz * 1.08, 0.16, 0.16, 0.04);
    b.box('lampOff', tx, 5.32, tz + sz * 1.08, 0.16, 0.16, 0.04);
    addCollider(tx, tz, 0.3, 0.3, 5.8, 'metal', { nav: false });
  }
  makeBusStop(b, 17.4, -10.35, Math.PI);
  makeBusStop(b, -33.5, 10.45, 0);
  makeTrashBin(b, 19.4, 10.6, false);
  makeCrate(b, -19.2, 0, -16.2, 1.0, 0.3); makeCrate(b, -18.2, 0, -16.6, 0.8, -0.2);
  makePalletStack(b, 16.6, 12.6, 4, 0.2);
  makeTireStack(b, 61.5, -10.2, 4);
  makeRubble(b, -17.2, -30.5, 1.6, 15, 131);
  makeRubble(b, 19.8, 48.0, 1.4, 13, 132);
  b.cyl('metalDark', -10.9, 1.7, -10.9, 0.05, 0.06, 3.4, 6);
  if (extra) addSignMesh(extra, '← 工业区    居民区 →', { w: 512, h: 128, bg: '#14351f', fg: '#f0f2e8', borderColor: '#f0f2e8', seed: 15, scale: 0.42 }, -10.9, 3.6, -10.9, 0.78, 2.8, 0.7);
}

/* ---------------- 远景城市剪影与烟柱 ---------------- */
function layoutBackdrop(scene) {
  const grp = new THREE.Group(); grp.name = 'backdrop'; scene.add(grp);
  const mk = (tex, x, z, ry) => {
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, color: 0xc6b0a3, toneMapped: true, opacity: 0.93 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(440, 82), mat);
    m.position.set(x, 33, z); m.rotation.y = ry; m.renderOrder = -5; m.userData.noAO = true; grp.add(m);
    WORLD.skylineMeshes.push(m);
  };
  mk(TEX.skylineA, 0, -180, 0); mk(TEX.skylineB, 180, 0, -Math.PI / 2); mk(TEX.skylineA, 0, 180, Math.PI); mk(TEX.skylineB, -180, 0, Math.PI / 2);
  const cols = [[-125, -115, 86, 1.0], [118, -132, 96, 1.1], [142, 78, 80, 0.9], [-108, 128, 74, 0.85], [30, -156, 90, 1.0]];
  let ci = 0;
  for (const [x, z, h, sc] of cols) {
    const grpC = new THREE.Group(); grpC.position.set(x, -2, z);
    const tex = ci % 2 === 0 ? TEX.smokeColA : TEX.smokeColB;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.34, color: 0xa89488 });
    for (const a of [0, Math.PI / 2]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(27 * sc, h * sc), mat);
      m.position.y = h * sc / 2; m.rotation.y = a; m.userData.noAO = true; grpC.add(m);
    }
    grp.add(grpC);
    WORLD.distantSmoke.push({ grp: grpC, baseX: x, phase: ci * 1.7, mat, baseOpacity: 0.34 });
    ci++;
  }
}

/* ---------------- 枯草（InstancedMesh，alphaTest，不参与 AO） ---------------- */
function buildGrass(scene) {
  const g1 = new THREE.PlaneGeometry(0.9, 0.75); g1.translate(0, 0.375, 0);
  const g2 = g1.clone(); g2.rotateY(Math.PI / 2);
  const geo = BufferGeometryUtils.mergeGeometries([sanitizeGeometry(g1), sanitizeGeometry(g2)], false);
  const MAXG = 520;
  const mesh = new THREE.InstancedMesh(geo, MAT.grass, MAXG);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
  const rng = makeRng(5353);
  const zones = [[-66, -12, -66, -12, 170], [-66, -12, 12, 66, 170], [12, 68, 12, 66, 70], [12, 68, -66, -14, 80]];
  let count = 0;
  for (const [x1, x2, z1, z2, want] of zones) {
    let tries = 0, placed = 0;
    while (placed < want && tries < want * 8 && count < MAXG) {
      tries++;
      const x = lerp(x1, x2, rng()), z = lerp(z1, z2, rng());
      if (Math.abs(x) < 12.5 || Math.abs(z) < 12.5) continue;
      let bad = false;
      for (const c of COLLIDERS) { if (c.nav && x > c.minX - 0.4 && x < c.maxX + 0.4 && z > c.minZ - 0.4 && z < c.maxZ + 0.4) { bad = true; break; } }
      if (bad) continue;
      if (x > 12 && x < 50 && z > 12 && z < 50) continue;
      if (x < -12 && z > 36 && z < 43) continue;
      const s = 0.55 + rng() * 0.85;
      _e1.set(0, rng() * TAU, 0, 'YXZ'); _q1.setFromEuler(_e1);
      _m1.compose(_v1.set(x, 0.0, z), _q1, _v2.set(s, s * (0.8 + rng() * 0.5), s));
      mesh.setMatrixAt(count, _m1);
      const tint = new THREE.Color().setHSL(0.1 + rng() * 0.06, 0.25 + rng() * 0.15, 0.42 + rng() * 0.18);
      mesh.setColorAt(count, tint);
      count++; placed++;
    }
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);
  WORLD.grass = mesh;
}

/* ============================================================================
 * 导航网格与 A* 寻路
 * ========================================================================== */
const NAV = { min: -72, cell: 1.5, n: 96, blocked: new Uint8Array(96 * 96), cover: [] };
const navIdx = (ix, iz) => iz * NAV.n + ix;
function navCellOf(x, z) { return [clamp(Math.floor((x - NAV.min) / NAV.cell), 0, NAV.n - 1), clamp(Math.floor((z - NAV.min) / NAV.cell), 0, NAV.n - 1)]; }
function navCenter(ix, iz) { return [NAV.min + (ix + 0.5) * NAV.cell, NAV.min + (iz + 0.5) * NAV.cell]; }
function navBlockedAt(x, z) { const [ix, iz] = navCellOf(x, z); return NAV.blocked[navIdx(ix, iz)] === 1; }
function navCanWalk(x, z) { if (Math.abs(x) > 70.2 || Math.abs(z) > 70.2) return false; return !navBlockedAt(x, z); }

function buildNavGrid() {
  const N = NAV.n;
  NAV.blocked.fill(0);
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const [x, z] = navCenter(ix, iz);
    let b = (Math.abs(x) > 70.0 || Math.abs(z) > 70.0);
    if (!b) {
      for (let i = 0; i < COLLIDERS.length; i++) {
        const c = COLLIDERS[i];
        if (!c.alive || !c.nav) continue;
        if (c.maxY - c.minY < 0.45) continue;
        if (x > c.minX - 0.62 && x < c.maxX + 0.62 && z > c.minZ - 0.62 && z < c.maxZ + 0.62) { b = true; break; }
      }
    }
    NAV.blocked[navIdx(ix, iz)] = b ? 1 : 0;
  }
  NAV.cover = [];
  for (let iz = 1; iz < N - 1; iz++) for (let ix = 1; ix < N - 1; ix++) {
    if (NAV.blocked[navIdx(ix, iz)]) continue;
    let near = false;
    for (let dz = -1; dz <= 1 && !near; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      if (NAV.blocked[navIdx(ix + dx, iz + dz)]) { near = true; break; }
    }
    if (near) { const [x, z] = navCenter(ix, iz); NAV.cover.push({ x, z }); }
  }
  navBuilt = true;
}
function nearestFreeCell(x, z) {
  const [ix0, iz0] = navCellOf(x, z);
  if (!NAV.blocked[navIdx(ix0, iz0)]) return [ix0, iz0];
  for (let r = 1; r <= 9; r++) {
    let best = null, bestD = 1e9;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const ix = ix0 + dx, iz = iz0 + dz;
      if (ix < 0 || iz < 0 || ix >= NAV.n || iz >= NAV.n) continue;
      if (NAV.blocked[navIdx(ix, iz)]) continue;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = [ix, iz]; }
    }
    if (best) return best;
  }
  return null;
}
class MinHeap {
  constructor() { this.a = []; }
  push(f, idx) { const a = this.a; a.push([f, idx]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}
/** 网格 A*（8 方向，禁止穿角）；返回平滑后的路径点 [{x,z},...]（不含起点） */
function findPath(sx, sz, tx, tz) {
  if (!navBuilt) return [];
  const s = nearestFreeCell(sx, sz), t = nearestFreeCell(tx, tz);
  if (!s || !t) return [];
  const N = NAV.n, blocked = NAV.blocked;
  const start = navIdx(s[0], s[1]), goal = navIdx(t[0], t[1]);
  if (start === goal) return [{ x: tx, z: tz }];
  const g = new Float32Array(N * N).fill(Infinity);
  const came = new Int32Array(N * N).fill(-1);
  const closed = new Uint8Array(N * N);
  const heap = new MinHeap();
  g[start] = 0; heap.push(0, start);
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  let found = false, guard = 0;
  while (heap.size > 0 && guard++ < 30000) {
    const top = heap.pop(); const cur = top[1];
    if (closed[cur]) continue; closed[cur] = 1;
    if (cur === goal) { found = true; break; }
    const cx = cur % N, cz = (cur / N) | 0;
    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
      const ni = navIdx(nx, nz);
      if (blocked[ni] || closed[ni]) continue;
      if (dx !== 0 && dz !== 0) { if (blocked[navIdx(cx + dx, cz)] || blocked[navIdx(cx, cz + dz)]) continue; }
      const ng = g[cur] + cost;
      if (ng < g[ni]) {
        g[ni] = ng; came[ni] = cur;
        const hx = Math.abs(nx - t[0]), hz = Math.abs(nz - t[1]);
        heap.push(ng + ((hx + hz) + (1.4142 - 2) * Math.min(hx, hz)) * 1.001, ni);
      }
    }
  }
  if (!found) return [];
  const cells = []; let c = goal, safety = 0;
  while (c !== -1 && safety++ < 20000) { cells.push(c); if (c === start) break; c = came[c]; }
  cells.reverse();
  const pts = cells.map(idx => { const [x, z] = navCenter(idx % N, (idx / N) | 0); return { x, z }; });
  if (t[0] === nearestFreeCell(tx, tz)[0] && t[1] === nearestFreeCell(tx, tz)[1]) pts[pts.length - 1] = { x: tx, z: tz };
  const out = []; let i = 0;
  while (i < pts.length - 1) {
    let j = Math.min(pts.length - 1, i + 14);
    for (; j > i + 1; j--) if (navLineFree(pts[i].x, pts[i].z, pts[j].x, pts[j].z)) break;
    out.push(pts[j]); i = j;
  }
  if (out.length === 0) out.push(pts[pts.length - 1]);
  return out.slice(1);
}
function navLineFree(x1, z1, x2, z2) {
  const d = Math.hypot(x2 - x1, z2 - z1); const steps = Math.ceil(d / 0.6);
  for (let i = 1; i < steps; i++) { const t = i / steps; if (!navCanWalk(lerp(x1, x2, t), lerp(z1, z2, t))) return false; }
  return true;
}

/* ============================================================================
 * 世界总装
 * ========================================================================== */
async function buildWorld(scene, onProgress) {
  COLLIDERS.length = 0;
  SIGN_MATS.length = 0; SIGN_SEQ = 0;
  WORLD.distantSmoke.length = 0; WORLD.skylineMeshes.length = 0;
  STATS.staticDraws = 0; STATS.staticTris = 0;
  worldExtra = new THREE.Group(); worldExtra.name = 'signs'; scene.add(worldExtra);
  const b = new WorldBuilder();
  const steps = [
    ['铺设道路与地面', () => layoutGround(b)],
    ['竖起边界围墙', () => layoutWalls(b)],
    ['建造工厂区', () => layoutFactory(b, worldExtra)],
    ['堆放集装箱', () => layoutContainers(b, worldExtra)],
    ['建造居民街区', () => layoutResidential(b, worldExtra)],
    ['搭建加油站废墟', () => layoutGasStation(b, worldExtra)],
    ['布置路口工事与街道', () => { layoutIntersection(b, worldExtra); layoutRoadside(b, worldExtra); }]
  ];
  for (let i = 0; i < steps.length; i++) {
    onProgress?.(i / steps.length * 0.8, steps[i][0]);
    steps[i][1]();
    await nextFrame();
  }
  onProgress?.(0.82, '合并静态几何…');
  await nextFrame();
  b.build(scene);
  onProgress?.(0.88, '生成远景与植被…');
  layoutBackdrop(scene);
  buildGrass(scene);
  await nextFrame();
  onProgress?.(0.94, '构建导航网格…');
  buildNavGrid();
  await nextFrame();
  onProgress?.(1, '场景搭建完成');
}
