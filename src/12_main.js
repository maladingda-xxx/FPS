/* ============================================================================
 * 12 · 主循环、输入、菜单与启动流程
 * ========================================================================== */
const SETTINGS = { sens: 1.0, quality: 'medium' };
let pointerLocked = false, fpsFrames = 0, fpsAcc = 0, fpsValue = 60, lastT = 0, resizeTimer = 0, gameStarted = false;
const _camDir = new THREE.Vector3(), _camUp = new THREE.Vector3();

function setProgress(pct, msg) {
  const b = document.getElementById('ldBar'), p = document.getElementById('ldPct'), s = document.getElementById('ldStatus');
  if (b) b.style.width = clamp(pct, 0, 100).toFixed(0) + '%';
  if (p) p.textContent = Math.round(clamp(pct, 0, 100)) + '%';
  if (s && msg) s.textContent = msg;
}
function loadSettings() {
  try {
    const q = localStorage.getItem('ashfall_quality'); if (q && QUALITY[q]) SETTINGS.quality = q;
    const s = parseFloat(localStorage.getItem('ashfall_sens')); if (s >= 0.2 && s <= 3) SETTINGS.sens = s;
  } catch (e) {}
}
function saveSettings() { try { localStorage.setItem('ashfall_quality', SETTINGS.quality); localStorage.setItem('ashfall_sens', String(SETTINGS.sens)); } catch (e) {} }
function syncSensUI() {
  for (const [sl, lb] of [['menuSens', 'menuSensVal'], ['pauseSens', 'pauseSensVal']]) {
    const s = document.getElementById(sl), l = document.getElementById(lb);
    if (s) s.value = SETTINGS.sens; if (l) l.textContent = Number(SETTINGS.sens).toFixed(2);
  }
}
function requestGamePointerLock() {
  try {
    const el = renderer.domElement;
    if (document.pointerLockElement === el) return;
    const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => {});
  } catch (e) {}
}
function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); }
    else document.exitFullscreen();
  } catch (e) {}
}

/* ---------------- 状态切换 ---------------- */
function hideAllOverlays() { for (const id of ['menu', 'pause', 'death']) { const el = document.getElementById(id); if (el) el.classList.add('hidden'); } }
function startGame() {
  SFX.init(); SFX.resume();
  GAME.state = 'playing'; gameStarted = true; pointerLocked = !!document.pointerLockElement;
  hideAllOverlays();
  document.getElementById('hud').classList.remove('hidden', 'dim');
  if (weaponPass) weaponPass.enabled = true;
  resetGame(); HUD.reset();
  GAME.intermissionT = 2.4; GAME.wave = 0; GAME.waveActive = false;
  HUD.showCustomBanner('PREPARE FOR BATTLE', '准备战斗', '第 1 波敌人即将来袭');
  requestGamePointerLock();
  lastT = performance.now();
}
function pauseGame() {
  if (GAME.state !== 'playing' || PLAYER.dead) return;
  GAME.state = 'paused';
  for (const k in KEYS) KEYS[k] = false; INPUT.fire = false; INPUT.ads = false; INPUT.firePressed = false;
  document.getElementById('pause').classList.remove('hidden');
  document.getElementById('hud').classList.add('dim');
  SFX.suspend();
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
}
function resumeGame() {
  if (GAME.state !== 'paused') return;
  document.getElementById('pause').classList.add('hidden');
  document.getElementById('hud').classList.remove('dim');
  GAME.state = 'playing'; SFX.resume(); requestGamePointerLock(); lastT = performance.now();
}
function toMenu() {
  hideAllOverlays();
  GAME.state = 'menu'; gameStarted = false;
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('menu').classList.remove('hidden');
  if (weaponPass) weaponPass.enabled = false;
  if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  SFX.suspend(); resetGame();
  if (FXS.pAdd) { FXS.pAdd.list.length = 0; FXS.pSmoke.list.length = 0; }
  lastT = performance.now();
}

/* ---------------- 输入事件 ---------------- */
function onKeyDown(e) {
  if (e.code === 'KeyF' && !e.repeat) { toggleFullscreen(); return; }
  if (e.code === 'Escape') { if (GAME.state === 'playing' && !PLAYER.dead && !document.pointerLockElement) pauseGame(); return; }
  if (GAME.state !== 'playing') return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  KEYS[e.code] = true;
  if (e.repeat || PLAYER.dead) return;
  if (e.code === 'KeyR') startReload();
  else if (e.code === 'KeyG') startGrenadeThrow();
  else if (e.code === 'Digit1') switchWeapon(0); else if (e.code === 'Digit2') switchWeapon(1);
  else if (e.code === 'Digit3') switchWeapon(2); else if (e.code === 'Digit4') switchWeapon(3);
  else if (e.code === 'KeyQ') switchWeapon((WEAPONS.cur + 1) % 4);
}
function onKeyUp(e) { KEYS[e.code] = false; }
function onMouseMove(e) {
  if (GAME.state !== 'playing' || !pointerLocked || PLAYER.dead) return;
  const dx = e.movementX || 0, dy = e.movementY || 0;
  const sens = SETTINGS.sens * 0.0021 * clamp(camera.fov / BASE_FOV, 0.3, 1.05);
  PLAYER.yaw -= dx * sens; PLAYER.pitch -= dy * sens;
  PLAYER.pitch = clamp(PLAYER.pitch, -1.42, 1.42);
  INPUT.mouseDX += dx; INPUT.mouseDY += dy;
}
function onMouseDown(e) {
  if (GAME.state !== 'playing') return;
  if (!pointerLocked) { if (!PLAYER.dead) requestGamePointerLock(); return; }
  if (PLAYER.dead) return;
  if (e.button === 0) { INPUT.fire = true; INPUT.firePressed = true; }
  else if (e.button === 2) INPUT.ads = true;
}
function onMouseUp(e) { if (e.button === 0) INPUT.fire = false; else if (e.button === 2) INPUT.ads = false; }
function onWheel(e) {
  if (GAME.state !== 'playing' || PLAYER.dead) return;
  if (e.deltaY > 0) switchWeapon((WEAPONS.cur + 1) % WEAPONS.list.length);
  else if (e.deltaY < 0) switchWeapon((WEAPONS.cur + WEAPONS.list.length - 1) % WEAPONS.list.length);
}
function onPointerLockChange() {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (pointerLocked) {
    if (gameStarted && GAME.state === 'paused') {
      document.getElementById('pause').classList.add('hidden'); document.getElementById('hud').classList.remove('dim');
      GAME.state = 'playing'; SFX.resume(); lastT = performance.now();
    }
  } else if (GAME.state === 'playing' && !PLAYER.dead && gameStarted) {
    // 失去鼠标锁定时自动暂停（阵亡或首次锁定失败除外）
    pauseGame();
  }
}

/* ---------------- 相机 ---------------- */
function updateCameraPlaying(dt) {
  const p = PLAYER, T = GAME.time;
  let x = p.pos.x, y = p.pos.y + p.eyeY, z = p.pos.z;
  let yaw = p.yaw + p.recoilYaw, pitch = p.pitch + p.recoilPitch, roll = 0;
  const s = SHAKE.amp;
  if (s > 0.001) {
    yaw += (Math.sin(T * 71.3) + 0.5 * Math.sin(T * 37.1 + 1.3)) * s * 0.011;
    pitch += (Math.sin(T * 63.7 + 0.7) + 0.5 * Math.sin(T * 89.3)) * s * 0.011;
    roll += Math.sin(T * 47.9 + 2.1) * s * 0.022;
    x += Math.sin(T * 83.1) * s * 0.02; y += Math.sin(T * 97.3 + 1) * s * 0.018;
  }
  if (p.dead) {
    const k = easeOutCubic(clamp01(p.deathCamT / 0.9));
    y = lerp(y, p.pos.y + 0.32, k);
    roll += 1.08 * k; pitch = lerp(pitch, -0.18, k);
  }
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, roll, 'YXZ');
  const fov = p.fov;
  if (Math.abs(camera.fov - fov) > 0.015) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
function updateMenuCamera(t) {
  const a = t * 0.045 + 0.9;
  camera.position.set(Math.cos(a) * 47, 8.8 + Math.sin(t * 0.11) * 1.3, Math.sin(a) * 47);
  camera.lookAt(0, 3.8, -7);
  if (Math.abs(camera.fov - 58) > 0.01) { camera.fov = 58; camera.updateProjectionMatrix(); }
}

/* ---------------- 主循环 ---------------- */
function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.max(0.001, (now - lastT) / 1000); lastT = now;
  let dt = realDt; if (dt > 0.05) dt = 0.05;
  const t = now * 0.001;
  fpsFrames++; fpsAcc += realDt; if (fpsAcc >= 0.5) { fpsValue = fpsFrames / fpsAcc; fpsFrames = 0; fpsAcc = 0; }
  try {
    if (GAME.state === 'menu') {
      updateMenuCamera(t);
      FXS.update(dt, camera);
      updateRenderSystems(dt, t);
      composer.render();
      return;
    }
    if (GAME.state === 'paused') { composer.render(); return; }
    updateGameplay(dt);
    updateCameraPlaying(dt);
    updateWeapons(dt);
    updateEnemies(dt);
    updateRenderSystems(dt, t);
    FXS.update(dt, camera);
    camera.getWorldDirection(_camDir); _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    SFX.setListener(camera.position, _camDir, _camUp);
    SFX.update(dt, GAME.lowHp > 0.3 && !PLAYER.dead, true);
    HUD.update(dt, fpsValue);
    composer.render();
  } catch (err) {
    if (!frame._err || performance.now() - frame._err > 2000) { frame._err = performance.now(); console.error('帧更新异常', err); }
  }
}

/* ---------------- UI 绑定 ---------------- */
function bindUI() {
  const $ = id => document.getElementById(id);
  $('btnStart').addEventListener('click', () => startGame());
  $('btnFullscreen').addEventListener('click', () => toggleFullscreen());
  $('btnResume').addEventListener('click', () => resumeGame());
  $('btnRestart').addEventListener('click', () => { $('pause').classList.add('hidden'); startGame(); });
  $('btnPauseFullscreen').addEventListener('click', () => toggleFullscreen());
  $('btnToMenu').addEventListener('click', () => toMenu());
  $('btnRespawn').addEventListener('click', () => { if (PLAYER.dead) respawnPlayer(); });
  for (const id of ['menuQuality', 'pauseQuality']) {
    const seg = $(id); if (!seg) continue;
    seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { SFX.init(); SFX.uiClick(); SETTINGS.quality = b.dataset.q; applyQuality(SETTINGS.quality); saveSettings(); }));
  }
  for (const [sid, lid] of [['menuSens', 'menuSensVal'], ['pauseSens', 'pauseSensVal']]) {
    const s = $(sid); if (!s) continue;
    s.addEventListener('input', () => { SETTINGS.sens = parseFloat(s.value); syncSensUI(); saveSettings(); });
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; INPUT.fire = false; INPUT.ads = false; });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('wheel', onWheel, { passive: true });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('pointerlockchange', onPointerLockChange);
  window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => resizeView(), 180); });
}

/* ---------------- 启动 ---------------- */
async function boot() {
  loadSettings();
  HUD.init();
  setProgress(2, '初始化渲染器与天空环境…');
  await nextFrame();
  initRenderer();
  bindUI();
  setProgress(5, '生成程序化纹理…');
  await buildAllTextures((p, msg) => setProgress(5 + p * 24, '生成纹理：' + msg));
  setProgress(30, '构建 PBR 材质库…');
  await nextFrame();
  buildMaterials();
  scene.environment = envTex; scene.environmentIntensity = 0.62;
  setProgress(33, '搭建废弃工业小镇…');
  await buildWorld(scene, (p, msg) => setProgress(33 + p * 30, msg));
  WORLD.grassTotal = WORLD.grass ? WORLD.grass.count : 0;
  setProgress(64, '初始化粒子与贴花系统…');
  await nextFrame();
  FXS.init(scene);
  setProgress(68, '组装第一人称武器…');
  await nextFrame();
  initWeapons(weaponScene, envTex);
  setProgress(72, '配置后期处理与画质…');
  await nextFrame();
  setupPost();
  SETTINGS.quality = QUALITY[SETTINGS.quality] ? SETTINGS.quality : 'medium';
  applyQuality(SETTINGS.quality); syncSensUI();
  SFX.setListener(camera.position, _camDir.set(0, 0, -1), _camUp.set(0, 1, 0));
  resetGame();
  GAME.state = 'menu';
  if (weaponPass) weaponPass.enabled = false;
  setProgress(78, '首帧前预编译着色器…');
  await nextFrame();
  updateMenuCamera(0);
  await precompileAll();
  try { composer.render(); } catch (e) { console.warn('预热渲染警告', e); }
  setProgress(94, '生成敌人模型并预热…');
  await nextFrame();
  for (const type of ['rifle', 'rusher', 'heavy']) { if (!ENEMY_TEMPLATES[type]) buildEnemyTemplate(type); }
  setProgress(100, '部署完成');
  await nextFrame();
  const ld = document.getElementById('loading'); ld.classList.add('fade');
  setTimeout(() => ld.classList.add('hidden'), 650);
  document.getElementById('menu').classList.remove('hidden');
  lastT = performance.now();
  requestAnimationFrame(frame);
  window.__game = { GAME, PLAYER, WEAPONS, ENEMIES, BARRELS, GRENADES, WORLD, NAV, FXS, SFX, HUD, QUALITY, QUALITY_KEY: () => QUALITY_KEY, startGame, pauseGame, resumeGame, startWave, spawnEnemy, explode, applyQuality, switchWeapon, startReload, respawnPlayer, camera, scene, renderer, composer, getFps: () => fpsValue, spawnGrenadeFromPlayer, callArtillery, onEnemyKilled, hitBarrel, clearEnemies, startGrenadeThrow, hurtPlayer, callArtillery, keys: KEYS, input: INPUT, requestGamePointerLock, toggleFullscreen, stats: STATS, SETTINGS };
}

boot().catch((err) => {
  console.error('启动失败', err);
  const s = document.getElementById('ldStatus'); if (s) { s.textContent = '启动失败：' + (err && err.message ? err.message : err); s.style.color = '#ff6a55'; }
});
