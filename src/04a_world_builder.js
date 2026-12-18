/* ============================================================================
 * 04a · 场景搭建：静态几何合并器与物件生成器
 * ========================================================================== */
const STATS = { staticDraws: 0, staticTris: 0 };

class WorldBuilder {
  constructor() { this.buckets = new Map(); this.count = 0; }
  _zone(x, z) {
    const zx = clamp(Math.floor((x + 75) / 75), 0, 1), zz = clamp(Math.floor((z + 75) / 75), 0, 1);
    return zx + zz * 2;
  }
  _pushRaw(mat, g, x, y, z, rx = 0, ry = 0, rz = 0, zoneRef) {
    _e1.set(rx, ry, rz, 'YXZ');
    _q1.setFromEuler(_e1);
    _m1.compose(_v1.set(x, y, z), _q1, _v2.set(1, 1, 1));
    g.applyMatrix4(_m1);
    const zx = zoneRef ? zoneRef[0] : x, zz = zoneRef ? zoneRef[1] : z;
    const key = mat + '|' + this._zone(zx, zz);
    let arr = this.buckets.get(key);
    if (!arr) { arr = []; this.buckets.set(key, arr); }
    arr.push(g); this.count++;
  }
  box(mat, cx, cy, cz, w, h, d, opt = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    uvBoxGeo(g, w, h, d, opt.uv ?? 0.45);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx, opt.ry, opt.rz, opt.zone);
    return this;
  }
  boxB(mat, cx, yBase, cz, w, h, d, opt = {}) { return this.box(mat, cx, yBase + h / 2, cz, w, h, d, opt); }
  rbox(mat, cx, cy, cz, w, h, d, r = 0.08, opt = {}) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
    uvBoxGeo(g, w, h, d, opt.uv ?? 0.45);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx, opt.ry, opt.rz, opt.zone);
    return this;
  }
  cyl(mat, cx, cy, cz, rt, rb, h, seg = 12, opt = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, opt.open ?? false);
    const uv = opt.uv ?? 0.45;
    const uS = Math.max(rt, rb) * TAU * uv, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * uS, uvA.getY(i) * h * uv);
    uvA.needsUpdate = true;
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx, opt.ry, opt.rz, opt.zone);
    return this;
  }
  /** 沿两点生成圆柱（用于斜杆、管件） */
  cylBetween(mat, x1, y1, z1, x2, y2, z2, r, seg = 8, opt = {}) {
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1, len = Math.hypot(dx, dy, dz);
    let g = new THREE.CylinderGeometry(r, r, len, seg, 1, false);
    const uv = opt.uv ?? 0.5, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * r * TAU * uv, uvA.getY(i) * len * uv);
    g = sanitizeGeometry(g);
    _v1.set(dx / len, dy / len, dz / len);
    _q1.setFromUnitVectors(_v2.set(0, 1, 0), _v1);
    _m1.compose(_v3.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), _q1, _v2.set(1, 1, 1));
    g.applyMatrix4(_m1);
    const key = mat + '|' + this._zone((x1 + x2) / 2, (z1 + z2) / 2);
    let arr = this.buckets.get(key); if (!arr) { arr = []; this.buckets.set(key, arr); }
    arr.push(g); this.count++;
    return this;
  }
  plane(mat, cx, cy, cz, w, h, opt = {}) {
    const g = new THREE.PlaneGeometry(w, h, opt.sx ?? 1, opt.sy ?? 1);
    const uv = opt.uv ?? 0.45, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * w * uv, uvA.getY(i) * h * uv);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx ?? 0, opt.ry ?? 0, opt.rz ?? 0, opt.zone);
    return this;
  }
  circle(mat, cx, cy, cz, r, seg = 20, opt = {}) {
    const g = new THREE.CircleGeometry(r, seg);
    const uv = opt.uv ?? 0.5, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * r * 2 * uv, uvA.getY(i) * r * 2 * uv);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx ?? -Math.PI / 2, opt.ry ?? 0, opt.rz ?? 0, opt.zone);
    return this;
  }
  sphere(mat, cx, cy, cz, r, ws = 12, hs = 8, opt = {}) {
    const g = new THREE.SphereGeometry(r, ws, hs, opt.phiStart ?? 0, opt.phiLen ?? TAU, opt.thetaStart ?? 0, opt.thetaLen ?? Math.PI);
    const uv = opt.uv ?? 0.45, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * r * TAU * uv, uvA.getY(i) * r * Math.PI * uv);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx ?? 0, opt.ry ?? 0, opt.rz ?? 0, opt.zone);
    return this;
  }
  torus(mat, cx, cy, cz, R, tube, opt = {}) {
    const g = new THREE.TorusGeometry(R, tube, opt.rs ?? 6, opt.ts ?? 18, opt.arc ?? TAU);
    const uv = opt.uv ?? 0.5, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * R * TAU * uv, uvA.getY(i) * tube * TAU * uv);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx ?? 0, opt.ry ?? 0, opt.rz ?? 0, opt.zone);
    return this;
  }
  cone(mat, cx, cy, cz, r, h, seg = 12, opt = {}) {
    const g = new THREE.ConeGeometry(r, h, seg, 1, opt.open ?? false);
    const uv = opt.uv ?? 0.45, uvA = g.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * r * TAU * uv, uvA.getY(i) * Math.hypot(r, h) * uv);
    this._pushRaw(mat, sanitizeGeometry(g), cx, cy, cz, opt.rx ?? 0, opt.ry ?? 0, opt.rz ?? 0, opt.zone);
    return this;
  }
  addGeo(mat, geo, x, y, z, rx = 0, ry = 0, rz = 0, uvMul = 1) {
    const g = sanitizeGeometry(geo);
    if (uvMul !== 1) { const uvA = g.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * uvMul, uvA.getY(i) * uvMul); }
    this._pushRaw(mat, g, x, y, z, rx, ry, rz);
    return this;
  }
  addTransformed(mat, g, x, y, z, rx = 0, ry = 0, rz = 0) {
    _e1.set(rx, ry, rz, 'YXZ'); _q1.setFromEuler(_e1);
    _m1.compose(_v1.set(x, y, z), _q1, _v2.set(1, 1, 1));
    g.applyMatrix4(_m1);
    const key = mat + '|' + this._zone(x, z);
    let arr = this.buckets.get(key); if (!arr) { arr = []; this.buckets.set(key, arr); }
    arr.push(g); this.count++;
    return this;
  }
  build(scene) {
    for (const [key, arr] of this.buckets) {
      const matKey = key.split('|')[0];
      const merged = BufferGeometryUtils.mergeGeometries(arr, false);
      if (!merged) { console.warn('合并几何失败', key); continue; }
      const mesh = new THREE.Mesh(merged, MAT[matKey]);
      const noAO = NO_AO_MATS.has(matKey);
      mesh.castShadow = !noAO;
      mesh.receiveShadow = !['puddle', 'crackDecal', 'stainDecal', 'chainlink'].includes(matKey);
      if (noAO) mesh.userData.noAO = true;
      if (MAT[matKey].transparent) mesh.renderOrder = 1;
      mesh.name = 'static_' + key;
      scene.add(mesh);
      STATS.staticDraws++;
      STATS.staticTris += merged.attributes.position.count / 3;
    }
    this.buckets.clear();
  }
}

/* ---------------- 立面局部坐标辅助（ry：外法线朝向，局部 x 沿墙，局部 z 向外） ---------------- */
function facePoint(cx, cz, ry, lx, lz) {
  const c = Math.cos(ry), s = Math.sin(ry);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}
function faceBox(b, mat, cx, cz, ry, lx, ly, lz, w, h, d, opt = {}) {
  const [wx, wz] = facePoint(cx, cz, ry, lx, lz);
  return b.box(mat, wx, ly, wz, w, h, d, { ...opt, ry: ry + (opt.ry || 0) });
}

/** 单独加入的招牌平面（不参与合并） */
function addSignMesh(parent, text, opt, x, y, z, ry, w, h) {
  const mat = makeSignMaterial(text, opt);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z); mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}
function addGraffitiPlane(parent, text, color, seed, x, y, z, ry, w, h) {
  const mat = makeGraffitiMaterial(text, color, seed);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(x, y, z); mesh.rotation.y = ry;
  mesh.renderOrder = 2;
  parent.add(mesh);
  return mesh;
}

/* ---------------- 窗户：玻璃 / 破碎黑洞 / 木板封死 ---------------- */
function addWindow(b, cx, cz, ry, lx, ly, lz, w, h, variant, opt = {}) {
  const lb = (mat, dx, dy, dz, ww, hh, dd, o = {}) => faceBox(b, mat, cx, cz, ry, lx + dx, ly + dy, lz + dz, ww, hh, dd, o);
  const frameMat = opt.frameMat ?? 'concreteDark';
  lb('glassBroken', 0, 0, 0.035, w - 0.12, h - 0.12, 0.03);
  if (variant === 'glass') {
    lb('glass', 0, 0, 0.075, w - 0.2, h - 0.2, 0.03);
    lb(frameMat, 0, 0, 0.1, 0.055, h - 0.2, 0.05);
    lb(frameMat, 0, 0.06, 0.1, w - 0.2, 0.055, 0.05);
  } else if (variant === 'boarded') {
    const r = makeRng(Math.floor(Math.abs(lx * 31 + ly * 17 + lz * 7 + cx * 3 + 1000) % 99991) + 1);
    const nb = 3 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < nb; i++) {
      const yy = -h * 0.34 + i * (h * 0.68 / Math.max(1, nb - 1)) + (r() - 0.5) * 0.05;
      lb(i % 2 === 0 ? 'wood' : 'woodDark', (r() - 0.5) * 0.08, yy, 0.12, w + 0.22, 0.2, 0.045, { rz: (r() - 0.5) * 0.2, uv: 0.6 });
    }
    lb('woodDark', 0, 0, 0.16, 0.18, h * 1.08, 0.04, { rz: 0.72, uv: 0.6 });
  } else {
    const r = makeRng(Math.floor(Math.abs(lx * 13 + ly * 29 + lz * 11 + cx * 7 + 500) % 99991) + 1);
    for (let i = 0; i < 3; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const gw = 0.18 + r() * 0.16, gh = 0.35 + r() * 0.4;
      lb('glass', side * (w / 2 - 0.2 - gw * 0.1), h / 2 - gh / 2 - 0.02, 0.075, gw, gh, 0.03, { rz: side * (0.1 + r() * 0.2) });
    }
  }
  const ft = 0.12, fd = 0.16, fz = 0.1;
  lb(frameMat, 0, h / 2 + ft / 2, fz, w + ft * 2, ft, fd);
  lb(frameMat, 0, -h / 2 - ft / 2, fz, w + ft * 2, ft, fd);
  lb(frameMat, -w / 2 - ft / 2, 0, fz, ft, h, fd);
  lb(frameMat, w / 2 + ft / 2, 0, fz, ft, h, fd);
  lb(opt.sillMat ?? 'concrete', 0, -h / 2 - ft - 0.05, 0.16, w + 0.42, 0.11, 0.34);
  lb(opt.lintelMat ?? 'concrete', 0, h / 2 + ft + 0.08, 0.09, w + 0.5, 0.17, 0.26);
  if (opt.ac) {
    lb('metalGrey', 0.15, -h / 2 - 0.52, 0.36, 0.76, 0.48, 0.42, { uv: 0.6 });
    lb('cable', 0.15, -h / 2 - 0.52, 0.585, 0.5, 0.34, 0.03);
    lb('metalDark', -0.22, -h / 2 - 0.8, 0.26, 0.05, 0.06, 0.5);
    lb('metalDark', 0.52, -h / 2 - 0.8, 0.26, 0.05, 0.06, 0.5);
  }
}

/* ---------------- 楼房生成 ---------------- */
const SHOP_NAMES = [
  { n: '永安面馆', bg: '#3a1a12', fg: '#ffd08a', glow: false },
  { n: '兴隆五金', bg: '#152530', fg: '#bfe3ff', glow: false },
  { n: '惠民超市', bg: '#14301f', fg: '#d8ffd0', glow: true, glowColor: '#7dff9a', flicker: false, glowIntensity: 0.8 },
  { n: '福安药房', bg: '#0d2420', fg: '#7dffd2', glow: true, glowColor: '#38ffc0', flicker: true, glowIntensity: 1.5 },
  { n: '老街茶馆', bg: '#2e2413', fg: '#ffd88f', glow: false },
  { n: '老李修车', bg: '#1b1d22', fg: '#ffb45a', glow: false },
  { n: '烧烤大排档', bg: '#33130b', fg: '#ffcf7a', glow: true, glowColor: '#ff8a3c', flicker: true, glowIntensity: 1.25 },
  { n: '当铺', bg: '#201a10', fg: '#ffe2a8', glow: false },
  { n: '夜来香 KTV', bg: '#160a1c', fg: '#ff6fc0', glow: true, glowColor: '#ff3ca0', flicker: true, glowIntensity: 1.9 },
  { n: '宏运加油站', bg: '#2c0d08', fg: '#ffc04a', glow: true, glowColor: '#ff5a2a', flicker: false, glowIntensity: 1.1 },
  { n: '机械配件', bg: '#1a1d1a', fg: '#e4d4a8', glow: false },
  { n: '烟酒副食', bg: '#2b1512', fg: '#ffd49a', glow: true, glowColor: '#ffa04a', flicker: true, glowIntensity: 0.9 }
];

function makeBuilding(b, scene, o) {
  const { x, z, w, d, floors, wall } = o;
  const floorH = o.floorH ?? 3.2, base = 0.65, H = base + floors * floorH + 0.25;
  const trim = o.trim ?? 'concrete';
  const frameMat = o.frameMat ?? 'concreteDark';
  const frontRy = o.frontRy ?? Math.PI;
  const rng = makeRng(o.seed ?? 7);
  const totalH = H + 0.9;
  b.boxB(wall, x, 0, z, w, H - 0.05, d, { uv: 0.32 });
  addCollider(x, z, w + 0.3, d + 0.3, totalH, o.colMat ?? 'concrete', { nav: true });
  b.boxB('concreteDark', x, 0, z, w + 0.36, base, d + 0.36, { uv: 0.4 });
  for (let f = 1; f < floors; f++) {
    const y = base + f * floorH;
    b.box(trim, x, y, z, w + 0.34, 0.2, d + 0.34, { uv: 0.5 });
    b.box(trim, x, y + 0.14, z, w + 0.2, 0.08, d + 0.2, { uv: 0.5 });
  }
  b.box(trim, x, H - 0.12, z, w + 0.5, 0.28, d + 0.5, { uv: 0.5 });
  b.box(trim, x, H + 0.03, z, w + 0.3, 0.1, d + 0.3, { uv: 0.5 });
  const pt = 0.3, ph = 0.9, py = H + 0.08 + ph / 2;
  b.box(wall, x, py, z - d / 2 + pt / 2, w + 0.1, ph, pt, { uv: 0.45 });
  b.box(wall, x, py, z + d / 2 - pt / 2, w + 0.1, ph, pt, { uv: 0.45 });
  b.box(wall, x - w / 2 + pt / 2, py, z, pt, ph, d - pt * 2, { uv: 0.45 });
  b.box(wall, x + w / 2 - pt / 2, py, z, pt, ph, d - pt * 2, { uv: 0.45 });
  b.box(trim, x, H + 0.08 + ph + 0.04, z - d / 2, w + 0.24, 0.1, pt + 0.2);
  b.box(trim, x, H + 0.08 + ph + 0.04, z + d / 2, w + 0.24, 0.1, pt + 0.2);
  b.boxB('concreteDark', x, H, z, w - 0.5, 0.08, d - 0.5, { uv: 0.3 });

  // 各立面窗户
  const faces = [
    { ry: 0, span: w, off: d / 2 },
    { ry: Math.PI, span: w, off: d / 2 },
    { ry: Math.PI / 2, span: d, off: w / 2 },
    { ry: -Math.PI / 2, span: d, off: w / 2 }
  ];
  for (const f of faces) f.isFront = Math.abs(((f.ry - frontRy + Math.PI * 3) % TAU) - Math.PI) < 0.01;
  for (const f of faces) {
    const n = Math.max(2, Math.floor((f.span - 1.8) / 2.55));
    const spacing = Math.min(3.0, (f.span - 2.2) / Math.max(1, n - 1));
    for (let fl = 0; fl < floors; fl++) {
      if (fl === 0 && o.storefront && f.isFront) continue;
      for (let i = 0; i < n; i++) {
        const lx = (i - (n - 1) / 2) * spacing;
        const ww = 1.15, wh = fl === 0 ? 1.55 : 1.5;
        const ly = base + fl * floorH + floorH * 0.53;
        const rr = rng();
        let variant = rr < 0.36 ? 'glass' : (rr < 0.68 ? 'broken' : 'boarded');
        if (fl === 0 && !o.storefront) variant = rr < 0.28 ? 'glass' : (rr < 0.55 ? 'broken' : 'boarded');
        const withAC = rng() < 0.15 && fl > 0;
        addWindow(b, x, z, f.ry, lx, ly, f.off, ww, wh, variant, { ac: withAC, frameMat });
      }
    }
  }

  // 落水管（正立面两侧）
  const pipeOff = w / 2 - 0.6;
  for (const sgn of [-1, 1]) {
    const [px, pz] = facePoint(x, z, frontRy, sgn * pipeOff, d / 2 + 0.1);
    b.cyl('metalDark', px, (H + 0.4) / 2, pz, 0.065, 0.065, H + 0.4, 8, { uv: 0.6 });
    faceBox(b, 'metalDark', x, z, frontRy, sgn * pipeOff, 0.28, d / 2 + 0.28, 0.13, 0.13, 0.42);
    for (let k = 1; k <= floors; k++) faceBox(b, 'metalDark', x, z, frontRy, sgn * pipeOff, base + k * floorH - 0.8, d / 2 + 0.1, 0.18, 0.06, 0.18);
  }

  // 底层商铺
  if (o.storefront) {
    const shops = o.shops ?? [SHOP_NAMES[Math.floor(rng() * SHOP_NAMES.length)]];
    const bays = shops.length;
    const pad = 0.85, innerW = w - pad * 2, bayW = innerW / bays;
    const gf = base + floorH - 0.25;
    for (let i = 0; i < bays; i++) {
      const cxL = -innerW / 2 + bayW * (i + 0.5);
      const bw = bayW - 0.5;
      const shop = shops[i];
      const isDoor = i === 0 || rng() < 0.35;
      if (isDoor) {
        faceBox(b, 'woodDark', x, z, frontRy, cxL - bw * 0.15, base + 1.2, d / 2 + 0.05, bw * 0.45, 2.45, 0.12, { uv: 0.6 });
        faceBox(b, 'glass', x, z, frontRy, cxL - bw * 0.15, base + 2.0, d / 2 + 0.125, bw * 0.3, 0.66, 0.03);
        faceBox(b, 'metalGrey', x, z, frontRy, cxL + bw * 0.08, base + 1.2, d / 2 + 0.13, 0.06, 0.3, 0.06);
        faceBox(b, 'glassBroken', x, z, frontRy, cxL + bw * 0.27, base + 1.45, d / 2 + 0.04, bw * 0.3, 1.7, 0.03);
        faceBox(b, 'glass', x, z, frontRy, cxL + bw * 0.27, base + 1.45, d / 2 + 0.07, bw * 0.26, 1.2, 0.025);
      } else {
        faceBox(b, 'glassBroken', x, z, frontRy, cxL, base + 1.3, d / 2 + 0.05, bw, 2.35, 0.04);
        faceBox(b, 'shutter', x, z, frontRy, cxL, base + 1.25, d / 2 + 0.1, bw - 0.1, 2.3, 0.07, { uv: 0.55 });
        faceBox(b, 'metalDark', x, z, frontRy, cxL, base + 2.42, d / 2 + 0.14, bw + 0.1, 0.24, 0.26);
        faceBox(b, 'metalDark', x, z, frontRy, cxL, base + 0.13, d / 2 + 0.14, bw + 0.06, 0.1, 0.14);
      }
      faceBox(b, trim, x, z, frontRy, cxL - bayW / 2 + 0.12, base + gf / 2, d / 2 + 0.08, 0.34, gf, 0.26);
      faceBox(b, trim, x, z, frontRy, cxL + bayW / 2 - 0.12, base + gf / 2, d / 2 + 0.08, 0.34, gf, 0.26);
      faceBox(b, 'concreteDark', x, z, frontRy, cxL, base + 2.62, d / 2 + 0.1, bw + 0.4, 0.2, 0.3);
      const awnMat = shop.awnMat ?? choice(['awningRed', 'awningGreen', 'awningBlue']);
      faceBox(b, awnMat, x, z, frontRy, cxL, base + 2.8, d / 2 + 0.62, bw + 0.2, 0.07, 1.25, { rx: -0.34 });
      faceBox(b, 'metalDark', x, z, frontRy, cxL, base + 2.68, d / 2 + 0.17, bw + 0.24, 0.12, 0.08);
      faceBox(b, 'metalDark', x, z, frontRy, cxL, base + 3.25, d / 2 + 0.12, bw + 0.06, 0.86, 0.16);
      const [sx, sz] = facePoint(x, z, frontRy, cxL, d / 2 + 0.21);
      addSignMesh(scene, shop.n, {
        w: 512, h: 128, bg: shop.bg, fg: shop.fg, glow: shop.glow, glowColor: shop.glowColor,
        glowIntensity: shop.glowIntensity, flicker: shop.flicker, seed: (o.seed ?? 7) * 13 + i * 7,
        borderColor: shop.fg
      }, sx, base + 3.25, sz, frontRy, bw - 0.08, 0.72);
    }
  }

  // 消防梯（正立面靠右）
  if (o.fireEscape) {
    const fx = w / 2 - 2.3;
    const lz = d / 2 + 0.6;
    for (let fl = 1; fl < floors; fl++) {
      const py = base + fl * floorH - 0.05;
      faceBox(b, 'metalDark', x, z, frontRy, fx, py, lz, 1.5, 0.07, 1.15, { uv: 0.8 });
      faceBox(b, 'metalDark', x, z, frontRy, fx, py + 0.52, lz + 0.54, 1.5, 0.055, 0.055);
      faceBox(b, 'metalDark', x, z, frontRy, fx - 0.72, py + 0.52, lz, 0.055, 0.055, 1.15);
      faceBox(b, 'metalDark', x, z, frontRy, fx + 0.72, py + 0.52, lz, 0.055, 0.055, 1.15);
      for (let k = -2; k <= 2; k++) faceBox(b, 'metalDark', x, z, frontRy, fx + k * 0.34, py + 0.26, lz + 0.54, 0.04, 0.52, 0.04);
      for (let k = -1; k <= 1; k++) faceBox(b, 'metalDark', x, z, frontRy, fx - 0.72, py + 0.26, lz + k * 0.36, 0.04, 0.52, 0.04);
      if (fl < floors - 1) {
        const rise = floorH, run = 1.95, len = Math.hypot(rise, run);
        faceBox(b, 'metalDark', x, z, frontRy, fx + (fl % 2 === 0 ? -0.15 : 0.15), py + rise / 2, lz + 0.36, len, 0.06, 0.56, { rz: (fl % 2 === 0 ? 1 : -1) * Math.atan2(rise, run), uv: 0.8 });
      }
    }
    faceBox(b, 'metalDark', x, z, frontRy, fx, base + floorH - 0.55, lz + 0.15, 0.9, 0.05, 0.05, { rx: 0.7 });
  }

  // 屋顶设施
  if (o.tank) {
    const lxT = w * 0.27, lzT = -d * 0.18;
    const [tx, tz] = facePoint(x, z, frontRy, lxT, lzT);
    const ry0 = H + 0.1;
    for (const [ax, az] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) b.box('metalDark', tx + ax, ry0 + 0.85, tz + az, 0.1, 1.7, 0.1, { uv: 0.8 });
    b.box('metalDark', tx, ry0 + 1.7, tz, 1.6, 0.1, 1.6);
    b.cyl('woodDark', tx, ry0 + 2.7, tz, 0.88, 0.92, 1.85, 14, { uv: 0.6 });
    for (let k = 0; k < 3; k++) b.cyl('metalDark', tx, ry0 + 2.05 + k * 0.65, tz, 0.94, 0.94, 0.07, 14);
    b.cone('metalDark', tx, ry0 + 3.95, tz, 1.02, 0.62, 14);
    b.cyl('metalGrey', tx, ry0 + 4.35, tz, 0.05, 0.05, 0.3, 6);
  }
  {
    const lxH = -w * 0.26, lzH = d * 0.12;
    const [hx, hz] = facePoint(x, z, frontRy, lxH, lzH);
    b.boxB(wall, hx, H + 0.06, hz, 2.4, 2.15, 2.2, { uv: 0.4 });
    b.box('concreteDark', hx, H + 2.26, hz, 2.7, 0.16, 2.5, { uv: 0.5 });
    b.box('metalDark', hx, H + 0.06 + 1.05, hz + 1.11, 0.95, 2.0, 0.07, { uv: 0.7 });
    b.box('metalDark', hx + 0.32, H + 0.06 + 1.0, hz + 1.16, 0.06, 0.18, 0.06);
    for (let k = 0; k < 2; k++) {
      const ax = hx + 2.6 + k * 1.5, az = hz - 1.2 + k * 0.9;
      if (Math.abs(ax - x) < w / 2 - 0.9 && Math.abs(az - z) < d / 2 - 0.9) {
        b.boxB('metalGrey', ax, H + 0.08, az, 1.25, 0.85, 0.95, { uv: 0.6 });
        b.cyl('cable', ax, H + 0.95, az, 0.34, 0.34, 0.04, 12);
        b.box('metalDark', ax, H + 0.08, az + 0.5, 1.32, 0.06, 0.06);
      }
    }
    b.cyl('metalDark', hx - 0.6, H + 3.3, hz - 0.4, 0.035, 0.045, 3.2, 6);
    for (let k = 0; k < 3; k++) b.box('metalDark', hx - 0.6, H + 3.9 + k * 0.42, hz - 0.4, 0.9 - k * 0.2, 0.035, 0.035);
  }
  if (o.graffiti) {
    const gx = o.graffiti;
    const [gwx, gwz] = facePoint(x, z, gx.ry, gx.lx, gx.lz);
    addGraffitiPlane(scene, gx.text, gx.color, gx.seed ?? 3, gwx, gx.y ?? 1.6, gwz, gx.ry, gx.w ?? 4.2, gx.h ?? 2.1);
  }
}

/* ---------------- 废弃车辆（多部件） ---------------- */
function makeCar(b, x, z, ry, opt = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const burnt = !!opt.burnt;
  const bodyMat = burnt ? 'charred' : (opt.mat ?? 'carBlue');
  const lb = (mat, cy, lx, lz, w, h, d, o = {}) => {
    const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
    b.box(mat, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) });
  };
  const lrb = (mat, cy, lx, lz, w, h, d, r, o = {}) => {
    const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
    b.rbox(mat, wx, cy, wz, w, h, d, r, { ...o, ry: ry + (o.ry || 0) });
  };
  const drop = opt.drop ?? (burnt ? 0.08 : 0);
  lrb(bodyMat, 0.74 - drop, 0, 0, 1.82, 0.56, 4.3, 0.14, { uv: 0.8 });
  lrb(bodyMat, 1.03 - drop, 0, -1.4, 1.7, 0.16, 1.42, 0.07, { uv: 0.8 });
  lrb(bodyMat, 1.02 - drop, 0, 1.6, 1.72, 0.14, 1.05, 0.07, { uv: 0.8 });
  lrb(bodyMat, 1.32 - drop, 0, 0.16, 1.6, 0.58, 2.05, 0.16, { uv: 0.8 });
  lb(bodyMat, 1.62 - drop, 0, 0.16, 1.36, 0.04, 1.5);
  for (const sx of [-1, 1]) {
    lb(bodyMat, 1.33 - drop, sx * 0.8, -0.78, 0.07, 0.56, 0.09, { rx: -0.28 });
    lb(bodyMat, 1.33 - drop, sx * 0.8, 1.08, 0.07, 0.56, 0.09, { rx: 0.24 });
    lb(bodyMat, 1.33 - drop, sx * 0.8, 0.18, 0.06, 0.52, 0.08);
  }
  const glassM = burnt ? 'glassBroken' : 'glass';
  lb(glassM, 1.34 - drop, 0, -0.86, 1.4, 0.46, 0.04, { rx: -0.58 });
  lb(glassM, 1.36 - drop, 0, 1.17, 1.38, 0.4, 0.04, { rx: 0.5 });
  lb(glassM, 1.35 - drop, -0.815, 0.16, 0.03, 0.4, 1.5);
  lb(glassM, 1.35 - drop, 0.815, 0.16, 0.03, 0.4, 1.5);
  for (const [sx, sz] of [[-1, -1.36], [1, -1.36], [-1, 1.4], [1, 1.4]]) {
    if (opt.missingWheel && ((sx === -1 && sz === 1.4) || (sx === 1 && sz === -1.36))) continue;
    lb(burnt ? 'charred' : 'rubber', 0.34, sx * 0.86, sz, 0.25, 0.68, 0.68, { rz: Math.PI / 2, uv: 0.8 });
    lb(burnt ? 'charred' : 'metalGrey', 0.34, sx * 0.9, sz, 0.06, 0.36, 0.36, { rz: Math.PI / 2 });
  }
  lb(burnt ? 'charred' : 'metalDark', 0.58 - drop, 0, -2.19, 1.86, 0.17, 0.2);
  lb(burnt ? 'charred' : 'metalDark', 0.58 - drop, 0, 2.19, 1.86, 0.17, 0.2);
  lb('cable', 0.84 - drop, 0, -2.16, 0.95, 0.16, 0.06);
  lb(burnt ? 'glassBroken' : 'headLight', 0.86 - drop, -0.66, -2.16, 0.3, 0.14, 0.06);
  lb(burnt ? 'glassBroken' : 'headLight', 0.86 - drop, 0.66, -2.16, 0.3, 0.14, 0.06);
  lb(burnt ? 'charred' : 'tailLight', 0.86 - drop, -0.66, 2.16, 0.28, 0.12, 0.06);
  lb(burnt ? 'charred' : 'tailLight', 0.86 - drop, 0.66, 2.16, 0.28, 0.12, 0.06);
  lb('paintWhite', 0.6 - drop, 0, -2.3, 0.42, 0.12, 0.03);
  lb(bodyMat, 1.12 - drop, -0.96, -0.72, 0.15, 0.1, 0.12);
  lb(bodyMat, 1.12 - drop, 0.96, -0.72, 0.15, 0.1, 0.12);
  lb('metalGrey', 0.94 - drop, -0.92, 0.1, 0.03, 0.04, 0.16);
  lb('metalGrey', 0.94 - drop, 0.92, 0.1, 0.03, 0.04, 0.16);
  if (opt.taxi) lb('lampWarm', 1.75 - drop, 0, 0.1, 0.5, 0.14, 0.22);
  if (!opt.noCollider) {
    const bw = 1.95 * Math.abs(c) + 4.5 * Math.abs(s), bd = 1.95 * Math.abs(s) + 4.5 * Math.abs(c);
    addCollider(x, z, bw, bd, 1.55, 'metal', { nav: true });
  }
}

/* ---------------- 集装箱（堆场核心物件） ---------------- */
function makeContainer(b, x, z, baseY, len, ry, mat, opt = {}) {
  const flip = opt.flip ? -1 : 1;
  const c = Math.cos(ry) * flip, s = Math.sin(ry) * flip;
  const H = 2.59, W = 2.44;
  const lb = (m, cy, lx, lz, w, h, d, o = {}) => {
    const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
    b.box(m, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) });
  };
  const yC = baseY + H / 2;
  lb(mat, yC, 0, 0, len, H - 0.16, W, { uv: 0.42 });
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) lb('metalDark', yC + sy * (H / 2 - 0.07), 0, sz * (W / 2 - 0.05), len + 0.04, 0.15, 0.13, { uv: 0.8 });
    for (const sx of [-1, 1]) lb(mat, yC + sy * (H / 2 - 0.07), sx * (len / 2 - 0.08), 0, 0.15, 0.15, W, { uv: 0.5 });
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    lb('metalGrey', yC + sy * (H / 2 - 0.02), sx * (len / 2 - 0.12), sz * (W / 2 - 0.1), 0.3, 0.26, 0.26, { uv: 0.9 });
  for (const sx of [-1, 1]) {
    for (const sz of [-0.55, -0.18, 0.18, 0.55]) {
      const wx = x + (sx * (len / 2 + 0.07)) * c + sz * s, wz = z - (sx * (len / 2 + 0.07)) * s + sz * c;
      b.cyl('metalGrey', wx, yC, wz, 0.035, 0.035, H - 0.22, 6, { uv: 1 });
      b.box('metalGrey', wx + 0.02 * s * sx, yC - 0.28, wz + 0.02 * c * sx, 0.07, 0.05, 0.26, { ry });
    }
    lb('metalDark', yC, sx * (len / 2 + 0.03), 0, 0.05, H - 0.3, 0.05, { uv: 0.8 });
    lb('metalGrey', yC - 0.55, sx * (len / 2 + 0.1), 0.38, 0.05, 0.2, 0.12);
    lb('metalGrey', yC + 0.35, sx * (len / 2 + 0.1), -0.38, 0.05, 0.2, 0.12);
  }
  if (!opt.noCollider) {
    const alongX = Math.abs(Math.cos(ry)) >= Math.abs(Math.sin(ry));
    const w = alongX ? len : W, d = alongX ? W : len;
    addCollider(x, z, w + 0.06, d + 0.06, H, 'metal', { nav: baseY < 0.1, y0: baseY });
  }
}

/* ---------------- 水泥隔离墩 / 沙袋工事 ---------------- */
function makeBarrier(b, x, z, ry = 0, len = 2.5) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const lb = (mat, cy, lx, lz, w, h, d, o = {}) => {
    const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
    b.box(mat, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) });
  };
  lb('concrete', 0.14, 0, 0, len, 0.28, 0.64, { uv: 0.45 });
  lb('concrete', 0.44, 0, 0, len, 0.36, 0.4, { uv: 0.45 });
  lb('concrete', 0.78, 0, 0, len, 0.36, 0.25, { uv: 0.45 });
  lb('paintYellow', 0.98, 0, 0, 0.28, 0.04, 0.2);
  lb('metalDark', 1.0, -len * 0.32, 0, 0.12, 0.12, 0.08);
  lb('metalDark', 1.0, len * 0.32, 0, 0.12, 0.12, 0.08);
  const bw = len * Math.abs(c) + 0.66 * Math.abs(s) + 0.05, bd = len * Math.abs(s) + 0.66 * Math.abs(c) + 0.05;
  addCollider(x, z, bw, bd, 0.98, 'concrete', { nav: true });
}
function makeSandbagWall(b, x, z, ry, count, rows = 3, opt = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const r = makeRng(opt.seed ?? 91);
  for (let row = 0; row < rows; row++) {
    const n = count - (row > 0 ? (row % 2) : 0);
    for (let i = 0; i < n; i++) {
      const lx = (i - (n - 1) / 2) * 0.6 + (row % 2) * 0.1 + (r() - 0.5) * 0.05;
      const lz = (r() - 0.5) * 0.08;
      const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      b.box('sandbag', wx, 0.14 + row * 0.25, wz, 0.62, 0.25, 0.36, { ry: ry + (r() - 0.5) * 0.16, rz: (r() - 0.5) * 0.06, uv: 0.8 });
      if (r() < 0.5) b.box('sandbag', wx, 0.14 + row * 0.25, wz, 0.5, 0.12, 0.42, { ry: ry + 1.57, uv: 0.8 });
    }
  }
  const L = count * 0.62;
  const bw = L * Math.abs(c) + 0.55 * Math.abs(s) + 0.05, bd = L * Math.abs(s) + 0.55 * Math.abs(c) + 0.05;
  addCollider(x, z, bw, bd, rows * 0.25 + 0.02, 'dirt', { nav: true });
}

/* ---------------- 电线杆、悬链线、路灯 ---------------- */
function addWire(b, x1, y1, z1, x2, y2, z2, sag = 1.1, r = 0.022) {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    pts.push(new THREE.Vector3(lerp(x1, x2, t), lerp(y1, y2, t) - sag * 4 * t * (1 - t), lerp(z1, z2, t)));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = sanitizeGeometry(new THREE.TubeGeometry(curve, 14, r, 4, false));
  const uvA = geo.attributes.uv;
  for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * 12, uvA.getY(i) * 4);
  const key = 'cable|' + b._zone((x1 + x2) / 2, (z1 + z2) / 2);
  let arr = b.buckets.get(key); if (!arr) { arr = []; b.buckets.set(key, arr); }
  arr.push(geo); b.count++;
}
function makePowerPole(b, x, z, ry = 0, opt = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  b.cyl('woodDark', x, 4.25, z, 0.13, 0.18, 8.5, 8, { uv: 0.8 });
  for (const [yy, len] of [[7.9, 2.4], [7.3, 2.0]]) {
    b.box('woodDark', x, yy, z, len, 0.13, 0.13, { ry, uv: 0.8 });
    for (const k of [-0.42, 0, 0.42]) {
      const lx = k * len, wx = x + lx * c, wz = z - lx * s;
      b.cyl('metalGrey', wx, yy + 0.17, wz, 0.05, 0.07, 0.2, 6);
    }
    b.cylBetween('metalDark', x - 0.5 * c, yy - 0.05, z + 0.5 * s, x, yy - 0.8, z, 0.025, 5);
    b.cylBetween('metalDark', x + 0.5 * c, yy - 0.05, z - 0.5 * s, x, yy - 0.8, z, 0.025, 5);
  }
  if (opt.transformer) {
    b.cyl('metalGrey', x + 0.38, 6.3, z, 0.3, 0.3, 0.95, 10, { uv: 0.8 });
    b.cyl('metalDark', x + 0.38, 6.82, z, 0.34, 0.34, 0.08, 10);
  }
  addCollider(x, z, 0.36, 0.36, 8.5, 'wood', { nav: false });
}
function makeStreetLamp(b, x, z, ry, lit = true) {
  const s = Math.sin(ry), c = Math.cos(ry);
  b.cyl('metalDark', x, 0.25, z, 0.17, 0.2, 0.5, 10);
  b.cyl('metalDark', x, 3.3, z, 0.075, 0.11, 6.2, 8, { uv: 0.8 });
  const ax = x + 1.25 * s, az = z + 1.25 * c;
  b.cylBetween('metalDark', x, 6.35, z, ax, 6.95, az, 0.055, 6);
  b.cylBetween('metalDark', x, 5.7, z, x + 0.75 * s, z + 0.75 * c, 6.55, 0.035, 6);
  const hx = x + 1.65 * s, hz = z + 1.65 * c;
  b.box('metalDark', hx, 6.95, hz, 0.3, 0.12, 0.78, { ry, rx: 0.03 });
  b.box(lit ? 'lampWarm' : 'lampOff', hx, 6.87, hz, 0.22, 0.04, 0.58, { ry });
  addCollider(x, z, 0.34, 0.34, 6.4, 'metal', { nav: false });
}

/* ---------------- 杂物：木箱 / 托盘 / 轮胎 / 垃圾箱 / 瓦砾 ---------------- */
function makeCrate(b, x, y, z, size = 1, ry = 0, opt = {}) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const lb = (mat, cy, lx, lz, w, h, d, o = {}) => { const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c; b.box(mat, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) }); };
  const mat = opt.mat ?? 'wood';
  lb(mat, y + size / 2, 0, 0, size * 0.94, size * 0.94, size * 0.94, { uv: 0.7 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lb('woodDark', y + size / 2, sx * size * 0.44, sz * size * 0.44, size * 0.09, size, size * 0.09, { uv: 0.8 });
  for (const sy of [0.04, 0.96]) {
    for (const sz of [-1, 1]) lb('woodDark', y + sy * size, 0, sz * size * 0.475, size * 0.96, size * 0.08, size * 0.05, { uv: 0.8 });
    for (const sx of [-1, 1]) lb('woodDark', y + sy * size, sx * size * 0.475, 0, size * 0.05, size * 0.08, size * 0.96, { uv: 0.8 });
  }
  lb('woodDark', y + size / 2, 0, size * 0.478, size * 1.12, size * 0.07, size * 0.035, { rz: 0.78, uv: 0.8 });
  if (y === 0 && !opt.noCollider) addCollider(x, z, size * 1.02, size * 1.02, size, 'wood', { nav: true });
}
function makePallet(b, x, y, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const lb = (mat, cy, lx, lz, w, h, d, o = {}) => { const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c; b.box(mat, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) }); };
  for (const lz of [-0.48, 0, 0.48]) lb('woodDark', y + 0.06, 0, lz, 1.2, 0.12, 0.1, { uv: 0.8 });
  for (let i = 0; i < 6; i++) lb('wood', y + 0.15, -0.5 + i * 0.2, 0, 0.13, 0.05, 1.16, { uv: 0.8 });
  for (const lz of [-0.48, 0, 0.48]) lb('woodDark', y + 0.2, 0, lz, 1.2, 0.04, 0.09);
}
function makePalletStack(b, x, z, n = 4, ry = 0) {
  const rng = makeRng(Math.floor(Math.abs(x * 7 + z * 13)) + 3);
  for (let i = 0; i < n; i++) makePallet(b, x + (rng() - 0.5) * 0.08, i * 0.23, z + (rng() - 0.5) * 0.08, ry + (rng() - 0.5) * 0.1);
  addCollider(x, z, 1.3, 1.3, n * 0.23, 'wood', { nav: true });
}
function makeTireStack(b, x, z, n = 4) {
  const rng = makeRng(Math.floor(Math.abs(x * 11 + z * 5)) + 9);
  for (let i = 0; i < n; i++) {
    b.torus('rubber', x + (rng() - 0.5) * 0.12, 0.17 + i * 0.28, z + (rng() - 0.5) * 0.12,
      0.36, 0.15, { rx: Math.PI / 2 + (rng() - 0.5) * 0.22, ry: rng() * 3, ts: 14, rs: 6, uv: 1 });
  }
  if (n >= 3) addCollider(x, z, 0.95, 0.95, n * 0.28, 'rubber', { nav: true });
}
function makeDumpster(b, x, z, ry = 0, mat = 'contGreen') {
  const c = Math.cos(ry), s = Math.sin(ry);
  const lb = (m, cy, lx, lz, w, h, d, o = {}) => { const wx = x + lx * c + lz * s, wz = z - lx * s + lz * c; b.box(m, wx, cy, wz, w, h, d, { ...o, ry: ry + (o.ry || 0) }); };
  lb(mat, 0.86, 0, 0, 2.2, 1.2, 1.35, { uv: 0.5 });
  for (const lx of [-0.75, 0, 0.75]) { lb('metalDark', 0.86, lx, 0.7, 0.09, 1.25, 0.08); lb('metalDark', 0.86, lx, -0.7, 0.09, 1.25, 0.08); }
  lb('metalDark', 1.47, 0, -0.55, 2.26, 0.08, 0.9, { rx: 0.32 });
  lb('metalDark', 0.36, 0, 0, 2.24, 0.08, 1.38);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) lb('rubber', 0.12, sx * 0.85, sz * 0.5, 0.2, 0.2, 0.14);
  addCollider(x, z, 2.3, 1.45, 1.45, 'metal', { nav: true });
}
function makeRubble(b, x, z, r = 1.6, n = 16, seed = 1) {
  const rng = makeRng(seed);
  b.cone('concreteDark', x, 0.32, z, r, 0.72, 9, { uv: 0.5, ry: rng() * 3 });
  b.cone('gravel', x + 0.3, 0.36, z - 0.2, r * 0.55, 0.8, 7, { uv: 0.8 });
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU, d = Math.sqrt(rng()) * r * 1.2;
    const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const mat = rng() < 0.35 ? 'brickRed' : (rng() < 0.7 ? 'concrete' : 'concreteDark');
    const w = 0.25 + rng() * 0.5, h = 0.12 + rng() * 0.25, dd = 0.2 + rng() * 0.4;
    b.box(mat, bx, 0.08 + rng() * 0.38 * (1 - d / (r * 1.5)), bz, w, h, dd, { rx: (rng() - 0.5) * 1.2, ry: rng() * 3, rz: (rng() - 0.5) * 1.2, uv: 0.6 });
  }
  addCollider(x, z, r * 1.5, r * 1.5, 0.75, 'concrete', { nav: true });
}
function makeTrashBin(b, x, z, tipped = false) {
  if (tipped) {
    b.cyl('metalGrey', x, 0.32, z, 0.28, 0.24, 0.85, 10, { rz: 1.5, ry: 0.5, uv: 0.7 });
    b.cyl('metalDark', x + 0.55, 0.3, z + 0.3, 0.3, 0.3, 0.05, 10, { rz: 1.5, ry: 0.5 });
  } else {
    b.cyl('metalGrey', x, 0.45, z, 0.29, 0.24, 0.9, 10, { uv: 0.7 });
    b.cyl('metalDark', x, 0.95, z, 0.33, 0.31, 0.1, 10);
    b.box('metalDark', x, 1.05, z, 0.1, 0.06, 0.34);
    addCollider(x, z, 0.66, 0.66, 1.0, 'metal', { nav: true });
  }
}
/** 立式储罐（含爬梯、顶栏、管道接口） */
function makeTank(b, x, z, r, h, opt = {}) {
  const mat = opt.mat ?? 'metalGrey';
  b.cyl('concreteDark', x, 0.2, z, r + 0.5, r + 0.65, 0.4, 20, { uv: 0.35 });
  b.cyl(mat, x, 0.4 + (h - 0.4) / 2, z, r, r, h - 0.4, 24, { uv: 0.28 });
  b.sphere(mat, x, h, z, r, 24, 8, { thetaLen: Math.PI / 2, uv: 0.28 });
  b.cyl('metalDark', x, h + r * 0.32, z, r * 0.24, r * 0.3, 0.45, 12);
  for (const k of [0.22, 0.52, 0.82]) b.cyl('metalDark', x, 0.4 + (h - 0.4) * k, z, r + 0.035, r + 0.035, 0.12, 24);
  b.cyl(opt.band ?? 'paintRed', x, 0.4 + (h - 0.4) * 0.9, z, r + 0.025, r + 0.025, 0.55, 24, { open: true, uv: 0.2 });
  b.torus('metalDark', x, h + r * 0.82, z, r * 0.62, 0.035, { rx: Math.PI / 2, ts: 20 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.box('metalDark', x + Math.cos(a) * r * 0.62, h + r * 0.6, z + Math.sin(a) * r * 0.62, 0.05, 0.72, 0.05); }
  const ang = opt.ladderAngle ?? 0, lx = Math.cos(ang), lz = Math.sin(ang), px = -lz, pz = lx;
  const R = r + 0.16;
  for (const side of [-0.26, 0.26]) {
    b.cyl('metalDark', x + lx * R + px * side, 0.3 + h / 2 - 0.1, z + lz * R + pz * side, 0.035, 0.035, h + 0.3, 6, { uv: 1 });
  }
  const rungs = Math.floor((h - 0.5) / 0.36);
  for (let i = 0; i < rungs; i++) {
    const yy = 0.6 + i * 0.36;
    b.box('metalDark', x + lx * R, yy, z + lz * R, Math.abs(px) * 0.52 + 0.075, 0.045, Math.abs(pz) * 0.52 + 0.075);
  }
  // 侧面法兰接口
  const a2 = ang + 2.2, fR = r + 0.06;
  b.cyl('metalDark', x + Math.cos(a2) * fR, 1.5, z + Math.sin(a2) * fR, 0.3, 0.3, 0.34, 12, { rx: Math.PI / 2, rz: 0, ry: 0 });
  addCollider(x, z, r * 2 + 0.5, r * 2 + 0.5, h + r * 0.3, 'metal', { nav: true });
}
