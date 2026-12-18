/* ============================================================================
 * 02 · 程序化纹理（全部 Canvas 生成，PBR 三图无缝平铺）
 * ========================================================================== */
const TEX = {};      // 通用/贴花/粒子等贴图
const TEXSETS = {};  // PBR 贴图组 {map, normal, rough}

function mkCv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function cvTex(canvas, opt = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = opt.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = opt.repeat === false ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = opt.aniso ?? 8;
  if (opt.repeat !== false) t.repeat.set(opt.rx ?? 1, opt.ry ?? 1);
  t.needsUpdate = true;
  return t;
}
/** 由高度画布生成切线空间法线贴图（环绕采样保证无缝） */
function normalFromHeight(hc, strength = 2.0) {
  const S = hc.width, ctx = hc.getContext('2d');
  const src = ctx.getImageData(0, 0, S, S).data;
  const out = mkCv(S, S), octx = out.getContext('2d');
  const img = octx.createImageData(S, S), d = img.data;
  const H = (x, y) => src[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      let nx = -dx, ny = dy, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * S + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return cvTex(out, { srgb: false });
}
/** 像素级 PBR 贴图生成器：fn(u,v,out) 输出 out=[r,g,b,height,rough] */
function pixelPBR(name, size, fn, normalStrength = 2.0, opt = {}) {
  const cC = mkCv(size, size), cH = mkCv(size, size), cR = mkCv(size, size);
  const xC = cC.getContext('2d'), xH = cH.getContext('2d'), xR = cR.getContext('2d');
  const iC = xC.createImageData(size, size), iH = xH.createImageData(size, size), iR = xR.createImageData(size, size);
  const dC = iC.data, dH = iH.data, dR = iR.data;
  const out = [0, 0, 0, 0.5, 0.8];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      fn((x + 0.5) / size, (y + 0.5) / size, out);
      const i = (y * size + x) * 4;
      dC[i] = out[0]; dC[i + 1] = out[1]; dC[i + 2] = out[2]; dC[i + 3] = 255;
      const h = clamp01(out[3]) * 255;
      dH[i] = dH[i + 1] = dH[i + 2] = h; dH[i + 3] = 255;
      const r = clamp01(out[4]) * 255;
      dR[i] = dR[i + 1] = dR[i + 2] = r; dR[i + 3] = 255;
    }
  }
  xC.putImageData(iC, 0, 0); xH.putImageData(iH, 0, 0); xR.putImageData(iR, 0, 0);
  if (opt.after) opt.after(xC, xH, xR, size);
  const set = { map: cvTex(cC, { srgb: true }), normal: normalFromHeight(cH, normalStrength), rough: cvTex(cR, { srgb: false }) };
  TEXSETS[name] = set;
  return set;
}
/** 在画布上绘制可环绕的裂纹/线条 */
function drawWrappedPath(ctxs, S, pts, color, width) {
  for (const ctx of ctxs) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let ox = -S; ox <= S; ox += S) for (let oy = -S; oy <= S; oy += S) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] + ox, pts[0][1] + oy);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] + ox, pts[i][1] + oy);
      ctx.stroke();
    }
  }
}
/** 生成随机裂纹并绘制到多个画布 */
function addCracks(ctxs, S, count, seed, color, width, lenMin = 20, lenMax = 70) {
  const r = makeRng(seed);
  for (let n = 0; n < count; n++) {
    const pts = [[r() * S, r() * S]]; let ang = r() * TAU; const len = lerp(lenMin, lenMax, r());
    let x = pts[0][0], y = pts[0][1];
    const steps = Math.floor(len / 6);
    for (let i = 0; i < steps; i++) {
      ang += (r() - 0.5) * 1.1; x += Math.cos(ang) * 6; y += Math.sin(ang) * 6; pts.push([x, y]);
      if (r() < 0.22) {
        let a2 = ang + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.5), bx = x, by = y; const br = [[x, y]];
        for (let j = 0; j < 4; j++) { a2 += (r() - 0.5) * 0.5; bx += Math.cos(a2) * 5; by += Math.sin(a2) * 5; br.push([bx, by]); }
        drawWrappedPath(ctxs, S, br, color, Math.max(0.6, width * 0.6));
      }
    }
    drawWrappedPath(ctxs, S, pts, color, width);
  }
}

/* ---------------- PBR：沥青 ---------------- */
function buildAsphalt() {
  pixelPBR('asphalt', 256, (u, v, o) => {
    const big = tileFbm(u, v, 4, 4, 11);
    const med = tileFbm(u, v, 16, 3, 23);
    const sp = hashInt(Math.floor(u * 256), Math.floor(v * 256), 31);
    const peb = sp > 0.93 ? 1 : (sp < 0.05 ? -1 : 0);
    const g = 38 + big * 24 + med * 12 + peb * 30;
    o[0] = g * 1.02; o[1] = g; o[2] = g * 0.99;
    o[3] = 0.45 + med * 0.28 + peb * 0.18;
    o[4] = 0.82 + (1 - big) * 0.1 - peb * 0.1;
  }, 2.2, { after: (xC, xH, xR, S) => {
    addCracks([xC, xR], S, 7, 77, 'rgba(8,8,9,0.9)', 1.6, 30, 85);
    addCracks([xC], S, 5, 78, 'rgba(90,88,84,0.26)', 1.0, 20, 50);
  }});
}
/* ---------------- PBR：混凝土 ---------------- */
function buildConcrete() {
  pixelPBR('concrete', 256, (u, v, o) => {
    const big = tileFbm(u, v, 3, 4, 101);
    const fine = tileFbm(u, v, 24, 2, 113);
    const pore = hashInt(Math.floor(u * 256), Math.floor(v * 256), 127) > 0.975 ? 1 : 0;
    const streak = tileNoise(u * 28, v * 3, 3, 131) * smoothstep(0.1, 0.5, tileFbm(u, v, 4, 2, 133));
    const g = 142 + big * 34 + fine * 16 - pore * 42 - streak * 34;
    o[0] = g * 1.03; o[1] = g; o[2] = g * 0.95;
    o[3] = 0.52 + big * 0.2 + fine * 0.16 - pore * 0.35;
    o[4] = 0.86 + fine * 0.08 - streak * 0.05;
  }, 1.8, { after: (xC, xH, xR, S) => {
    addCracks([xC, xH], S, 4, 151, 'rgba(22,20,18,0.75)', 1.1, 15, 55);
  }});
  pixelPBR('concreteDark', 256, (u, v, o) => {
    const big = tileFbm(u, v, 4, 4, 201);
    const fine = tileFbm(u, v, 20, 2, 211);
    const streak = tileNoise(u * 24, v * 4, 4, 221);
    const g = 86 + big * 30 + fine * 14 - streak * 22;
    o[0] = g * 1.03; o[1] = g; o[2] = g * 0.95;
    o[3] = 0.5 + big * 0.22 + fine * 0.15;
    o[4] = 0.88 + fine * 0.07;
  }, 1.8);
}
/* ---------------- PBR：人行道砖 ---------------- */
function buildSidewalk() {
  pixelPBR('sidewalk', 256, (u, v, o) => {
    const n = 4; const bx = u * n, by = v * n; const cx = Math.floor(bx), cy = Math.floor(by);
    const fx = bx - cx, fy = by - cy;
    const gap = fx < 0.045 || fy < 0.045;
    const tint = hashInt(cx, cy, 301) * 0.22 - 0.11;
    const fine = tileFbm(u, v, 22, 2, 303), big = tileFbm(u, v, 5, 3, 307);
    const g = (gap ? 62 : 128 + tint * 100) + fine * 20 + big * 14;
    o[0] = g * 1.04; o[1] = g; o[2] = g * 0.93;
    o[3] = gap ? 0.18 : 0.68 + fine * 0.14 + tint * 0.3;
    o[4] = gap ? 0.96 : 0.84 + fine * 0.08;
  }, 2.0, { after: (xC, xH, xR, S) => { addCracks([xC, xH], S, 3, 311, 'rgba(20,18,16,0.7)', 1.0, 12, 38); }});
}
/* ---------------- PBR：砖墙 ---------------- */
function makeBrick(name, palette, seed) {
  pixelPBR(name, 256, (u, v, o) => {
    const rows = 16, cols = 8;
    const ry = v * rows, row = Math.floor(ry), fy = ry - row;
    const rx = u * cols + (row % 2) * 0.5, col = Math.floor(rx) % cols, fx = rx - Math.floor(rx);
    const mortar = fx < 0.055 || fy < 0.13 || fx > 0.955;
    const t = hashInt(col, row, seed);
    const col2 = palette[Math.floor(t * palette.length) % palette.length];
    const fine = tileFbm(u, v, 26, 2, seed + 5), big = tileFbm(u, v, 4, 3, seed + 9);
    const k = 0.82 + fine * 0.28 + big * 0.16;
    if (mortar) { const m = 122 + fine * 30; o[0] = m; o[1] = m * 0.97; o[2] = m * 0.9; o[3] = 0.15 + fine * 0.1; o[4] = 0.95; }
    else { o[0] = col2[0] * k; o[1] = col2[1] * k; o[2] = col2[2] * k; o[3] = 0.62 + fine * 0.3 + (t - 0.5) * 0.2; o[4] = 0.86 + fine * 0.08; }
    const dirt = smoothstep(0.55, 0.8, tileFbm(u, v, 3, 3, seed + 21)) * 0.3;
    o[0] *= 1 - dirt; o[1] *= 1 - dirt * 1.05; o[2] *= 1 - dirt * 1.1;
  }, 3.2, { after: (xC, xH, xR, S) => { addCracks([xC], S, 3, seed + 31, 'rgba(25,18,15,0.55)', 1.0, 10, 30); }});
}
/* ---------------- PBR：抹灰墙（剥落露砖） ---------------- */
function makePlaster(name, base, seed) {
  pixelPBR(name, 256, (u, v, o) => {
    const big = tileFbm(u, v, 4, 4, seed);
    const fine = tileFbm(u, v, 22, 2, seed + 7);
    const peelMask = tileFbm(u, v, 4, 5, seed + 13) * 0.75 + tileFbm(u, v, 9, 3, seed + 17) * 0.25;
    const peeled = peelMask > 0.615;
    if (peeled) {
      const rows = 16, cols = 8; const ry = v * rows, row = Math.floor(ry), fy = ry - row;
      const rx = u * cols + (row % 2) * 0.5, fx = rx - Math.floor(rx);
      const mortar = fx < 0.06 || fy < 0.14;
      const t = hashInt(Math.floor(rx) % cols, row, seed + 3);
      const k = 0.8 + fine * 0.35;
      if (mortar) { o[0] = 112 * k; o[1] = 104 * k; o[2] = 92 * k; o[3] = 0.24; }
      else { o[0] = (124 + t * 38) * k; o[1] = (62 + t * 20) * k; o[2] = (44 + t * 12) * k; o[3] = 0.42 + fine * 0.15; }
      o[4] = 0.94;
    } else {
      const stain = smoothstep(0.5, 0.82, tileFbm(u, v, 5, 4, seed + 29));
      const streak = tileNoise(u * 30, v * 4, 4, seed + 37);
      const k = 0.84 + big * 0.22 + fine * 0.12 - stain * 0.22 - streak * 0.08;
      o[0] = base[0] * k; o[1] = base[1] * k; o[2] = base[2] * k;
      o[3] = 0.7 + fine * 0.12 + big * 0.08;
      o[4] = 0.85 + fine * 0.08;
    }
  }, 2.4, { after: (xC, xH, xR, S) => { addCracks([xC, xH], S, 6, seed + 41, 'rgba(35,26,20,0.6)', 1.1, 14, 50); }});
}
/* ---------------- PBR：波纹金属（集装箱 / 屋顶 / 卷帘门） ---------------- */
function makeCorrugated(name, base, seed, opt = {}) {
  const ribs = opt.ribs ?? 12;
  const rustAmt = opt.rust ?? 0.3;
  pixelPBR(name, 256, (u, v, o) => {
    const rib = Math.sin(u * TAU * ribs);
    const rib01 = 0.5 + 0.5 * rib;
    const fine = tileFbm(u, v, 20, 2, seed + 3);
    const big = tileFbm(u, v, 3, 4, seed + 7);
    const p = tileFbm(u, v, 4, 4, seed + 11) * 0.72 + tileNoise(u * 24, v * 6, 6, seed + 13) * 0.28;
    const rust = smoothstep(0.66 - rustAmt * 0.24, 0.7 - rustAmt * 0.2, p) * smoothstep(0.0, 0.15, rustAmt + 0.4);
    const shade = 0.72 + rib01 * 0.32 + (fine - 0.5) * 0.12 + (big - 0.5) * 0.12;
    let r = base[0] * shade, g = base[1] * shade, b = base[2] * shade;
    const rt = fine * 0.5 + big * 0.5;
    const rr = lerp(118, 168, rt), rg = lerp(54, 86, rt), rb = lerp(24, 38, rt);
    r = lerp(r, rr, rust); g = lerp(g, rg, rust); b = lerp(b, rb, rust);
    const drip = smoothstep(0.72, 0.9, tileNoise(u * ribs, v * 5, 5, seed + 23)) * rustAmt * 0.55;
    r = lerp(r, 132, drip * 0.6); g = lerp(g, 64, drip * 0.6); b = lerp(b, 30, drip * 0.6);
    o[0] = r; o[1] = g; o[2] = b;
    o[3] = 0.55 + rib01 * 0.34 - rust * 0.08 + fine * 0.06;
    o[4] = lerp(0.44, 0.9, rust) + fine * 0.08;
  }, 3.6);
}
/* ---------------- PBR：木板 ---------------- */
function makeWood(name, base, seed, planks = 6) {
  pixelPBR(name, 256, (u, v, o) => {
    const py = v * planks, row = Math.floor(py), fy = py - row;
    const gap = fy < 0.045 || fy > 0.965;
    const tint = (hashInt(row, 3, seed) - 0.5) * 0.3;
    const grain = tileNoise(u * 3, v * 48, 3, seed + row * 7) * 0.55 + tileNoise(u * 6, v * 96, 6, seed + row * 13) * 0.45;
    const fine = tileFbm(u, v, 24, 2, seed + 3);
    const knot = smoothstep(0.86, 0.95, tileNoise(u * 6, v * 12, 6, seed + 17));
    const k = 0.72 + grain * 0.34 + fine * 0.12 + tint - knot * 0.36;
    if (gap) { o[0] = base[0] * 0.22; o[1] = base[1] * 0.2; o[2] = base[2] * 0.18; o[3] = 0.12; o[4] = 0.95; }
    else { o[0] = base[0] * k; o[1] = base[1] * k; o[2] = base[2] * k; o[3] = 0.62 + grain * 0.25 + tint * 0.3; o[4] = 0.78 + fine * 0.12; }
  }, 2.6);
}
/* ---------------- PBR：沙袋（麻布编织） ---------------- */
function buildSandbag() {
  pixelPBR('sandbag', 256, (u, v, o) => {
    const n = 14;
    const wx = Math.sin(u * TAU * n), wy = Math.sin(v * TAU * n);
    const weave = (Math.floor(u * n * 2) + Math.floor(v * n * 2)) % 2 === 0 ? wx * 0.5 + 0.5 : wy * 0.5 + 0.5;
    const fine = tileFbm(u, v, 22, 2, 401), big = tileFbm(u, v, 4, 3, 409);
    const k = 0.7 + weave * 0.22 + (fine - 0.5) * 0.2 + (big - 0.5) * 0.24;
    o[0] = 152 * k; o[1] = 128 * k; o[2] = 88 * k;
    o[3] = 0.4 + weave * 0.38 + fine * 0.12;
    o[4] = 0.93;
  }, 2.4);
}
/* ---------------- PBR：泥土 / 碎石 ---------------- */
function buildGroundSets() {
  pixelPBR('dirt', 256, (u, v, o) => {
    const big = tileFbm(u, v, 4, 4, 501), fine = tileFbm(u, v, 28, 2, 507);
    const peb = hashInt(Math.floor(u * 90), Math.floor(v * 90), 509);
    const p = peb > 0.86 ? 1 : 0, pk = hashInt(Math.floor(u * 90), Math.floor(v * 90), 511);
    let r = 70 + big * 26 + fine * 12, g = 57 + big * 22 + fine * 10, b = 44 + big * 16 + fine * 8;
    if (p) { r = lerp(r, 96 + pk * 46, 0.7); g = lerp(g, 88 + pk * 40, 0.7); b = lerp(b, 78 + pk * 34, 0.7); }
    o[0] = r; o[1] = g; o[2] = b; o[3] = 0.42 + big * 0.22 + fine * 0.12 + p * 0.28; o[4] = 0.94;
  }, 2.2);
  pixelPBR('gravel', 256, (u, v, o) => {
    const big = tileFbm(u, v, 5, 3, 521), fine = tileFbm(u, v, 28, 2, 523);
    const gx = Math.floor(u * 64), gy = Math.floor(v * 64), h = hashInt(gx, gy, 527);
    const k = 0.62 + h * 0.62 + (fine - 0.5) * 0.25 + (big - 0.5) * 0.2;
    o[0] = 98 * k; o[1] = 94 * k; o[2] = 88 * k; o[3] = 0.32 + h * 0.55 + fine * 0.08; o[4] = 0.93;
  }, 2.8);
}
/* ---------------- 金属表面细节（武器 / 车辆） ---------------- */
function buildScratchedMetal() {
  pixelPBR('brushed', 128, (u, v, o) => {
    const n = tileNoise(u * 4, v * 96, 4, 601) * 0.6 + tileNoise(u * 8, v * 64, 8, 607) * 0.4;
    const g = 150 + (n - 0.5) * 80;
    o[0] = g; o[1] = g; o[2] = g * 1.02; o[3] = 0.45 + n * 0.3; o[4] = 0.36 + n * 0.22;
  }, 1.6);
}

/* ---------------- 透明/烘焙类贴图 ---------------- */
function buildAlphaTextures() {
  // 铁丝网
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    x.clearRect(0, 0, S, S); x.strokeStyle = 'rgba(170,175,172,0.95)'; x.lineWidth = 3.2;
    const step = 32;
    for (let k = -S; k < S * 2; k += step) {
      x.beginPath(); x.moveTo(k, 0); x.lineTo(k + S, S); x.stroke();
      x.beginPath(); x.moveTo(k, 0); x.lineTo(k - S, S); x.stroke();
    }
    x.strokeStyle = 'rgba(235,238,235,0.35)'; x.lineWidth = 1;
    for (let k = -S; k < S * 2; k += step) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + S, S); x.stroke(); }
    TEX.chainlink = cvTex(c, { srgb: true });
  }
  // 枯草丛
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    const r = makeRng(707);
    for (let i = 0; i < 46; i++) {
      const bx = 24 + r() * 80, sw = (r() - 0.5) * 54, h = 40 + r() * 82;
      const g = 90 + r() * 62, rr = 128 + r() * 46;
      x.strokeStyle = `rgba(${rr | 0},${g | 0},${(52 + r() * 26) | 0},${0.82 + r() * 0.18})`;
      x.lineWidth = 1.4 + r() * 2.4; x.lineCap = 'round';
      x.beginPath(); x.moveTo(bx, S); x.quadraticCurveTo(bx + sw * 0.25, S - h * 0.55, bx + sw, S - h); x.stroke();
    }
    TEX.grass = cvTex(c, { srgb: true });
  }
  // 裂纹贴花
  {
    const S = 256, c = mkCv(S, S), x = c.getContext('2d');
    const r = makeRng(811);
    x.strokeStyle = 'rgba(8,8,9,0.86)'; x.lineCap = 'round';
    for (let n = 0; n < 7; n++) {
      let a = r() * TAU, px = S / 2 + (r() - 0.5) * 50, py = S / 2 + (r() - 0.5) * 50, len = 70 + r() * 50;
      x.lineWidth = 2.2; x.beginPath(); x.moveTo(px, py);
      for (let i = 0; i < 14; i++) {
        a += (r() - 0.5) * 0.8; px += Math.cos(a) * len / 14; py += Math.sin(a) * len / 14; x.lineTo(px, py);
        if (r() < 0.25) { x.stroke(); x.lineWidth = 1.1; x.beginPath(); x.moveTo(px, py); const a2 = a + (r() < 0.5 ? 1 : -1) * 0.9; x.lineTo(px + Math.cos(a2) * 20, py + Math.sin(a2) * 20); x.stroke(); x.lineWidth = 2.2; x.beginPath(); x.moveTo(px, py); }
      }
      x.stroke();
    }
    TEX.crack = cvTex(c, { srgb: true, repeat: false });
  }
  // 弹孔
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 2, 64, 64, 60);
    g.addColorStop(0, 'rgba(4,4,5,0.98)'); g.addColorStop(0.22, 'rgba(10,10,11,0.96)'); g.addColorStop(0.34, 'rgba(55,53,50,0.72)');
    g.addColorStop(0.55, 'rgba(120,116,108,0.28)'); g.addColorStop(1, 'rgba(120,116,108,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    const r = makeRng(901);
    for (let i = 0; i < 9; i++) { const a = r() * TAU, rad = 20 + r() * 12; x.fillStyle = 'rgba(8,8,9,0.85)'; x.beginPath(); x.arc(64 + Math.cos(a) * rad, 64 + Math.sin(a) * rad, 3 + r() * 5, 0, TAU); x.fill(); }
    x.strokeStyle = 'rgba(15,14,13,0.7)'; x.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) { const a = r() * TAU; x.beginPath(); x.moveTo(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16); x.lineTo(64 + Math.cos(a + (r() - 0.5) * 0.3) * (34 + r() * 22), 64 + Math.sin(a + (r() - 0.5) * 0.3) * (34 + r() * 22)); x.stroke(); }
    TEX.bulletHole = cvTex(c, { srgb: true, repeat: false });
  }
  // 焦痕
  {
    const S = 256, c = mkCv(S, S), x = c.getContext('2d');
    const r = makeRng(933);
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, d = Math.pow(r(), 0.7) * 92, rad = 26 + r() * 38;
      const px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, `rgba(6,5,4,${0.3 + r() * 0.35})`); g.addColorStop(0.6, 'rgba(12,10,8,0.22)'); g.addColorStop(1, 'rgba(16,13,10,0)');
      x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 26; i++) { const a = r() * TAU, l = 70 + r() * 55; const gr = x.createLinearGradient(128, 128, 128 + Math.cos(a) * l, 128 + Math.sin(a) * l); gr.addColorStop(0, 'rgba(8,7,6,0.5)'); gr.addColorStop(1, 'rgba(8,7,6,0)'); x.strokeStyle = gr; x.lineWidth = 5 + r() * 12; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a) * l, 128 + Math.sin(a) * l); x.stroke(); }
    TEX.scorch = cvTex(c, { srgb: true, repeat: false });
  }
  // 血迹
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d'); const r = makeRng(955);
    for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r() * 34, rad = 8 + r() * 28; const px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d; const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${70 + r() * 35 | 0},6,5,${0.55 + r() * 0.3})`); g.addColorStop(1, 'rgba(40,4,4,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 22; i++) { const a = r() * TAU, d = 22 + r() * 36, rad = 1 + r() * 4; x.fillStyle = 'rgba(72,8,6,0.8)'; x.beginPath(); x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, rad, 0, TAU); x.fill(); }
    TEX.blood = cvTex(c, { srgb: true, repeat: false });
  }
}

/* ---------------- 粒子贴图 ---------------- */
function buildParticleTextures() {
  {
    const S = 64, c = mkCv(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.65)'); g.addColorStop(0.75, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S); TEX.pSoft = cvTex(c, { srgb: false, repeat: false });
  }
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d'); const r = makeRng(1101);
    for (let i = 0; i < 22; i++) {
      const a = r() * TAU, d = r() * 26, rad = 22 + r() * 24, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d * 0.9;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, `rgba(255,255,255,${0.14 + r() * 0.12})`); g.addColorStop(0.55, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
    }
    const edge = x.createRadialGradient(64, 64, 36, 64, 64, 64);
    edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.95)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = edge; x.fillRect(0, 0, S, S);
    TEX.pSmoke = cvTex(c, { srgb: false, repeat: false });
  }
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d'); const r = makeRng(1203);
    for (let i = 0; i < 14; i++) {
      const px = 64 + (r() - 0.5) * 30, py = 68 + (r() - 0.5) * 34 - i * 1.1, rad = 16 + r() * 20;
      const g = x.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.4, 'rgba(255,255,255,0.34)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rad, 0, TAU); x.fill();
    }
    const edge = x.createRadialGradient(64, 64, 30, 64, 64, 64);
    edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = edge; x.fillRect(0, 0, S, S);
    TEX.pFlame = cvTex(c, { srgb: false, repeat: false });
  }
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, S, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.4)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.save(); x.translate(64, 64); x.scale(1, 0.14); x.beginPath(); x.arc(0, 0, 62, 0, TAU); x.fill(); x.restore();
    const g2 = x.createRadialGradient(64, 64, 0, 64, 64, 18); g2.addColorStop(0, 'rgba(255,255,255,0.95)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g2; x.fillRect(0, 0, S, S);
    TEX.pSpark = cvTex(c, { srgb: false, repeat: false });
  }
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    x.translate(64, 64);
    const core = x.createRadialGradient(0, 0, 0, 0, 0, 60);
    core.addColorStop(0, 'rgba(255,255,255,0.95)'); core.addColorStop(0.22, 'rgba(255,255,255,0.55)'); core.addColorStop(0.55, 'rgba(255,255,255,0.12)'); core.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = core; x.beginPath(); x.arc(0, 0, 60, 0, TAU); x.fill();
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + (i % 2) * 0.24, L = i % 2 === 0 ? 60 : 38, w = 0.13;
      const gr = x.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
      gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.beginPath(); x.moveTo(Math.cos(a - w) * L * 0.3, Math.sin(a - w) * L * 0.3); x.lineTo(Math.cos(a) * L, Math.sin(a) * L); x.lineTo(Math.cos(a + w) * L * 0.3, Math.sin(a + w) * L * 0.3); x.closePath(); x.fill();
    }
    TEX.pStar = cvTex(c, { srgb: false, repeat: false });
  }
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 30, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.72, 'rgba(255,255,255,0.12)'); g.addColorStop(0.86, 'rgba(255,255,255,0.85)'); g.addColorStop(0.95, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S); TEX.pRing = cvTex(c, { srgb: false, repeat: false });
  }
  {
    const S = 128, c = mkCv(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 34);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.14, 'rgba(255,255,255,0.95)'); g.addColorStop(0.32, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S); TEX.retDot = cvTex(c, { srgb: false, repeat: false, aniso: 2 });
  }
  {
    const S = 256, c = mkCv(S, S), x = c.getContext('2d');
    x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = 5; x.beginPath(); x.arc(128, 128, 86, 0, TAU); x.stroke();
    x.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; x.beginPath(); x.moveTo(128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70); x.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); x.stroke(); }
    x.lineWidth = 3; x.beginPath(); x.moveTo(128 - 26, 128); x.lineTo(128 - 9, 128); x.moveTo(128 + 9, 128); x.lineTo(128 + 26, 128); x.moveTo(128, 128 + 9); x.lineTo(128, 128 + 22); x.stroke();
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 26); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(88, 88, 80, 80);
    TEX.retHolo = cvTex(c, { srgb: false, repeat: false, aniso: 2 });
  }
}

/* ---------------- 招牌 / 涂鸦 ---------------- */
function makeSignTexture(text, opt = {}) {
  const W = opt.w ?? 512, H = opt.h ?? 128;
  const c = mkCv(W, H), x = c.getContext('2d');
  const bg = opt.bg ?? '#1d1712';
  if (bg !== 'transparent') { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
  const r = makeRng(opt.seed ?? 5);
  for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.09})`; x.fillRect(r() * W, r() * H, 10 + r() * 90, 2 + r() * 20); }
  if (opt.border !== false) { x.strokeStyle = opt.borderColor ?? opt.fg ?? '#ffb45a'; x.lineWidth = Math.max(4, H * 0.045); x.strokeRect(x.lineWidth * 1.4, x.lineWidth * 1.4, W - x.lineWidth * 2.8, H - x.lineWidth * 2.8); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = opt.font ?? `900 ${Math.floor(H * (opt.scale ?? 0.6))}px "PingFang SC","Microsoft YaHei",sans-serif`;
  const fg = opt.fg ?? '#ffd9a0';
  if (opt.neon || opt.glow) { x.shadowColor = opt.glowColor ?? fg; x.shadowBlur = H * 0.2; }
  x.fillStyle = fg;
  x.fillText(text, W / 2 + (opt.dx ?? 0), H / 2 + (opt.dy ?? (opt.sub ? -H * 0.08 : 0)), W * 0.92);
  x.shadowBlur = 0;
  if (opt.sub) { x.font = `600 ${Math.floor(H * 0.18)}px "DIN Alternate","Arial Narrow",sans-serif`; x.fillStyle = opt.subColor ?? fg; x.fillText(opt.sub, W / 2, H * 0.8); }
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 7; i++) { x.strokeStyle = `rgba(0,0,0,${0.18 + r() * 0.25})`; x.lineWidth = 1 + r() * 2; x.beginPath(); const yy = r() * H, xx = r() * W; x.moveTo(xx, yy); x.lineTo(xx + 30 + r() * 80, yy + (r() - 0.5) * 8); x.stroke(); }
  x.globalCompositeOperation = 'source-over';
  return cvTex(c, { srgb: true, repeat: false, aniso: 4 });
}
function makeGraffitiTexture(text, color, seed = 1) {
  const W = 512, H = 256, c = mkCv(W, H), x = c.getContext('2d');
  x.clearRect(0, 0, W, H); const r = makeRng(seed);
  x.translate(W / 2, H / 2); x.rotate((r() - 0.5) * 0.12);
  x.font = '900 120px "PingFang SC","Microsoft YaHei",Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.strokeStyle = 'rgba(8,8,8,0.85)'; x.lineWidth = 18; x.strokeText(text, 0, 0);
  x.fillStyle = color; x.fillText(text, 0, 0);
  x.shadowColor = color; x.shadowBlur = 10; x.fillText(text, 0, 0); x.shadowBlur = 0;
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 36; i++) { x.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.5})`; x.beginPath(); x.arc((r() - 0.5) * 430, (r() - 0.5) * 130, 2 + r() * 6, 0, TAU); x.fill(); }
  for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect((r() - 0.5) * 400, 20 + r() * 40, 3, 20 + r() * 50); }
  x.globalCompositeOperation = 'source-over';
  return cvTex(c, { srgb: true, repeat: false, aniso: 4 });
}

/* ---------------- 远景：城市剪影与烟柱 ---------------- */
function makeSkylineTexture(seed, W = 2048, H = 512) {
  const c = mkCv(W, H), x = c.getContext('2d'); const r = makeRng(seed);
  x.clearRect(0, 0, W, H);
  const layers = [{ col: '#2a1e26', hMin: 70, hMax: 230, wMin: 30, wMax: 95, winA: 0.12 }, { col: '#1b1419', hMin: 120, hMax: 400, wMin: 40, wMax: 130, winA: 0.22 }];
  for (const L of layers) {
    let px = -20;
    while (px < W) {
      const bw = L.wMin + r() * (L.wMax - L.wMin), bh = L.hMin + Math.pow(r(), 1.3) * (L.hMax - L.hMin);
      const top = H - bh;
      x.fillStyle = L.col; x.fillRect(px, top, bw, bh + 4);
      if (r() < 0.5) { x.fillRect(px + bw * 0.2, top - 8 - r() * 18, bw * 0.25, 28); }
      if (r() < 0.35) { x.fillRect(px + bw * 0.5, top - 20 - r() * 40, 3, 70); }
      if (r() < 0.22) { x.beginPath(); x.moveTo(px + bw * 0.2, top); x.lineTo(px + bw * 0.5, top - 34 - r() * 22); x.lineTo(px + bw * 0.8, top); x.fill(); }
      const cols = Math.max(2, Math.floor(bw / 9)), rows = Math.max(3, Math.floor(bh / 12));
      for (let cy = 0; cy < rows; cy++) for (let cxi = 0; cxi < cols; cxi++) {
        if (r() < L.winA) {
          x.fillStyle = r() < 0.75 ? `rgba(255,${180 + r() * 50 | 0},${90 + r() * 60 | 0},${0.5 + r() * 0.5})` : `rgba(150,215,255,${0.35 + r() * 0.4})`;
          x.fillRect(px + 4 + cxi * (bw - 6) / cols, top + 7 + cy * (bh - 4) / rows, 3, 5);
        }
      }
      px += bw + (r() < 0.2 ? 4 + r() * 20 : -4);
    }
  }
  return cvTex(c, { srgb: true, repeat: false, aniso: 4 });
}
function makeSmokeColumnTexture(seed, W = 256, H = 512) {
  const c = mkCv(W, H), x = c.getContext('2d'); const r = makeRng(seed);
  x.clearRect(0, 0, W, H);
  for (let i = 0; i < 150; i++) {
    const t = r();
    const cx = W * 0.5 + Math.sin(t * 5 + seed) * W * 0.07 + (r() - 0.5) * W * 0.12 * (0.4 + t);
    const cy = H - t * H * 0.94 - 10;
    const rad = (14 + t * 78) * (0.6 + r() * 0.7);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const a = 0.05 + r() * 0.07;
    g.addColorStop(0, `rgba(62,52,48,${a * 1.5})`); g.addColorStop(0.5, `rgba(80,66,60,${a})`); g.addColorStop(1, 'rgba(90,75,68,0)');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, TAU); x.fill();
  }
  return cvTex(c, { srgb: true, repeat: false, aniso: 4 });
}

/* ---------------- 统一构建入口 ---------------- */
async function buildAllTextures(onProgress) {
  const steps = [
    ['沥青与混凝土', () => { buildAsphalt(); buildConcrete(); buildSidewalk(); }],
    ['砖石与抹灰墙面', () => {
      makeBrick('brickRed', [[150, 62, 44], [128, 52, 38], [164, 78, 54], [112, 48, 38], [142, 70, 50]], 401);
      makeBrick('brickBrown', [[122, 86, 62], [100, 70, 52], [140, 98, 70], [92, 64, 48]], 409);
      makePlaster('plasterOchre', [196, 170, 124], 421); makePlaster('plasterGrey', [160, 160, 156], 431); makePlaster('plasterTeal', [126, 152, 148], 441);
    }],
    ['波纹金属与集装箱', () => {
      makeCorrugated('contRed', [148, 48, 38], 501, { rust: 0.55 }); makeCorrugated('contBlue', [42, 92, 132], 511, { rust: 0.45 });
      makeCorrugated('contGreen', [50, 112, 82], 521, { rust: 0.4 }); makeCorrugated('contOrange', [196, 104, 36], 531, { rust: 0.42 });
      makeCorrugated('contTeal', [40, 124, 130], 541, { rust: 0.5 }); makeCorrugated('contGrey', [128, 132, 134], 551, { rust: 0.4 });
      makeCorrugated('contWhite', [188, 184, 172], 561, { rust: 0.35 }); makeCorrugated('roofRust', [112, 78, 56], 571, { rust: 0.85, ribs: 16 });
      makeCorrugated('shutter', [112, 116, 120], 581, { rust: 0.32, ribs: 20 });
    }],
    ['木材、沙袋与地表', () => { makeWood('wood', [150, 108, 68], 601, 6); makeWood('woodDark', [92, 66, 44], 613, 5); buildSandbag(); buildGroundSets(); buildScratchedMetal(); }],
    ['细节、贴花与粒子', () => { buildAlphaTextures(); buildParticleTextures(); }],
    ['远景与标记', () => { TEX.skylineA = makeSkylineTexture(71); TEX.skylineB = makeSkylineTexture(97); TEX.smokeColA = makeSmokeColumnTexture(1); TEX.smokeColB = makeSmokeColumnTexture(2); }]
  ];
  for (let i = 0; i < steps.length; i++) {
    onProgress?.(i / steps.length, steps[i][0]);
    steps[i][1]();
    await nextFrame();
  }
  onProgress?.(1, '纹理生成完成');
}
