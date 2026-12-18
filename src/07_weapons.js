/* ============================================================================
 * 07 · 武器系统（配置 / 第一人称模型 / 动画 / 射击逻辑）
 * ========================================================================== */
const BASE_FOV = 75;
const INPUT = { fire: false, firePressed: false, ads: false, mouseDX: 0, mouseDY: 0 };
const PLAYER = {
  pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(), yaw: 0, pitch: 0, eyeY: PLAYER_EYE,
  hp: 100, maxHp: 100, grenades: 3, maxGrenades: 5,
  onGround: true, sprinting: false, dead: false, invuln: 0, fov: BASE_FOV, adsT: 0,
  recoilPitch: 0, recoilYaw: 0, landDip: 0, landVel: 0, bobPhase: 0, stepAcc: 0, speedH: 0,
  throwT: 0, throwSpawned: false, throwDone: false, throwOffset: 0, lastHurtT: -99, hurtFlash: 0, deathCamT: 0
};

const WEAPON_DEFS = [
  { id: 'ar', name: 'AR-15 战术步枪', short: '突击步枪', auto: true, interval: 0.086, dmg: 27, headMult: 2.2, falloff: [28, 72, 0.55],
    spreadHip: 1.55, spreadAds: 0.16, bloomPerShot: 0.22, bloomMax: 1.9, bloomRecover: 4.2, recoilPitch: 0.0082, recoilYaw: 0.0044,
    mag: 30, maxReserve: 150, startReserve: 120, reloadTime: 2.15, reloadType: 'mag', adsFov: 50, adsTime: 0.16, viewKick: 1.0, pellets: 1, fireMode: '全自动', sfx: 'ar', sight: 'reddot',
    hipPos: [0.22, -0.215, -0.45], sightPoint: [0, 0.142, -0.045], adsZ: 0.31, muzzle: [0, 0.04, -0.83] },
  { id: 'smg', name: '维克托 冲锋枪', short: '冲锋枪', auto: true, interval: 0.062, dmg: 17, headMult: 2.0, falloff: [15, 44, 0.5],
    spreadHip: 1.3, spreadAds: 0.36, bloomPerShot: 0.16, bloomMax: 1.6, bloomRecover: 4.8, recoilPitch: 0.0050, recoilYaw: 0.0052,
    mag: 36, maxReserve: 216, startReserve: 144, reloadTime: 1.75, reloadType: 'mag', adsFov: 62, adsTime: 0.13, viewKick: 0.72, pellets: 1, fireMode: '全自动', sfx: 'smg', sight: 'holo',
    hipPos: [0.21, -0.21, -0.43], sightPoint: [0, 0.146, -0.075], adsZ: 0.30, muzzle: [0, 0.02, -0.49] },
  { id: 'shotgun', name: 'M870 泵动霰弹枪', short: '霰弹枪', auto: false, interval: 0.2, dmg: 12, headMult: 1.35, falloff: [10, 34, 0.22],
    spreadHip: 4.6, spreadAds: 3.4, bloomPerShot: 0.0, bloomMax: 0.0, bloomRecover: 4, recoilPitch: 0.03, recoilYaw: 0.012,
    mag: 6, maxReserve: 36, startReserve: 24, reloadTime: 0.52, reloadType: 'shell', adsFov: 68, adsTime: 0.2, viewKick: 1.75, pellets: 9, fireMode: '泵动', sfx: 'shotgun', sight: 'bead',
    pumpTime: 0.62, hipPos: [0.23, -0.225, -0.45], sightPoint: [0, 0.092, 0.04], adsZ: 0.34, muzzle: [0, 0.045, -0.85] },
  { id: 'dmr', name: 'M14 精确射手步枪', short: '射手步枪', auto: false, interval: 0.27, dmg: 64, headMult: 2.8, falloff: [55, 130, 0.7],
    spreadHip: 2.9, spreadAds: 0.03, bloomPerShot: 0.5, bloomMax: 0.9, bloomRecover: 3.2, recoilPitch: 0.024, recoilYaw: 0.0065,
    mag: 10, maxReserve: 60, startReserve: 30, reloadTime: 2.6, reloadType: 'mag', adsFov: 24, adsTime: 0.24, viewKick: 1.5, pellets: 1, fireMode: '半自动', sfx: 'dmr', sight: 'scope',
    hipPos: [0.22, -0.225, -0.45], sightPoint: [0, 0.135, 0.06], adsZ: 0.2, muzzle: [0, 0.025, -1.0] }
];

const WMAT = {};
let vmScene = null, vmCamera = null, vmRoot = null;
const WEAPONS = { list: [], cur: 0, switching: false, switchPhase: 'idle', switchT: 0, target: 0, swayX: 0, swayY: 0, swayVX: 0, swayVY: 0, time: 0 };

function curWeapon() { return WEAPONS.list[WEAPONS.cur]; }

function buildWeaponMaterials() {
  const M = WMAT;
  const mk = (color, metal, rough, env = 1.1, map = false) => { const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, envMapIntensity: env }); if (map) { m.roughnessMap = TEXSETS.brushed.rough; m.roughness = 1.0; m.normalMap = TEXSETS.brushed.normal; m.normalScale.set(0.25, 0.25); } return m; };
  M.metal = mk(0x34383d, 0.9, 0.34, 1.3, true);
  M.dark = mk(0x15171a, 0.55, 0.5, 1.0, true);
  M.polymer = mk(0x1d1f22, 0.08, 0.7, 0.7, false);
  M.tan = mk(0x7c6c52, 0.12, 0.66, 0.7, false);
  M.olive = mk(0x414a36, 0.15, 0.62, 0.7, false);
  M.wood = mk(0x6e3f22, 0.06, 0.52, 0.8, false); M.wood.map = TEXSETS.wood.map; M.wood.normalMap = TEXSETS.wood.normal; M.wood.roughnessMap = TEXSETS.wood.rough; M.wood.roughness = 1.0; M.wood.color.setHex(0x9a7a58);
  M.steel = mk(0xa4a9ad, 0.95, 0.24, 1.4, true);
  M.red = mk(0xa83426, 0.4, 0.42, 1.0, false);
  M.rubber = mk(0x101112, 0.0, 0.9, 0.3, false);
  M.glove = mk(0x26282b, 0.0, 0.86, 0.35, false);
  M.sleeve = mk(0x3c4233, 0.0, 0.94, 0.3, false);
  M.gold = mk(0xd9a441, 0.9, 0.3, 1.2, false);
  M.lens = new THREE.MeshBasicMaterial({ color: 0x223344, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  M.lensDark = new THREE.MeshBasicMaterial({ color: 0x04060a });
  M.flash = new THREE.MeshBasicMaterial({ map: TEX.pStar, color: new THREE.Color(1.9, 1.18, 0.48), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  M.flashCore = new THREE.MeshBasicMaterial({ map: TEX.pSoft, color: new THREE.Color(1.7, 0.88, 0.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  M.retDot = new THREE.MeshBasicMaterial({ map: TEX.retDot, color: new THREE.Color(2.6, 0.32, 0.18), transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
  M.retHolo = new THREE.MeshBasicMaterial({ map: TEX.retHolo, color: new THREE.Color(2.2, 0.38, 0.2), transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
}
function wp(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); parent.add(m); return m; }
const wRB = (w, h, d, r = 0.01) => new RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001)));
const wCY = (rt, rb, h, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);
const wBX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function wLimb(parent, mat, ax, ay, az, bx, by, bz, r, seg = 8) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), dir = b.clone().sub(a), len = dir.length();
  const m = new THREE.Mesh(wCY(r, r, len, seg), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m); return m;
}
function addGlovedArms(g, rHand, rElbow, lHand, lElbow, opt = {}) {
  const M = WMAT;
  const rw = new THREE.Vector3(rHand[0] + 0.02, rHand[1] - 0.045, rHand[2] - 0.035);
  const re = new THREE.Vector3(...rElbow);
  wLimb(g, M.sleeve, re.x, re.y, re.z, lerp(re.x, rw.x, 0.68), lerp(re.y, rw.y, 0.68), lerp(re.z, rw.z, 0.68), 0.056);
  wLimb(g, M.sleeve, re.x, re.y, re.z, lerp(re.x, rw.x, 0.3), lerp(re.y, rw.y, 0.3), lerp(re.z, rw.z, 0.3), 0.064);
  wLimb(g, M.glove, lerp(re.x, rw.x, 0.64), lerp(re.y, rw.y, 0.64), lerp(re.z, rw.z, 0.64), rw.x, rw.y, rw.z, 0.039);
  wp(g, wRB(0.068, 0.1, 0.085, 0.022), M.glove, rHand[0], rHand[1], rHand[2], opt.rrx ?? -0.32, 0.05, 0.05);
  for (let i = 0; i < 3; i++) wp(g, wRB(0.062, 0.021, 0.03, 0.008), M.glove, rHand[0] + 0.004, rHand[1] + 0.004 - i * 0.022, rHand[2] - 0.045 - i * 0.003, opt.rrx ?? -0.32);
  const lw = new THREE.Vector3(lHand[0] - 0.035, lHand[1] - 0.03, lHand[2] + 0.03);
  const le = new THREE.Vector3(...lElbow);
  wLimb(g, M.sleeve, le.x, le.y, le.z, lerp(le.x, lw.x, 0.66), lerp(le.y, lw.y, 0.66), lerp(le.z, lw.z, 0.66), 0.056);
  wLimb(g, M.sleeve, le.x, le.y, le.z, lerp(le.x, lw.x, 0.3), lerp(le.y, lw.y, 0.3), lerp(le.z, lw.z, 0.3), 0.064);
  wLimb(g, M.glove, lerp(le.x, lw.x, 0.62), lerp(le.y, lw.y, 0.62), lerp(le.z, lw.z, 0.62), lw.x, lw.y, lw.z, 0.039);
  wp(g, wRB(0.088, 0.058, 0.115, 0.02), M.glove, lHand[0], lHand[1], lHand[2], opt.lrx ?? 0.12, 0, opt.lrz ?? -0.25);
  for (let i = 0; i < 4; i++) wp(g, wRB(0.02, 0.05, 0.022, 0.008), M.glove, lHand[0] - 0.036 + i * 0.024, lHand[1] - 0.008, lHand[2] - 0.03, 0.1, 0, opt.lrz ?? -0.25);
}

function buildAR() {
  const M = WMAT, g = new THREE.Group();
  wp(g, wRB(0.072, 0.092, 0.34, 0.014), M.metal, 0, 0, -0.02);
  wp(g, wRB(0.062, 0.05, 0.33, 0.01), M.metal, 0, 0.062, -0.055);
  wp(g, wRB(0.034, 0.02, 0.13, 0.006), M.dark, -0.022, -0.005, 0.02);
  wp(g, wRB(0.03, 0.018, 0.05, 0.005), M.steel, 0.036, 0.02, 0.02);
  wp(g, wBX(0.028, 0.012, 0.44), M.dark, 0, 0.094, -0.11);
  for (let i = 0; i < 10; i++) wp(g, wBX(0.034, 0.008, 0.02), M.dark, 0, 0.102, 0.08 - i * 0.042);
  wp(g, wRB(0.07, 0.078, 0.3, 0.014), M.tan, 0, 0.042, -0.36);
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) wp(g, wBX(0.006, 0.017, 0.048), M.dark, sx * 0.0355, 0.045, -0.26 - i * 0.052);
  wp(g, wBX(0.03, 0.01, 0.28), M.dark, 0, 0.084, -0.36);
  for (let i = 0; i < 5; i++) wp(g, wBX(0.034, 0.007, 0.02), M.dark, 0, 0.09, -0.25 - i * 0.052);
  wp(g, wBX(0.026, 0.008, 0.26), M.dark, 0, 0.001, -0.36);
  wp(g, wCY(0.011, 0.011, 0.32, 10), M.steel, 0, 0.042, -0.63, Math.PI / 2);
  wp(g, wBX(0.032, 0.04, 0.05), M.metal, 0, 0.062, -0.55);
  wp(g, wCY(0.021, 0.023, 0.085, 10), M.dark, 0, 0.042, -0.8, Math.PI / 2);
  for (const dz of [-0.03, 0, 0.03]) wp(g, wBX(0.046, 0.014, 0.01), M.metal, 0, 0.042, -0.8 + dz);
  const mag = new THREE.Group(); mag.position.set(0, -0.02, -0.055); g.add(mag);
  wp(mag, wRB(0.042, 0.19, 0.072, 0.01), M.dark, 0, -0.1, -0.012, 0.16);
  for (let i = 0; i < 3; i++) wp(mag, wBX(0.046, 0.012, 0.076), M.metal, 0, -0.05 - i * 0.05, -0.008 - i * 0.008, 0.16);
  wp(mag, wBX(0.05, 0.016, 0.08), M.metal, 0, -0.195, -0.045, 0.16);
  wp(g, wRB(0.04, 0.12, 0.058, 0.014), M.polymer, 0, -0.115, 0.105, -0.3);
  wp(g, wBX(0.012, 0.008, 0.09), M.dark, 0, -0.097, 0.025);
  wp(g, wBX(0.01, 0.03, 0.012), M.steel, 0, -0.075, 0.045, 0.25);
  wp(g, wBX(0.006, 0.022, 0.024), M.dark, 0.045, -0.02, 0.035);
  wp(g, wCY(0.019, 0.019, 0.22, 8), M.dark, 0, 0.04, 0.24, Math.PI / 2);
  wp(g, wRB(0.055, 0.115, 0.2, 0.018), M.polymer, 0, 0.02, 0.36);
  wp(g, wBX(0.062, 0.13, 0.026), M.rubber, 0, 0.015, 0.465);
  wp(g, wRB(0.046, 0.032, 0.13, 0.01), M.polymer, 0, 0.09, 0.35);
  const charge = new THREE.Group(); charge.position.set(0, 0.078, 0.14); g.add(charge);
  wp(charge, wBX(0.052, 0.014, 0.05), M.steel, 0, 0, 0);
  wp(charge, wBX(0.018, 0.014, 0.026), M.dark, -0.03, 0, 0.022);
  wp(g, wRB(0.038, 0.016, 0.075, 0.006), M.dark, 0, 0.106, -0.045);
  wp(g, wBX(0.007, 0.044, 0.052), M.dark, -0.024, 0.136, -0.045);
  wp(g, wBX(0.007, 0.044, 0.052), M.dark, 0.024, 0.136, -0.045);
  wp(g, wBX(0.055, 0.007, 0.052), M.dark, 0, 0.161, -0.045);
  wp(g, wBX(0.055, 0.007, 0.052), M.dark, 0, 0.111, -0.045);
  wp(g, wBX(0.036, 0.03, 0.004), M.lens, 0, 0.137, -0.016);
  wp(g, wCY(0.009, 0.009, 0.016, 8), M.steel, -0.034, 0.14, -0.045, 0, 0, Math.PI / 2);
  const ret = wp(g, new THREE.PlaneGeometry(0.014, 0.014), M.retDot, 0, 0.142, -0.045); ret.renderOrder = 60;
  const flash = wp(g, new THREE.PlaneGeometry(0.3, 0.3), M.flash, 0, 0.042, -0.88); flash.visible = false; flash.renderOrder = 40;
  const flash2 = wp(g, new THREE.PlaneGeometry(0.24, 0.24), M.flashCore, 0, 0.042, -0.86); flash2.visible = false; flash2.renderOrder = 39;
  addGlovedArms(g, [0.005, -0.13, 0.105], [0.26, -0.52, 0.4], [0.0, -0.035, -0.37], [-0.27, -0.5, 0.2]);
  g.userData = { mag, charge, flash, flash2: flash2, pump: null, ret };
  return g;
}
function buildSMG() {
  const M = WMAT, g = new THREE.Group();
  wp(g, wRB(0.064, 0.088, 0.27, 0.014), M.metal, 0, 0, 0);
  wp(g, wRB(0.052, 0.03, 0.2, 0.008), M.dark, 0, 0.058, 0.0);
  wp(g, wBX(0.03, 0.01, 0.26), M.dark, 0, 0.076, -0.01);
  for (let i = 0; i < 7; i++) wp(g, wBX(0.036, 0.007, 0.018), M.dark, 0, 0.083, 0.08 - i * 0.036);
  wp(g, wRB(0.072, 0.074, 0.18, 0.016), M.polymer, 0, 0.018, -0.21);
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) wp(g, wBX(0.006, 0.022, 0.042), M.dark, sx * 0.0365, 0.025, -0.155 - i * 0.04);
  wp(g, wBX(0.028, 0.009, 0.2), M.dark, 0, 0.058, -0.21);
  wp(g, wRB(0.036, 0.07, 0.045, 0.01), M.polymer, 0, -0.042, -0.215);
  wp(g, wCY(0.011, 0.011, 0.14, 10), M.steel, 0, 0.018, -0.37, Math.PI / 2);
  wp(g, wCY(0.019, 0.019, 0.075, 10), M.dark, 0, 0.018, -0.455, Math.PI / 2);
  for (const dz of [-0.02, 0.015]) wp(g, wBX(0.042, 0.01, 0.012), M.metal, 0, 0.018, -0.455 + dz);
  const mag = new THREE.Group(); mag.position.set(0, -0.03, -0.045); g.add(mag);
  wp(mag, wRB(0.036, 0.25, 0.054, 0.008), M.dark, 0, -0.135, -0.01, -0.05);
  wp(mag, wBX(0.042, 0.02, 0.062), M.metal, 0, -0.265, -0.017, -0.05);
  for (let i = 0; i < 4; i++) wp(mag, wBX(0.04, 0.006, 0.058), M.metal, 0, -0.07 - i * 0.045, -0.006, -0.05);
  wp(g, wRB(0.04, 0.115, 0.058, 0.014), M.polymer, 0, -0.11, 0.09, -0.28);
  wp(g, wBX(0.012, 0.008, 0.085), M.dark, 0, -0.092, 0.02);
  wp(g, wBX(0.01, 0.03, 0.012), M.steel, 0, -0.07, 0.035, 0.25);
  for (const sx of [-1, 1]) wp(g, wBX(0.012, 0.016, 0.24), M.steel, sx * 0.03, 0.034, 0.25);
  wp(g, wRB(0.052, 0.13, 0.035, 0.012), M.polymer, 0, 0.012, 0.365);
  wp(g, wBX(0.058, 0.14, 0.02), M.rubber, 0, 0.01, 0.385);
  const charge = new THREE.Group(); charge.position.set(0.046, 0.03, 0.045); g.add(charge);
  wp(charge, wBX(0.022, 0.022, 0.04), M.steel, 0.01, 0, 0);
  wp(charge, wCY(0.008, 0.008, 0.035, 8), M.steel, 0.025, 0, 0, 0, 0, Math.PI / 2);
  wp(g, wRB(0.05, 0.014, 0.08, 0.006), M.dark, 0, 0.093, -0.085);
  wp(g, wBX(0.008, 0.056, 0.064), M.dark, -0.03, 0.136, -0.085);
  wp(g, wBX(0.008, 0.056, 0.064), M.dark, 0.03, 0.136, -0.085);
  wp(g, wBX(0.068, 0.008, 0.064), M.dark, 0, 0.166, -0.085);
  wp(g, wRB(0.02, 0.016, 0.03, 0.004), M.metal, 0, 0.108, -0.125);
  const ret = wp(g, new THREE.PlaneGeometry(0.044, 0.044), M.retHolo, 0, 0.146, -0.075); ret.renderOrder = 60;
  const flash = wp(g, new THREE.PlaneGeometry(0.26, 0.26), M.flash, 0, 0.018, -0.53); flash.visible = false; flash.renderOrder = 40;
  const flash2 = wp(g, new THREE.PlaneGeometry(0.2, 0.2), M.flashCore, 0, 0.018, -0.51); flash2.visible = false; flash2.renderOrder = 39;
  addGlovedArms(g, [0.005, -0.125, 0.09], [0.25, -0.5, 0.38], [0.0, -0.03, -0.225], [-0.25, -0.48, 0.2]);
  g.userData = { mag, charge, flash, flash2, pump: null, ret };
  return g;
}
function buildShotgun() {
  const M = WMAT, g = new THREE.Group();
  wp(g, wRB(0.068, 0.092, 0.3, 0.014), M.metal, 0, 0, 0);
  wp(g, wRB(0.02, 0.035, 0.1, 0.006), M.dark, 0.04, 0.02, 0.0);
  wp(g, wBX(0.03, 0.01, 0.24), M.dark, 0, 0.052, -0.02);
  wp(g, wCY(0.017, 0.017, 0.68, 12), M.steel, 0, 0.048, -0.5, Math.PI / 2);
  wp(g, new THREE.CylinderGeometry(0.023, 0.023, 0.4, 10, 1, true), M.dark, 0, 0.048, -0.46, Math.PI / 2);
  for (let i = 0; i < 5; i++) wp(g, wBX(0.05, 0.012, 0.016), M.metal, 0, 0.048, -0.3 - i * 0.075);
  wp(g, wCY(0.014, 0.014, 0.56, 10), M.metal, 0, 0.004, -0.44, Math.PI / 2);
  wp(g, wBX(0.04, 0.05, 0.035), M.metal, 0, 0.026, -0.72);
  wp(g, wBX(0.012, 0.024, 0.02), M.gold, 0, 0.075, -0.83);
  wp(g, wBX(0.016, 0.03, 0.016), M.dark, 0, 0.056, -0.83);
  const pump = new THREE.Group(); pump.position.set(0, 0, -0.36); g.add(pump);
  wp(pump, wRB(0.08, 0.074, 0.2, 0.02), M.polymer, 0, 0.0, 0);
  for (let i = 0; i < 6; i++) wp(pump, wBX(0.086, 0.014, 0.012), M.dark, 0, -0.006, -0.075 + i * 0.03);
  for (const sx of [-1, 1]) wp(pump, wBX(0.008, 0.012, 0.2), M.steel, sx * 0.03, 0.038, 0.1);
  wp(g, wRB(0.046, 0.115, 0.062, 0.015), M.polymer, 0, -0.09, 0.135, -0.42);
  wp(g, wBX(0.012, 0.008, 0.09), M.dark, 0, -0.085, 0.04);
  wp(g, wBX(0.01, 0.03, 0.012), M.steel, 0, -0.062, 0.06, 0.25);
  wp(g, wRB(0.054, 0.125, 0.3, 0.025), M.wood, 0, -0.03, 0.32, 0.1);
  wp(g, wRB(0.044, 0.035, 0.16, 0.012), M.wood, 0, 0.035, 0.3, 0.08);
  wp(g, wBX(0.06, 0.14, 0.026), M.rubber, 0, -0.045, 0.475, 0.08);
  const charge = new THREE.Group(); charge.position.set(0, 0, 0); g.add(charge);
  const ret = new THREE.Group(); ret.position.set(0, 0.092, 0.04); g.add(ret);
  wp(ret, new THREE.TorusGeometry(0.015, 0.0038, 6, 14), M.metal, 0, 0, 0);
  const flash = wp(g, new THREE.PlaneGeometry(0.36, 0.36), M.flash, 0, 0.048, -0.92); flash.visible = false; flash.renderOrder = 40;
  const flash2 = wp(g, new THREE.PlaneGeometry(0.3, 0.3), M.flashCore, 0, 0.048, -0.9); flash2.visible = false; flash2.renderOrder = 39;
  addGlovedArms(g, [0.005, -0.105, 0.13], [0.27, -0.5, 0.4], [0.0, -0.055, -0.37], [-0.28, -0.48, 0.14]);
  g.userData = { mag: null, charge, flash, flash2, pump, ret };
  return g;
}
function buildDMR() {
  const M = WMAT, g = new THREE.Group();
  wp(g, wRB(0.066, 0.09, 0.42, 0.014), M.metal, 0, 0, 0.0);
  wp(g, wBX(0.03, 0.012, 0.36), M.dark, 0, 0.056, -0.02);
  for (let i = 0; i < 9; i++) wp(g, wBX(0.036, 0.007, 0.02), M.dark, 0, 0.064, 0.11 - i * 0.036);
  wp(g, wRB(0.074, 0.078, 0.34, 0.016), M.olive, 0, 0.008, -0.38);
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) wp(g, wBX(0.006, 0.02, 0.05), M.dark, sx * 0.0375, 0.012, -0.24 - i * 0.065);
  wp(g, wBX(0.028, 0.009, 0.3), M.dark, 0, 0.05, -0.38);
  wp(g, wCY(0.014, 0.017, 0.58, 12), M.steel, 0, 0.025, -0.64, Math.PI / 2);
  wp(g, wCY(0.024, 0.027, 0.095, 10), M.dark, 0, 0.025, -0.955, Math.PI / 2);
  for (const dz of [-0.025, 0.015]) wp(g, wBX(0.052, 0.016, 0.014), M.metal, 0, 0.025, -0.955 + dz);
  wp(g, wBX(0.034, 0.04, 0.05), M.metal, 0, 0.055, -0.56);
  const mag = new THREE.Group(); mag.position.set(0, -0.03, 0.015); g.add(mag);
  wp(mag, wRB(0.04, 0.15, 0.085, 0.01), M.dark, 0, -0.08, 0, 0.12);
  wp(mag, wBX(0.046, 0.018, 0.092), M.metal, 0, -0.158, -0.01, 0.12);
  wp(mag, wBX(0.044, 0.01, 0.088), M.steel, 0, -0.05, 0.005, 0.12);
  wp(g, wRB(0.042, 0.12, 0.06, 0.015), M.wood, 0, -0.1, 0.16, -0.3);
  wp(g, wBX(0.012, 0.008, 0.09), M.dark, 0, -0.083, 0.065);
  wp(g, wBX(0.01, 0.03, 0.012), M.steel, 0, -0.058, 0.085, 0.25);
  wp(g, wRB(0.06, 0.12, 0.31, 0.024), M.wood, 0, -0.01, 0.36, 0.04);
  wp(g, wRB(0.05, 0.045, 0.17, 0.018), M.wood, 0, 0.065, 0.34);
  wp(g, wRB(0.05, 0.065, 0.13, 0.02), M.wood, 0, -0.055, 0.37);
  wp(g, wBX(0.065, 0.155, 0.028), M.rubber, 0, -0.02, 0.53);
  const charge = new THREE.Group(); charge.position.set(0.04, 0.024, 0.1); g.add(charge);
  wp(charge, wCY(0.008, 0.008, 0.05, 8), M.steel, 0.022, 0, 0, 0, 0, Math.PI / 2);
  wp(charge, new THREE.SphereGeometry(0.014, 8, 6), M.steel, 0.048, 0, 0);
  wp(g, wBX(0.03, 0.035, 0.03), M.dark, 0, 0.085, -0.02);
  wp(g, wBX(0.03, 0.035, 0.03), M.dark, 0, 0.085, -0.2);
  wp(g, wCY(0.028, 0.028, 0.32, 16), M.dark, 0, 0.135, -0.11, Math.PI / 2);
  wp(g, wCY(0.039, 0.03, 0.085, 16), M.dark, 0, 0.135, -0.295, Math.PI / 2);
  wp(g, wCY(0.034, 0.03, 0.075, 16), M.dark, 0, 0.135, 0.08, Math.PI / 2);
  wp(g, wCY(0.037, 0.037, 0.02, 16), M.rubber, 0, 0.135, 0.118, Math.PI / 2);
  wp(g, wCY(0.013, 0.013, 0.03, 10), M.steel, 0, 0.172, -0.11);
  wp(g, wCY(0.013, 0.013, 0.03, 10), M.steel, 0.039, 0.135, -0.11, 0, 0, Math.PI / 2);
  wp(g, new THREE.CircleGeometry(0.027, 20), M.lensDark, 0, 0.135, 0.119);
  wp(g, new THREE.CircleGeometry(0.034, 20), M.lens, 0, 0.135, -0.339, 0, Math.PI);
  const flash = wp(g, new THREE.PlaneGeometry(0.38, 0.38), M.flash, 0, 0.026, -1.04); flash.visible = false; flash.renderOrder = 40;
  const flash2 = wp(g, new THREE.PlaneGeometry(0.3, 0.3), M.flashCore, 0, 0.026, -1.02); flash2.visible = false; flash2.renderOrder = 39;
  addGlovedArms(g, [0.005, -0.115, 0.16], [0.26, -0.5, 0.44], [0.0, -0.045, -0.39], [-0.27, -0.5, 0.16]);
  g.userData = { mag, charge, flash, flash2, pump: null, ret: null };
  return g;
}

function initWeapons(weaponScene, envTex) {
  vmScene = weaponScene; buildWeaponMaterials();
  vmScene.environment = envTex || null;
  vmScene.add(new THREE.HemisphereLight(0xbcd2ff, 0x4a3020, 1.35));
  const key = new THREE.DirectionalLight(0xffd0a0, 2.8); key.position.set(1.4, 2.2, 1.2); vmScene.add(key);
  const rim = new THREE.DirectionalLight(0x7fa6ff, 1.3); rim.position.set(-1.8, 0.6, -1.5); vmScene.add(rim);
  vmCamera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.015, 20);
  vmScene.add(vmCamera);
  vmRoot = new THREE.Group(); vmScene.add(vmRoot);
  const builders = [buildAR, buildSMG, buildShotgun, buildDMR];
  WEAPONS.list = WEAPON_DEFS.map((def, i) => {
    const group = builders[i](); group.visible = i === 0; vmRoot.add(group);
    group.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    const sp = new THREE.Vector3(...def.sightPoint);
    const r = {
      def, group, mag: group.userData.mag, charge: group.userData.charge, pump: group.userData.pump, ret: group.userData.ret, flash: group.userData.flash, flashCore: group.userData.flash2,
      ammo: def.mag, reserve: def.startReserve, cooldown: 0, bloom: 0, reloading: false, reloadT: 0, reloadDur: def.reloadTime, reloadStage: 0, shellT: 0,
      pumpPending: false, pumpDelay: 0, pumpT: 0, pumpStage: 0, autoReload: 0, flashT: 0, throwBlock: 0,
      adsT: 0, kick: 0, kickVel: 0, rotKick: 0, rotKickVel: 0, reloadTilt: 0, sprintT: 0,
      hip: null, adsPos: new THREE.Vector3(-sp.x, -sp.y, -def.adsZ - sp.z), sp,
      magRestY: group.userData.mag ? group.userData.mag.position.y : 0,
      pumpRestZ: group.userData.pump ? group.userData.pump.position.z : 0, chargeRestZ: group.userData.charge ? group.userData.charge.position.z : 0
    };
    r.hip = new THREE.Vector3(def.hipPos[0], def.hipPos[1], def.hipPos[2]);
    return r;
  });
  resetLoadout();
  WEAPONS.cur = 0; WEAPONS.switching = false; WEAPONS.switchPhase = 'idle';
}
/** 重置武器弹药与可见性（开局 / 重新开始时调用） */
function resetLoadout() {
  for (let i = 0; i < WEAPONS.list.length; i++) {
    const r = WEAPONS.list[i], def = r.def;
    r.ammo = def.mag; r.reserve = def.startReserve; r.cooldown = 0; r.bloom = 0; r.reloading = false; r.reloadT = 0; r.reloadStage = 0; r.shellT = 0;
    r.pumpPending = false; r.pumpDelay = 0; r.pumpT = 0; r.pumpStage = 0; r.autoReload = 0; r.flashT = 0; r.throwBlock = 0;
    r.adsT = 0; r.kick = 0; r.kickVel = 0; r.rotKick = 0; r.rotKickVel = 0; r.reloadTilt = 0; r.sprintT = 0;
    if (r.mag) { r.mag.visible = true; r.mag.position.y = r.magRestY; } if (r.charge) r.charge.position.z = r.chargeRestZ; if (r.pump) r.pump.position.z = r.pumpRestZ;
    if (r.flash) { r.flash.visible = false; r.flashCore.visible = false; }
    r.group.visible = i === 0;
  }
  WEAPONS.cur = 0; WEAPONS.switching = false; WEAPONS.switchPhase = 'idle'; WEAPONS.switchT = 0;
  PLAYER.adsT = 0; PLAYER.fov = BASE_FOV; PLAYER.throwT = 0; PLAYER.throwOffset = 0;
}

/* ---------------- 武器操作接口 ---------------- */
function switchWeapon(idx) {
  if (idx < 0 || idx >= WEAPONS.list.length || idx === WEAPONS.cur || WEAPONS.switching || PLAYER.dead) return;
  const r = curWeapon();
  if (r.reloading) cancelReload(r);
  WEAPONS.switching = true; WEAPONS.switchPhase = 'down'; WEAPONS.switchT = 0; WEAPONS.target = idx;
  SFX.weaponSwitch();
}
function cancelReload(r) {
  r.reloading = false; r.reloadT = 0; r.reloadStage = 0; r.shellT = 0;
  if (r.mag) { r.mag.visible = true; r.mag.position.y = r.magRestY; }
  if (r.charge) r.charge.position.z = r.chargeRestZ;
}
function startReload(r = curWeapon()) {
  const def = r.def;
  if (r.reloading || r.ammo >= def.mag || r.reserve <= 0 || WEAPONS.switching || r.pumpPending) return false;
  r.reloading = true; r.reloadT = 0; r.reloadStage = 0; r.shellT = 0;
  return true;
}
function refillReserves() { for (const w of WEAPONS.list) w.reserve = w.def.maxReserve; }
function refillAllWeapons() { for (const w of WEAPONS.list) { w.ammo = w.def.mag; w.reserve = w.def.maxReserve; if (w.reloading) cancelReload(w); } }
function addReserveFraction(f) { for (const w of WEAPONS.list) w.reserve = Math.min(w.def.maxReserve, w.reserve + Math.round(w.def.maxReserve * f)); }
function currentSpreadDeg(r) {
  const def = r.def, p = PLAYER;
  let s = lerp(def.spreadHip, def.spreadAds, r.adsT) + r.bloom;
  s += clamp(p.speedH / 7.8, 0, 1) * (1.25 - r.adsT * 0.85);
  if (!p.onGround) s += 1.8;
  if (p.sprinting) s += 1.2;
  return s;
}
function startGrenadeThrow() {
  if (PLAYER.grenades <= 0 || PLAYER.dead || PLAYER.throwT > 0 || curWeapon().throwBlock > 0) return false;
  PLAYER.throwT = 0.0001; PLAYER.throwSpawned = false;
  const r = curWeapon(); if (r.reloading) cancelReload(r);
  SFX.grenadePin();
  return true;
}

/* ---------------- 开火 ---------------- */
function fireShot(r) {
  const def = r.def, cam = camera;
  r.cooldown = def.interval; r.ammo--;
  GAME.stats.shots++;
  const ox = cam.position.x, oy = cam.position.y, oz = cam.position.z;
  const fwd = _v2.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
  const right = _v3.set(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = _v4.set(0, 1, 0).applyQuaternion(cam.quaternion);
  const fx = fwd.x, fy = fwd.y, fz = fwd.z, rx = right.x, ry2 = right.y, rz2 = right.z, ux = up.x, uy = up.y, uz = up.z;
  let anyHit = false, anyKill = false, anyHead = false;
  for (let pi = 0; pi < def.pellets; pi++) {
    const spread = currentSpreadDeg(r) * DEG;
    const sx = gaussRand() * spread * 0.5, sy = gaussRand() * spread * 0.5;
    let dx = fx + rx * sx + ux * sy, dy = fy + ry2 * sx + uy * sy, dz = fz + rz2 * sx + uz * sy;
    const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    let hitPoint = null;
    const eHit = enemyRaycast(ox, oy, oz, dx, dy, dz, 200);
    let wt = 1e9, wmat = null, wcol = null, wpx = 0, wpy = 0, wpz = 0, wnx = 0, wny = 0, wnz = 0;
    const wr = raycastWorld(ox, oy, oz, dx, dy, dz, 200);
    if (wr) { wt = wr.t; wmat = wr.mat; wcol = wr.collider; wpx = wr.x; wpy = wr.y; wpz = wr.z; wnx = wr.nx; wny = wr.ny; wnz = wr.nz; }
    if (eHit && eHit.t < wt) {
      const distF = clamp01((eHit.t - def.falloff[0]) / Math.max(1, def.falloff[1] - def.falloff[0]));
      const dmg = def.dmg * lerp(1, def.falloff[2], distF) * (eHit.head ? def.headMult : 1);
      const res = hitEnemyFromPlayer(eHit.enemy, dmg, eHit.head, eHit.px, eHit.py, eHit.pz, dx, dy, dz, def);
      anyHit = true; if (res && res.killed) anyKill = true; if (eHit.head) anyHead = true;
      hitPoint = [eHit.px, eHit.py, eHit.pz];
    } else if (wmat) {
      const distF = clamp01((wt - def.falloff[0]) / Math.max(1, def.falloff[1] - def.falloff[0]));
      const dmg = def.dmg * lerp(1, def.falloff[2], distF);
      FXS.impact(wmat, wpx, wpy, wpz, wnx, wny, wnz, dx, dy, dz);
      if (wcol && wcol.ref && wcol.ref.isBarrel) hitBarrel(wcol.ref, dmg * (def.pellets > 1 ? 0.45 : 1), wpx, wpy, wpz, dx, dy, dz);
      hitPoint = [wpx, wpy, wpz];
    }
    if (def.pellets === 1 || pi < 3) {
      const off = 1.7, la = 0.1 * (1 - r.adsT), lb = -0.07 * (1 - r.adsT);
      const tx0 = ox + rx * la + ux * lb + fx * off, ty0 = oy + ry2 * la + uy * lb + fy * off, tz0 = oz + rz2 * la + uz * lb + fz * off;
      if (hitPoint) {
        if (Math.hypot(hitPoint[0] - tx0, hitPoint[1] - ty0, hitPoint[2] - tz0) > 0.8) FXS.tracers.fire(tx0, ty0, tz0, hitPoint[0], hitPoint[1], hitPoint[2], [2.3, 1.55, 0.7], def.id === 'dmr' ? 0.022 : 0.016, 0.05);
      } else FXS.tracers.fire(tx0, ty0, tz0, tx0 + dx * 85, ty0 + dy * 85, tz0 + dz * 85, [2.3, 1.55, 0.7], 0.016, 0.05);
    }
  }
  if (anyHit) { GAME.stats.hits++; HUD.hitmarker(anyHead, anyKill); SFX.hitmarker(anyHead); if (anyKill) SFX.killConfirm(); }
  const adsMul = 1 - 0.32 * r.adsT;
  PLAYER.recoilPitch += def.recoilPitch * rand(0.85, 1.15) * adsMul;
  PLAYER.recoilYaw += def.recoilYaw * rand(-1, 1) * adsMul;
  r.bloom = Math.min(def.bloomMax, r.bloom + def.bloomPerShot);
  r.kick += 0.028 * def.viewKick; r.kickVel += 0.55 * def.viewKick;
  r.rotKick += 0.035 * def.viewKick; r.rotKickVel += 0.9 * def.viewKick;
  r.flashT = 0.05; r.flash.visible = true; r.flashCore.visible = true;
  r.flash.rotation.z = rand(0, TAU); r.flash.scale.setScalar(rand(0.45, 0.72) * (def.id === 'shotgun' ? 1.25 : 1)); r.flashCore.scale.setScalar(rand(0.42, 0.62)); r.flashCore.rotation.z = rand(0, TAU);
  const mx = ox + rx * (0.14 * (1 - r.adsT)) + ux * (-0.1 * (1 - r.adsT)) + fx * 0.95;
  const my = oy + ry2 * (0.14 * (1 - r.adsT)) + uy * (-0.1 * (1 - r.adsT)) + fy * 0.95;
  const mz = oz + rz2 * (0.14 * (1 - r.adsT)) + uz * (-0.1 * (1 - r.adsT)) + fz * 0.95;
  pulseLight('muzzle', _v1.set(mx, my, mz), def.id === 'shotgun' || def.id === 'dmr' ? 65 : 45);
  FXS.muzzleSmoke(mx, my, mz, fx, fy, fz, def.id === 'shotgun' ? 1.5 : 1.0);
  SFX.gunshot(def.sfx);
  addShake(def.id === 'shotgun' || def.id === 'dmr' ? 0.24 * def.viewKick : 0.07);
  const sx0 = ox + rx * 0.15 + ux * -0.11 + fx * 0.42, sy0 = oy + ry2 * 0.15 + uy * -0.11 + fy * 0.42, sz0 = oz + rz2 * 0.15 + uz * -0.11 + fz * 0.42;
  FXS.shells.eject(_v1.set(sx0, sy0, sz0), _v2.set(rx * rand(1.7, 2.6) + ux * rand(1.1, 1.9) + PLAYER.vel.x, ry2 * rand(1.7, 2.6) + uy * rand(1.1, 1.9) + 0.6, rz2 * rand(1.7, 2.6) + uz * rand(1.1, 1.9) + PLAYER.vel.z), def.id === 'shotgun');
  noiseAlert(ox, oy, oz, def.id === 'shotgun' || def.id === 'dmr' ? 62 : 46);
  if (def.id === 'shotgun') { r.pumpPending = true; r.pumpDelay = 0.12; r.pumpT = 0; r.pumpStage = 0; }
  if (r.ammo === 0) r.autoReload = 0.35;
}

/* ---------------- 每帧更新 ---------------- */
function updateWeapons(dt) {
  const p = PLAYER;
  WEAPONS.time += dt;
  p.recoilPitch = damp(p.recoilPitch, 0, 7.5, dt); p.recoilYaw = damp(p.recoilYaw, 0, 7.5, dt);
  if (WEAPONS.switching) {
    WEAPONS.switchT += dt / (WEAPONS.switchPhase === 'down' ? 0.2 : 0.24);
    if (WEAPONS.switchPhase === 'down' && WEAPONS.switchT >= 1) {
      curWeapon().group.visible = false; WEAPONS.cur = WEAPONS.target; curWeapon().group.visible = true;
      WEAPONS.switchPhase = 'up'; WEAPONS.switchT = 0;
    } else if (WEAPONS.switchPhase === 'up' && WEAPONS.switchT >= 1) { WEAPONS.switching = false; WEAPONS.switchPhase = 'idle'; WEAPONS.switchT = 0; }
  }
  const r = curWeapon(), def = r.def;
  r.cooldown = Math.max(0, r.cooldown - dt);
  r.bloom = damp(r.bloom, 0, def.bloomRecover, dt);
  r.flashT -= dt; if (r.flashT <= 0) { r.flash.visible = false; r.flashCore.visible = false; }
  const canAds = INPUT.ads && !r.reloading && !p.sprinting && !r.pumpPending && !WEAPONS.switching && !p.dead && p.throwT <= 0 && r.throwBlock <= 0;
  r.adsT = damp(r.adsT, canAds ? 1 : 0, 1 / (def.adsTime * 0.42), dt);
  if (r.adsT < 0.002) r.adsT = 0; if (r.adsT > 0.998) r.adsT = 1;
  p.adsT = r.adsT;
  p.fov = lerp(BASE_FOV, def.adsFov, easeInOut(r.adsT));
  // 狙击镜：完全开镜时隐藏武器模型，由屏幕空间瞄准镜遮罩接管（避免镜筒遮挡视野）
  if (!WEAPONS.switching) r.group.visible = !(def.sight === 'scope' && r.adsT > 0.72);
  if (p.throwT > 0) {
    p.throwT += dt;
    if (!p.throwSpawned && p.throwT >= 0.3) { p.throwSpawned = true; p.grenades--; spawnGrenadeFromPlayer(); r.throwBlock = 0.35; }
    if (p.throwT >= 0.55) { p.throwT = 0; }
  }
  p.throwOffset = damp(p.throwOffset, p.throwT > 0 ? Math.sin(clamp01(p.throwT / 0.55) * Math.PI) : 0, 16, dt);
  r.throwBlock = Math.max(0, r.throwBlock - dt);
  if (r.ammo === 0 && r.reserve > 0 && !r.reloading && !r.pumpPending && !WEAPONS.switching && !p.dead) {
    r.autoReload -= dt; if (r.autoReload <= 0) { if (startReload(r)) r.autoReload = 0.4; }
  }
  if (r.pumpPending) {
    if (r.pumpDelay > 0) r.pumpDelay -= dt;
    else {
      r.pumpT += dt / def.pumpTime;
      if (r.pumpStage === 0) { r.pumpStage = 1; SFX.reload('pump1'); }
      if (r.pumpStage === 1 && r.pumpT >= 0.55) { r.pumpStage = 2; SFX.reload('pump2'); }
      if (r.pumpT >= 1) { r.pumpPending = false; r.pumpT = 0; r.pumpStage = 0; }
    }
    if (r.pump) { const k = r.pumpPending ? Math.sin(clamp01(r.pumpT) * Math.PI) : 0; r.pump.position.z = r.pumpRestZ + k * 0.095; }
  }
  if (r.reloading) {
    if (def.reloadType === 'shell') {
      r.shellT += dt;
      if (r.shellT >= def.reloadTime) {
        r.shellT -= def.reloadTime;
        if (r.ammo < def.mag && r.reserve > 0) { r.ammo++; r.reserve--; SFX.reload('shell'); }
        if (r.ammo >= def.mag || r.reserve <= 0) { r.reloading = false; r.shellT = 0; }
      }
    } else {
      r.reloadT += dt; const t = r.reloadT / r.reloadDur;
      if (r.reloadStage === 0 && t >= 0.2) { r.reloadStage = 1; SFX.reload('magout'); }
      if (r.reloadStage === 1 && t >= 0.55) { r.reloadStage = 2; SFX.reload('magin'); }
      if (r.reloadStage === 2 && t >= 0.82) { r.reloadStage = 3; SFX.reload('charge'); }
      if (r.mag) {
        let off = 0, vis = true;
        if (t > 0.2 && t <= 0.34) off = -0.24 * easeInOut((t - 0.2) / 0.14);
        else if (t > 0.34 && t < 0.48) { vis = false; off = -0.26; }
        else if (t >= 0.48 && t < 0.62) off = -0.24 * (1 - easeOutCubic((t - 0.48) / 0.14));
        r.mag.visible = vis; r.mag.position.y = r.magRestY + off;
      }
      if (r.charge) { const k = (t > 0.82 && t < 1) ? Math.sin(clamp01((t - 0.82) / 0.18) * Math.PI) : 0; r.charge.position.z = r.chargeRestZ + k * 0.055; }
      if (t >= 1) {
        const need = Math.min(def.mag - r.ammo, r.reserve); r.ammo += need; r.reserve -= need;
        r.reloading = false; r.reloadT = 0; r.reloadStage = 0;
        if (r.mag) { r.mag.visible = true; r.mag.position.y = r.magRestY; }
        if (r.charge) r.charge.position.z = r.chargeRestZ;
      }
    }
  } else if (r.mag && !r.mag.visible) { r.mag.visible = true; }
  if (!p.dead && !WEAPONS.switching && p.throwT <= 0) {
    const wantFire = def.auto ? INPUT.fire : INPUT.firePressed;
    if (wantFire) {
      if (r.reloading && def.reloadType === 'shell') { if (r.shellT > 0.1) { const keep = r.ammo; cancelReload(r); if (keep > 0) { if (r.cooldown <= 0 && !r.pumpPending) fireShot(r); } else SFX.dryFire(); } }
      else if (!r.reloading && !r.pumpPending && r.cooldown <= 0 && !p.sprinting) {
        if (r.ammo > 0) fireShot(r);
        else if (INPUT.firePressed) { SFX.dryFire(); if (r.reserve > 0) startReload(r); }
      }
    }
  }
  // ---------- 视图模型程序动画 ----------
  const adsE = easeInOut(r.adsT), speedN = clamp01(p.speedH / 7.8);
  r.sprintT = damp(r.sprintT, (p.sprinting && r.adsT < 0.2) ? 1 : 0, 10, dt);
  r.kickVel += (-r.kick * 140 - r.kickVel * 18) * dt; r.kick += r.kickVel * dt;
  r.rotKickVel += (-r.rotKick * 150 - r.rotKickVel * 17) * dt; r.rotKick += r.rotKickVel * dt;
  const swT = clamp(INPUT.mouseDX, -60, 60), swP = clamp(INPUT.mouseDY, -60, 60);
  WEAPONS.swayVX += (-WEAPONS.swayX * 90 - WEAPONS.swayVX * 14) * dt + swT * 9 * dt;
  WEAPONS.swayVY += (-WEAPONS.swayY * 90 - WEAPONS.swayVY * 14) * dt + swP * 9 * dt;
  WEAPONS.swayX += WEAPONS.swayVX * dt; WEAPONS.swayY += WEAPONS.swayVY * dt;
  const swayMul = (1 - adsE * 0.9) * (1 - r.sprintT * 0.4);
  let px = lerp(r.hip.x, r.adsPos.x, adsE), py = lerp(r.hip.y, r.adsPos.y, adsE), pz = lerp(r.hip.z, r.adsPos.z, adsE);
  let rx = 0, ry = 0, rz = 0;
  const bobAmp = 1 - adsE * 0.88;
  px += Math.sin(p.bobPhase) * 0.009 * speedN * bobAmp + Math.sin(WEAPONS.time * 1.3) * 0.0018 * bobAmp;
  py += Math.abs(Math.cos(p.bobPhase)) * 0.007 * speedN * bobAmp + Math.sin(WEAPONS.time * 1.9) * 0.0024 * (1 - adsE * 0.6);
  rz += Math.sin(p.bobPhase) * 0.012 * speedN * bobAmp;
  px += -0.05 * r.sprintT; py += -0.055 * r.sprintT; pz += 0.04 * r.sprintT;
  rx += -0.32 * r.sprintT; ry += 0.48 * r.sprintT; rz += 0.16 * r.sprintT;
  let tiltTarget = 0;
  if (r.reloading) { if (def.reloadType === 'shell') tiltTarget = 1; else tiltTarget = Math.sin(clamp01(r.reloadT / r.reloadDur * 1.15) * Math.PI); }
  r.reloadTilt = damp(r.reloadTilt, tiltTarget, 10, dt);
  const rt = r.reloadTilt;
  px += -0.035 * rt; py += -0.045 * rt; rz += 0.34 * rt; rx += -0.14 * rt; ry += 0.2 * rt;
  if (def.reloadType === 'shell' && r.reloading) py += Math.sin(r.shellT / def.reloadTime * Math.PI) * 0.012;
  if (WEAPONS.switching) {
    const k = WEAPONS.switchPhase === 'down' ? easeInOut(WEAPONS.switchT) : 1 - easeInOut(WEAPONS.switchT);
    py -= 0.34 * k; rx -= 0.55 * k; rz += 0.14 * k;
  }
  const th = p.throwOffset; px += -0.05 * th; py += -0.17 * th; rz += 0.3 * th; rx += -0.34 * th;
  py -= p.landDip * 0.55; rx += p.landDip * 1.6;
  pz += r.kick; rx += r.rotKick; py += r.rotKick * 0.12;
  rz += WEAPONS.swayX * 0.00055 * swayMul; rx += WEAPONS.swayY * 0.00055 * swayMul; ry += WEAPONS.swayX * 0.00045 * swayMul; px += WEAPONS.swayX * 0.00006 * swayMul;
  if (vmRoot) { vmRoot.position.set(px, py, pz); vmRoot.rotation.set(rx, ry, rz, 'YXZ'); vmRoot.visible = !p.dead || p.deathCamT < 0.45; }
  if (r.ret) r.ret.visible = !p.dead;
  INPUT.firePressed = false; INPUT.mouseDX = 0; INPUT.mouseDY = 0;
}
