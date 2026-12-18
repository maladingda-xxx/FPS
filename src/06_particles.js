/* ============================================================================
 * 06 · 粒子特效、贴花、曳光弹、弹壳
 * ========================================================================== */
const ATLAS_COLS = 4, ATLAS_ROWS = 2;
const CELL = { SOFT: 0, FLAME: 1, SPARK: 2, STAR: 3, RING: 4, SMOKE: 5, SOFT2: 6, SMOKE2: 7 };

/* ---------------- 实例化公告板粒子池 ---------------- */
class ParticlePool {
  constructor(scene, max, additive, renderOrder) {
    this.max = max; this.additive = additive; this.list = [];
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    this.aColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.aUV = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.aColor.setUsage(THREE.DynamicDrawUsage); this.aAlpha.setUsage(THREE.DynamicDrawUsage); this.aUV.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aColor', this.aColor); geo.setAttribute('aAlpha', this.aAlpha); geo.setAttribute('aUV', this.aUV);
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: TEX.pAtlas } },
      vertexShader: `attribute vec3 aColor; attribute float aAlpha; attribute vec4 aUV; varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
        void main(){ vUv = aUV.xy + uv * aUV.zw; vColor = aColor; vAlpha = aAlpha; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: additive
        ? `uniform sampler2D uMap; varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
           void main(){ vec4 t = texture2D(uMap, vUv); float a = t.a * vAlpha; if (a < 0.003) discard; gl_FragColor = vec4(t.rgb * vColor * a, a); }`
        : `uniform sampler2D uMap; varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
           void main(){ vec4 t = texture2D(uMap, vUv); float a = t.a * vAlpha; if (a < 0.003) discard; gl_FragColor = vec4(t.rgb * vColor, a); }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: additive ? THREE.CustomBlending : THREE.NormalBlending,
      blendSrc: additive ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
      blendEquation: THREE.AddEquation
    });
    const mesh = this.mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.userData.noAO = true; mesh.renderOrder = renderOrder;
    scene.add(mesh);
    this.mat = mat;
  }
  add(o) {
    if (this.list.length >= this.max) this.list.shift();
    const cell = o.cell ?? (this.additive ? CELL.FLAME : CELL.SMOKE);
    const c0 = o.c0 ?? [1, 1, 1], c1 = o.c1 ?? c0;
    this.list.push({
      x: o.x, y: o.y, z: o.z, vx: o.vx ?? 0, vy: o.vy ?? 0, vz: o.vz ?? 0,
      life: o.life ?? 1, max: o.life ?? 1, s0: o.s0 ?? 0.2, s1: o.s1 ?? o.s0 ?? 0.2,
      c0r: c0[0], c0g: c0[1], c0b: c0[2], c1r: c1[0], c1g: c1[1], c1b: c1[2],
      a: o.a ?? 0.6, grav: o.grav ?? 0, drag: o.drag ?? 0, wind: o.wind ?? 0,
      rot: o.rot ?? Math.random() * TAU, rotV: o.rotV ?? (Math.random() - 0.5) * 0.8,
      aspect: o.aspect ?? 1, fadeIn: o.fadeIn ?? 0.06, fadeOut: o.fadeOut ?? 0.45,
      cell, trail: o.trail ?? 0, trailT: 0, grow: o.grow ?? 0
    });
  }
  update(dt, cam) {
    const list = this.list, arr = this.mesh.instanceMatrix.array, col = this.aColor.array, al = this.aAlpha.array, uv = this.aUV.array;
    const e = cam.matrixWorld.elements;
    const rx = e[0], ry = e[1], rz = e[2], ux = e[4], uy = e[5], uz = e[6];
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list[i] = list[list.length - 1]; list.pop(); continue; }
      if (p.drag > 0) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy += p.grav * dt;
      if (p.wind !== 0) { p.vx += 0.55 * p.wind * dt; p.vz += 0.32 * p.wind * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03 && p.grav < 0) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.7; p.vz *= 0.7; }
      p.rot += p.rotV * dt;
      if (p.trail > 0) {
        p.trailT += dt * p.trail;
        while (p.trailT >= 1) {
          p.trailT -= 1;
          FXS.pSmoke.add({ x: p.x, y: p.y, z: p.z, vx: rand(-0.25, 0.25), vy: rand(0.5, 1.2), vz: rand(-0.25, 0.25), life: rand(0.8, 1.6), s0: 0.18, s1: 0.9, c0: [0.2, 0.18, 0.16], c1: [0.35, 0.32, 0.3], a: 0.32, cell: CELL.SMOKE, wind: 1.4, rotV: rand(-1, 1) });
        }
      }
    }
    const cnt = list.length;
    for (let i = 0; i < cnt; i++) {
      const p = list[i], t = 1 - p.life / p.max, age = p.max - p.life;
      const s = lerp(p.s0, p.s1, p.grow > 0 ? easeOutCubic(t) : t);
      let a = p.a;
      if (age < p.fadeIn) a *= age / Math.max(0.001, p.fadeIn);
      if (t > p.fadeOut) a *= 1 - (t - p.fadeOut) / (1 - p.fadeOut);
      if (a < 0.004) a = 0;
      const cs = Math.cos(p.rot), sn = Math.sin(p.rot), asp = p.aspect;
      const bx = (rx * cs + ux * sn) * s * asp, by = (ry * cs + uy * sn) * s * asp, bz = (rz * cs + uz * sn) * s * asp;
      const cx = (-rx * sn + ux * cs) * s, cy = (-ry * sn + uy * cs) * s, cz = (-rz * sn + uz * cs) * s;
      const o = i * 16;
      arr[o] = bx; arr[o + 1] = by; arr[o + 2] = bz; arr[o + 3] = 0;
      arr[o + 4] = cx; arr[o + 5] = cy; arr[o + 6] = cz; arr[o + 7] = 0;
      arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 0; arr[o + 11] = 0;
      arr[o + 12] = p.x; arr[o + 13] = p.y; arr[o + 14] = p.z; arr[o + 15] = 1;
      col[i * 3] = lerp(p.c0r, p.c1r, t) * a; col[i * 3 + 1] = lerp(p.c0g, p.c1g, t) * a; col[i * 3 + 2] = lerp(p.c0b, p.c1b, t) * a;
      al[i] = a;
      const cc = p.cell % ATLAS_COLS, cr = (p.cell / ATLAS_COLS) | 0;
      uv[i * 4] = cc / ATLAS_COLS; uv[i * 4 + 1] = 1 - (cr + 1) / ATLAS_ROWS; uv[i * 4 + 2] = 1 / ATLAS_COLS; uv[i * 4 + 3] = 1 / ATLAS_ROWS;
    }
    this.geo.instanceCount = cnt;
    this.mesh.count = Math.max(1, cnt); this.mesh.visible = cnt > 0;
    this.mesh.instanceMatrix.needsUpdate = true; this.aColor.needsUpdate = true; this.aAlpha.needsUpdate = true; this.aUV.needsUpdate = true;
  }
}

/* ---------------- 贴花实例池 ---------------- */
class DecalPool {
  constructor(scene, mat, max) {
    this.max = max; this.i = 0;
    const mesh = this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, max);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.renderOrder = 3; mesh.userData.noAO = true;
    _m1.makeScale(0, 0, 0);
    for (let k = 0; k < max; k++) mesh.setMatrixAt(k, _m1);
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    this.zAxis = new THREE.Vector3(0, 0, 1);
  }
  place(x, y, z, nx, ny, nz, size, rot = null) {
    _v1.set(nx, ny, nz).normalize();
    _q1.setFromUnitVectors(this.zAxis, _v1);
    _q2.setFromAxisAngle(_v1, rot ?? Math.random() * TAU);
    _q1.premultiply(_q2);
    const off = 0.015 + Math.random() * 0.01;
    _m1.compose(_v2.set(x + nx * off, y + ny * off, z + nz * off), _q1, _v3.set(size, size, size));
    this.mesh.setMatrixAt(this.i, _m1);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.i = (this.i + 1) % this.max;
  }
}

/* ---------------- 曳光弹实例池 ---------------- */
class TracerPool {
  constructor(scene, max = 28) {
    this.max = max; this.i = 0; this.list = [];
    const geo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.renderOrder = 6; this.mesh.userData.noAO = true;
    _m1.makeScale(0, 0, 0);
    for (let k = 0; k < max; k++) this.mesh.setMatrixAt(k, _m1);
    scene.add(this.mesh);
    this.yAxis = new THREE.Vector3(0, 1, 0);
  }
  fire(sx, sy, sz, ex, ey, ez, col, width = 0.02, life = 0.055) {
    const dx = ex - sx, dy = ey - sy, dz = ez - sz, len = Math.hypot(dx, dy, dz);
    if (len < 0.5) return;
    _q1.setFromUnitVectors(this.yAxis, _v1.set(dx / len, dy / len, dz / len));
    _m1.compose(_v2.set(sx + dx * 0.5, sy + dy * 0.5, sz + dz * 0.5), _q1, _v3.set(width, len, width));
    this.mesh.setMatrixAt(this.i, _m1);
    const c = this.mesh.instanceColor.array; c[this.i * 3] = col[0]; c[this.i * 3 + 1] = col[1]; c[this.i * 3 + 2] = col[2];
    this.mesh.instanceColor.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ life, i: this.i });
    this.i = (this.i + 1) % this.max;
  }
  update(dt) {
    if (this.list.length === 0) return;
    let dirty = false;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const t = this.list[k]; t.life -= dt;
      if (t.life <= 0) { _m1.makeScale(0, 0, 0); this.mesh.setMatrixAt(t.i, _m1); this.list.splice(k, 1); dirty = true; }
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ---------------- 弹壳实例池 ---------------- */
class ShellPool {
  constructor(scene, max = 44) {
    this.max = max; this.i = 0; this.list = [];
    const geo = new THREE.CylinderGeometry(0.007, 0.008, 0.032, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0xc9a04a, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.2 });
    const mesh = this.mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.noAO = true;
    _m1.makeScale(0, 0, 0);
    for (let k = 0; k < max; k++) mesh.setMatrixAt(k, _m1);
    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
  }
  eject(pos, vel, shotgun = false) {
    const sh = { x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6))), ax: rand(-14, 14), ay: rand(-8, 8), az: rand(-10, 10), life: 7, bounced: 0, rest: false, i: this.i, s: shotgun ? 1.45 : 1 };
    if (this.list.length >= this.max) { const old = this.list.shift(); _m1.makeScale(0, 0, 0); this.mesh.setMatrixAt(old.i, _m1); }
    this.list.push(sh); this.i = (this.i + 1) % this.max;
    _m1.makeScale(0, 0, 0); this.mesh.setMatrixAt(sh.i, _m1);
  }
  update(dt) {
    const list = this.list; if (!list.length) return;
    let dirty = false;
    for (let k = list.length - 1; k >= 0; k--) {
      const s = list[k]; s.life -= dt;
      if (s.life <= 0) { _m1.makeScale(0, 0, 0); this.mesh.setMatrixAt(s.i, _m1); list.splice(k, 1); dirty = true; continue; }
      if (!s.rest) {
        s.vy -= GRAVITY * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        _q2.setFromEuler(_e1.set(s.ax * dt, s.ay * dt, s.az * dt)); s.q.multiply(_q2);
        if (s.y < 0.035) {
          s.y = 0.035;
          if (Math.abs(s.vy) > 1.1) {
            if (s.bounced < 2) { SFX.clink(_v1.set(s.x, s.y, s.z), Math.min(1, Math.abs(s.vy) / 4)); s.bounced++; }
            s.vy = -s.vy * 0.4; s.vx *= 0.55; s.vz *= 0.55; s.ax *= 0.5; s.ay *= 0.5; s.az *= 0.5;
          } else { s.rest = true; s.vx = s.vy = s.vz = 0; s.q.setFromEuler(_e1.set(Math.PI / 2, rand(0, 6), 0)); }
        }
      }
      _m1.compose(_v2.set(s.x, s.y, s.z), s.q, _v3.set(s.s, s.s, s.s));
      this.mesh.setMatrixAt(s.i, _m1); dirty = true;
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* ---------------- 冲击波环 ---------------- */
class ShockRingPool {
  constructor(scene, n = 5) {
    this.list = [];
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: TEX.pRing, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(0xffc890), opacity: 0, fog: false });
      const m = new THREE.Mesh(geo, mat); m.visible = false; m.renderOrder = 5; m.userData.noAO = true; scene.add(m);
      this.list.push({ m, mat, active: false, age: 0, dur: 0.4, r1: 8 });
    }
  }
  spawn(x, y, z, r1, dur = 0.42, col = 0xffc890) {
    const it = this.list.find(a => !a.active) || this.list[0];
    it.active = true; it.age = 0; it.dur = dur; it.r1 = r1;
    it.mat.color.setHex(col); it.m.visible = true; it.m.position.set(x, y + 0.06, z);
  }
  update(dt) {
    for (const it of this.list) {
      if (!it.active) continue; it.age += dt; const t = it.age / it.dur;
      if (t >= 1) { it.active = false; it.m.visible = false; continue; }
      const r = lerp(0.4, it.r1, easeOutCubic(t));
      it.m.scale.set(r, 1, r); it.mat.opacity = (1 - t) * 0.8;
    }
  }
}

/* ============================================================================
 * FXS：所有视觉特效的调度中心
 * ========================================================================== */
const FXS = {
  scene: null, fxScale: 1, autoEmitters: [], dustAcc: 0, camPos: null,
  init(scene) {
    this.scene = scene;
    const atlas = mkCv(128 * ATLAS_COLS, 128 * ATLAS_ROWS), ax = atlas.getContext('2d');
    const cells = [TEX.pSoft, TEX.pFlame, TEX.pSpark, TEX.pStar, TEX.pRing, TEX.pSmoke, TEX.pSoft, TEX.pSmoke];
    for (let i = 0; i < 8; i++) ax.drawImage(cells[i].image, (i % 4) * 128, ((i / 4) | 0) * 128, 128, 128);
    TEX.pAtlas = cvTex(atlas, { srgb: false, repeat: false, aniso: 2 });
    this.pAdd = new ParticlePool(scene, 1400, true, 8);
    this.pSmoke = new ParticlePool(scene, 1400, false, 7);
    this.bullets = new DecalPool(scene, DECAL_MATS.bulletHole, 90);
    this.scorches = new DecalPool(scene, DECAL_MATS.scorch, 12);
    this.bloodDecals = new DecalPool(scene, DECAL_MATS.blood, 24);
    this.tracers = new TracerPool(scene, 28);
    this.shells = new ShellPool(scene, 44);
    this.rings = new ShockRingPool(scene, 5);
    this._setupAmbientEmitters();
  },
  n(cnt) { return Math.max(1, Math.round(cnt * this.fxScale)); },

  _setupAmbientEmitters() {
    for (const fs of WORLD.fireSites) {
      const s = fs.scale;
      this.autoEmitters.push({ x: fs.x, y: fs.y, z: fs.z, rate: 24 * s, acc: 0, ttl: -1, kind: 'fire', s });
      this.autoEmitters.push({ x: fs.x, y: fs.y + 0.4 * s, z: fs.z, rate: 6.5 * s, acc: 0, ttl: -1, kind: 'smoke', s });
      this.autoEmitters.push({ x: fs.x, y: fs.y, z: fs.z, rate: 4 * s, acc: 0, ttl: -1, kind: 'ember', s });
    }
    for (const c of WORLD.chimneys) this.autoEmitters.push({ x: c.x, y: c.y, z: c.z, rate: 5.2, acc: 0, ttl: -1, kind: 'chimney', s: 1.8 });
  },
  addSmokeColumn(x, y, z, s = 1, dur = 2.8) {
    this.autoEmitters.push({ x, y: y + 0.5, z, rate: 11 * s, acc: 0, ttl: dur, age: 0, kind: 'column', s });
  },

  _runAuto(dt) {
    for (let i = this.autoEmitters.length - 1; i >= 0; i--) {
      const e = this.autoEmitters[i];
      if (e.ttl > 0) { e.age += dt; if (e.age >= e.ttl) { this.autoEmitters.splice(i, 1); continue; } }
      e.acc += e.rate * dt * ((e.kind === 'fire' || e.kind === 'smoke') ? Math.max(0.35, this.fxScale) : 1);
      let guard = 0;
      while (e.acc >= 1 && guard++ < 12) {
        e.acc -= 1;
        const s = e.s;
        if (e.kind === 'fire') {
          const r = rand(0, 0.55 * s);
          this.pAdd.add({ x: e.x + rand(-r, r), y: e.y + rand(-0.2, 0.35) * s, z: e.z + rand(-r, r), vx: rand(-0.5, 0.5), vy: rand(1.6, 3.4) * s, vz: rand(-0.5, 0.5), life: rand(0.45, 0.95), s0: rand(0.55, 0.95) * s, s1: rand(0.15, 0.4) * s, c0: [2.3, 1.15, 0.38], c1: [0.65, 0.1, 0.02], a: 0.5, cell: CELL.FLAME, wind: 1.3, drag: 0.5, grav: 1.6, fadeIn: 0.12, fadeOut: 0.55 });
          if (Math.random() < 0.5) this.pAdd.add({ x: e.x + rand(-r, r) * 0.6, y: e.y + rand(0, 0.3) * s, z: e.z + rand(-r, r) * 0.6, vx: rand(-0.3, 0.3), vy: rand(2.4, 4.4) * s, vz: rand(-0.3, 0.3), life: rand(0.35, 0.6), s0: rand(0.3, 0.55) * s, s1: 0.1, c0: [2.8, 2.0, 0.8], c1: [1.0, 0.3, 0.05], a: 0.38, cell: CELL.SOFT, wind: 1.2, fadeIn: 0.1, fadeOut: 0.6 });
        } else if (e.kind === 'smoke') {
          this.pSmoke.add({ x: e.x + rand(-0.3, 0.3) * s, y: e.y + rand(0, 0.4), z: e.z + rand(-0.3, 0.3) * s, vx: rand(-0.2, 0.2), vy: rand(1.3, 2.3) * s, vz: rand(-0.2, 0.2), life: rand(3.0, 5.2), s0: 0.5 * s, s1: rand(2.4, 3.6) * s, c0: [0.09, 0.08, 0.075], c1: [0.3, 0.28, 0.27], a: 0.42, cell: CELL.SMOKE, wind: 1.7, drag: 0.15, grav: 0.45, grow: 1, fadeIn: 0.15, fadeOut: 0.55, rotV: rand(-0.45, 0.45) });
        } else if (e.kind === 'ember') {
          this.pAdd.add({ x: e.x + rand(-0.45, 0.45) * s, y: e.y + rand(-0.1, 0.5), z: e.z + rand(-0.45, 0.45) * s, vx: rand(-0.9, 1.2), vy: rand(1.8, 4.2) * s, vz: rand(-0.9, 1.2), life: rand(0.9, 2.4), s0: rand(0.035, 0.075), s1: 0.02, c0: [2.6, 1.25, 0.35], c1: [1.6, 0.25, 0.04], a: 0.85, cell: CELL.SPARK, wind: 1.8, drag: 0.35, grav: 0.5, aspect: 1, fadeOut: 0.5 });
        } else if (e.kind === 'chimney') {
          this.pSmoke.add({ x: e.x + rand(-0.8, 0.8), y: e.y + rand(-0.3, 0.3), z: e.z + rand(-0.8, 0.8), vx: rand(0.2, 0.9), vy: rand(2.2, 3.2), vz: rand(0.1, 0.6), life: rand(6.5, 9.5), s0: 1.6, s1: rand(7.5, 10.5), c0: [0.22, 0.17, 0.14], c1: [0.46, 0.38, 0.34], a: 0.4, cell: CELL.SMOKE, wind: 1.3, drag: 0.08, grav: 0.18, grow: 1, fadeIn: 0.1, fadeOut: 0.6, rotV: rand(-0.3, 0.3) });
        } else if (e.kind === 'column') {
          this.pSmoke.add({ x: e.x + rand(-0.7, 0.7) * s, y: e.y + rand(0, 1.2), z: e.z + rand(-0.7, 0.7) * s, vx: rand(-0.4, 0.6), vy: rand(2.6, 4.8), vz: rand(-0.4, 0.6), life: rand(3.0, 5.0), s0: rand(0.8, 1.3) * s, s1: rand(3.0, 4.6) * s, c0: [0.035, 0.032, 0.03], c1: [0.16, 0.145, 0.135], a: 0.62, cell: CELL.SMOKE, wind: 2.2, drag: 0.22, grav: 0.5, grow: 1, fadeIn: 0.08, fadeOut: 0.5, rotV: rand(-0.6, 0.6) });
        }
      }
    }
    if (this.camPos) {
      this.dustAcc += dt * 9 * Math.max(0.4, this.fxScale);
      while (this.dustAcc >= 1) {
        this.dustAcc -= 1;
        this.pSmoke.add({ x: this.camPos.x + rand(-11, 11), y: rand(0.3, 5.2), z: this.camPos.z + rand(-11, 11), vx: rand(-0.15, 0.15), vy: rand(-0.04, 0.08), vz: rand(-0.15, 0.15), life: rand(4, 8), s0: rand(0.03, 0.06), s1: rand(0.03, 0.07), c0: [0.95, 0.72, 0.5], c1: [0.85, 0.62, 0.45], a: 0.3, cell: CELL.SOFT2, wind: 0.25, fadeIn: 0.25, fadeOut: 0.4, rotV: 0.2 });
      }
    }
  },

  muzzleSmoke(x, y, z, dx, dy, dz, scale = 1) {
    for (let i = 0; i < this.n(3); i++) this.pSmoke.add({ x: x + dx * 0.2, y, z: z + dz * 0.2, vx: dx * rand(1.0, 2.4) + rand(-0.3, 0.3), vy: rand(0.3, 0.9), vz: dz * rand(1.0, 2.4) + rand(-0.3, 0.3), life: rand(0.5, 1.1), s0: 0.12 * scale, s1: rand(0.5, 0.85) * scale, c0: [0.62, 0.6, 0.58], c1: [0.5, 0.48, 0.46], a: 0.3, cell: CELL.SMOKE, wind: 1, drag: 2.2, grav: 0.25, grow: 1, rotV: rand(-1, 1) });
  },
  /** 命中表面特效：按材质区分（金属火花/混凝土灰尘/木头木屑/泥土/人体血雾），并留下弹孔与播放音效 */
  impact(mat, x, y, z, nx, ny, nz, dx, dy, dz, decal = true, silent = false) {
    const px = x + nx * 0.04, py = y + ny * 0.04, pz = z + nz * 0.04;
    if (mat === 'metal') {
      for (let i = 0; i < this.n(9); i++) {
        const s = rand(3, 10);
        this.pAdd.add({ x: px, y: py, z: pz, vx: nx * s * rand(0.3, 1) + rand(-3, 3), vy: ny * s * 0.5 + rand(0.5, 3.5), vz: nz * s * rand(0.3, 1) + rand(-3, 3), life: rand(0.18, 0.45), s0: rand(0.05, 0.1), s1: 0.02, c0: [3.0, 1.9, 0.75], c1: [1.6, 0.4, 0.06], a: 0.95, cell: CELL.SPARK, grav: -12, drag: 0.6, aspect: 2.6, fadeOut: 0.6 });
      }
      this.pAdd.add({ x: px, y: py, z: pz, life: 0.07, s0: 0.45, s1: 0.55, c0: [2.0, 1.5, 0.85], c1: [1.2, 0.7, 0.3], a: 0.6, cell: CELL.SOFT });
      if (!silent && Math.random() < 0.35) SFX.ricochet(_v1.set(x, y, z));
    } else if (mat === 'wood') {
      for (let i = 0; i < this.n(7); i++) this.pSmoke.add({ x: px, y: py, z: pz, vx: nx * rand(1, 3) + rand(-1.5, 1.5), vy: ny * rand(1, 3) + rand(0.2, 2), vz: nz * rand(1, 3) + rand(-1.5, 1.5), life: rand(0.4, 0.8), s0: 0.1, s1: 0.02, c0: [0.42, 0.28, 0.14], c1: [0.3, 0.2, 0.1], a: 0.9, cell: CELL.SOFT, grav: -9, drag: 0.6, aspect: 2.2, fadeIn: 0.02, fadeOut: 0.3 });
      this.dust(x, y, z, nx, ny, nz, 3, [0.5, 0.38, 0.24], 0.28);
    } else if (mat === 'dirt' || mat === 'rubber') {
      for (let i = 0; i < this.n(6); i++) this.pSmoke.add({ x: px, y: py, z: pz, vx: nx * rand(0.6, 2) + rand(-1, 1) + dx * 1.2, vy: Math.abs(ny) * rand(0.8, 2.2) + rand(0.4, 1.6), vz: nz * rand(0.6, 2) + rand(-1, 1) + dz * 1.2, life: rand(0.35, 0.6), s0: 0.08, s1: 0.03, c0: [0.28, 0.22, 0.16], c1: [0.22, 0.18, 0.13], a: 0.85, cell: CELL.SOFT, grav: -8, drag: 0.5, fadeIn: 0.02, fadeOut: 0.4 });
      this.dust(x, y, z, nx, ny, nz, 3, [0.44, 0.36, 0.27], 0.34);
      decal = false;
    } else {
      this.dust(x, y, z, nx, ny, nz, 4, [0.62, 0.58, 0.52], 0.42);
      for (let i = 0; i < this.n(5); i++) this.pSmoke.add({ x: px, y: py, z: pz, vx: nx * rand(1.5, 4.5) + rand(-1.6, 1.6), vy: ny * rand(1.5, 3.5) + rand(0.2, 2.4), vz: nz * rand(1.5, 4.5) + rand(-1.6, 1.6), life: rand(0.35, 0.7), s0: rand(0.05, 0.09), s1: 0.025, c0: [0.55, 0.5, 0.44], c1: [0.4, 0.36, 0.32], a: 0.9, cell: CELL.SOFT, grav: -11, drag: 0.3, aspect: 1.8, fadeIn: 0.02, fadeOut: 0.3 });
    }
    if (decal) this.bullets.place(x, y, z, nx, ny, nz, rand(0.09, 0.15));
    if (!silent) SFX.impact(mat, _v1.set(x, y, z));
  },
  dust(x, y, z, nx, ny, nz, count, color, alpha) {
    for (let i = 0; i < this.n(count); i++) {
      const sp = rand(0.3, 1.5);
      this.pSmoke.add({ x: x + nx * 0.08 + rand(-0.08, 0.08), y: y + ny * 0.08, z: z + nz * 0.08 + rand(-0.08, 0.08), vx: nx * sp + rand(-0.5, 0.5), vy: ny * sp + rand(0.15, 0.8), vz: nz * sp + rand(-0.5, 0.5), life: rand(0.5, 1.1), s0: rand(0.16, 0.28), s1: rand(0.7, 1.2), c0: color, c1: [color[0] * 1.2, color[1] * 1.18, color[2] * 1.15], a: alpha, cell: CELL.SMOKE, wind: 0.8, drag: 1.5, grav: 0.15, grow: 1, rotV: rand(-0.8, 0.8), fadeIn: 0.05, fadeOut: 0.6 });
    }
  },
  blood(x, y, z, dx, dy, dz) {
    for (let i = 0; i < this.n(6); i++) this.pSmoke.add({ x: x + rand(-0.06, 0.06), y: y + rand(-0.06, 0.06), z: z + rand(-0.06, 0.06), vx: dx * rand(0.4, 1.8) + rand(-0.7, 0.7), vy: rand(-0.3, 1.1), vz: dz * rand(0.4, 1.8) + rand(-0.7, 0.7), life: rand(0.2, 0.42), s0: rand(0.1, 0.18), s1: rand(0.32, 0.5), c0: [0.42, 0.025, 0.02], c1: [0.24, 0.015, 0.012], a: 0.8, cell: CELL.SMOKE, drag: 2.5, grav: -3, grow: 1, fadeIn: 0.03, fadeOut: 0.5 });
  },
  /** 爆炸视觉（亮度受控，避免整屏过曝） */
  explosion(x, y, z, scale = 1) {
    const s = scale;
    this.pAdd.add({ x, y: y + 0.5, z, life: 0.12, s0: 1.2 * s, s1: 3.6 * s, c0: [2.7, 1.85, 0.95], c1: [1.4, 0.62, 0.22], a: 0.56, cell: CELL.SOFT, fadeIn: 0.02, fadeOut: 0.55, grow: 1, rotV: 0 });
    for (let i = 0; i < this.n(24); i++) {
      const a = rand(0, TAU), el = rand(-0.1, 1.1), sp = rand(1.2, 6.0) * s;
      this.pAdd.add({ x: x + rand(-0.4, 0.4) * s, y: y + 0.4 + rand(0, 0.7) * s, z: z + rand(-0.4, 0.4) * s, vx: Math.cos(a) * Math.cos(el) * sp, vy: Math.sin(el) * sp + 1.6 * s, vz: Math.sin(a) * Math.cos(el) * sp, life: rand(0.35, 0.75), s0: rand(0.8, 1.4) * s, s1: rand(1.8, 2.8) * s, c0: [2.6, 1.45, 0.5], c1: [0.55, 0.09, 0.02], a: 0.5, cell: CELL.FLAME, drag: 2.6, grav: 2.2, wind: 0.5, fadeIn: 0.04, fadeOut: 0.5, rotV: rand(-1.5, 1.5), grow: 1 });
    }
    for (let i = 0; i < this.n(5); i++) this.pAdd.add({ x: x + rand(-0.6, 0.6) * s, y: y + rand(0.3, 1.2) * s, z: z + rand(-0.6, 0.6) * s, vx: rand(-2, 2), vy: rand(1, 4), vz: rand(-2, 2), life: rand(0.25, 0.45), s0: 0.7 * s, s1: 1.7 * s, c0: [2.9, 2.1, 1.05], c1: [1.2, 0.5, 0.14], a: 0.33, cell: CELL.SOFT, drag: 2.5, fadeIn: 0.02, fadeOut: 0.55 });
    this.rings.spawn(x, 0.1, z, 8.5 * s, 0.42, 0xffc088);
    this.pAdd.add({ x, y: y + 0.7, z, life: 0.2, s0: 1.0 * s, s1: 5.2 * s, c0: [1.8, 1.25, 0.75], c1: [0.8, 0.45, 0.2], a: 0.42, cell: CELL.RING, fadeIn: 0.02, fadeOut: 0.4, grow: 1, rotV: 0 });
    for (let i = 0; i < this.n(34); i++) {
      const a = rand(0, TAU), el = rand(0.05, 1.3), sp = rand(6, 16) * s;
      this.pAdd.add({ x, y: y + 0.45, z, vx: Math.cos(a) * Math.cos(el) * sp, vy: Math.sin(el) * sp + 2, vz: Math.sin(a) * Math.cos(el) * sp, life: rand(0.4, 0.95), s0: rand(0.07, 0.13) * s, s1: 0.025, c0: [3.0, 2.0, 0.8], c1: [1.6, 0.35, 0.05], a: 0.9, cell: CELL.SPARK, grav: -13, drag: 0.9, aspect: 2.8, fadeOut: 0.55 });
    }
    for (let i = 0; i < this.n(14); i++) {
      const a = rand(0, TAU), sp = rand(3, 9) * s;
      this.pAdd.add({ x, y: y + 0.5, z, vx: Math.cos(a) * sp, vy: rand(5, 12) * s * 0.8, vz: Math.sin(a) * sp, life: rand(1.2, 2.3), s0: rand(0.12, 0.22) * s, s1: rand(0.06, 0.1) * s, c0: [2.6, 1.3, 0.42], c1: [0.9, 0.16, 0.03], a: 0.8, cell: CELL.FLAME, grav: -11, drag: 0.4, aspect: 1.8, trail: 9, fadeOut: 0.35, rotV: rand(-4, 4) });
    }
    for (let i = 0; i < this.n(22); i++) {
      const a = i / 22 * TAU + rand(-0.15, 0.15), sp = rand(3.5, 8) * s;
      this.pSmoke.add({ x: x + Math.cos(a) * 0.7 * s, y: 0.3 + rand(0, 0.4), z: z + Math.sin(a) * 0.7 * s, vx: Math.cos(a) * sp, vy: rand(0.1, 0.9), vz: Math.sin(a) * sp, life: rand(1.0, 2.1), s0: 0.6 * s, s1: rand(1.7, 2.6) * s, c0: [0.5, 0.43, 0.35], c1: [0.38, 0.33, 0.28], a: 0.42, cell: CELL.SMOKE, drag: 2.1, grav: 0.12, wind: 1, grow: 1, fadeIn: 0.06, fadeOut: 0.55, rotV: rand(-0.8, 0.8) });
    }
    this.addSmokeColumn(x, Math.max(y, 0.2), z, s, 2.6);
    this.scorches.place(x, 0.038, z, 0, 1, 0, 5.4 * s, Math.random() * TAU);
    for (let i = 0; i < this.n(9); i++) this.pSmoke.add({ x: x + rand(-0.8, 0.8) * s, y: y + rand(0.4, 1.6) * s, z: z + rand(-0.8, 0.8) * s, vx: rand(-1.6, 1.6), vy: rand(1.8, 4.2), vz: rand(-1.6, 1.6), life: rand(1.8, 3.6), s0: 0.9 * s, s1: rand(2.2, 3.4) * s, c0: [0.05, 0.045, 0.04], c1: [0.22, 0.2, 0.185], a: 0.6, cell: CELL.SMOKE, drag: 1.2, grav: 0.55, wind: 2.0, grow: 1, fadeIn: 0.05, fadeOut: 0.55, rotV: rand(-0.9, 0.9) });
  },

  update(dt, camera) {
    this.camPos = camera.position;
    this._runAuto(dt);
    this.pAdd.update(dt, camera);
    this.pSmoke.update(dt, camera);
    this.tracers.update(dt);
    this.shells.update(dt);
    this.rings.update(dt);
  }
};
