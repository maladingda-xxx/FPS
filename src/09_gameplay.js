/* ============================================================================
 * 09 · 玩法：玩家控制、油桶、手雷、爆炸、波次、计分、连杀奖励、死亡重生
 * ========================================================================== */
const KEYS = Object.create(null);
const GAME = {
  state: 'menu', time: 0, score: 0, wave: 1, kills: 0, headshots: 0, waveKills: 0, waveActive: false, pending: [], spawnTimer: 0, spawnInterval: 1,
  intermissionT: 2.2, streak: 0, streakTimer: 0, streakFlags: {}, killTimes: [], respawnT: 0, flash: 0, lowHp: 0, deadCam: 0,
  artillery: [], chain: [], stats: { shots: 0, hits: 0, kills: 0, headshots: 0, startTime: 0 }, enemySeq: 0, bannerT: 0, streakBannerT: 0, waveBannerT: 0
};
const GRENADES = [];
const BARRELS = [];
let BARREL_A = null, BARREL_G = null, GREN_A = null, GREN_G = null;
const _gv = new THREE.Vector3();

function initGameplayAssets() {
  if (BARREL_A) return;
  BARREL_A = {
    red: stdFromSet('contRed', { metalness: 0.42, env: 0.9, ns: 1.2 }),
    dark: MAT.metalDark,
    band: new THREE.MeshStandardMaterial({ color: 0xd8aa32, roughness: 0.58, metalness: 0.25, envMapIntensity: 0.6 })
  };
  BARREL_G = {
    body: new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16), rim: new THREE.CylinderGeometry(0.315, 0.315, 0.05, 16),
    lid: new THREE.CylinderGeometry(0.29, 0.3, 0.04, 16), band: new THREE.CylinderGeometry(0.295, 0.295, 0.15, 16, 1, true)
  };
  GREN_A = {
    body: new THREE.MeshStandardMaterial({ color: 0x4f5a3c, roughness: 0.55, metalness: 0.45, envMapIntensity: 0.8 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2a2c2c, roughness: 0.45, metalness: 0.8, envMapIntensity: 0.8 }),
    pull: new THREE.MeshStandardMaterial({ color: 0xb9b6a8, roughness: 0.4, metalness: 0.8 }),
    red: new THREE.MeshStandardMaterial({ color: 0xa82418, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide })
  };
  GREN_G = { body: new THREE.IcosahedronGeometry(0.075, 1), cap: new THREE.CylinderGeometry(0.032, 0.04, 0.05, 8), lever: new THREE.BoxGeometry(0.022, 0.09, 0.012), ring: new THREE.TorusGeometry(0.026, 0.006, 5, 10), band: new THREE.CylinderGeometry(0.077, 0.077, 0.018, 10, 1, true) };
}

/* ---------------- 红色爆炸油桶 ---------------- */
function clearBarrels() {
  for (const b of BARRELS) { scene.remove(b.mesh); if (b.collider) b.collider.alive = false; }
  BARRELS.length = 0; GAME.chain.length = 0;
}
function spawnBarrel(x, z) {
  const g = new THREE.Group(); g.position.set(x, 0.0, z); g.rotation.y = rand(0, TAU);
  const mk = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  mk(BARREL_G.body, BARREL_A.red, 0.45); mk(BARREL_G.rim, BARREL_A.dark, 0.24); mk(BARREL_G.rim, BARREL_A.dark, 0.66); mk(BARREL_G.lid, BARREL_A.dark, 0.91);
  mk(BARREL_G.band, BARREL_A.band, 0.46);
  const dia = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), BARREL_A.band); dia.position.set(0, 0.46, 0.297); dia.rotation.z = Math.PI / 4; g.add(dia);
  scene.add(g);
  const barrel = { pos: new THREE.Vector3(x, 0.45, z), hp: 32, alive: true, exploding: false, mesh: g, isBarrel: true, collider: null, hitT: 0 };
  barrel.collider = addCollider(x, z, 0.68, 0.68, 0.93, 'metal', { nav: false, ref: barrel });
  BARRELS.push(barrel);
  return barrel;
}
function initBarrels() {
  clearBarrels();
  for (const [x, z] of WORLD.barrelSpots) {
    let px = x, pz = z, found = !navBlockedAt(px, pz);
    for (let r = 1; r <= 5 && !found; r++) for (let a = 0; a < 10 && !found; a++) {
      const nx = x + Math.cos(a / 10 * TAU) * r * 1.1, nz = z + Math.sin(a / 10 * TAU) * r * 1.1;
      if (!navBlockedAt(nx, nz) && Math.abs(nx) < 69 && Math.abs(nz) < 69) { px = nx; pz = nz; found = true; }
    }
    spawnBarrel(px, pz);
  }
}
function hitBarrel(barrel, dmg, px, py, pz, dx, dy, dz) {
  if (!barrel || !barrel.alive || barrel.exploding) return;
  barrel.hp -= dmg; barrel.hitT = 0.1;
  if (barrel.hp <= 0) { barrel.exploding = true; GAME.chain.push({ t: GAME.time + rand(0.06, 0.16), barrel }); }
}
function detonateBarrel(barrel) {
  if (!barrel.alive) return;
  barrel.alive = false; barrel.exploding = true; if (barrel.collider) barrel.collider.alive = false;
  barrel.mesh.visible = false;
  explode(barrel.pos.x, 0.5, barrel.pos.z, { radius: 7.4, dmg: 150, source: 'player', weapon: '油桶殉爆', scale: 1.05 });
}

/* ---------------- 手雷 ---------------- */
function makeGrenadeMesh() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(GREN_G.body, GREN_A.body); b.castShadow = true; g.add(b);
  const c = new THREE.Mesh(GREN_G.cap, GREN_A.dark); c.position.y = 0.085; g.add(c);
  const l = new THREE.Mesh(GREN_G.lever, GREN_A.pull); l.position.set(0.028, 0.065, 0); l.rotation.z = -0.25; g.add(l);
  const r = new THREE.Mesh(GREN_G.ring, GREN_A.pull); r.position.set(-0.04, 0.1, 0); r.rotation.y = 0.6; g.add(r);
  const bd = new THREE.Mesh(GREN_G.band, GREN_A.red); g.add(bd);
  return g;
}
function spawnGrenade(pos, vel, owner, fuse) {
  if (GRENADES.length > 24) { const old = GRENADES.shift(); scene.remove(old.mesh); }
  const mesh = makeGrenadeMesh(); mesh.position.copy(pos); scene.add(mesh);
  const g = { pos: pos.clone(), vel: vel.clone(), owner, fuse, alive: true, mesh, bounceT: 0, age: 0, ang: new THREE.Vector3(rand(-8, 8), rand(-5, 5), rand(-8, 8)) };
  GRENADES.push(g);
  return g;
}
function spawnGrenadeFromPlayer() {
  const cam = camera;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const p = new THREE.Vector3().copy(cam.position).addScaledVector(fwd, 0.5).addScaledVector(right, 0.2).addScaledVector(up, -0.1);
  spawnGrenade(p, new THREE.Vector3(fwd.x * 15.5 + up.x * 3.4 + PLAYER.vel.x * 0.5, fwd.y * 15.5 + up.y * 3.4 + 1.2 + PLAYER.vel.y * 0.3, fwd.z * 15.5 + up.z * 3.4 + PLAYER.vel.z * 0.5), 'player', 2.4);
}
function updateGrenades(dt) {
  const R = 0.08;
  for (let i = GRENADES.length - 1; i >= 0; i--) {
    const g = GRENADES[i]; if (!g.alive) { scene.remove(g.mesh); GRENADES.splice(i, 1); continue; }
    g.fuse -= dt; g.age += dt; g.bounceT -= dt;
    g.vel.y -= GRAVITY * dt;
    g.pos.addScaledVector(g.vel, dt);
    let bStrength = 0;
    for (let it = 0; it < 2; it++) {
      for (let ci = 0; ci < COLLIDERS.length; ci++) {
        const c = COLLIDERS[ci]; if (!c.alive) continue;
        const qx = clamp(g.pos.x, c.minX, c.maxX), qy = clamp(g.pos.y, c.minY, c.maxY), qz = clamp(g.pos.z, c.minZ, c.maxZ);
        let dx = g.pos.x - qx, dy = g.pos.y - qy, dz = g.pos.z - qz; const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < R * R) {
          let d = Math.sqrt(d2);
          if (d < 1e-5) {
            const pxl = g.pos.x - c.minX, pxr = c.maxX - g.pos.x, pyl = g.pos.y - c.minY, pyr = c.maxY - g.pos.y, pzl = g.pos.z - c.minZ, pzr = c.maxZ - g.pos.z;
            const m = Math.min(pxl, pxr, pyl, pyr, pzl, pzr);
            if (m === pxl) { dx = -1; dy = 0; dz = 0; } else if (m === pxr) { dx = 1; dy = 0; dz = 0; } else if (m === pyl) { dx = 0; dy = -1; dz = 0; } else if (m === pyr) { dx = 0; dy = 1; dz = 0; } else if (m === pzl) { dx = 0; dy = 0; dz = -1; } else { dx = 0; dy = 0; dz = 1; }
            d = 1; g.pos.x += dx * R; g.pos.y += dy * R; g.pos.z += dz * R;
          } else {
            const pen = R - d; dx /= d; dy /= d; dz /= d;
            g.pos.x += dx * pen; g.pos.y += dy * pen; g.pos.z += dz * pen;
          }
          const vn = g.vel.x * dx + g.vel.y * dy + g.vel.z * dz;
          if (vn < 0) { const e = 0.42; g.vel.x -= (1 + e) * vn * dx; g.vel.y -= (1 + e) * vn * dy; g.vel.z -= (1 + e) * vn * dz; g.vel.x *= 0.86; g.vel.z *= 0.86; if (-vn > bStrength) bStrength = -vn; }
        }
      }
    }
    if (g.pos.y < R) {
      g.pos.y = R;
      if (g.vel.y < 0) { const vn = -g.vel.y; if (vn > bStrength) bStrength = vn; g.vel.y = vn > 0.8 ? vn * 0.4 : 0; if (vn < 0.8) { g.vel.x = damp(g.vel.x, 0, 5, dt); g.vel.z = damp(g.vel.z, 0, 5, dt); g.ang.multiplyScalar(Math.exp(-4 * dt)); } }
    }
    if (bStrength > 1.2 && g.bounceT <= 0) { SFX.bounce(g.pos, clamp(bStrength / 7, 0.25, 1)); g.bounceT = 0.12; }
    g.mesh.position.copy(g.pos);
    g.mesh.rotation.x += g.ang.x * dt; g.mesh.rotation.y += g.ang.y * dt; g.mesh.rotation.z += g.ang.z * dt;
    if (g.pos.x < -70 || g.pos.x > 70 || g.pos.z < -70 || g.pos.z > 70) { g.pos.x = clamp(g.pos.x, -70, 70); g.pos.z = clamp(g.pos.z, -70, 70); g.vel.x *= -0.4; g.vel.z *= -0.4; }
    if (g.fuse <= 0) {
      g.alive = false; scene.remove(g.mesh);
      explode(g.pos.x, Math.max(0.25, g.pos.y), g.pos.z, { radius: 8.2, dmg: 165, source: g.owner, weapon: g.owner === 'player' ? '手雷' : '敌方手雷', scale: 1.0 });
      i = GRENADES.indexOf(g); if (i >= 0) GRENADES.splice(i, 1);
    }
  }
  for (let i = GAME.chain.length - 1; i >= 0; i--) {
    if (GAME.time >= GAME.chain[i].t) { const b = GAME.chain[i].barrel; GAME.chain.splice(i, 1); detonateBarrel(b); }
  }
  for (let i = GAME.artillery.length - 1; i >= 0; i--) {
    const a = GAME.artillery[i];
    if (!a.whistled && a.t - GAME.time <= 1.12) { a.whistled = true; SFX.whistle(Math.max(0.15, a.t - GAME.time), _v1.set(a.x, 1, a.z)); HUD.toast('⚠ 炮弹来袭！'); }
    if (GAME.time >= a.t) {
      GAME.artillery.splice(i, 1);
      let tx = a.x, tz = a.z;
      if (a.enemy && a.enemy.alive) { tx = a.enemy.pos.x + (a.enemy.speedNow > 0.6 ? a.enemy.vel.x * 0.15 : 0); tz = a.enemy.pos.z + (a.enemy.speedNow > 0.6 ? a.enemy.vel.z * 0.15 : 0); }
      explode(tx, 0.35, tz, { radius: 8.6, dmg: 240, source: 'artillery', weapon: '炮火覆盖', scale: 1.18 });
    }
  }
}

/* ---------------- 爆炸 ---------------- */
function explode(x, y, z, o = {}) {
  const radius = o.radius ?? 8, dmg = o.dmg ?? 150, source = o.source ?? 'player', weapon = o.weapon ?? '爆炸', scale = o.scale ?? 1;
  FXS.explosion(x, y, z, scale);
  const dPlayer = Math.hypot(PLAYER.pos.x - x, PLAYER.pos.y + 1.0 - y, PLAYER.pos.z - z);
  SFX.explosion(_gv.set(x, y, z), scale, dPlayer);
  pulseLight('explosion', _v1.set(x, y + 0.6, z), 950 * scale);
  addShake(clamp(1.15 * scale * (1 - dPlayer / 34), 0, 1.15));
  GAME.flash = Math.max(GAME.flash, clamp(0.35 * scale * (1 - dPlayer / 26), 0, 0.35));
  alertEnemiesFromNoise(x, y, z, 60, true);
  if (!PLAYER.dead && PLAYER.invuln <= 0 && dPlayer < radius) {
    const occ = blastOcclusion(x, y + 0.5, z, PLAYER.pos.x, PLAYER.pos.y + 1.1, PLAYER.pos.z);
    let f = Math.pow(1 - dPlayer / radius, 1.25) * occ; if (source === 'player') f *= 0.62;
    const d = dmg * 0.52 * f; if (d > 2) hurtPlayer(d, x, y, z, weapon);
  }
  for (const e of ENEMIES) {
    if (!e.alive) continue;
    const dx = e.chestPos.x - x, dy = e.chestPos.y - y, dz = e.chestPos.z - z, d = Math.hypot(dx, dy, dz);
    if (d > radius) continue;
    const k = 1 - d / radius;
    const occ = hasLOS(x, y + 0.4, z, e.chestPos.x, e.chestPos.y, e.chestPos.z, 0.25) ? 1.0 : 0.28;
    const dmgE = dmg * Math.pow(k, 1.15) * occ; if (dmgE < 3) continue;
    const nl = Math.max(0.1, Math.hypot(dx, dz));
    damageEnemyByExplosion(e, dmgE, x, y, z, dx / nl * (5 + k * 11) * occ, 3.2 + k * 7.5 * occ, dz / nl * (5 + k * 11) * occ, weapon);
  }
  for (const b of BARRELS) {
    if (!b.alive || b.exploding) continue;
    if (Math.hypot(b.pos.x - x, b.pos.z - z) < radius + 1.6) { b.exploding = true; GAME.chain.push({ t: GAME.time + rand(0.14, 0.38), barrel: b }); }
  }
}

/* ---------------- 玩家受伤 / 死亡 / 重生 ---------------- */
function hurtPlayer(dmg, sx, sy, sz, kind = 'enemy') {
  const p = PLAYER;
  if (p.dead || p.invuln > 0 || GAME.state !== 'playing') return;
  p.hp -= dmg; p.lastHurtT = GAME.time; p.hurtFlash = Math.min(1, p.hurtFlash + 0.45 + dmg / 60);
  SFX.hurt(); HUD.damageIndicator(sx, sz); addShake(clamp(dmg / 38, 0.15, 0.75));
  if (p.hp <= 0) { p.hp = 0; killPlayer(kind); }
}
function killPlayer(kind) {
  const p = PLAYER; if (p.dead) return;
  p.dead = true; p.deathCamT = 0; GAME.deadCam = 0; GAME.respawnT = 5.0; GAME.flash = 0.3;
  GAME.streak = 0; GAME.streakFlags = {}; GAME.streakTimer = 0;
  GAME.stats.kills = GAME.kills; GAME.stats.headshots = GAME.headshots;
  SFX.death(); HUD.showDeath();
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (err) {} }
}
function respawnPlayer() {
  const p = PLAYER;
  let best = WORLD.playerSpawns[0], bestScore = -1;
  for (const s of WORLD.playerSpawns) {
    let minD = 999;
    for (const e of ENEMIES) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - s[0], e.pos.z - s[1]); if (d < minD) minD = d; }
    const sc = minD + Math.random() * 2; if (sc > bestScore) { bestScore = sc; best = s; }
  }
  p.pos.set(best[0], 0, best[1]); p.vel.set(0, 0, 0); p.hp = p.maxHp; p.dead = false; p.invuln = 3.6; p.lastHurtT = -99; p.hurtFlash = 0; p.deathCamT = 0;
  p.recoilPitch = 0; p.recoilYaw = 0; p.landDip = 0; p.landVel = 0; p.throwT = 0; p.throwOffset = 0; p.adsT = 0; p.sprinting = false; p.onGround = true; p.eyeY = PLAYER_EYE; p.fov = BASE_FOV; p.jumpLock = true;
  let near = null, nd = 1e9;
  for (const e of ENEMIES) { if (!e.alive) continue; const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z); if (d < nd) { nd = d; near = e; } }
  if (near) { p.yaw = Math.atan2(-(near.pos.x - p.pos.x), -(near.pos.z - p.pos.z)); p.pitch = 0; } else { p.yaw = 0; p.pitch = 0; }
  p.grenades = Math.min(p.maxGrenades, Math.max(p.grenades, 2));
  const r = curWeapon(); if (r.reloading) cancelReload(r); r.ammo = r.def.mag; r.reserve = Math.max(r.reserve, Math.round(r.def.maxReserve * 0.35)); r.pumpPending = false; r.cooldown = 0; if (r.flash) { r.flash.visible = false; r.flashCore.visible = false; }
  p.throwT = 0; GAME.respawnT = 0; HUD.hideDeath(); HUD.showInvuln(); GAME.state = 'playing';
  requestGamePointerLock();
  setTimeout(() => { if (!document.pointerLockElement && !PLAYER.dead && GAME.state === 'playing') HUD.toast('点击画面锁定鼠标后继续战斗'); }, 420);
}

/* ---------------- 击杀 / 计分 / 连杀奖励 ---------------- */
function onEnemyKilled(e, opts) {
  GAME.kills++; GAME.waveKills++; if (opts.headshot) GAME.headshots++;
  let pts = e.def.score; if (opts.headshot) pts += 50; if (opts.explosion) pts += 40;
  GAME.killTimes.push(GAME.time);
  while (GAME.killTimes.length && GAME.time - GAME.killTimes[0] > 3.5) GAME.killTimes.shift();
  const multi = GAME.killTimes.length;
  if (multi >= 2) {
    const bonus = multi === 2 ? 50 : (multi === 3 ? 100 : 150); pts += bonus;
    const label = multi === 2 ? '双杀！' : (multi === 3 ? '三杀！' : '多杀！');
    HUD.streakBanner(label + '  +' + bonus, true); GAME.streakBannerT = 1.6;
  }
  GAME.score += pts;
  HUD.addScore(pts, opts.headshot, multi >= 2);
  HUD.killfeed(opts, e.def.name);
  GAME.streak++; GAME.streakTimer = 9.0;
  checkStreakRewards();
  HUD.refreshTop();
}
function checkStreakRewards() {
  const s = GAME.streak, f = GAME.streakFlags;
  if (s >= 3 && !f[3]) { f[3] = true; refillReserves(); HUD.streakBanner('3 连杀 · 备弹已补满！'); SFX.pickup(); HUD.toast('弹药补给：全部武器备弹补满'); }
  if (s >= 5 && !f[5]) { f[5] = true; PLAYER.hp = PLAYER.maxHp; PLAYER.grenades = Math.min(PLAYER.maxGrenades, PLAYER.grenades + 2); HUD.streakBanner('5 连杀 · 生命回满 + 手雷 ×2！'); SFX.pickup(); }
  if (s >= 7 && !f[7]) { f[7] = true; callArtillery(); HUD.streakBanner('7 连杀 · 炮火覆盖已呼叫！'); }
  if (s >= 10 && !f[10]) { f[10] = true; refillAllWeapons(); HUD.streakBanner('10 连杀 · 军火补给！全部武器补满'); SFX.pickup(); }
}
function callArtillery() {
  const targets = [];
  for (const e of ENEMIES) { if (!e.alive) continue; targets.push({ enemy: e, x: e.pos.x + rand(-2.4, 2.4), z: e.pos.z + rand(-2.4, 2.4) }); }
  const want = Math.max(8, Math.min(14, 6 + GAME.wave));
  let guard = 0;
  while (targets.length < want && guard++ < 40) {
    const base = targets.length ? targets[randInt(0, targets.length - 1)] : { x: PLAYER.pos.x - Math.sin(PLAYER.yaw) * 22, z: PLAYER.pos.z - Math.cos(PLAYER.yaw) * 22 };
    targets.push({ enemy: null, x: base.x + rand(-7, 7), z: base.z + rand(-7, 7) });
  }
  for (let i = targets.length - 1; i > 0; i--) { const j = randInt(0, i); [targets[i], targets[j]] = [targets[j], targets[i]]; }
  const n = Math.min(want, targets.length);
  for (let i = 0; i < n; i++) { const t = targets[i]; GAME.artillery.push({ t: GAME.time + 1.2 + i * 0.3 + rand(0, 0.12), x: t.x, z: t.z, enemy: t.enemy, whistled: false }); }
}

/* ---------------- 波次系统 ---------------- */
function clearCombat() {
  clearEnemies(); clearBarrels();
  for (const g of GRENADES) scene.remove(g.mesh); GRENADES.length = 0;
  GAME.artillery.length = 0;
}
function buildWaveRoster(n) {
  const total = Math.min(6 + n * 2, 24);
  let heavy = n >= 2 ? Math.min(5, Math.floor((n - 1) / 2) + (n >= 6 ? 1 : 0)) : 0;
  const rusher = Math.min(total - heavy - 1, 1 + Math.floor(n * 0.75));
  const rifle = total - heavy - rusher;
  const list = [];
  for (let i = 0; i < rifle; i++) list.push('rifle');
  for (let i = 0; i < rusher; i++) list.push('rusher');
  for (let i = 0; i < heavy; i++) list.push('heavy');
  for (let i = list.length - 1; i > 0; i--) { const j = randInt(0, i); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
function startWave(n) {
  GAME.wave = n; GAME.waveKills = 0; GAME.waveActive = true;
  GAME.pending = buildWaveRoster(n); GAME.spawnTimer = 0.4; GAME.spawnInterval = Math.max(0.55, 1.15 - n * 0.045);
  HUD.showWave(n, n === 1 ? '敌人正在逼近 · 守住路口' : (n === 2 ? '突击手与重装兵加入战斗' : '敌军规模正在扩大'));
  SFX.waveStart(); HUD.refreshTop();
}
function chooseEnemySpawn() {
  let best = null, bestScore = -1e9;
  for (const s of WORLD.enemySpawns) {
    const d = Math.hypot(s[0] - PLAYER.pos.x, s[1] - PLAYER.pos.z);
    const seen = hasLOS(s[0], 1.5, s[1], PLAYER.pos.x, PLAYER.pos.y + PLAYER.eyeY, PLAYER.pos.z, 0.2);
    let sc = (seen ? -60 : 22) - Math.abs(d - 38) * 0.7 + Math.random() * 7;
    if (d < 26) sc -= 40;
    if (navBlockedAt(s[0], s[1])) sc -= 60;
    if (sc > bestScore) { bestScore = sc; best = s; }
  }
  return best || [0, -66];
}
function updateWave(dt) {
  if (GAME.state !== 'playing' || PLAYER.dead) return;
  if (!GAME.waveActive) {
    GAME.intermissionT -= dt;
    if (GAME.intermissionT <= 0) startWave(GAME.wave + 1);
    return;
  }
  const alive = getAliveEnemies();
  const maxAlive = (QUALITY[QUALITY_KEY]?.fx ?? 1) < 0.7 ? 6 : 8;
  if (GAME.pending.length > 0) {
    GAME.spawnTimer -= dt;
    if (GAME.spawnTimer <= 0 && alive < maxAlive) {
      const type = GAME.pending.shift();
      const [sx, sz] = chooseEnemySpawn();
      const ix = clamp(sx + rand(-1.3, 1.3), -69.5, 69.5), iz = clamp(sz + rand(-1.3, 1.3), -69.5, 69.5);
      const cell = nearestFreeCell(ix, iz); const c = cell ? navCenter(cell[0], cell[1]) : [ix, iz];
      spawnEnemy(type, c[0], c[1], { alert: true, yaw: Math.atan2(PLAYER.pos.x - c[0], PLAYER.pos.z - c[1]) });
      GAME.spawnTimer = GAME.spawnInterval * rand(0.7, 1.25);
      HUD.refreshTop();
    }
  } else if (alive === 0) {
    GAME.waveActive = false; GAME.intermissionT = 4.5;
    const bonus = 150 * GAME.wave + 50; GAME.score += bonus;
    addReserveFraction(0.25); PLAYER.grenades = Math.min(PLAYER.maxGrenades, PLAYER.grenades + 1); PLAYER.hp = Math.min(PLAYER.maxHp, PLAYER.hp + 25);
    HUD.addScore(bonus, false, true, '波次奖励');
    HUD.showCustomBanner('WAVE CLEARED', `第 ${GAME.wave} 波清除`, `奖励 +${bonus} 分 · 补给已投放 · 下一波即将到来`);
    SFX.pickup(); HUD.refreshTop();
  }
}

/* ---------------- 每帧玩法更新 ---------------- */
function updateGameplay(dt) {
  GAME.time += dt;
  const p = PLAYER;
  if (GAME.bannerT > 0) { GAME.bannerT -= dt; if (GAME.bannerT <= 0) HUD.hideWaveBanner(); }
  if (GAME.streakBannerT > 0) { GAME.streakBannerT -= dt; if (GAME.streakBannerT <= 0) HUD.hideStreakBanner(); }
  GAME.flash = Math.max(0, GAME.flash - dt * 2.4);
  if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 2.2);
  if (GAME.streakTimer > 0) { GAME.streakTimer -= dt; if (GAME.streakTimer <= 0 && GAME.streak > 0) { GAME.streak = 0; GAME.streakFlags = {}; } }
  const lowTarget = (p.hp < 35 && !p.dead) ? clamp01((35 - p.hp) / 35) : 0;
  GAME.lowHp = damp(GAME.lowHp, lowTarget, 4, dt);
  if (p.dead) {
    p.deathCamT += dt; GAME.deadCam = p.deathCamT;
    if (GAME.state === 'playing') {
      GAME.respawnT -= dt; HUD.updateDeath(GAME.respawnT);
      if (GAME.respawnT <= 0) respawnPlayer();
    }
    return;
  }
  if (GAME.state !== 'playing') return;
  if (p.invuln > 0) { p.invuln -= dt; HUD.setInvuln(p.invuln > 0); }
  if (GAME.time - p.lastHurtT > 5 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 13 * dt);
  updatePlayerPhysics(dt);
  updateGrenades(dt);
  updateWave(dt);
  for (const b of BARRELS) if (b.hitT > 0) b.hitT -= dt;
}

/* ---------------- 玩家移动与碰撞 ---------------- */
function resolvePlayerCircle(px, pz, feetY) {
  const R = 0.38; let nx = px, nz = pz;
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < COLLIDERS.length; i++) {
      const c = COLLIDERS[i]; if (!c.alive) continue;
      if (c.maxY <= feetY + 0.52 || c.minY >= feetY + 1.72) continue;
      if (nx > c.minX - R && nx < c.maxX + R && nz > c.minZ - R && nz < c.maxZ + R) {
        const pxl = nx - (c.minX - R), pxr = (c.maxX + R) - nx, pzl = nz - (c.minZ - R), pzr = (c.maxZ + R) - nz;
        const m = Math.min(pxl, pxr, pzl, pzr);
        if (m === pxl) nx = c.minX - R; else if (m === pxr) nx = c.maxX + R; else if (m === pzl) nz = c.minZ - R; else nz = c.maxZ + R;
      }
    }
  }
  return [clamp(nx, -70.6, 70.6), clamp(nz, -70.6, 70.6)];
}
function updatePlayerPhysics(dt) {
  const p = PLAYER;
  if (p.dead) { p.vel.set(0, 0, 0); p.speedH = 0; p.sprinting = false; return; }
  const fwdIn = (KEYS['KeyW'] ? 1 : 0) - (KEYS['KeyS'] ? 1 : 0), rightIn = (KEYS['KeyD'] ? 1 : 0) - (KEYS['KeyA'] ? 1 : 0);
  const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
  let wx = -sy * fwdIn + cy * rightIn, wz = -cy * fwdIn - sy * rightIn;
  const wl = Math.hypot(wx, wz); if (wl > 0.01) { wx /= wl; wz /= wl; } else { wx = 0; wz = 0; }
  const r = curWeapon();
  const wantSprint = !!(KEYS['ShiftLeft'] || KEYS['ShiftRight']) && fwdIn > 0.1 && p.adsT < 0.25 && p.throwT <= 0 && !WEAPONS.switching && !r.reloading && !r.pumpPending && p.onGround;
  p.sprinting = wantSprint && !INPUT.fire && !INPUT.ads && !p.dead;
  let maxSpeed = p.sprinting ? 7.8 : 5.0;
  maxSpeed *= lerp(1, 0.56, p.adsT);
  if (r.reloading) maxSpeed *= 0.9; if (p.throwT > 0) maxSpeed *= 0.82; if (fwdIn < 0) maxSpeed *= 0.86;
  const accel = p.onGround ? 44 : 9;
  if (wl > 0.01) {
    const tvx = wx * maxSpeed, tvz = wz * maxSpeed, dvx = tvx - p.vel.x, dvz = tvz - p.vel.z, dl = Math.hypot(dvx, dvz), step = accel * dt;
    if (dl <= step) { p.vel.x = tvx; p.vel.z = tvz; } else { p.vel.x += dvx / dl * step; p.vel.z += dvz / dl * step; }
  } else {
    const fr = p.onGround ? 12 : 0.8; p.vel.x = damp(p.vel.x, 0, fr, dt); p.vel.z = damp(p.vel.z, 0, fr, dt);
  }
  if (KEYS['Space'] && p.onGround && !p.jumpLock) { p.vel.y = 7.1; p.onGround = false; SFX.jump(); }
  p.jumpLock = !!KEYS['Space'];
  let nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
  [nx, nz] = resolvePlayerCircle(nx, nz, p.pos.y);
  p.pos.x = nx; p.pos.z = nz;
  let support = 0; const R = 0.3;
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i]; if (!c.alive) continue;
    if (c.maxY > support && c.maxY <= p.pos.y + 0.52 && c.minY < p.pos.y + 0.1 &&
        p.pos.x > c.minX - R && p.pos.x < c.maxX + R && p.pos.z > c.minZ - R && p.pos.z < c.maxZ + R) support = c.maxY;
  }
  p.vel.y -= GRAVITY * dt;
  const ny = p.pos.y + p.vel.y * dt;
  if (ny <= support) {
    if (!p.onGround && p.vel.y < -3.5) { const imp = clamp(-p.vel.y / 9, 0.25, 1.5); p.landVel -= imp * 2.0; p.landDip = Math.min(0.2, p.landDip + imp * 0.1); SFX.land(); }
    p.pos.y = support; p.vel.y = 0; p.onGround = true;
  } else { p.pos.y = ny; p.onGround = false; }
  p.landVel += (-p.landDip * 95 - p.landVel * 13) * dt; p.landDip += p.landVel * dt; if (p.landDip < -0.02) p.landDip = -0.02;
  p.speedH = Math.hypot(p.vel.x, p.vel.z);
  if (p.onGround) {
    p.bobPhase += dt * p.speedH * 1.85;
    p.stepAcc += p.speedH * dt;
    const stride = p.sprinting ? 2.75 : 2.15;
    if (p.stepAcc > stride && p.speedH > 0.9) { p.stepAcc = 0; SFX.footstep(p.sprinting, 0.9); }
  } else p.stepAcc = Math.min(p.stepAcc, 1.2);
  const bobAmt = clamp01(p.speedH / 7.8) * (1 - p.adsT * 0.55);
  p.eyeY = PLAYER_EYE + Math.sin(p.bobPhase * 2) * 0.024 * bobAmt - p.landDip * 0.75;
}

/* ---------------- 重置一局 ---------------- */
function resetGame() {
  initGameplayAssets();
  clearCombat();
  initBarrels();
  GAME.time = 0; GAME.score = 0; GAME.wave = 0; GAME.kills = 0; GAME.headshots = 0; GAME.waveKills = 0; GAME.waveActive = false; GAME.pending = [];
  GAME.spawnTimer = 0; GAME.intermissionT = 2.0; GAME.streak = 0; GAME.streakTimer = 0; GAME.streakFlags = {}; GAME.killTimes = []; GAME.respawnT = 0; GAME.flash = 0; GAME.lowHp = 0; GAME.deadCam = 0; GAME.bannerT = 0; GAME.streakBannerT = 0;
  GAME.stats = { shots: 0, hits: 0, kills: 0, headshots: 0, startTime: 0 };
  const p = PLAYER;
  p.pos.set(0, 0, 0); p.vel.set(0, 0, 0); p.yaw = 0; p.pitch = 0; p.hp = p.maxHp; p.grenades = 3; p.dead = false; p.invuln = 0; p.lastHurtT = -99; p.hurtFlash = 0; p.deathCamT = 0;
  p.recoilPitch = 0; p.recoilYaw = 0; p.landDip = 0; p.landVel = 0; p.speedH = 0; p.onGround = true; p.sprinting = false; p.eyeY = PLAYER_EYE; p.fov = BASE_FOV;
  p.throwT = 0; p.throwSpawned = false; p.throwOffset = 0; p.jumpLock = true;
  resetLoadout();
  for (const k in KEYS) KEYS[k] = false;
  INPUT.fire = false; INPUT.ads = false; INPUT.firePressed = false; INPUT.mouseDX = 0; INPUT.mouseDY = 0;
}
