/* ============================================================================
 * 11 · 渲染管线：灯光、阴影、天空环境、后期链、画质档位
 * ========================================================================== */
let renderer = null, scene = null, camera = null, weaponScene = null;
let composer = null, renderPass = null, gtaoPass = null, weaponPass = null, bloomPass = null, outputPass = null, gradePass = null;
let sky = null, sunLight = null, hemiLight = null, sunDir = new THREE.Vector3(0.4, 0.25, 0.8).normalize();
let QUALITY_KEY = 'medium', envTex = null;
const POINT_POOL = [];
const SHAKE = { amp: 0 };
const SHADOW_SIZE_FOCUS = 46;

/* ---------------- GTAO：渲染遮蔽缓冲前临时隐藏粒子 / 透明贴花 / alphaTest 植被 / 天空 ---------------- */
class GTAOWithMask extends GTAOPass {
  overrideVisibility() {
    super.overrideVisibility();
    this.scene.traverse((o) => { if (o.isSky || (o.userData && o.userData.noAO)) o.visible = false; });
  }
}
/* ---------------- 第一人称武器层 Pass：先绑定目标 → 清空深度 → 再渲染武器场景 ---------------- */
class WeaponLayerPass extends Pass {
  constructor(ws, wc) { super(); this.ws = ws; this.wc = wc; this.needsSwap = false; this.enabled = true; }
  render(r, writeBuffer, readBuffer) {
    const oldAuto = r.autoClear, oldRT = r.getRenderTarget();
    const oldColor = r.getClearColor(new THREE.Color()), oldAlpha = r.getClearAlpha();
    r.autoClear = false;
    r.setRenderTarget(this.renderToScreen ? null : readBuffer);
    r.clearDepth();
    r.render(this.ws, this.wc);
    r.autoClear = oldAuto; r.setRenderTarget(oldRT); r.setClearColor(oldColor, oldAlpha);
  }
  setSize(w, h) { if (this.wc) { this.wc.aspect = w / h; this.wc.updateProjectionMatrix(); } }
}
/* ---------------- 自定义调色 Pass ---------------- */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uDead: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uHurt, uLow, uDead, uFlash; varying vec2 vUv;
    float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec2 uv = vUv; vec2 p = uv - 0.5; float r2 = dot(p, p);
      float ca = (0.0011 + r2 * 0.0032) * (1.0 + uHurt * 1.8 + uDead);
      vec2 dir = p * ca;
      float cr = texture2D(tDiffuse, uv + dir).r;
      float cg = texture2D(tDiffuse, uv).g;
      float cb = texture2D(tDiffuse, uv - dir).b;
      vec3 c = vec3(cr, cg, cb);
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 sh = vec3(0.90, 0.99, 1.10), hi = vec3(1.08, 1.005, 0.90);
      c *= mix(sh, hi, smoothstep(0.12, 0.85, lum));
      c = clamp(c, 0.0, 2.0);
      c = (c - 0.5) * 1.09 + 0.5 + 0.012;
      c += vec3(0.012, 0.008, 0.004) * (1.0 - smoothstep(0.0, 0.4, lum));
      float lum2 = dot(c, vec3(0.299, 0.587, 0.114));
      float desat = clamp(uLow * 0.48 + uDead * 0.82, 0.0, 0.92);
      c = mix(c, vec3(lum2) * vec3(0.92, 0.97, 1.04), desat);
      if (uDead > 0.01) c *= mix(1.0, 0.82, uDead);
      float d = length(p * vec2(1.05, 1.0));
      float vig = smoothstep(0.86, 0.24, d);
      c *= mix(1.0, vig, 0.52);
      float edge = smoothstep(0.22, 0.72, d);
      c = mix(c, vec3(0.52, 0.025, 0.015), edge * clamp(uHurt, 0.0, 1.0) * 0.62);
      c += vec3(1.0, 0.42, 0.1) * edge * uFlash * 0.55;
      float g = hash21(uv * vec2(1670.0, 941.0) + fract(uTime) * 73.0) - 0.5;
      c += g * (0.032 + uLow * 0.02);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`
};

function initRenderer() {
  const canvas = document.getElementById('gl');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = true;

  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xb98a6c, 0.0046);
  camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.06, 900);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  weaponScene = new THREE.Scene();

  // 黄昏天空：Sky shader 原始输出过亮，乘以 uSkyScale 缩放
  sky = new Sky(); sky.scale.setScalar(4500);
  const su = sky.material.uniforms;
  su.turbidity.value = 8.6; su.rayleigh.value = 3.1; su.mieCoefficient.value = 0.009; su.mieDirectionalG.value = 0.86;
  const elev = 8.5 * DEG, azim = 238 * DEG;
  sunDir.setFromSphericalCoords(1, Math.PI / 2 - elev, azim);
  su.sunPosition.value.copy(sunDir);
  sky.material.uniforms.uSkyScale = { value: 0.26 };
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('uniform float mieDirectionalG;', 'uniform float mieDirectionalG;\n\t\tuniform float uSkyScale;')
    .replace('gl_FragColor = vec4( retColor, 1.0 );', 'gl_FragColor = vec4( retColor * uSkyScale, 1.0 );');
  sky.material.needsUpdate = true;
  scene.add(sky);

  // PMREM：由天空生成环境贴图
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const skyClone = new THREE.Mesh(sky.geometry, sky.material); skyClone.scale.setScalar(4500); envScene.add(skyClone);
  envTex = pmrem.fromScene(envScene, 0.03, 0.1, 1000).texture;
  pmrem.dispose();
  scene.environment = envTex; scene.environmentIntensity = 0.62;

  // 主光：低角度暖色太阳 + 实时阴影
  sunLight = new THREE.DirectionalLight(0xffb27a, 3.3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  const sc = sunLight.shadow.camera;
  sc.left = -SHADOW_SIZE_FOCUS; sc.right = SHADOW_SIZE_FOCUS; sc.top = SHADOW_SIZE_FOCUS; sc.bottom = -SHADOW_SIZE_FOCUS; sc.near = 1; sc.far = 190;
  sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.camera.updateProjectionMatrix();
  scene.add(sunLight); scene.add(sunLight.target);
  hemiLight = new THREE.HemisphereLight(0x7f9fdb, 0x4a3327, 0.58);
  scene.add(hemiLight);

  // 固定数量点光源池（避免运行时增删灯光导致着色器重编译）
  const fireDefs = [0, 1, 2].map(i => ({ name: 'fire' + i, color: 0xff7e34, dist: 24, kind: 'fire', fs: WORLD.fireSites[i] }));
  const defs = [...fireDefs, { name: 'explosion', color: 0xffb060, dist: 48, kind: 'pulse', rate: 8.5 }, { name: 'muzzle', color: 0xffc27a, dist: 20, kind: 'pulse', rate: 30 }, { name: 'enemyMuzzle', color: 0xffb070, dist: 18, kind: 'pulse', rate: 30 }];
  for (const d of defs) {
    const l = new THREE.PointLight(d.color, 0, d.dist, 2.0);
    if (d.kind === 'fire') l.position.set(d.fs.x, d.fs.lightY, d.fs.z);
    scene.add(l);
    POINT_POOL.push({ name: d.name, light: l, kind: d.kind, base: d.kind === 'fire' ? 34 * d.fs.scale : 0, pulse: 0, rate: d.rate || 10, flick: rand(0, 20) });
  }
}
function pulseLight(kind, pos, intensity) {
  const name = kind === 'muzzle' ? 'muzzle' : (kind === 'enemyMuzzle' ? 'enemyMuzzle' : (kind === 'explosion' ? 'explosion' : null));
  for (const it of POINT_POOL) {
    if (it.name === name) { it.light.position.copy(pos); it.pulse = Math.max(it.pulse, intensity); break; }
  }
}
function addShake(a) { SHAKE.amp = Math.min(1.6, SHAKE.amp + a); }

function setupPost() {
  const pr = QUALITY[QUALITY_KEY].pixelRatio(), w = window.innerWidth, h = window.innerHeight, q = QUALITY[QUALITY_KEY];
  const rt = new THREE.WebGLRenderTarget(Math.floor(w * pr), Math.floor(h * pr), { type: THREE.HalfFloatType, samples: q.msaa, depthBuffer: true, stencilBuffer: false });
  composer = new EffectComposer(renderer, rt);
  renderPass = new RenderPass(scene, camera);
  gtaoPass = new GTAOWithMask(scene, camera, Math.floor(w * pr), Math.floor(h * pr));
  gtaoPass.updateGtaoMaterial({ radius: 0.42, distanceExponent: 1.0, thickness: 1.1, scale: 1.05, samples: q.aoSamples, screenSpaceRadius: false });
  gtaoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, radiusExponent: 2, rings: 2, samples: q.pdSamples });
  gtaoPass.blendIntensity = 0.82; gtaoPass.output = GTAOPass.OUTPUT.Default; gtaoPass.enabled = q.ao;
  weaponPass = new WeaponLayerPass(weaponScene, vmCamera);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.55, 0.9);
  bloomPass.enabled = q.bloom;
  outputPass = new OutputPass();
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(renderPass); composer.addPass(gtaoPass); composer.addPass(weaponPass); composer.addPass(bloomPass); composer.addPass(outputPass); composer.addPass(gradePass);
  composer.setPixelRatio(pr); composer.setSize(w, h);
}

/** 应用画质档位（运行中可切换：分辨率倍率 / AO / MSAA / 阴影尺寸 / 粒子量 / 草量） */
function applyQuality(key) {
  if (!QUALITY[key]) key = 'medium';
  QUALITY_KEY = key; const q = QUALITY[key], pr = q.pixelRatio(), w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  if (composer) {
    const rt1 = composer.renderTarget1, rt2 = composer.renderTarget2;
    rt1.samples = q.msaa; rt2.samples = q.msaa; rt1.dispose(); rt2.dispose();
    composer.setPixelRatio(pr); composer.setSize(w, h);
    if (gtaoPass) { gtaoPass.enabled = q.ao; gtaoPass.updateGtaoMaterial({ samples: q.aoSamples }); gtaoPass.updatePdMaterial({ samples: q.pdSamples }); }
    if (bloomPass) bloomPass.enabled = q.bloom;
  }
  if (sunLight) {
    sunLight.shadow.mapSize.set(q.shadow, q.shadow);
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    sunLight.shadow.needsUpdate = true;
  }
  FXS.fxScale = q.fx;
  if (WORLD.grass) WORLD.grass.count = Math.max(20, Math.floor((WORLD.grassTotal || WORLD.grass.count) * q.grass));
  const desc = document.getElementById('menuQualityDesc'); if (desc) desc.textContent = q.desc;
  for (const id of ['menuQuality', 'pauseQuality']) {
    const seg = document.getElementById(id); if (!seg) continue;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.q === key));
  }
}
function resizeView() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight, pr = QUALITY[QUALITY_KEY].pixelRatio();
  renderer.setPixelRatio(pr); renderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (vmCamera) { vmCamera.aspect = w / h; vmCamera.updateProjectionMatrix(); }
  if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
}

/** 阴影相机跟随玩家并按纹素对齐（防止阴影抖动） */
function updateSunShadow() {
  if (!sunLight) return;
  const size = sunLight.shadow.mapSize.x || 1024;
  const unitsPerTexel = (SHADOW_SIZE_FOCUS * 2) / size;
  const fx = Math.round(PLAYER.pos.x / unitsPerTexel) * unitsPerTexel;
  const fz = Math.round(PLAYER.pos.z / unitsPerTexel) * unitsPerTexel;
  sunLight.target.position.set(fx, 0, fz);
  sunLight.position.set(fx + sunDir.x * 85, sunDir.y * 85, fz + sunDir.z * 85);
  sunLight.target.updateMatrixWorld();
}

/** 每帧更新：灯光池、霓虹闪烁、远景烟柱、调色 uniform、震动衰减、阴影跟随 */
function updateRenderSystems(dt, time) {
  for (const it of POINT_POOL) {
    let v = 0;
    if (it.kind === 'fire') {
      const n = 0.78 + 0.2 * Math.sin(time * 17 + it.flick) + 0.13 * Math.sin(time * 31.7 + it.flick * 2.3) + 0.07 * Math.sin(time * 53.1 + it.flick);
      v = it.base * Math.max(0.35, n);
    }
    if (it.pulse > 0.2) { v += it.pulse; it.pulse *= Math.exp(-it.rate * dt); if (it.pulse < 0.4) it.pulse = 0; }
    it.light.intensity = v;
  }
  for (const s of SIGN_MATS) {
    if (!s.flicker) continue;
    const t = time * s.speed + s.phase;
    let v = 0.82 + 0.18 * Math.sin(t * 11.3) * Math.sin(t * 6.1 + 1.3);
    if (Math.sin(t * 29.0 + Math.sin(t * 3.0) * 2.0) > 0.9) v *= s.low;
    s.mat.emissiveIntensity = s.base * v;
  }
  for (const d of WORLD.distantSmoke) { d.grp.position.x = d.baseX + Math.sin(time * 0.05 + d.phase) * 5; d.mat.opacity = d.baseOpacity * (0.86 + 0.14 * Math.sin(time * 0.4 + d.phase)); }
  if (gradePass) {
    const u = gradePass.uniforms; u.uTime.value = time;
    const low = GAME.lowHp;
    u.uHurt.value = clamp01(PLAYER.hurtFlash * 0.85 + low * 0.22 * (0.6 + 0.4 * Math.sin(time * 6.5)));
    u.uLow.value = low;
    u.uDead.value = damp(u.uDead.value, PLAYER.dead ? 1 : 0, 3.5, dt);
    u.uFlash.value = clamp01(GAME.flash || 0);
  }
  SHAKE.amp = damp(SHAKE.amp, 0, 6.0, dt);
  updateSunShadow();
}

async function precompileAll() {
  try {
    if (FXS.pAdd) { FXS.pAdd.mesh.visible = true; FXS.pSmoke.mesh.visible = true; }
    if (FXS.rings) for (const r of FXS.rings.list) r.m.visible = true;
    for (const w of WEAPONS.list) w.group.visible = true;
    renderer.compile(scene, camera);
    renderer.compile(weaponScene, vmCamera);
    for (const w of WEAPONS.list) w.group.visible = (w === curWeapon());
    if (FXS.pAdd) { FXS.pAdd.mesh.visible = false; FXS.pSmoke.mesh.visible = false; }
    if (FXS.rings) for (const r of FXS.rings.list) if (!r.active) r.m.visible = false;
  } catch (err) { console.warn('预编译警告', err); }
}
