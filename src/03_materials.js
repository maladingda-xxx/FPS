/* ============================================================================
 * 03 · 材质库
 * ========================================================================== */
const MAT = {};
const DECAL_MATS = {};
const SIGN_MATS = [];   // 可闪烁霓虹招牌 {mat, base, flicker, phase, speed, low}
let SIGN_SEQ = 0;

function stdFromSet(setKey, opt = {}) {
  const s = TEXSETS[setKey];
  const m = new THREE.MeshStandardMaterial({
    map: s.map, normalMap: s.normal, roughnessMap: s.rough,
    roughness: opt.roughness ?? 1.0, metalness: opt.metalness ?? 0.03,
    color: opt.color ?? 0xffffff, envMapIntensity: opt.env ?? 0.7,
    normalScale: new THREE.Vector2(opt.ns ?? 1.0, opt.ns ?? 1.0)
  });
  if (opt.vertexColors) m.vertexColors = true;
  if (opt.side) m.side = opt.side;
  if (opt.emissive) { m.emissive = new THREE.Color(opt.emissive); m.emissiveIntensity = opt.emissiveIntensity ?? 1; }
  return m;
}

function buildMaterials() {
  MAT.asphalt      = stdFromSet('asphalt', { metalness: 0.06, ns: 1.3, env: 0.55 });
  MAT.dirt         = stdFromSet('dirt', { ns: 1.2, env: 0.35 });
  MAT.gravel       = stdFromSet('gravel', { ns: 1.3, env: 0.35 });
  MAT.concrete     = stdFromSet('concrete', { ns: 1.1, env: 0.45 });
  MAT.concreteDark = stdFromSet('concreteDark', { ns: 1.1, env: 0.45 });
  MAT.sidewalk     = stdFromSet('sidewalk', { ns: 1.0, env: 0.45 });
  MAT.brickRed     = stdFromSet('brickRed', { ns: 1.3, env: 0.42 });
  MAT.brickBrown   = stdFromSet('brickBrown', { ns: 1.3, env: 0.42 });
  MAT.plasterOchre = stdFromSet('plasterOchre', { ns: 1.1, env: 0.45 });
  MAT.plasterGrey  = stdFromSet('plasterGrey', { ns: 1.1, env: 0.45 });
  MAT.plasterTeal  = stdFromSet('plasterTeal', { ns: 1.1, env: 0.45 });
  MAT.contRed      = stdFromSet('contRed', { metalness: 0.32, env: 0.9, ns: 1.4 });
  MAT.contBlue     = stdFromSet('contBlue', { metalness: 0.32, env: 0.9, ns: 1.4 });
  MAT.contGreen    = stdFromSet('contGreen', { metalness: 0.32, env: 0.9, ns: 1.4 });
  MAT.contOrange   = stdFromSet('contOrange', { metalness: 0.32, env: 0.9, ns: 1.4 });
  MAT.contTeal     = stdFromSet('contTeal', { metalness: 0.32, env: 0.9, ns: 1.4 });
  MAT.contGrey     = stdFromSet('contGrey', { metalness: 0.35, env: 0.9, ns: 1.4 });
  MAT.contWhite    = stdFromSet('contWhite', { metalness: 0.28, env: 0.9, ns: 1.4 });
  MAT.roofRust     = stdFromSet('roofRust', { metalness: 0.3, env: 0.8, ns: 1.5 });
  MAT.shutter      = stdFromSet('shutter', { metalness: 0.55, env: 0.8, ns: 1.3 });
  MAT.wood         = stdFromSet('wood', { metalness: 0.0, env: 0.35, ns: 1.3 });
  MAT.woodDark     = stdFromSet('woodDark', { metalness: 0.0, env: 0.35, ns: 1.3 });
  MAT.sandbag      = stdFromSet('sandbag', { metalness: 0.0, env: 0.3, ns: 1.6 });

  const brushed = TEXSETS.brushed;
  const mkMetal = (color, metal, rough, env = 1.0, map = true) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, envMapIntensity: env });
    if (map) { m.normalMap = brushed.normal; m.normalScale.set(0.45, 0.45); m.roughnessMap = brushed.rough; m.roughness = 1.0; }
    return m;
  };
  MAT.rubber     = mkMetal(0x121314, 0.0, 0.92, 0.3, false);
  MAT.metalDark  = mkMetal(0x2b2e32, 0.85, 0.55, 1.0, true);
  MAT.metalGrey  = mkMetal(0x777c80, 0.82, 0.45, 1.0, true);
  MAT.steel      = mkMetal(0x9a9fa3, 0.92, 0.32, 1.1, true);
  MAT.cable      = new THREE.MeshStandardMaterial({ color: 0x0d0e10, metalness: 0.2, roughness: 0.7 });
  MAT.paintYellow = new THREE.MeshStandardMaterial({ color: 0xc69a2a, roughness: 0.72, metalness: 0.05, envMapIntensity: 0.4 });
  MAT.paintWhite  = new THREE.MeshStandardMaterial({ color: 0xbdb9ad, roughness: 0.76, metalness: 0.05, envMapIntensity: 0.4 });
  MAT.paintRed    = new THREE.MeshStandardMaterial({ color: 0x9e2e22, roughness: 0.6, metalness: 0.1, envMapIntensity: 0.5 });
  // 玻璃（反射天空）
  MAT.glass = new THREE.MeshStandardMaterial({ color: 0x1c2f3e, metalness: 0.95, roughness: 0.07, envMapIntensity: 2.4 });
  MAT.glassBroken = new THREE.MeshBasicMaterial({ color: 0x030405 });
  // 发光材质
  MAT.lampWarm = new THREE.MeshStandardMaterial({ color: 0x3a3024, emissive: 0xffbe78, emissiveIntensity: 2.6, roughness: 0.4, metalness: 0.1 });
  MAT.lampOff  = new THREE.MeshStandardMaterial({ color: 0x51565a, emissive: 0x111111, roughness: 0.35, metalness: 0.4 });
  MAT.lampRed  = new THREE.MeshStandardMaterial({ color: 0x300806, emissive: 0xff2a1a, emissiveIntensity: 4.0, roughness: 0.4 });
  MAT.lampCyan = new THREE.MeshStandardMaterial({ color: 0x06222a, emissive: 0x43e2ff, emissiveIntensity: 2.6, roughness: 0.4 });
  MAT.tailLight = new THREE.MeshStandardMaterial({ color: 0x4a0c08, emissive: 0xff2a18, emissiveIntensity: 1.4, roughness: 0.3 });
  MAT.headLight = new THREE.MeshStandardMaterial({ color: 0x5a5546, emissive: 0xffe9b8, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.3 });
  // 车辆漆面
  const mkCar = (color, env = 1.0) => { const m = new THREE.MeshStandardMaterial({ color, metalness: 0.62, roughness: 0.48, envMapIntensity: env }); m.normalMap = brushed.normal; m.normalScale.set(0.25, 0.25); m.roughnessMap = brushed.rough; m.roughness = 1.0; return m; };
  MAT.carBlue  = mkCar(0x294966);
  MAT.carRed   = mkCar(0x7c2b22);
  MAT.carGreen = mkCar(0x365a44);
  MAT.carGrey  = mkCar(0x7c7f80);
  MAT.carWhite = mkCar(0xb7b3a6);
  MAT.carTaxi  = mkCar(0xc99a24);
  MAT.charred  = new THREE.MeshStandardMaterial({ color: 0x171513, metalness: 0.15, roughness: 0.95, envMapIntensity: 0.2 });
  // 水洼
  MAT.puddle = new THREE.MeshStandardMaterial({ color: 0x0a0e13, metalness: 0.94, roughness: 0.035, envMapIntensity: 2.4, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // 遮阳篷
  MAT.awningRed = new THREE.MeshStandardMaterial({ color: 0x8d2f25, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide });
  MAT.awningGreen = new THREE.MeshStandardMaterial({ color: 0x2e5a45, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide });
  MAT.awningBlue = new THREE.MeshStandardMaterial({ color: 0x2b4a70, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide });
  // 铁丝网 / 枯草（alphaTest）
  MAT.chainlink = new THREE.MeshStandardMaterial({ map: TEX.chainlink, alphaTest: 0.32, side: THREE.DoubleSide, metalness: 0.55, roughness: 0.55, color: 0xb9bfbe, envMapIntensity: 0.9 });
  MAT.grass = new THREE.MeshStandardMaterial({ map: TEX.grass, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.92, metalness: 0.0, color: 0xbfb28a, envMapIntensity: 0.25 });
  // 静态裂纹 / 污渍贴花（透明，参与合并，不写深度）
  const mkDecalMat = (map, opt = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: opt.color ?? 0xffffff, opacity: opt.opacity ?? 1.0, polygonOffset: true, polygonOffsetFactor: opt.offset ?? -3, polygonOffsetUnits: opt.offset ?? -3, side: opt.side ?? THREE.FrontSide, fog: opt.fog !== false, toneMapped: true });
  MAT.crackDecal = mkDecalMat(TEX.crack, { opacity: 0.9, offset: -2 });
  MAT.stainDecal = mkDecalMat(TEX.scorch, { opacity: 0.34, offset: -2 });
  // 动态贴花材质
  DECAL_MATS.bulletHole = mkDecalMat(TEX.bulletHole, { offset: -4 });
  DECAL_MATS.scorch = mkDecalMat(TEX.scorch, { offset: -4, opacity: 0.96 });
  DECAL_MATS.blood = mkDecalMat(TEX.blood, { offset: -4, opacity: 0.9 });
}

/** 创建独立招牌材质（用于建筑立面、霓虹与灯箱） */
function makeSignMaterial(text, opt = {}) {
  const tex = makeSignTexture(text, opt);
  const mat = new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.4,
    emissive: new THREE.Color(opt.emissive ?? 0xffffff), emissiveMap: tex,
    emissiveIntensity: opt.glow ? (opt.glowIntensity ?? 1.25) : 0.0
  });
  if (opt.flicker) SIGN_MATS.push({ id: SIGN_SEQ++, mat, base: opt.glowIntensity ?? 1.5, flicker: true, phase: rand(0, 10), speed: opt.flickerSpeed ?? 1, low: opt.low ?? 0.12 });
  return mat;
}
/** 创建涂鸦材质 */
function makeGraffitiMaterial(text, color, seed) {
  const tex = makeGraffitiTexture(text, color, seed);
  return new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.85, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, envMapIntensity: 0.3 });
}

/** 材质注册：noAO 材质（透明/alphaTest）合并后的网格不参与 GTAO 遮蔽 */
const NO_AO_MATS = new Set(['chainlink', 'grass', 'puddle', 'crackDecal', 'stainDecal', 'glass']);
