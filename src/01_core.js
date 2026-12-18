/* ============================================================================
 *  余烬围城 ASHFALL — 单文件 FPS
 *  模块分区：01 工具函数 / 02 纹理 / 03 材质 / 04 场景搭建 / 05 音效 /
 *           06 粒子特效 / 07 武器 / 08 敌人 AI / 09 玩法 / 10 HUD / 11 后期 / 12 主循环
 * ========================================================================== */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

/* ============================================================================
 * 01 · 工具函数
 * ========================================================================== */
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const clamp01 = v => v < 0 ? 0 : (v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => clamp01((v - a) / (b - a));
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
const dampAngle = (a, b, lambda, dt) => { let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * (1 - Math.exp(-lambda * dt)); };
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const choice = arr => arr[Math.floor(Math.random() * arr.length)];
const chance = p => Math.random() < p;
const gaussRand = () => { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

/** 可复现随机数生成器 */
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 整数哈希 → [0,1)，用于可平铺噪声 */
function hashInt(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}
/** 周期值噪声（无缝平铺） */
function tileNoise(x, y, per, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  let fx = x - x0, fy = y - y0;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (a, b) => hashInt(((a % per) + per) % per, ((b % per) + per) % per, seed);
  const a = w(x0, y0), b = w(x0 + 1, y0), c = w(x0, y0 + 1), d = w(x0 + 1, y0 + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}
/** 周期分形噪声，u,v ∈ [0,1) 时首尾无缝 */
function tileFbm(u, v, freq, oct, seed, gain = 0.5) {
  let x = u * freq, y = v * freq, per = freq;
  let amp = 0.5, sum = 0, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * tileNoise(x, y, per, seed + i * 37);
    norm += amp;
    x *= 2; y *= 2; per *= 2; amp *= gain;
  }
  return sum / norm;
}

/* ---------------- 全局常量 ---------------- */
const WORLD_HALF = 72;          // 可活动半边长（150m 见方）
const PLAYER_EYE = 1.65;
const GRAVITY = 19.0;

/** 画质预设 */
const QUALITY = {
  high:   { label: '高', pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1.5), msaa: 4, ao: true,  aoSamples: 16, pdSamples: 12, shadow: 2048, bloom: true,  fx: 1.0,  grass: 1.0, desc: '高：1.0~1.5x 分辨率 · 4x MSAA · GTAO 16 采样 · 2048 阴影 · 全量粒子。建议独立显卡。' },
  medium: { label: '中', pixelRatio: () => Math.min(window.devicePixelRatio || 1, 1.0) * 0.9, msaa: 2, ao: true, aoSamples: 12, pdSamples: 8, shadow: 1024, bloom: true, fx: 0.8, grass: 0.7, desc: '中：0.9x 分辨率 · 2x MSAA · GTAO 12 采样 · 1024 阴影 · 中量粒子。中等配置显卡可稳定 60FPS。' },
  low:    { label: '低', pixelRatio: () => 0.7, msaa: 0, ao: false, aoSamples: 8,  pdSamples: 6, shadow: 512,  bloom: true,  fx: 0.55, grass: 0.4, desc: '低：0.7x 分辨率 · 关闭 MSAA 与 GTAO · 512 阴影 · 减量粒子与植被。适合核显/老旧显卡。' }
};

/* ============================================================================
 * 碰撞体与射线检测基础
 * ========================================================================== */
const COLLIDERS = [];
/** 注册一个轴对齐碰撞体（cx,cz 中心；y0 起始高度；h 高度） */
function addCollider(cx, cz, w, d, h, mat = 'concrete', opt = {}) {
  const c = {
    minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2,
    minY: opt.y0 ?? 0, maxY: (opt.y0 ?? 0) + h,
    mat, nav: opt.nav !== false, alive: true, ref: opt.ref ?? null
  };
  COLLIDERS.push(c);
  return c;
}
/** 射线 vs AABB，返回进入距离 t（未命中返回 Infinity） */
function rayAABB(ox, oy, oz, dx, dy, dz, c, tMax) {
  let tmin = 0, tmax = tMax;
  if (Math.abs(dx) < 1e-9) { if (ox < c.minX || ox > c.maxX) return Infinity; }
  else { let t1 = (c.minX - ox) / dx, t2 = (c.maxX - ox) / dx; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
  if (Math.abs(dy) < 1e-9) { if (oy < c.minY || oy > c.maxY) return Infinity; }
  else { let t1 = (c.minY - oy) / dy, t2 = (c.maxY - oy) / dy; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
  if (Math.abs(dz) < 1e-9) { if (oz < c.minZ || oz > c.maxZ) return Infinity; }
  else { let t1 = (c.minZ - oz) / dz, t2 = (c.maxZ - oz) / dz; if (t1 > t2) { const s = t1; t1 = t2; t2 = s; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return Infinity; }
  return tmin;
}
/** 计算射线命中盒体的法线 */
function boxNormal(c, px, py, pz, dx, dy, dz) {
  const eps = 0.03;
  if (Math.abs(px - c.minX) < eps && dx > 0) return [-1, 0, 0];
  if (Math.abs(px - c.maxX) < eps && dx < 0) return [1, 0, 0];
  if (Math.abs(py - c.minY) < eps && dy > 0) return [0, -1, 0];
  if (Math.abs(py - c.maxY) < eps && dy < 0) return [0, 1, 0];
  if (Math.abs(pz - c.minZ) < eps && dz > 0) return [0, 0, -1];
  if (Math.abs(pz - c.maxZ) < eps && dz < 0) return [0, 0, 1];
  const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
  if (ay >= ax && ay >= az) return [0, dy > 0 ? -1 : 1, 0];
  if (ax >= az) return [dx > 0 ? -1 : 1, 0, 0];
  return [0, 0, dz > 0 ? -1 : 1];
}
/** 场景射线：碰撞体 + 地面。返回共享对象 {t,x,y,z,nx,ny,nz,mat,collider} 或 null（请立即读取字段） */
const _rayRes = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, mat: 'concrete', collider: null };
function raycastWorld(ox, oy, oz, dx, dy, dz, maxDist = 200, opt = {}) {
  let best = maxDist, hit = false, bc = null;
  const skipRef = opt.skipRef || null;
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    if (!c.alive) continue;
    if (skipRef && c.ref === skipRef) continue;
    if (opt.onlyNav && !c.nav) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, c, best);
    if (t < best) { best = t; hit = true; bc = c; }
  }
  let groundHit = false;
  if (!opt.ignoreGround && dy < -1e-6) {
    const tg = -oy / dy;
    if (tg > 0.001 && tg < best) { best = tg; groundHit = true; hit = true; }
  }
  if (!hit) return null;
  _rayRes.t = best; _rayRes.x = ox + dx * best; _rayRes.y = oy + dy * best; _rayRes.z = oz + dz * best;
  if (groundHit) {
    _rayRes.mat = 'dirt'; _rayRes.collider = null; _rayRes.nx = 0; _rayRes.ny = 1; _rayRes.nz = 0;
  } else {
    const n = boxNormal(bc, _rayRes.x, _rayRes.y, _rayRes.z, dx, dy, dz);
    _rayRes.mat = bc.mat; _rayRes.collider = bc; _rayRes.nx = n[0]; _rayRes.ny = n[1]; _rayRes.nz = n[2];
  }
  return _rayRes;
}
/** 两点之间是否无遮挡（直线视线） */
function hasLOS(ax, ay, az, bx, by, bz, pad = 0.08) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.05) return true;
  const ix = dx / dist, iy = dy / dist, iz = dz / dist;
  const tEnd = Math.max(0, dist - pad);
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    if (!c.alive) continue;
    const t = rayAABB(ax, ay, az, ix, iy, iz, c, tEnd);
    if (t < tEnd) return false;
  }
  return true;
}
/** 爆炸遮挡系数：无遮挡 1，被挡 0.25 */
function blastOcclusion(ax, ay, az, bx, by, bz) {
  return hasLOS(ax, ay, az, bx, by, bz, 0.3) ? 1.0 : 0.25;
}

/* 复用临时对象 */
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _e1 = new THREE.Euler();

/** 让几何体只保留 position / normal / uv 并转成非索引格式，便于安全合并 */
function sanitizeGeometry(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
  }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}
/** 按法线方向为 BoxGeometry 计算世界尺度 UV（避免拉伸） */
function uvBoxGeo(g, w, h, d, scale = 0.5) {
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    let u, v;
    if (nx > 0.5) { u = (pz + d / 2) * scale; v = (py + h / 2) * scale; }
    else if (ny > 0.5) { u = (px + w / 2) * scale; v = (pz + d / 2) * scale; }
    else { u = (px + w / 2) * scale; v = (py + h / 2) * scale; }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return g;
}
