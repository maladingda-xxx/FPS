/* ============================================================================
 * 08 · 敌人：模型、程序化动画、感知与 AI 状态机
 * ========================================================================== */
const ENEMY_DEFS = {
  rifle:  { name: '步枪兵',  hp: 100, speed: 3.3,  fov: 112, viewDist: 48, react: 0.5,  prefDist: 15, tol: 5, dmg: 8,  interval: 0.125, burst: [3, 4],   burstGap: [1.1, 1.9], acc: 0.37, scale: 1.0,  score: 100, gun: 'ar',  grenade: 0.6,  cloth: 0x4b4b36, cloth2: 0x35362a, gear: 0x2c2e2b, skin: 0x9a7a60, glow: 0xff8a2a, glowI: 1.9, stride: 5.8, armor: 1.0 },
  rusher: { name: '突击手',  hp: 75,  speed: 5.2,  fov: 122, viewDist: 42, react: 0.36, prefDist: 7,  tol: 3, dmg: 5.5,  interval: 0.075, burst: [5, 7],   burstGap: [0.75, 1.25], acc: 0.30, scale: 0.96, score: 130, gun: 'smg', grenade: 0.22, cloth: 0x4a3a34, cloth2: 0x2e2724, gear: 0x3a2a26, skin: 0x9c7d64, glow: 0xffc24a, glowI: 1.6, stride: 7.2, armor: 0.9 },
  heavy:  { name: '重装兵',  hp: 280, speed: 2.2,  fov: 106, viewDist: 54, react: 0.68, prefDist: 19, tol: 6, dmg: 10, interval: 0.1,   burst: [9, 13], burstGap: [1.5, 2.3],  acc: 0.42, scale: 1.15, score: 220, gun: 'ar',  grenade: 0.85, cloth: 0x3a3e3c, cloth2: 0x282b2a, gear: 0x202223, skin: 0x91745e, glow: 0xff2210, glowI: 4.5, stride: 4.4, armor: 1.3 }
};
const ENEMIES = [];
const FLYING_HELMETS = [];
const ENEMY_TEMPLATES = {};

function buildEnemyTemplate(type) {
  const d = ENEMY_DEFS[type];
  const mat = (color, rough, metal = 0.05, env = 0.4) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: env });
  const M = {
    cloth: mat(d.cloth, 0.92), cloth2: mat(d.cloth2, 0.94), gear: mat(d.gear, 0.72, 0.12), skin: mat(d.skin, 0.82),
    boot: mat(0x18181a, 0.85), gun: mat(0x1c1e21, 0.5, 0.7, 0.8), gun2: mat(0x3a3d40, 0.45, 0.8, 0.8), pouch: mat(0x3d3a2c, 0.85),
    goggle: new THREE.MeshStandardMaterial({ color: 0x1a0805, emissive: d.glow, emissiveIntensity: d.glowI, roughness: 0.25, metalness: 0.3 }),
    patch: mat(type === 'heavy' ? 0x7a1c14 : 0x6b5a2a, 0.8)
  };
  const G = {
    pelvis: new RoundedBoxGeometry(0.36, 0.22, 0.25, 2, 0.07),
    torso: new RoundedBoxGeometry(0.42, 0.5, 0.25, 2, 0.08),
    vest: new RoundedBoxGeometry(0.47, 0.37, 0.31, 2, 0.07),
    pouch: new RoundedBoxGeometry(0.095, 0.12, 0.06, 2, 0.02),
    neck: new THREE.CylinderGeometry(0.07, 0.085, 0.12, 8),
    head: new RoundedBoxGeometry(0.215, 0.25, 0.225, 2, 0.065),
    helmet: new THREE.SphereGeometry(0.172, 12, 8, 0, TAU, 0, Math.PI * 0.6),
    brim: new RoundedBoxGeometry(0.27, 0.045, 0.29, 2, 0.02),
    goggles: new RoundedBoxGeometry(0.2, 0.062, 0.06, 2, 0.025),
    mask: new RoundedBoxGeometry(0.17, 0.1, 0.16, 2, 0.04),
    upperArm: new RoundedBoxGeometry(0.115, 0.31, 0.12, 2, 0.05).translate(0, -0.155, 0),
    foreArm: new RoundedBoxGeometry(0.1, 0.31, 0.105, 2, 0.04).translate(0, -0.15, 0),
    hand: new RoundedBoxGeometry(0.085, 0.1, 0.095, 2, 0.03).translate(0, -0.33, 0),
    thigh: new RoundedBoxGeometry(0.155, 0.44, 0.17, 2, 0.055).translate(0, -0.22, 0),
    calf: new RoundedBoxGeometry(0.13, 0.43, 0.14, 2, 0.045).translate(0, -0.215, 0),
    boot: new RoundedBoxGeometry(0.15, 0.14, 0.28, 2, 0.04).translate(0, -0.43, 0.05),
    gBody: new RoundedBoxGeometry(0.06, 0.095, 0.36, 2, 0.018),
    gBarrel: new THREE.CylinderGeometry(0.015, 0.015, 0.36, 8).rotateX(Math.PI / 2),
    gStock: new RoundedBoxGeometry(0.052, 0.1, 0.22, 2, 0.02),
    gMag: new RoundedBoxGeometry(0.038, 0.16, 0.062, 2, 0.012),
    gScope: new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8).rotateX(Math.PI / 2),
    flash: new THREE.PlaneGeometry(0.42, 0.42)
  };
  const flashMat = new THREE.MeshBasicMaterial({ map: TEX.pStar, color: new THREE.Color(2.5, 1.5, 0.65), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  ENEMY_TEMPLATES[type] = { M, G, flashMat };
}

function createEnemyMesh(type) {
  if (!ENEMY_TEMPLATES[type]) buildEnemyTemplate(type);
  const { M, G, flashMat } = ENEMY_TEMPLATES[type];
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const mk = (geo, material, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = false; parent.add(m); return m; };
  const hips = new THREE.Group(); hips.position.set(0, 0.95, 0); root.add(hips);
  mk(G.pelvis, M.cloth2, hips, 0, -0.02, 0);
  mk(new RoundedBoxGeometry(0.4, 0.07, 0.27, 2, 0.02), M.gear, hips, 0, 0.06, 0);
  mk(G.pouch, M.pouch, hips, 0.15, 0.04, 0.13); mk(G.pouch, M.pouch, hips, 0.02, 0.04, 0.14);
  const torso = new THREE.Group(); torso.position.set(0, 0.07, 0); hips.add(torso);
  mk(G.torso, M.cloth, torso, 0, 0.26, 0);
  mk(G.vest, M.gear, torso, 0, 0.29, 0.005);
  for (let i = -1; i <= 1; i++) mk(G.pouch, M.pouch, torso, i * 0.125, 0.2, 0.175);
  mk(new RoundedBoxGeometry(0.26, 0.25, 0.12, 2, 0.035), M.pouch, torso, 0, 0.3, -0.19);
  mk(new RoundedBoxGeometry(0.07, 0.16, 0.05, 2, 0.015), M.gear, torso, 0.17, 0.42, -0.14);
  mk(new RoundedBoxGeometry(0.1, 0.07, 0.03, 2, 0.01), M.patch, torso, -0.11, 0.39, 0.17);
  mk(new RoundedBoxGeometry(0.13, 0.08, 0.12, 2, 0.03), M.gear, torso, -0.29, 0.47, 0);
  mk(new RoundedBoxGeometry(0.13, 0.08, 0.12, 2, 0.03), M.gear, torso, 0.29, 0.47, 0);
  mk(G.neck, M.skin, torso, 0, 0.55, 0);
  const head = new THREE.Group(); head.position.set(0, 0.58, 0); torso.add(head);
  mk(G.head, M.skin, head, 0, 0.12, 0);
  mk(G.mask, M.gear, head, 0, 0.045, 0.04);
  mk(G.goggles, M.goggle, head, 0, 0.14, 0.1);
  mk(new RoundedBoxGeometry(0.225, 0.03, 0.235, 2, 0.01), M.gear, head, 0, 0.15, 0.0);
  const helmet = new THREE.Group(); head.add(helmet);
  mk(G.helmet, M.gear, helmet, 0, 0.15, -0.01);
  mk(G.brim, M.gear, helmet, 0, 0.15, 0.01);
  if (type === 'heavy') { mk(new RoundedBoxGeometry(0.25, 0.05, 0.2, 2, 0.02), M.gun2, helmet, 0, 0.3, 0); mk(new RoundedBoxGeometry(0.2, 0.16, 0.04, 2, 0.02), M.gear, torso, 0, 0.12, 0.17); }
  const shoulderL = new THREE.Group(), shoulderR = new THREE.Group(); torso.add(shoulderL); torso.add(shoulderR);
  mk(G.upperArm, M.cloth, shoulderL); mk(G.upperArm, M.cloth, shoulderR);
  const elbowL = new THREE.Group(), elbowR = new THREE.Group(); elbowL.position.y = -0.3; elbowR.position.y = -0.3; shoulderL.add(elbowL); shoulderR.add(elbowR);
  mk(G.foreArm, M.cloth, elbowL); mk(G.foreArm, M.cloth, elbowR);
  mk(G.hand, M.gear, elbowL); mk(G.hand, M.gear, elbowR);
  const legL = new THREE.Group(), legR = new THREE.Group(); legL.position.set(-0.115, -0.06, 0); legR.position.set(0.115, -0.06, 0); hips.add(legL); hips.add(legR);
  mk(G.thigh, M.cloth2, legL); mk(G.thigh, M.cloth2, legR);
  const kneeL = new THREE.Group(), kneeR = new THREE.Group(); kneeL.position.y = -0.43; kneeR.position.y = -0.43; legL.add(kneeL); legR.add(kneeR);
  mk(G.calf, M.cloth2, kneeL); mk(G.calf, M.cloth2, kneeR);
  mk(G.boot, M.boot, kneeL); mk(G.boot, M.boot, kneeR);
  if (type === 'heavy') { mk(new RoundedBoxGeometry(0.17, 0.1, 0.19, 2, 0.03), M.gear, kneeL, 0, -0.2, 0.03); mk(new RoundedBoxGeometry(0.17, 0.1, 0.19, 2, 0.03), M.gear, kneeR, 0, -0.2, 0.03); }
  const gunMount = new THREE.Group(); gunMount.position.set(0.13, 0.36, 0.2); torso.add(gunMount);
  mk(G.gBody, M.gun, gunMount, 0, 0, 0.12);
  mk(G.gBarrel, M.gun2, gunMount, 0, 0.022, 0.42);
  mk(G.gStock, M.gun, gunMount, 0, -0.01, -0.14);
  mk(G.gMag, M.gun2, gunMount, 0, -0.115, 0.1).rotation.x = 0.2;
  mk(G.gScope, M.gun, gunMount, 0, 0.085, 0.1);
  mk(new RoundedBoxGeometry(0.036, 0.1, 0.05, 2, 0.012), M.gun, gunMount, 0, -0.085, -0.04).rotation.x = -0.3;
  const flash = new THREE.Mesh(G.flash, flashMat); flash.position.set(0, 0.022, 0.66); flash.visible = false; gunMount.add(flash);
  return { root, hips, torso, head, helmet, shoulderL, shoulderR, elbowL, elbowR, legL, legR, kneeL, kneeR, gunMount, flash };
}

function spawnEnemy(type, x, z, opt = {}) {
  if (!ENEMY_DEFS[type]) type = 'rifle';
  const def = ENEMY_DEFS[type];
  const parts = createEnemyMesh(type);
  const root = parts.root; root.scale.setScalar(def.scale);
  root.position.set(x, 0, z);
  scene.add(root);
  const wave = GAME.wave || 1;
  const hp = Math.round(def.hp * (1 + Math.min(0.9, (wave - 1) * 0.075)));
  const e = {
    type, def, parts, root,
    pos: new THREE.Vector3(x, 0, z), vel: new THREE.Vector3(), yaw: opt.yaw ?? rand(-Math.PI, Math.PI),
    hp, maxHp: hp, alive: true, state: opt.alert ? 'chase' : 'patrol', stateT: 0, spotted: !!opt.alert, reactT: 0,
    canSee: false, lastSeenT: -99, lastKnown: opt.alert ? PLAYER.pos.clone() : new THREE.Vector3(x, 0, z),
    path: [], pathI: 0, repathT: rand(0, 0.4), chaseT: 0, patrolT: rand(1, 4),
    fireCd: rand(0.3, 1.0), burstLeft: 0, nextBurstT: rand(0.6, 1.4), aimPitch: 0, crouch: 0, crouchTarget: 0,
    strafeDir: chance(0.5) ? 1 : -1, strafeT: rand(0.6, 1.8), coverCheckT: rand(2.5, 5.5), coverPoint: null, coverT: 0, coverPhase: 'move', peekUp: false, peekT: 0,
    dodgeT: 0, dodgeDir: new THREE.Vector3(), dodgeCd: 0, dodgeSide: 1, grenadeCd: rand(4.5, 10), throwAnim: 0,
    staggerT: 0, hitFlash: 0, recoilKick: 0, walkPhase: rand(0, TAU), moveF: 0, moveL: 0, speedNow: 0,
    flashT: 0, deathT: 0, deathVel: new THREE.Vector3(), fallX: 0, fallZ: 0, spinX: 0, spinZ: 0, deadGround: false,
    headPos: new THREE.Vector3(x, 1.65 * def.scale, z), chestPos: new THREE.Vector3(x, 1.25 * def.scale, z), pelvisPos: new THREE.Vector3(x, 0.55 * def.scale, z),
    muzzlePos: new THREE.Vector3(x, 1.35 * def.scale, z), eyeH: 1.5 * def.scale, dmgMul: 1 + Math.min(0.35, (wave - 1) * 0.03),
    oldX: x, oldZ: z, aimYawOffset: 0, _fallTX: 0, _fallTZ: 0, exploded: false, _yawTarget: e_yawInit(opt)
  };
  parts.torso.rotation.order = 'YXZ';
  ENEMIES.push(e);
  return e;
}
function e_yawInit(opt) { return opt.yaw ?? 0; }

/* ---------------- 射线 vs 敌人 ---------------- */
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - r * r;
  const disc = b * b - c; if (disc < 0) return -1;
  let t = -b - Math.sqrt(disc); if (t < 0) t = -b + Math.sqrt(disc);
  return t > 0 ? t : -1;
}
function enemyRaycast(ox, oy, oz, dx, dy, dz, maxDist = 200) {
  let best = maxDist, hit = null;
  for (let i = 0; i < ENEMIES.length; i++) {
    const e = ENEMIES[i]; if (!e.alive) continue;
    const s = e.def.scale;
    const cxm = e.chestPos.x - ox, cym = e.chestPos.y - oy, czm = e.chestPos.z - oz;
    const proj = cxm * dx + cym * dy + czm * dz; if (proj < -1.6 || proj > best + 1.6) continue;
    const hT = raySphere(ox, oy, oz, dx, dy, dz, e.headPos.x, e.headPos.y, e.headPos.z, 0.195 * s);
    if (hT > 0 && hT < best) { best = hT; hit = { t: hT, enemy: e, head: true, part: 'head', px: ox + dx * hT, py: oy + dy * hT, pz: oz + dz * hT }; }
    const cT = raySphere(ox, oy, oz, dx, dy, dz, e.chestPos.x, e.chestPos.y, e.chestPos.z, 0.33 * s);
    if (cT > 0 && cT < best) { best = cT; hit = { t: cT, enemy: e, head: false, part: 'body', px: ox + dx * cT, py: oy + dy * cT, pz: oz + dz * cT }; }
    const lT = raySphere(ox, oy, oz, dx, dy, dz, e.pelvisPos.x, e.pelvisPos.y, e.pelvisPos.z, 0.31 * s);
    if (lT > 0 && lT < best) { best = lT; hit = { t: lT, enemy: e, head: false, part: 'legs', px: ox + dx * lT, py: oy + dy * lT, pz: oz + dz * lT }; }
  }
  return hit;
}

/* ---------------- 伤害入口 ---------------- */
function hitEnemyFromPlayer(e, dmg, head, px, py, pz, dx, dy, dz, def) {
  if (!e || !e.alive) return { killed: false };
  const killed = applyEnemyDamage(e, dmg, head, px, py, pz, dx, dy, dz, false, null);
  if (killed) onEnemyKilled(e, { headshot: head, explosion: false, weapon: def.short, weaponId: def.id });
  return { killed };
}
function damageEnemyByExplosion(e, dmg, ex, ey, ez, impulseX, impulseY, impulseZ, weaponName) {
  if (!e || !e.alive) return false;
  const dx = e.chestPos.x - ex, dy = e.chestPos.y - ey, dz = e.chestPos.z - ez, l = Math.max(0.1, Math.hypot(dx, dy, dz));
  const killed = applyEnemyDamage(e, dmg, false, e.chestPos.x, e.chestPos.y, e.chestPos.z, dx / l, dy / l, dz / l, true, [impulseX, impulseY, impulseZ]);
  if (killed) onEnemyKilled(e, { headshot: false, explosion: true, weapon: weaponName || '爆炸' });
  return killed;
}
function applyEnemyDamage(e, dmg, head, px, py, pz, dx, dy, dz, explosion, impulse) {
  if (!e.alive) return false;
  e.hp -= dmg; e.hitFlash = 1;
  FXS.blood(px, py, pz, dx, dy, dz);
  if (e.state === 'patrol') { e.spotted = true; e.state = e.canSee ? 'engage' : 'chase'; e.lastKnown.copy(PLAYER.pos); e.repathT = 0; }
  if (e.hp <= 0) { killEnemy(e, head, dx, dy, dz, explosion, impulse); return true; }
  e.staggerT = 0.28; e.lastKnown.copy(PLAYER.pos);
  if (!explosion && e.dodgeCd <= 0 && Math.random() < 0.7) startDodge(e, true);
  return false;
}
function startDodge(e, fromHit = false) {
  const toP = _v1.set(PLAYER.pos.x - e.pos.x, 0, PLAYER.pos.z - e.pos.z);
  if (toP.lengthSq() < 0.01) toP.set(1, 0, 0); toP.normalize();
  const side = fromHit ? (chance(0.5) ? 1 : -1) : (e.dodgeSide = -e.dodgeSide);
  e.dodgeDir.set(-toP.z * side, 0, toP.x * side);
  if (fromHit && chance(0.35)) e.dodgeDir.addScaledVector(toP, -0.6).normalize();
  e.dodgeT = 0.55 + Math.random() * 0.25; e.dodgeCd = fromHit ? 2.2 : 3.0;
  if (e.state !== 'dead') { e.state = 'dodge'; e.path = []; e.crouchTarget = 0; e.peekUp = false; }
}
function killEnemy(e, head, dx, dy, dz, explosion, impulse) {
  e.alive = false; e.state = 'dead'; e.deathT = 0; e.hp = 0; e.crouchTarget = 0;
  FXS.bloodDecals.place(e.pos.x + rand(-0.3, 0.3), 0.035, e.pos.z + rand(-0.3, 0.3), 0, 1, 0, rand(1.1, 1.7), Math.random() * TAU);
  if (head) {
    const h = e.parts.helmet; scene.attach(h);
    FLYING_HELMETS.push({ mesh: h, vel: new THREE.Vector3(dx * rand(2.5, 4.5) + rand(-1.5, 1.5), rand(3.5, 6.0), dz * rand(2.5, 4.5) + rand(-1.5, 1.5)), spin: new THREE.Vector3(rand(-12, 12), rand(-8, 8), rand(-12, 12)), life: 6, rest: false });
  }
  if (explosion && impulse) {
    e.deathVel.set(impulse[0], impulse[1], impulse[2]); e.spinX = rand(-7, 7); e.spinZ = rand(-7, 7); e.deadGround = false; e.exploded = true;
  } else {
    const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
    const f = dx * s + dz * c, lat = dx * c - dz * s;
    e._fallTX = f * 1.42; e._fallTZ = -lat * 1.42; e.exploded = false; e.deathVel.set(dx * 1.3, 0, dz * 1.3);
  }
  e.parts.flash.visible = false;
}

/* ---------------- 噪声引怪 ---------------- */
function alertEnemiesFromNoise(x, y, z, radius, isExplosion = false) {
  for (const e of ENEMIES) {
    if (!e.alive) continue;
    const d = Math.hypot(e.pos.x - x, e.pos.z - z);
    if (d > radius) continue;
    if (e.state === 'patrol' || e.state === 'chase' || e.state === 'engage' || e.state === 'cover') {
      if (e.state === 'patrol' || e.state === 'chase') { e.lastKnown.set(PLAYER.pos.x + rand(-3, 3), 0, PLAYER.pos.z + rand(-3, 3)); e.state = 'chase'; e.spotted = true; e.repathT = 0; }
      if (isExplosion && e.dodgeCd <= 0) { const a = Math.atan2(e.pos.x - x, e.pos.z - z); e.dodgeDir.set(Math.sin(a), 0, Math.cos(a)); e.dodgeT = 0.65; e.dodgeCd = 1.5; if (e.state !== 'dodge') { e.state = 'dodge'; e.path = []; e.crouchTarget = 0; e.peekUp = false; } }
    }
  }
}
function noiseAlert(x, y, z, radius) { alertEnemiesFromNoise(x, y, z, radius, false); }

/* ---------------- 移动 ---------------- */
function moveEnemyCircle(e, vx, vz, dt) {
  const r = 0.36 * e.def.scale;
  let nx = e.pos.x + vx * dt, nz = e.pos.z + vz * dt;
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < COLLIDERS.length; i++) {
      const c = COLLIDERS[i]; if (!c.alive) continue;
      if (c.maxY < 0.35 || c.minY > 1.7) continue;
      if (nx > c.minX - r && nx < c.maxX + r && nz > c.minZ - r && nz < c.maxZ + r) {
        const pxl = nx - (c.minX - r), pxr = (c.maxX + r) - nx, pzl = nz - (c.minZ - r), pzr = (c.maxZ + r) - nz;
        const m = Math.min(pxl, pxr, pzl, pzr);
        if (m === pxl) nx = c.minX - r; else if (m === pxr) nx = c.maxX + r; else if (m === pzl) nz = c.minZ - r; else nz = c.maxZ + r;
      }
    }
  }
  nx = clamp(nx, -70.2, 70.2); nz = clamp(nz, -70.2, 70.2);
  e.pos.x = nx; e.pos.z = nz;
}
function followPath(e, speed, dt) {
  if (!e.path || e.pathI >= e.path.length) return false;
  const wp = e.path[e.pathI];
  let dx = wp.x - e.pos.x, dz = wp.z - e.pos.z; let d = Math.hypot(dx, dz);
  while (d < 0.45 && e.pathI < e.path.length - 1) { e.pathI++; const w2 = e.path[e.pathI]; dx = w2.x - e.pos.x; dz = w2.z - e.pos.z; d = Math.hypot(dx, dz); }
  if (d < 0.35) { e.pathI++; return e.pathI >= e.path.length; }
  dx /= d; dz /= d;
  let vx = dx * speed, vz = dz * speed;
  for (const o of ENEMIES) { if (o === e || !o.alive) continue; const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < 1.4 && od > 0.001) { vx += ox / od * 1.5; vz += oz / od * 1.5; } }
  const px = e.pos.x, pz = e.pos.z;
  moveEnemyCircle(e, vx, vz, dt);
  const moved = Math.hypot(e.pos.x - px, e.pos.z - pz);
  if (moved < speed * dt * 0.2) { e.stuckT = (e.stuckT || 0) + dt; if (e.stuckT > 0.6) { e.repathT = 0; e.stuckT = 0; } } else e.stuckT = 0;
  e._yawTarget = Math.atan2(dx, dz);
  return e.pathI >= e.path.length;
}
function setPathTo(e, tx, tz) { e.path = findPath(e.pos.x, e.pos.z, tx, tz); e.pathI = 0; }
function pickCover(e, px, pz) {
  let best = null, bestScore = 1e9;
  const pEyeY = PLAYER.pos.y + PLAYER.eyeY;
  for (let k = 0; k < NAV.cover.length; k++) {
    const c = NAV.cover[k];
    const dx = c.x - e.pos.x, dz = c.z - e.pos.z, d = Math.hypot(dx, dz);
    if (d < 3.0 || d > 16.0) continue;
    const pd = Math.hypot(c.x - px, c.z - pz);
    if (pd < 5 || pd > 36) continue;
    const coverLow = !hasLOS(c.x, 0.85, c.z, px, pEyeY, pz, 0.25);
    const coverStand = !hasLOS(c.x, 1.6, c.z, px, pEyeY, pz, 0.25);
    if (!coverLow && !coverStand) continue;
    const score = d + (coverStand ? (coverLow ? 0 : 1.5) : 2.5) + Math.abs(pd - e.def.prefDist) * 0.3 + Math.random() * 2.5;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}

/* ---------------- 敌人开火 ---------------- */
function enemyFire(e) {
  const def = e.def, m = e.muzzlePos, p = PLAYER;
  e.flashT = 0.055; e.parts.flash.visible = true; e.parts.flash.rotation.z = rand(0, TAU); e.parts.flash.scale.setScalar(rand(0.8, 1.3));
  e.recoilKick = 1;
  pulseLight('enemyMuzzle', m, 38);
  const dist = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
  SFX.gunshot(def.gun, { pos: _v1.set(m.x, m.y, m.z), dist, gain: e.type === 'heavy' ? 1.0 : 0.82, pitch: e.type === 'rusher' ? 1.2 : (e.type === 'heavy' ? 0.82 : 1.0) });
  const pEye = _v3.set(p.pos.x, p.pos.y + p.eyeY, p.pos.z);
  let acc = def.acc * clamp(1.12 - dist / 58, 0.22, 1.05);
  acc *= 1 - clamp(p.speedH / 7.8, 0, 1) * 0.34;
  if (!p.onGround) acc *= 0.68;
  if (e.speedNow > 0.7) acc *= 0.8;
  acc *= e.dmgMul;
  if (e.crouch > 0.5) acc *= 1.12;
  acc = clamp(acc, 0.04, 0.86);
  const hit = Math.random() < acc && !p.dead && p.invuln <= 0;
  let tx, ty, tz;
  if (hit) {
    tx = pEye.x + rand(-0.15, 0.15); ty = pEye.y - 0.25 + rand(-0.25, 0.25); tz = pEye.z + rand(-0.15, 0.15);
    hurtPlayer(def.dmg * rand(0.85, 1.15), m.x, m.y, m.z, 'enemy');
  } else {
    const dx0 = pEye.x - m.x, dy0 = pEye.y - m.y, dz0 = pEye.z - m.z, dl = Math.max(0.01, Math.hypot(dx0, dy0, dz0));
    tx = pEye.x - dx0 / dl * rand(1.5, 5) + rand(-2.2, 2.2); ty = pEye.y + rand(-1.0, 1.4); tz = pEye.z - dz0 / dl * rand(1.5, 5) + rand(-2.2, 2.2);
  }
  let dx = tx - m.x, dy = ty - m.y, dz = tz - m.z; const dl = Math.max(0.01, Math.hypot(dx, dy, dz)); dx /= dl; dy /= dl; dz /= dl;
  const wr = raycastWorld(m.x, m.y, m.z, dx, dy, dz, dl + 18);
  let ex = m.x + dx * (dl + 12), ey = m.y + dy * (dl + 12), ez = m.z + dz * (dl + 12);
  let hx = 0, hy = 0, hz = 0, hnx = 0, hny = 1, hnz = 0, hmat = null, hcol = null, hasW = false;
  if (wr) { hasW = true; ex = wr.x; ey = wr.y; ez = wr.z; hx = wr.x; hy = wr.y; hz = wr.z; hnx = wr.nx; hny = wr.ny; hnz = wr.nz; hmat = wr.mat; hcol = wr.collider; }
  let endX = ex, endY = ey, endZ = ez;
  if (hit) {
    const dCam = Math.hypot(endX - pEye.x, endY - pEye.y, endZ - pEye.z);
    if (dCam > 2.4) { const cut = 1 - 2.4 / dCam; endX = m.x + (ex - m.x) * cut; endY = m.y + (ey - m.y) * cut; endZ = m.z + (ez - m.z) * cut; }
  } else {
    const mx = pEye.x - m.x, my = pEye.y - m.y, mz = pEye.z - m.z;
    const tt = clamp(mx * dx + my * dy + mz * dz, 0, dl + 15);
    const cx = m.x + dx * tt, cy = m.y + dy * tt, cz = m.z + dz * tt;
    if (Math.hypot(cx - pEye.x, cy - pEye.y, cz - pEye.z) < 2.4 && tt > 2) SFX.whiz(_v1.set(cx, cy, cz));
  }
  // 曳光弹经过镜头附近时在镜头前截断，避免变成巨大光柱
  { const tdx = endX - m.x, tdy = endY - m.y, tdz = endZ - m.z, tl = Math.hypot(tdx, tdy, tdz); if (tl > 3) { const ux = tdx / tl, uy = tdy / tl, uz = tdz / tl, cx0 = camera.position.x, cy0 = camera.position.y, cz0 = camera.position.z; const proj = (cx0 - m.x) * ux + (cy0 - m.y) * uy + (cz0 - m.z) * uz; if (proj > 1.5 && proj < tl + 1) { const qx = m.x + ux * proj, qy = m.y + uy * proj, qz = m.z + uz * proj; if (Math.hypot(qx - cx0, qy - cy0, qz - cz0) < 4.5) { const maxLen = Math.max(1.2, proj - 2.8); if (tl > maxLen) { const k = maxLen / tl; endX = m.x + tdx * k; endY = m.y + tdy * k; endZ = m.z + tdz * k; } } } } }
  FXS.tracers.fire(m.x, m.y, m.z, endX, endY, endZ, [2.5, 1.15, 0.5], 0.022, 0.06);
  if (hasW && !hit) { FXS.impact(hmat, hx, hy, hz, hnx, hny, hnz, dx, dy, dz, true, true); SFX.impact(hmat, _v1.set(hx, hy, hz)); if (hcol && hcol.ref && hcol.ref.isBarrel) hitBarrel(hcol.ref, 4, hx, hy, hz, dx, dy, dz); }
  addShake(hit ? 0.12 : 0.03);
}

/* ---------------- 敌人投雷 ---------------- */
function enemyThrowGrenade(e) {
  const sx = e.pos.x + Math.sin(e.yaw) * 0.5, sy = 1.55 * e.def.scale, sz = e.pos.z + Math.cos(e.yaw) * 0.5;
  const tx = PLAYER.pos.x + PLAYER.vel.x * 0.7 + rand(-1.5, 1.5), tz = PLAYER.pos.z + PLAYER.vel.z * 0.7 + rand(-1.5, 1.5);
  const t = 1.75; let vx = (tx - sx) / t, vz = (tz - sz) / t, vy = (0.2 - sy + 0.5 * GRAVITY * t * t) / t;
  const sp = Math.hypot(vx, vz); if (sp > 17) { vx *= 17 / sp; vz *= 17 / sp; }
  vy = clamp(vy, 2.5, 13);
  spawnGrenade(_v1.set(sx, sy, sz), _v2.set(vx, vy, vz), 'enemy', 2.2);
  e.throwAnim = 0.6; e.grenadeCd = rand(10, 16);
  HUD.toast('⚠ 敌人投掷手雷！');
}

/* ---------------- 更新主循环 ---------------- */
function updateEnemies(dt) {
  const p = PLAYER, pEyeY = p.pos.y + p.eyeY;
  for (let i = ENEMIES.length - 1; i >= 0; i--) {
    const e = ENEMIES[i];
    if (!e.alive) { updateDeadEnemy(e, dt); if (e.deathT > 8.2) { scene.remove(e.root); ENEMIES.splice(i, 1); } continue; }
    const def = e.def;
    e.stateT += dt; e.repathT -= dt; e.dodgeCd -= dt; e.grenadeCd -= dt; e.coverCheckT -= dt; e.strafeT -= dt; e.fireCd -= dt; e.nextBurstT -= dt;
    e.staggerT = Math.max(0, e.staggerT - dt); e.hitFlash = Math.max(0, e.hitFlash - dt * 3.5); e.recoilKick = Math.max(0, e.recoilKick - dt * 9); e.throwAnim = Math.max(0, e.throwAnim - dt);
    if (e.flashT > 0) { e.flashT -= dt; if (e.flashT <= 0) e.parts.flash.visible = false; }
    const dxP = p.pos.x - e.pos.x, dzP = p.pos.z - e.pos.z, dist = Math.hypot(dxP, dzP);
    const eyeY = 0.95 * def.scale + (1.5 - 0.95) * (1 - e.crouch) * def.scale; e.eyeH = eyeY;
    let canSee = false;
    if (!p.dead && dist < def.viewDist * 1.15) {
      const los = hasLOS(e.pos.x, eyeY, e.pos.z, p.pos.x, pEyeY - 0.12, p.pos.z, 0.15);
      if (los) {
        let inFov = true;
        if (e.state === 'patrol' || !e.spotted) {
          const fdot = (dxP * Math.sin(e.yaw) + dzP * Math.cos(e.yaw)) / Math.max(0.01, dist);
          inFov = fdot > Math.cos(def.fov * 0.5 * DEG) || dist < 5;
        }
        canSee = inFov;
      }
    }
    if (canSee) {
      if (!e.canSee && (e.state === 'patrol' || !e.spotted)) { e.reactT = def.react * rand(0.8, 1.25); e.spotted = true; }
      e.lastSeenT = GAME.time; e.lastKnown.set(p.pos.x, 0, p.pos.z);
    }
    e.canSee = canSee;
    if (e.spotted && e.reactT > 0) { e.reactT -= dt; if (e.reactT <= 0 && (e.state === 'patrol' || e.state === 'chase')) e.state = dist < 30 ? 'engage' : 'chase'; }
    if (e.dodgeCd <= 0) {
      for (const g of GRENADES) {
        if (!g.alive || g.owner === 'enemy') continue;
        if (Math.hypot(g.pos.x - e.pos.x, g.pos.z - e.pos.z) < 8.2 && g.fuse > 0.75) {
          e.dodgeDir.set(e.pos.x - g.pos.x, 0, e.pos.z - g.pos.z); if (e.dodgeDir.lengthSq() < 0.01) e.dodgeDir.set(1, 0, 0); e.dodgeDir.normalize();
          e.dodgeT = 0.9 + Math.random() * 0.3; e.dodgeCd = 2.6; e.state = 'dodge'; e.path = []; e.crouchTarget = 0; e.peekUp = false; e.thrownGun = false;
          break;
        }
      }
    }
    let crouchTarget = 0, faceYaw = null;
    const toPX = dxP / Math.max(0.01, dist), toPZ = dzP / Math.max(0.01, dist);
    if (e.state === 'patrol') {
      if (!e.spotted) {
        e.patrolT -= dt;
        if (!e.path || e.pathI >= e.path.length || e.patrolT <= 0) {
          e.patrolT = rand(4, 8);
          const [ix, iz] = navCellOf(e.pos.x, e.pos.z); let tx = e.pos.x, tz = e.pos.z;
          for (let t = 0; t < 8; t++) { const nx = ix + randInt(-7, 7), nz = iz + randInt(-7, 7); if (nx > 2 && nz > 2 && nx < NAV.n - 2 && nz < NAV.n - 2 && !NAV.blocked[navIdx(nx, nz)]) { const c = navCenter(nx, nz); tx = c[0]; tz = c[1]; break; } }
          setPathTo(e, tx, tz);
        }
        if (followPath(e, 1.55, dt)) e.patrolT = Math.min(e.patrolT, rand(1.5, 4));
        e.coverCheckT = rand(2, 4);
      } else if (e.reactT <= 0) { e.state = canSee ? 'engage' : 'chase'; e.repathT = 0; e.coverCheckT = rand(2.5, 5); }
    }
    else if (e.state === 'chase' || e.state === 'search') {
      if (canSee && e.reactT <= 0 && dist < def.prefDist * 1.9 + 6) { e.state = 'engage'; e.stateT = 0; }
      else {
        const goal = e.lastKnown, gd = Math.hypot(goal.x - e.pos.x, goal.z - e.pos.z);
        if (e.repathT <= 0 || !e.path || e.pathI >= e.path.length) { setPathTo(e, goal.x, goal.z); e.repathT = rand(1.0, 1.6); }
        followPath(e, dist > 22 ? def.speed * 1.28 : def.speed, dt);
        if (gd < 1.4 && !canSee && GAME.time - e.lastSeenT > 4.5) { e.state = 'patrol'; e.spotted = false; e.patrolT = rand(0.5, 2); }
      }
    }
    else if (e.state === 'dodge') {
      e.dodgeT -= dt;
      moveEnemyCircle(e, e.dodgeDir.x * def.speed * 1.35, e.dodgeDir.z * def.speed * 1.35, dt);
      faceYaw = canSee ? Math.atan2(dxP, dzP) : Math.atan2(e.dodgeDir.x, e.dodgeDir.z);
      if (e.dodgeT <= 0) { e.state = canSee ? 'engage' : 'chase'; e.repathT = 0; e.stateT = 0; }
    }
    else if (e.state === 'engage') {
      if (!canSee && GAME.time - e.lastSeenT > 1.7) { e.state = 'chase'; e.repathT = 0; }
      else {
        faceYaw = Math.atan2(dxP, dzP);
        if (e.coverCheckT <= 0) {
          e.coverCheckT = rand(3.5, 6.5);
          const lowHp = e.hp / e.maxHp < 0.55;
          if (dist < 32 && dist > 5 && (lowHp ? Math.random() < 0.9 : Math.random() < 0.6)) {
            const cp = pickCover(e, p.pos.x, p.pos.z);
            if (cp) { e.coverPoint = cp; e.coverT = 0; e.coverPhase = 'move'; e.state = 'cover'; e.peekUp = false; e.crouchTarget = 0; setPathTo(e, cp.x, cp.z); e.repathT = 2; }
          }
        }
        if (e.state === 'engage') {
          const toward = dist > def.prefDist + def.tol ? 1 : (dist < def.prefDist - def.tol * 0.7 ? -1 : 0);
          if (e.strafeT <= 0) { e.strafeT = rand(1.0, 2.3); if (chance(0.5)) e.strafeDir = -e.strafeDir; }
          if (toward !== 0) {
            if (e.repathT <= 0 || !e.path || e.pathI >= e.path.length) {
              if (toward > 0 && navLineFree(e.pos.x, e.pos.z, p.pos.x, p.pos.z)) { e.path = [{ x: p.pos.x, z: p.pos.z }]; e.pathI = 0; }
              else setPathTo(e, toward > 0 ? p.pos.x : e.pos.x - toPX * 8, toward > 0 ? p.pos.z : e.pos.z - toPZ * 8);
              e.repathT = rand(0.7, 1.2);
            }
            followPath(e, def.speed * (toward > 0 ? 0.95 : 0.85), dt);
          } else {
            moveEnemyCircle(e, -toPZ * e.strafeDir * def.speed * 0.55 + toPX * 0.15, toPX * e.strafeDir * def.speed * 0.55 + toPZ * 0.15, dt);
            e._yawTarget = e.yaw;
          }
          if (e.reactT <= 0) {
            if (e.burstLeft > 0) {
              if (e.fireCd <= 0 && canSee) { enemyFire(e); e.burstLeft--; e.fireCd = def.interval; if (e.burstLeft === 0) e.nextBurstT = rand(def.burstGap[0], def.burstGap[1]); }
              else if (!canSee) e.burstLeft = 0;
            } else if (e.nextBurstT <= 0 && canSee && dist < 44) { e.burstLeft = randInt(def.burst[0], def.burst[1]); e.fireCd = 0; e.nextBurstT = rand(def.burstGap[0], def.burstGap[1]); }
            if (e.grenadeCd <= 0 && dist > 7 && dist < 30 && Math.random() < def.grenade * dt * 0.6) enemyThrowGrenade(e);
          }
        }
      }
    }
    else if (e.state === 'cover') {
      e.coverT += dt; faceYaw = Math.atan2(dxP, dzP);
      if (!e.coverPoint) e.state = 'engage';
      else {
        if (e.coverPhase === 'move') {
          const cd = Math.hypot(e.coverPoint.x - e.pos.x, e.coverPoint.z - e.pos.z);
          if (cd < 0.95) { e.coverPhase = 'hold'; e.coverT = 0; e.peekUp = false; e.peekT = rand(1.2, 2.2); e.path = []; }
          else {
            if (e.repathT <= 0 || !e.path || e.pathI >= e.path.length) { setPathTo(e, e.coverPoint.x, e.coverPoint.z); e.repathT = rand(1.2, 2.0); }
            followPath(e, def.speed * 1.25, dt);
          }
        }
        if (e.coverPhase === 'hold') {
          const pd = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
          if (pd < 5.5 || e.coverT > 8.0) { e.state = 'engage'; e.coverPoint = null; e.coverCheckT = rand(3, 5); e.crouchTarget = 0; }
          else {
            e.peekT -= dt;
            if (e.peekUp) {
              crouchTarget = 0.12;
              if (e.peekT <= 0) { e.peekUp = false; e.peekT = rand(1.8, 3.2); e.burstLeft = 0; }
              else if (e.reactT <= 0) {
                if (e.burstLeft > 0) { if (e.fireCd <= 0 && canSee) { enemyFire(e); e.burstLeft--; e.fireCd = def.interval; } else if (!canSee && e.peekT > 0.7) { e.burstLeft = 0; } }
                else if (canSee && e.nextBurstT <= 0) { e.burstLeft = Math.max(2, randInt(def.burst[0], def.burst[1]) - 1); e.fireCd = 0; e.nextBurstT = rand(def.burstGap[0], def.burstGap[1]); }
              }
            } else {
              crouchTarget = 1.0;
              if (e.peekT <= 0) { e.peekUp = true; e.peekT = rand(1.4, 2.3); e.nextBurstT = 0; }
            }
            if (e.grenadeCd <= 0 && pd > 7 && Math.random() < 0.004) enemyThrowGrenade(e);
            if (e.spotted && e.reactT > 0) e.reactT -= dt * 0.5;
          }
        }
      }
    }
    if (e.state === 'patrol' && e.spotted && e.reactT <= 0) { e.state = canSee ? 'engage' : 'chase'; e.repathT = 0; }
    if (faceYaw === null) faceYaw = e._yawTarget;
    e.yaw = dampAngle(e.yaw, faceYaw, (e.state === 'engage' || e.state === 'cover') ? 10 : 7, dt);
    if (e.state !== 'engage') e._yawTarget = e.yaw;
    e.crouch = damp(e.crouch, crouchTarget, e.state === 'cover' ? 6.5 : 8, dt);
    const mdx = e.pos.x - e.oldX, mdz = e.pos.z - e.oldZ; e.oldX = e.pos.x; e.oldZ = e.pos.z;
    e.speedNow = damp(e.speedNow, Math.hypot(mdx, mdz) / Math.max(dt, 0.001), 8, dt);
    const sy = Math.sin(e.yaw), cy = Math.cos(e.yaw);
    e.moveF = damp(e.moveF, clamp((mdx * sy + mdz * cy) / Math.max(dt, 0.001) / Math.max(1, def.speed), -1.5, 1.5), 9, dt);
    e.moveL = damp(e.moveL, clamp((mdx * cy - mdz * sy) / Math.max(dt, 0.001) / Math.max(1, def.speed), -1.5, 1.5), 9, dt);
    const aimTarget = e.spotted ? clamp(Math.atan2(pEyeY - 0.2 - (e.pos.y + 1.35), Math.max(0.5, dist)), -0.85, 0.85) : 0;
    e.aimPitch = damp(e.aimPitch, aimTarget, 7, dt);
    animateEnemy(e, dt);
  }
  for (let i = FLYING_HELMETS.length - 1; i >= 0; i--) {
    const h = FLYING_HELMETS[i]; h.life -= dt;
    if (!h.rest) {
      h.vel.y -= GRAVITY * dt; h.mesh.position.addScaledVector(h.vel, dt);
      h.mesh.rotation.x += h.spin.x * dt; h.mesh.rotation.y += h.spin.y * dt; h.mesh.rotation.z += h.spin.z * dt;
      if (h.mesh.position.y < 0.14) { h.mesh.position.y = 0.14; if (Math.abs(h.vel.y) > 1.2) { h.vel.y *= -0.35; h.vel.x *= 0.6; h.vel.z *= 0.6; h.spin.multiplyScalar(0.5); SFX.clink(h.mesh.position, 0.8); } else h.rest = true; }
    }
    if (h.life <= 0) { scene.remove(h.mesh); FLYING_HELMETS.splice(i, 1); }
  }
}

function updateDeadEnemy(e, dt) {
  e.deathT += dt; const p = e.parts;
  if (!e.exploded) {
    const t = clamp01(e.deathT / 0.75), k = easeOutCubic(t);
    e.fallX = lerp(e.fallX, e._fallTX, k * 0.35 + 0.08); e.fallZ = lerp(e.fallZ, e._fallTZ, k * 0.35 + 0.08);
    if (e.deathT < 0.4) moveEnemyCircle(e, e.deathVel.x * dt * 2.2, e.deathVel.z * dt * 2.2, dt);
    e.root.position.y = -0.12 * k;
    p.hips.position.y = lerp(p.hips.position.y, 0.86, 0.1);
    p.kneeL.rotation.x = lerp(p.kneeL.rotation.x, 0.5, 0.1); p.kneeR.rotation.x = lerp(p.kneeR.rotation.x, 0.35, 0.1);
    p.torso.rotation.x = lerp(p.torso.rotation.x, 0.1, 0.06);
  } else {
    if (!e.deadGround) {
      e.deathVel.y -= GRAVITY * dt;
      e.pos.x += e.deathVel.x * dt; e.pos.z += e.deathVel.z * dt; e.pos.y += e.deathVel.y * dt;
      e.fallX += e.spinX * dt; e.fallZ += e.spinZ * dt;
      if (Math.abs(e.pos.x) > 70.5) { e.pos.x = clamp(e.pos.x, -70.5, 70.5); e.deathVel.x *= -0.3; }
      if (Math.abs(e.pos.z) > 70.5) { e.pos.z = clamp(e.pos.z, -70.5, 70.5); e.deathVel.z *= -0.3; }
      if (e.pos.y <= 0.05 && e.deathVel.y < 0) {
        e.pos.y = 0.05;
        if (Math.abs(e.deathVel.y) > 2.2) { e.deathVel.y *= -0.32; e.deathVel.x *= 0.55; e.deathVel.z *= 0.55; e.spinX *= 0.4; e.spinZ *= 0.4; SFX.impact('flesh', _v1.set(e.pos.x, 0.2, e.pos.z)); }
        else { e.deadGround = true; e.deathVel.set(0, 0, 0); e.spinX = 0; e.spinZ = 0; }
      }
    }
    e.root.position.y = e.pos.y - 0.05;
    p.hips.position.y = lerp(p.hips.position.y, 0.86, 0.08);
    p.kneeL.rotation.x = lerp(p.kneeL.rotation.x, 0.7, 0.1); p.kneeR.rotation.x = lerp(p.kneeR.rotation.x, 0.5, 0.1);
    p.torso.rotation.x = lerp(p.torso.rotation.x, 0.15, 0.06);
    p.shoulderL.quaternion.slerp(_q1.setFromEuler(_e1.set(0.3, 0, -0.4)), 0.06); p.shoulderR.quaternion.slerp(_q1.setFromEuler(_e1.set(0.3, 0, 0.4)), 0.06);
    p.elbowL.quaternion.identity(); p.elbowR.quaternion.identity();
  }
  e.root.position.x = e.pos.x; e.root.position.z = e.pos.z;
  e.root.rotation.set(e.fallX, e.yaw, e.fallZ, 'YXZ');
  if (e.deathT > 5.2) e.root.position.y -= (e.deathT - 5.2) * 0.32;
}

/* ---------------- 双臂两段 IK ---------------- */
const _ikS = new THREE.Vector3(), _ikT = new THREE.Vector3(), _ikD = new THREE.Vector3(), _ikP = new THREE.Vector3(), _ikE = new THREE.Vector3(), _ikQ = new THREE.Quaternion(), _ikQ2 = new THREE.Quaternion(), _ikUp = new THREE.Vector3(0, -1, 0), _ikV2 = new THREE.Vector3();
function solveArmIK(shoulder, elbow, sx, sy, sz, tx, ty, tz, px, py, pz) {
  const a = 0.3, b = 0.33;
  _ikS.set(sx, sy, sz); _ikT.set(tx, ty, tz);
  _ikD.copy(_ikT).sub(_ikS); const dist = Math.max(0.05, _ikD.length());
  const dCl = Math.min(dist, a + b - 0.01);
  _ikD.normalize();
  _ikP.set(px, py, pz); _ikP.addScaledVector(_ikD, -_ikP.dot(_ikD));
  if (_ikP.lengthSq() < 1e-5) _ikP.set(0, -1, 0); _ikP.normalize();
  const cosA = clamp((a * a + dCl * dCl - b * b) / (2 * a * dCl), -1, 1), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _ikE.copy(_ikS).addScaledVector(_ikD, cosA * a).addScaledVector(_ikP, sinA * a);
  _ikQ.setFromUnitVectors(_ikUp, _ikV2.copy(_ikE).sub(_ikS).normalize());
  shoulder.quaternion.copy(_ikQ);
  const tx2 = _ikS.x + _ikD.x * dCl, ty2 = _ikS.y + _ikD.y * dCl, tz2 = _ikS.z + _ikD.z * dCl;
  _ikQ2.setFromUnitVectors(_ikUp, _ikV2.set(tx2 - _ikE.x, ty2 - _ikE.y, tz2 - _ikE.z).normalize());
  elbow.quaternion.copy(_ikQ).invert().multiply(_ikQ2);
}

function animateEnemy(e, dt) {
  const p = e.parts, def = e.def;
  if (e.speedNow > 0.15) e.walkPhase += dt * (2.2 + clamp01(e.speedNow / def.speed) * def.stride);
  const crouch = e.crouch;
  const bob = Math.sin(e.walkPhase * 2) * 0.022 * clamp01(e.speedNow / def.speed);
  p.hips.position.y = 0.95 - crouch * 0.33 + bob;
  // 前进分量（X 轴前后摆）与侧移分量（Z 轴侧向摆）分别处理
  const fAmp = clamp(e.moveF, -1.3, 1.3), lAmp = clamp(e.moveL, -1.3, 1.3);
  const moving = clamp01(e.speedNow / Math.max(0.5, def.speed * 0.4));
  const sw = Math.sin(e.walkPhase), sw2 = Math.sin(e.walkPhase + Math.PI);
  const ampF = 0.62 * (1 - crouch * 0.35) * moving, ampL = 0.3 * moving * (1 - crouch * 0.3);
  p.legL.rotation.x = -sw * ampF * fAmp - crouch * 0.85 - 0.04;
  p.legR.rotation.x = -sw2 * ampF * fAmp - crouch * 0.85 - 0.04;
  p.legL.rotation.z = sw * ampL * lAmp * 2.2;
  p.legR.rotation.z = -sw * ampL * lAmp * 2.2;
  p.kneeL.rotation.x = Math.max(0, Math.sin(e.walkPhase + 0.9)) * 0.85 * moving * Math.max(0.25, Math.abs(fAmp)) + crouch * 1.55 + 0.06;
  p.kneeR.rotation.x = Math.max(0, Math.sin(e.walkPhase + Math.PI + 0.9)) * 0.85 * moving * Math.max(0.25, Math.abs(fAmp)) + crouch * 1.55 + 0.06;
  const stagger = e.staggerT > 0 ? Math.sin(e.staggerT * 34) * 0.22 * (e.staggerT / 0.28) : 0;
  p.torso.rotation.x = -e.aimPitch + e.recoilKick * 0.06 - crouch * 0.2;
  p.torso.rotation.y = e.throwAnim > 0 ? Math.sin(e.throwAnim / 0.6 * Math.PI) * 0.6 : -lAmp * 0.12;
  p.torso.rotation.z = -lAmp * 0.1 + stagger;
  p.head.rotation.x = e.aimPitch * 0.45;
  p.head.rotation.y = clamp(-lAmp * 0.15, -0.4, 0.4);
  p.gunMount.position.set(0.13, 0.36 - crouch * 0.03, 0.2 - e.recoilKick * 0.045);
  // 投雷时左臂抬起，否则双臂 IK 握枪（枪座在躯干局部坐标 (0.13,0.36,0.2)）
  const gz = p.gunMount.position.z, gy = p.gunMount.position.y;
  if (e.throwAnim > 0.25) solveArmIK(p.shoulderL, p.elbowL, -0.26, 0.44, 0, -0.3, 0.72, 0.2, -0.7, -0.3, -0.5);
  else solveArmIK(p.shoulderL, p.elbowL, -0.26, 0.44, 0, 0.13, gy - 0.06, gz + 0.22, -0.7, -0.55, -0.35);
  solveArmIK(p.shoulderR, p.elbowR, 0.26, 0.44, 0, 0.13, gy - 0.1, gz + 0.02, 0.75, -0.5, -0.4);
  e.root.position.set(e.pos.x, e.pos.y, e.pos.z);
  e.root.rotation.set(0, e.yaw, 0, 'YXZ');
  e.root.updateMatrixWorld(true);
  e.headPos.set(0, 0.14, 0.02); p.head.localToWorld(e.headPos);
  e.chestPos.set(0, 0.28, 0.02); p.torso.localToWorld(e.chestPos);
  e.pelvisPos.set(0, 0.06, 0); p.hips.localToWorld(e.pelvisPos);
  e.muzzlePos.set(0, 0.022, 0.68); p.gunMount.localToWorld(e.muzzlePos);
}
function getAliveEnemies() { let n = 0; for (const e of ENEMIES) if (e.alive) n++; return n; }
function clearEnemies() {
  for (const e of ENEMIES) scene.remove(e.root); ENEMIES.length = 0;
  for (const h of FLYING_HELMETS) scene.remove(h.mesh); FLYING_HELMETS.length = 0;
}
