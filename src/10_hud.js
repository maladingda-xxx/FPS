/* ============================================================================
 * 10 · HUD（全部中文界面）
 * ========================================================================== */
const HUD = {
  el: {}, ghostHp: 100, dmgPool: [], dmgI: 0, slotEls: [], dotEls: [], wsCache: {}, fps: 60, _fpsT: 0,
  init() {
    const ids = ['hud', 'hudScore', 'hudWave', 'hudEnemies', 'hudFps', 'killfeed', 'waveBanner', 'wbTitle', 'wbSub', 'streakBanner', 'sbText', 'grenadeWarn', 'respawnInvuln', 'scopeOverlay', 'crosshair', 'hitmarker', 'scorePopups', 'damageIndicators', 'pickupToast', 'healthBox', 'hpNum', 'hpState', 'hpGhost', 'hpFill', 'streakText', 'grenadeCount', 'ammoBox', 'weaponName', 'ammoCur', 'ammoRes', 'reloadHint', 'fireMode', 'streakDots', 'death', 'respawnCount', 'statKills', 'statScore', 'statWave', 'statHead', 'statAcc', 'statTime'];
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.el.wbKicker = this.el.waveBanner.querySelector('.wb-kicker');
    this.el.sbKicker = this.el.streakBanner.querySelector('.sb-k');
    this.dmgPool = []; this.dmgI = 0;
    for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'dmg-ind'; this.el.damageIndicators.appendChild(d); this.dmgPool.push(d); }
    this.slotEls = Array.from(document.querySelectorAll('#weaponSlots .wslot'));
    this.dotEls = Array.from(document.querySelectorAll('#streakDots span'));
    this.ghostHp = 100;
  },
  reset() {
    this.el.killfeed.innerHTML = ''; this.el.scorePopups.innerHTML = '';
    this.ghostHp = 100; this.hideWaveBanner(); this.hideStreakBanner();
    this.el.hitmarker.className = ''; this.el.grenadeWarn.classList.remove('show'); this.el.respawnInvuln.classList.remove('show');
    this.el.scopeOverlay.style.opacity = '0'; this.el.pickupToast.classList.remove('show');
    for (const d of this.dmgPool) d.classList.remove('show');
    this.wsCache = {}; this.refreshTop();
  },
  refreshTop() {
    this.el.hudScore.textContent = Math.floor(GAME.score);
    this.el.hudWave.textContent = Math.max(1, GAME.wave);
    this.el.hudEnemies.textContent = getAliveEnemies() + GAME.pending.length;
    const s = Math.min(10, GAME.streak);
    for (let i = 0; i < this.dotEls.length; i++) this.dotEls[i].classList.toggle('on', i < s);
  },
  hitmarker(head, kill) {
    const hm = this.el.hitmarker; hm.className = ''; void hm.offsetWidth;
    hm.className = 'show' + (head ? ' hs' : '') + (kill ? ' kill' : '');
  },
  addScore(pts, head, big, label) {
    const d = document.createElement('div'); d.className = 'score-pop' + (head ? ' hs' : '') + (big ? ' big' : '');
    d.textContent = '+' + Math.round(pts) + (label ? ' ' + label : '');
    d.style.setProperty('--dx', rand(-70, 70).toFixed(0) + 'px'); d.style.top = rand(-26, 18).toFixed(0) + 'px'; d.style.left = rand(-24, 24).toFixed(0) + 'px';
    this.el.scorePopups.appendChild(d);
    setTimeout(() => { if (d.parentNode) d.parentNode.removeChild(d); }, 1150);
    this.refreshTop();
  },
  killfeed(opts, enemyName) {
    const item = document.createElement('div'); item.className = 'kf-item' + (opts.explosion ? ' big' : '');
    let html = `<span class="kf-en">你</span> <span style="color:#ffb45a">[${opts.weapon}]</span> `;
    if (opts.headshot) html += '<span class="kf-hs">◎ 爆头</span> ';
    html += `<span class="kf-ko">击倒</span> <span class="kf-en">${enemyName}</span>`;
    if (opts.explosion) html += ' <span class="kf-ko">· 爆炸击杀</span>';
    item.innerHTML = html;
    this.el.killfeed.appendChild(item);
    while (this.el.killfeed.children.length > 5) this.el.killfeed.removeChild(this.el.killfeed.firstChild);
    setTimeout(() => { item.classList.add('fade'); setTimeout(() => { if (item.parentNode) item.parentNode.removeChild(item); }, 500); }, 4200);
  },
  streakBanner(text, small) {
    this.el.sbText.textContent = text;
    this.el.sbKicker.textContent = small ? 'MULTI KILL' : 'STREAK REWARD';
    this.el.streakBanner.classList.add('show');
    GAME.streakBannerT = Math.max(GAME.streakBannerT || 0, small ? 1.5 : 2.6);
  },
  hideStreakBanner() { this.el.streakBanner.classList.remove('show'); },
  showWave(n, sub) {
    this.el.wbKicker.textContent = 'INCOMING WAVE';
    this.el.wbTitle.textContent = `第 ${n} 波`;
    this.el.wbSub.textContent = sub || '敌人正在逼近';
    this.el.waveBanner.classList.add('show'); GAME.bannerT = 3.2;
  },
  showCustomBanner(kicker, title, sub) {
    this.el.wbKicker.textContent = kicker; this.el.wbTitle.textContent = title; this.el.wbSub.textContent = sub || '';
    this.el.waveBanner.classList.add('show'); GAME.bannerT = 4.2;
  },
  hideWaveBanner() { this.el.waveBanner.classList.remove('show'); },
  toast(text) {
    const t = this.el.pickupToast; t.textContent = text; t.classList.add('show');
    clearTimeout(this._toastTimer); this._toastTimer = setTimeout(() => t.classList.remove('show'), 2300);
  },
  damageIndicator(sx, sz) {
    const p = PLAYER, dx = sx - p.pos.x, dz = sz - p.pos.z;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    const d = this.dmgPool[this.dmgI]; this.dmgI = (this.dmgI + 1) % this.dmgPool.length;
    d.classList.remove('show'); void d.offsetWidth;
    d.style.transform = `rotate(${ang}rad)`; d.classList.add('show');
  },
  showDeath() {
    this.el.statKills.textContent = GAME.kills; this.el.statScore.textContent = Math.floor(GAME.score); this.el.statWave.textContent = Math.max(1, GAME.wave);
    this.el.statHead.textContent = GAME.headshots;
    this.el.statAcc.textContent = (GAME.stats.shots > 0 ? Math.round(GAME.stats.hits / GAME.stats.shots * 100) : 0) + '%';
    const sec = Math.floor(GAME.time), mm = Math.floor(sec / 60), ss = sec % 60;
    this.el.statTime.textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
    this.el.death.classList.remove('hidden'); this.el.hud.classList.add('dim');
    this.updateDeath(5);
  },
  hideDeath() { this.el.death.classList.add('hidden'); this.el.hud.classList.remove('dim'); },
  updateDeath(t) { this.el.respawnCount.textContent = Math.max(0, Math.ceil(t)); },
  setInvuln(on) { this.el.respawnInvuln.classList.toggle('show', !!on); },
  showInvuln() { this.setInvuln(true); },

  update(dt, fps) {
    const p = PLAYER, r = curWeapon(), def = r.def, el = this.el;
    this.fps = damp(this.fps, fps, 3, Math.max(dt, 0.001));
    if (GAME.time - this._fpsT > 0.25) { this._fpsT = GAME.time; el.hudFps.textContent = Math.round(this.fps) + ' FPS · ' + QUALITY[QUALITY_KEY].label + '画质'; }
    el.hudScore.textContent = Math.floor(GAME.score); el.hudWave.textContent = Math.max(1, GAME.wave);
    const remain = getAliveEnemies() + GAME.pending.length;
    if (this.wsCache.remain !== remain) { this.wsCache.remain = remain; el.hudEnemies.textContent = remain; }
    const streakLabel = '连杀 ' + GAME.streak + (GAME.streak > 0 ? '  ·  ' + Math.max(0, GAME.streakTimer).toFixed(0) + 's' : '');
    if (this.wsCache.streakLabel !== streakLabel) { this.wsCache.streakLabel = streakLabel; el.streakText.textContent = streakLabel; }
    if (this.wsCache.streak !== GAME.streak) { this.wsCache.streak = GAME.streak; const st = Math.min(10, GAME.streak); for (let i = 0; i < this.dotEls.length; i++) this.dotEls[i].classList.toggle('on', i < st); }
    // 准星
    const spread = currentSpreadDeg(r);
    const focal = (window.innerHeight * 0.5) / Math.tan(camera.fov * DEG * 0.5);
    const gap = clamp(Math.tan(spread * DEG) * focal, 2.5, 110);
    el.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
    const hideX = p.dead || WEAPONS.switching || p.sprinting || r.adsT > 0.55 || GAME.state !== 'playing';
    if (this.wsCache.hideX !== hideX) { this.wsCache.hideX = hideX; el.crosshair.style.opacity = hideX ? '0' : '1'; }
    if (!hideX) {
      _v1.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const eh = enemyRaycast(camera.position.x, camera.position.y, camera.position.z, _v1.x, _v1.y, _v1.z, 90);
      let hover = false;
      if (eh) { const wr = raycastWorld(camera.position.x, camera.position.y, camera.position.z, _v1.x, _v1.y, _v1.z, eh.t + 0.5, { ignoreGround: true }); hover = !wr || wr.t > eh.t - 0.05; }
      if (hover !== this.wsCache.hover) { this.wsCache.hover = hover; el.crosshair.classList.toggle('enemy', hover); }
    }
    const scopeOp = def.sight === 'scope' ? clamp01((r.adsT - 0.45) / 0.4) : 0;
    if (Math.abs(scopeOp - (this.wsCache.scopeOp ?? -1)) > 0.01) { this.wsCache.scopeOp = scopeOp; el.scopeOverlay.style.opacity = scopeOp.toFixed(2); }
    // 生命值
    if (this.ghostHp < p.hp) this.ghostHp = p.hp; else this.ghostHp = Math.max(p.hp, damp(this.ghostHp, p.hp, 1.5, dt));
    const hpR = Math.round(p.hp);
    if (this.wsCache.hpR !== hpR) {
      this.wsCache.hpR = hpR; el.hpNum.textContent = hpR; el.hpFill.style.width = (clamp01(p.hp / p.maxHp) * 100).toFixed(1) + '%'; el.hpGhost.style.width = (clamp01(this.ghostHp / p.maxHp) * 100).toFixed(1) + '%';
      const low = p.hp < 35;
      if (this.wsCache.low !== low) { this.wsCache.low = low; el.healthBox.classList.toggle('low', low); }
      if (low) { el.hpState.textContent = '濒危'; el.hpState.style.color = '#ff5a48'; }
      else if (p.hp < 65) { el.hpState.textContent = '轻伤'; el.hpState.style.color = '#ffb45a'; }
      else { el.hpState.textContent = '状态良好'; el.hpState.style.color = '#7fe08a'; }
    } else el.hpGhost.style.width = (clamp01(this.ghostHp / p.maxHp) * 100).toFixed(1) + '%';
    // 弹药
    if (this.wsCache.ammo !== r.ammo || this.wsCache.res !== r.reserve || this.wsCache.wcur !== WEAPONS.cur) {
      this.wsCache.ammo = r.ammo; this.wsCache.res = r.reserve; this.wsCache.wcur = WEAPONS.cur;
      el.ammoCur.textContent = r.ammo; el.ammoRes.textContent = r.reserve; el.weaponName.textContent = def.name; el.fireMode.textContent = def.fireMode;
      el.ammoBox.classList.toggle('low', r.ammo <= Math.ceil(def.mag * 0.25));
      this.slotEls.forEach((s, i) => { s.classList.toggle('on', i === WEAPONS.cur); const w = WEAPONS.list[i]; s.classList.toggle('empty', w.ammo + w.reserve === 0); });
    }
    let hint = '', hintCls = false, reloadCls = false;
    if (r.reloading) { reloadCls = true; hintCls = true; hint = def.reloadType === 'shell' ? `装填中… ${r.ammo}/${def.mag}` : `换弹中… ${Math.round(clamp01(r.reloadT / r.reloadDur) * 100)}%`; }
    else if (r.pumpPending) { hint = '拉护木…'; hintCls = true; }
    else if (r.ammo === 0 && r.reserve === 0) { hint = '弹药耗尽'; hintCls = true; }
    else if (r.ammo <= Math.ceil(def.mag * 0.25) && r.reserve > 0) { hint = '按 R 换弹'; hintCls = true; }
    if (this.wsCache.hint !== hint) { this.wsCache.hint = hint; el.reloadHint.textContent = hint; el.reloadHint.classList.toggle('show', hintCls); }
    if (this.wsCache.reloadCls !== reloadCls) { this.wsCache.reloadCls = reloadCls; el.ammoBox.classList.toggle('reloading', reloadCls); }
    if (this.wsCache.gren !== p.grenades) { this.wsCache.gren = p.grenades; el.grenadeCount.textContent = '× ' + p.grenades; }
    let nearG = false;
    for (const g of GRENADES) { if (!g.alive || g.age < 0.3) continue; if (Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 9.5) { nearG = true; break; } }
    if (this.wsCache.nearG !== nearG) { this.wsCache.nearG = nearG; el.grenadeWarn.classList.toggle('show', nearG); if (nearG) el.grenadeWarn.textContent = '⚠ 手雷！快离开！'; }
  }
};
