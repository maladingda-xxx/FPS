/* ============================================================================
 * 05 · 音频引擎（Web Audio 实时合成）
 * ========================================================================== */
const SFX = {
  ctx: null, ready: false, master: null, dry: null, wet: null, noiseBuf: null, ambStarted: false,
  listenerPos: new THREE.Vector3(), listenerFwd: new THREE.Vector3(0, 0, -1), listenerUp: new THREE.Vector3(0, 1, 0),
  _farTimer: 4, _crackle: 0, _heart: 0, _ambGain: null, _fireLoops: [],

  init() {
    if (this.ready) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15; comp.knee.value = 22; comp.ratio.value = 7; comp.attack.value = 0.003; comp.release.value = 0.28;
    const post = ctx.createGain(); post.gain.value = 1.15;
    comp.connect(post); post.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    this.dry = ctx.createGain(); this.dry.gain.value = 1.0; this.dry.connect(this.master);
    const conv = ctx.createConvolver(); const sr = ctx.sampleRate, len = Math.floor(sr * 2.6);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const t = i / len; const a = 0.12; const n = Math.random() * 2 - 1; lp = lp * (1 - a) + n * a; d[i] = lp * Math.pow(1 - t, 3.2) * (1 - Math.exp(-t * 45)); }
    }
    conv.buffer = ir;
    const wetG = ctx.createGain(); wetG.gain.value = 0.5; conv.connect(wetG); wetG.connect(this.master);
    this.wet = conv;
    const nb = this.noiseBuf = ctx.createBuffer(1, sr * 2, sr); const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.ambGain = ctx.createGain(); this.ambGain.gain.value = 0.0; this.ambGain.connect(this.master);
    this.ready = true;
    this.startAmbient();
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
  setListener(pos, fwd, up) {
    if (!this.ready) return;
    this.listenerPos.copy(pos); this.listenerFwd.copy(fwd); this.listenerUp.copy(up);
    const L = this.ctx.listener, t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setTargetAtTime(pos.x, t, 0.02); L.positionY.setTargetAtTime(pos.y, t, 0.02); L.positionZ.setTargetAtTime(pos.z, t, 0.02);
      L.forwardX.setTargetAtTime(fwd.x, t, 0.03); L.forwardY.setTargetAtTime(fwd.y, t, 0.03); L.forwardZ.setTargetAtTime(fwd.z, t, 0.03);
      L.upX.setTargetAtTime(up.x, t, 0.03); L.upY.setTargetAtTime(up.y, t, 0.03); L.upZ.setTargetAtTime(up.z, t, 0.03);
    } else { L.setPosition(pos.x, pos.y, pos.z); L.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z); }
  },
  _out(pos, lp, gain = 1) {
    const ctx = this.ctx, g = ctx.createGain(); g.gain.value = gain;
    if (pos) {
      let tail = g;
      if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); tail = f; }
      const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 5; p.maxDistance = 180; p.rolloffFactor = 0.9;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      tail.connect(p); p.connect(this.dry); const ws = ctx.createGain(); ws.gain.value = 0.7; p.connect(ws); ws.connect(this.wet);
      return { inp: g, g };
    }
    g.connect(this.dry); const ws = ctx.createGain(); ws.gain.value = 0.36; g.connect(ws); ws.connect(this.wet);
    return { inp: g, g };
  },
  _tone(bus, o) {
    const ctx = this.ctx, t0 = (o.when ?? 0) + ctx.currentTime;
    const osc = ctx.createOscillator(); osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(1, o.f0 ?? 440), t0);
    if (o.f1 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + (o.dur ?? 0.2));
    const g = ctx.createGain(); const v = o.vol ?? 0.3, atk = o.atk ?? 0.003, dur = o.dur ?? 0.2;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(bus.inp); osc.start(t0); osc.stop(t0 + dur + 0.05);
  },
  _noise(bus, o) {
    const ctx = this.ctx, t0 = (o.when ?? 0) + ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = o.rate ?? 1;
    const f = ctx.createBiquadFilter(); f.type = o.type ?? 'bandpass'; f.frequency.setValueAtTime(Math.max(20, o.freq ?? 1000), t0); f.Q.value = o.q ?? 0.8;
    if (o.f1 !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + (o.sweep ?? o.dur ?? 0.2));
    const g = ctx.createGain(); const v = o.vol ?? 0.3, atk = o.atk ?? 0.002, dur = o.dur ?? 0.2;
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(v, t0 + atk); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(bus.inp);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
  },
  _simpleNoise(o) { if (!this.ready) return; this._noise(this._out(null), o); },
  _simpleTone(o) { if (!this.ready) return; this._tone(this._out(null), o); },

  /* -------- 枪声：高频爆裂 + 中频枪体 + 低频冲击 + 机械声 -------- */
  gunshot(id, opt = {}) {
    if (!this.ready) return;
    const P = {
      ar:      { vol: 0.9,  crack: [2900, 0.085, 0.55], body: [820, 420, 0.17, 0.7], low: [165, 46, 0.19, 1.0],  mech: [4300, 0.03, 0.16],  tail: [480, 0.55, 0.2] },
      smg:     { vol: 0.68, crack: [3600, 0.06, 0.5],   body: [1100, 620, 0.11, 0.62], low: [190, 68, 0.12, 0.78], mech: [5200, 0.022, 0.15], tail: [600, 0.36, 0.14] },
      shotgun: { vol: 1.05, crack: [2100, 0.11, 0.6],   body: [520, 180, 0.3, 0.85],  low: [120, 34, 0.34, 1.15], mech: [3000, 0.045, 0.18], tail: [330, 0.8, 0.26] },
      dmr:     { vol: 1.1,  crack: [2500, 0.1, 0.72],   body: [700, 280, 0.22, 0.78],  low: [140, 38, 0.27, 1.1],  mech: [3900, 0.035, 0.16], tail: [380, 0.95, 0.3] }
    }[id] || { vol: 0.9, crack: [2900, 0.085, 0.55], body: [820, 420, 0.17, 0.7], low: [165, 46, 0.19, 1.0], mech: [4300, 0.03, 0.16], tail: [480, 0.55, 0.2] };
    const dist = opt.dist ?? 0, pos = opt.pos ?? null;
    const delay = opt.delay ?? (pos ? dist / 343 : 0);
    const lp = pos ? clamp(9000 - dist * 68, 1100, 9000) : 0;
    const pitch = (opt.pitch ?? 1) * (pos ? 0.92 : 1);
    const bus = this._out(pos, lp, (opt.gain ?? 1) * P.vol);
    const w = delay;
    this._noise(bus, { when: w, type: 'highpass', freq: P.crack[0] * pitch, q: 0.6, dur: P.crack[1], vol: P.crack[2], atk: 0.001 });
    this._noise(bus, { when: w, type: 'bandpass', freq: P.body[0] * pitch, f1: P.body[1] * pitch, q: 0.7, dur: P.body[2], vol: P.body[3], atk: 0.002 });
    this._tone(bus, { when: w, type: 'sine', f0: P.low[0] * pitch, f1: P.low[1], dur: P.low[2], vol: P.low[3], atk: 0.002 });
    this._tone(bus, { when: w, type: 'triangle', f0: P.low[0] * 1.9 * pitch, f1: P.low[1] * 1.6, dur: P.low[2] * 0.6, vol: P.low[3] * 0.35 });
    this._noise(bus, { when: w + 0.045, type: 'highpass', freq: P.mech[0], q: 1.2, dur: P.mech[1], vol: P.mech[2], atk: 0.001 });
    this._noise(bus, { when: w + 0.02, type: 'lowpass', freq: P.tail[0], q: 0.5, dur: P.tail[1], vol: P.tail[2], atk: 0.03 });
  },
  dryFire() { this._simpleNoise({ type: 'highpass', freq: 3400, dur: 0.035, vol: 0.22, q: 1 }); },
  /* -------- 换弹各阶段 -------- */
  reload(stage) {
    if (!this.ready) return;
    const b = this._out(null, 0, 0.62);
    if (stage === 'magout') { this._noise(b, { type: 'bandpass', freq: 900, f1: 420, q: 1.1, dur: 0.16, vol: 0.45 }); this._noise(b, { when: 0.07, type: 'highpass', freq: 2600, dur: 0.05, vol: 0.3 }); this._tone(b, { type: 'triangle', f0: 240, f1: 110, dur: 0.12, vol: 0.3 }); }
    else if (stage === 'magin') { this._noise(b, { type: 'highpass', freq: 1800, dur: 0.06, vol: 0.35 }); this._tone(b, { when: 0.03, type: 'triangle', f0: 190, f1: 70, dur: 0.16, vol: 0.55 }); this._noise(b, { when: 0.02, type: 'bandpass', freq: 650, q: 1.4, dur: 0.11, vol: 0.5 }); }
    else if (stage === 'charge') { for (const w of [0, 0.085]) { this._noise(b, { when: w, type: 'bandpass', freq: 2400, q: 2.5, dur: 0.05, vol: 0.55 }); this._noise(b, { when: w, type: 'highpass', freq: 4200, dur: 0.035, vol: 0.4 }); this._tone(b, { when: w, type: 'square', f0: 820, f1: 300, dur: 0.04, vol: 0.13 }); } }
    else if (stage === 'shell') { this._noise(b, { type: 'bandpass', freq: 1500, q: 2, dur: 0.05, vol: 0.45 }); this._tone(b, { when: 0.02, type: 'triangle', f0: 260, f1: 120, dur: 0.11, vol: 0.38 }); this._noise(b, { when: 0.07, type: 'bandpass', freq: 800, q: 1, dur: 0.09, vol: 0.32 }); }
    else if (stage === 'pump1') { this._noise(b, { type: 'bandpass', freq: 1200, q: 1.6, dur: 0.09, vol: 0.65 }); this._noise(b, { type: 'highpass', freq: 3000, dur: 0.05, vol: 0.4 }); }
    else if (stage === 'pump2') { this._noise(b, { type: 'bandpass', freq: 800, q: 1.8, dur: 0.1, vol: 0.68 }); this._tone(b, { type: 'triangle', f0: 210, f1: 95, dur: 0.1, vol: 0.45 }); this._noise(b, { when: 0.02, type: 'highpass', freq: 2800, dur: 0.045, vol: 0.35 }); }
  },
  clink(pos, small = 0.5) {
    if (!this.ready) return; const d = pos.distanceTo(this.listenerPos); if (d > 22) return;
    const b = this._out(pos, 8000, 0.45 * (1 - d / 26));
    const f = 2400 + Math.random() * 1900;
    this._tone(b, { type: 'sine', f0: f, f1: f * 0.94, dur: 0.11, vol: 0.28 * small, atk: 0.001 });
    this._tone(b, { when: 0.012, type: 'sine', f0: f * 1.52, f1: f * 1.44, dur: 0.08, vol: 0.16 * small });
    this._noise(b, { type: 'highpass', freq: 5000, dur: 0.025, vol: 0.2 * small });
  },
  ricochet(pos) {
    if (!this.ready) return; const d = pos.distanceTo(this.listenerPos); if (d > 50) return;
    const b = this._out(pos, 9000, 0.5), ctx = this.ctx, t0 = ctx.currentTime;
    const f = 2800 + Math.random() * 1400;
    const osc = ctx.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(f, t0); osc.frequency.exponentialRampToValueAtTime(f * 0.35, t0 + 0.28);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 38; const lg = ctx.createGain(); lg.gain.value = 180; lfo.connect(lg); lg.connect(osc.frequency);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.2, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 2200; f1.Q.value = 3;
    osc.connect(f1); f1.connect(g); g.connect(b.inp); osc.start(t0); lfo.start(t0); osc.stop(t0 + 0.33); lfo.stop(t0 + 0.33);
    this._noise(b, { type: 'highpass', freq: 4200, dur: 0.035, vol: 0.3 });
  },
  whiz(pos) {
    if (!this.ready) return;
    const b = this._out(pos, 0, 0.75);
    this._noise(b, { type: 'bandpass', freq: 2600, f1: 620, q: 2.4, dur: 0.19, vol: 0.55, atk: 0.03 });
    this._noise(b, { type: 'highpass', freq: 3600, f1: 1500, q: 0.8, dur: 0.07, vol: 0.3, atk: 0.005 });
  },
  impact(mat, pos) {
    if (!this.ready) return;
    const d = pos.distanceTo(this.listenerPos); if (d > 45) return;
    const b = this._out(pos, clamp(9000 - d * 95, 1500, 9000), 0.42);
    if (mat === 'metal') { this._tone(b, { type: 'square', f0: 1500 + Math.random() * 700, f1: 700, dur: 0.08, vol: 0.16 }); this._noise(b, { type: 'highpass', freq: 3800, dur: 0.05, vol: 0.4 }); }
    else if (mat === 'wood') { this._noise(b, { type: 'bandpass', freq: 620, q: 1.2, dur: 0.07, vol: 0.45 }); this._tone(b, { type: 'triangle', f0: 300, f1: 140, dur: 0.06, vol: 0.2 }); }
    else if (mat === 'dirt' || mat === 'rubber') { this._noise(b, { type: 'lowpass', freq: 560, dur: 0.09, vol: 0.45 }); }
    else if (mat === 'flesh') { this._noise(b, { type: 'lowpass', freq: 420, dur: 0.1, vol: 0.55 }); this._noise(b, { type: 'bandpass', freq: 900, q: 1.3, dur: 0.05, vol: 0.25 }); }
    else { this._noise(b, { type: 'bandpass', freq: 1650, f1: 800, q: 0.9, dur: 0.07, vol: 0.42 }); this._noise(b, { type: 'highpass', freq: 3500, dur: 0.035, vol: 0.25 }); }
  },
  hitmarker(head) { this._simpleTone({ type: 'triangle', f0: head ? 1900 : 1450, f1: head ? 1500 : 1150, dur: 0.05, vol: 0.28, atk: 0.001 }); if (head) this._simpleTone({ when: 0.03, type: 'sine', f0: 2500, dur: 0.06, vol: 0.2 }); },
  killConfirm() { this._simpleTone({ type: 'sawtooth', f0: 740, f1: 520, dur: 0.11, vol: 0.2, atk: 0.002 }); this._simpleTone({ when: 0.07, type: 'triangle', f0: 1100, f1: 880, dur: 0.14, vol: 0.24 }); },
  hurt() {
    if (!this.ready) return; const b = this._out(null, 0, 0.9);
    this._noise(b, { type: 'lowpass', freq: 380, f1: 140, dur: 0.22, vol: 0.8 }); this._tone(b, { type: 'sine', f0: 95, f1: 46, dur: 0.24, vol: 0.65 });
    this._noise(b, { type: 'bandpass', freq: 820, f1: 480, q: 1.4, dur: 0.13, vol: 0.35, atk: 0.01 });
  },
  death() {
    if (!this.ready) return; const b = this._out(null, 0, 1);
    this._tone(b, { type: 'sine', f0: 220, f1: 28, dur: 1.4, vol: 0.9, atk: 0.01 });
    this._noise(b, { type: 'lowpass', freq: 600, f1: 90, dur: 1.2, vol: 0.8 });
  },
  heartbeat() {
    if (!this.ready) return; const b = this._out(null, 0, 0.85);
    this._tone(b, { type: 'sine', f0: 62, f1: 36, dur: 0.14, vol: 0.6, atk: 0.015 }); this._tone(b, { when: 0.2, type: 'sine', f0: 54, f1: 32, dur: 0.16, vol: 0.45, atk: 0.015 });
  },
  footstep(sprint, vol = 1) {
    if (!this.ready) return; const b = this._out(null, 0, 0.34 * vol * (sprint ? 1.25 : 0.8));
    const f = sprint ? 430 + Math.random() * 110 : 310 + Math.random() * 80;
    this._noise(b, { type: 'lowpass', freq: f, q: 1.0, dur: sprint ? 0.1 : 0.12, vol: 0.8, atk: 0.004 });
    this._noise(b, { when: 0.01, type: 'bandpass', freq: sprint ? 1700 : 1250, q: 1.4, dur: 0.05, vol: 0.2 });
    this._tone(b, { type: 'sine', f0: sprint ? 88 : 72, f1: 42, dur: 0.08, vol: 0.35 });
  },
  land() { if (!this.ready) return; const b = this._out(null, 0, 0.9); this._tone(b, { type: 'sine', f0: 115, f1: 36, dur: 0.2, vol: 0.75 }); this._noise(b, { type: 'lowpass', freq: 480, dur: 0.16, vol: 0.6 }); },
  jump() { this._simpleNoise({ type: 'bandpass', freq: 500, q: 0.8, dur: 0.1, vol: 0.2 }); },
  grenadePin() { if (!this.ready) return; const b = this._out(null, 0, 0.6); this._noise(b, { type: 'highpass', freq: 4200, dur: 0.03, vol: 0.4 }); this._tone(b, { type: 'sine', f0: 3200, f1: 2600, dur: 0.16, vol: 0.18 }); this._noise(b, { when: 0.04, type: 'bandpass', freq: 2400, q: 2, dur: 0.05, vol: 0.3 }); },
  bounce(pos, strength = 1) {
    if (!this.ready) return; const d = pos.distanceTo(this.listenerPos); if (d > 35) return;
    const b = this._out(pos, 5000, 0.55 * strength);
    this._tone(b, { type: 'triangle', f0: 170 + Math.random() * 50, f1: 80, dur: 0.08, vol: 0.5 });
    this._noise(b, { type: 'bandpass', freq: 1500, q: 1.5, dur: 0.04, vol: 0.35 });
  },
  explosion(pos, big = 1.0, distOverride = null) {
    if (!this.ready) return;
    const d = distOverride ?? (pos ? pos.distanceTo(this.listenerPos) : 0);
    const delay = distOverride === null && pos ? d / 343 : 0;
    const vol = big * clamp(1.25 - d / 140, 0.25, 1.2);
    const bus = this._out(pos, clamp(7000 - d * 45, 700, 7000), vol);
    const w = delay;
    this._tone(bus, { when: w, type: 'sine', f0: 88, f1: 24, dur: 0.9, vol: 1.0, atk: 0.003 });
    this._tone(bus, { when: w, type: 'triangle', f0: 150, f1: 36, dur: 0.45, vol: 0.55, atk: 0.002 });
    this._noise(bus, { when: w, type: 'lowpass', freq: 3200, f1: 140, q: 0.8, dur: 0.85, vol: 1.0, atk: 0.002 });
    this._noise(bus, { when: w, type: 'highpass', freq: 1800, dur: 0.12, vol: 0.65, atk: 0.001 });
    this._noise(bus, { when: w + 0.03, type: 'lowpass', freq: 520, q: 0.5, dur: 2.6, vol: 0.42, atk: 0.04 });
    for (let i = 0; i < 7; i++) this._noise(bus, { when: w + 0.12 + Math.random() * 0.7, type: 'bandpass', freq: 1800 + Math.random() * 2600, q: 2, dur: 0.03 + Math.random() * 0.04, vol: 0.16 + Math.random() * 0.2 });
    this._noise(bus, { when: w + 0.22, type: 'lowpass', freq: 420, q: 0.6, dur: 1.9, vol: 0.22, atk: 0.12 });
  },
  whistle(dur = 1.2, pos = null) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime, bus = this._out(pos, 6000, 0.65);
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5.5;
    f.frequency.setValueAtTime(2300, t0); f.frequency.exponentialRampToValueAtTime(520, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.55, t0 + dur * 0.82); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.04);
    src.connect(f); f.connect(g); g.connect(bus.inp); src.start(t0); src.stop(t0 + dur + 0.1);
    this._tone(bus, { type: 'sine', f0: 1700, f1: 380, dur, vol: 0.16, atk: dur * 0.7 });
  },
  waveStart() { if (!this.ready) return; const b = this._out(null, 0, 0.7); this._tone(b, { type: 'sawtooth', f0: 110, f1: 82, dur: 0.7, vol: 0.22, atk: 0.05 }); this._tone(b, { when: 0.32, type: 'sawtooth', f0: 146, f1: 110, dur: 0.85, vol: 0.24, atk: 0.05 }); this._noise(b, { type: 'lowpass', freq: 240, dur: 1.2, vol: 0.25, atk: 0.3 }); },
  pickup() { this._simpleTone({ type: 'sine', f0: 660, f1: 990, dur: 0.12, vol: 0.24 }); this._simpleTone({ when: 0.09, type: 'sine', f0: 990, f1: 1320, dur: 0.14, vol: 0.22 }); },
  uiClick() { this._simpleTone({ type: 'square', f0: 880, f1: 660, dur: 0.04, vol: 0.08 }); },
  weaponSwitch() { if (!this.ready) return; const b = this._out(null, 0, 0.55); this._noise(b, { type: 'bandpass', freq: 1400, q: 1.2, dur: 0.09, vol: 0.35 }); this._tone(b, { when: 0.05, type: 'triangle', f0: 320, f1: 160, dur: 0.08, vol: 0.25 }); },

  startAmbient() {
    if (this.ambStarted || !this.ready) return; this.ambStarted = true;
    const ctx = this.ctx;
    const wsrc = ctx.createBufferSource(); wsrc.buffer = this.noiseBuf; wsrc.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.55;
    const wg = ctx.createGain(); wg.gain.value = 0.16;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 160; lfo.connect(lg); lg.connect(wf.frequency);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.13; const lg2 = ctx.createGain(); lg2.gain.value = 0.05; lfo2.connect(lg2); lg2.connect(wg.gain);
    wsrc.connect(wf); wf.connect(wg); wg.connect(this.ambGain);
    wsrc.start(); lfo.start(); lfo2.start();
    for (const fs of WORLD.fireSites) {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; src.playbackRate.value = 0.7;
      const bpf = ctx.createBiquadFilter(); bpf.type = 'bandpass'; bpf.frequency.value = 720 + Math.random() * 220; bpf.Q.value = 0.65;
      const g = ctx.createGain(); g.gain.value = 0.26 * fs.scale;
      const lfoF = ctx.createOscillator(); lfoF.frequency.value = 7 + Math.random() * 5; const lfog = ctx.createGain(); lfog.gain.value = 0.09; lfoF.connect(lfog); lfog.connect(g.gain); lfoF.start();
      const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.6; p.rolloffFactor = 1.25; p.maxDistance = 80;
      if (p.positionX) { p.positionX.value = fs.x; p.positionY.value = fs.y; p.positionZ.value = fs.z; } else p.setPosition(fs.x, fs.y, fs.z);
      src.connect(bpf); bpf.connect(g); g.connect(p); p.connect(this.ambGain); src.start();
      this._fireLoops.push({ g, base: 0.26 * fs.scale });
    }
  },
  /** 每帧驱动：环境声、火焰噼啪、远处随机爆炸/交火、低血量心跳 */
  update(dt, lowHp, playing) {
    if (!this.ready) return;
    if (!playing) { this.ambGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.15); return; }
    this.ambGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.4);
    this._crackle -= dt;
    if (this._crackle <= 0) {
      this._crackle = 0.05 + Math.random() * 0.22;
      const fs = choice(WORLD.fireSites);
      const d = Math.hypot(fs.x - this.listenerPos.x, fs.z - this.listenerPos.z);
      if (d < 32) {
        const b = this._out(new THREE.Vector3(fs.x + rand(-0.3, 0.3), fs.y, fs.z + rand(-0.3, 0.3)), clamp(6000 - d * 80, 1500, 6000), 0.34 * (1 - d / 36));
        this._noise(b, { type: 'highpass', freq: 1800 + Math.random() * 3600, dur: 0.02 + Math.random() * 0.035, vol: 0.25 + Math.random() * 0.4, q: 1.4 });
        if (Math.random() < 0.25) this._noise(b, { type: 'bandpass', freq: 650 + Math.random() * 500, q: 2, dur: 0.04, vol: 0.4 });
      }
    }
    this._farTimer -= dt;
    if (this._farTimer <= 0) {
      this._farTimer = 4.5 + Math.random() * 7;
      const ang = Math.random() * TAU, p = new THREE.Vector3(this.listenerPos.x + Math.cos(ang) * 95, 5, this.listenerPos.z + Math.sin(ang) * 95);
      if (Math.random() < 0.45) this._farExplosion(p); else this._farBurst(p);
    }
    if (lowHp) { this._heart -= dt; if (this._heart <= 0) { this._heart = 0.9; this.heartbeat(); } } else this._heart = 0;
  },
  _farExplosion(p) {
    const b = this._out(p, 260, 0.75);
    this._tone(b, { type: 'sine', f0: 62, f1: 26, dur: 1.3, vol: 0.9 }); this._noise(b, { type: 'lowpass', freq: 240, f1: 70, dur: 1.8, vol: 0.8, atk: 0.05 });
  },
  _farBurst(p) {
    const n = 3 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      const b = this._out(p, 900 + Math.random() * 500, 0.5);
      this._noise(b, { when: i * 0.11 + Math.random() * 0.02, type: 'bandpass', freq: 520 + Math.random() * 200, q: 0.6, dur: 0.1, vol: 0.55 });
      this._tone(b, { when: i * 0.11, type: 'sine', f0: 120, f1: 50, dur: 0.1, vol: 0.45 });
    }
  }
};
