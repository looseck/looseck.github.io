/* ==========================================================================
   CAT_COMMAND.EXE — 猫令如山 · 实时合成音效
   纯 Web Audio 实时合成，零音频资源：
   - 猫：哈气（高频噪声爆裂 + 低吼）、呼噜、喵叫、夹子音、嗅闻、咀嚼
   - 鼠：紧张吱吱、尖叫呼叫、呆住短促“噫”、逃窜脚步、反击低吼
   - 人：指责、鼓励、奖励、抱猫、指向、丢铃铛球、拍杯子 / 铁碗 / 纸箱 / 玩具
   ========================================================================== */

export const CUE_NAMES = Object.freeze([
  'uiTap', 'levelStart', 'win', 'lose',
  'commandScold', 'commandCheer', 'commandReward', 'pickUp', 'putDown',
  'commandPoint', 'throw', 'throwLand',
  'patCup', 'patBowl', 'patBox', 'patToy', 'patFloor',
  'catHiss', 'catResist', 'catAlert', 'catSniff', 'catPlay',
  'catSuccess', 'catFear', 'catFail', 'catEat', 'catPurr', 'catMeow', 'catStep',
  'mouseTense', 'mouseFlee', 'mouseFreeze', 'mouseCounter', 'mouseCall', 'mouseSqueak', 'mouseCatch'
]);

export function createCatAudio({ isMuted = () => false, volume = 0.62 } = {}) {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let disposed = false;
  let lastCue = '';
  const voices = new Set();

  function ensure() {
    if (disposed || isMuted()) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (error) {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  function noiseData() {
    if (noiseBuffer && ctx) return noiseBuffer;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.6));
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      // Slight low-pass smoothing keeps the noise from sounding harsh/bitty.
      last = last * 0.22 + white * 0.78;
      data[i] = last;
    }
    return noiseBuffer;
  }

  function track(node) {
    voices.add(node);
    node.addEventListener('ended', () => voices.delete(node), { once: true });
  }

  function decayEnvelope(param, t, attack, peak, release, hold = 0) {
    const p = Math.max(0.0002, peak);
    param.cancelScheduledValues(t);
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(p, t + Math.max(0.004, attack));
    if (hold > 0) param.setValueAtTime(p, t + Math.max(0.004, attack) + hold);
    param.exponentialRampToValueAtTime(0.0001, t + Math.max(0.004, attack) + hold + Math.max(0.02, release));
  }

  function tone({
    type = 'sine',
    from,
    to = from,
    mid = null,
    dur = 0.14,
    gain = 0.05,
    attack = 0.008,
    delay = 0,
    vibrato = 0,
    vibratoDepth = 0,
    lowpass = null,
    highpass = null,
    pan = 0
  }) {
    const c = ensure();
    if (!c || !master) return;
    try {
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const amp = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(24, from), t);
      if (mid !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, mid), t + dur * 0.38);
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, to), t + dur * 0.94);
      } else if (to !== from) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(24, to), t + dur);
      }
      if (vibrato > 0) {
        const lfo = c.createOscillator();
        const lfoGain = c.createGain();
        lfo.frequency.value = vibrato;
        lfoGain.gain.value = vibratoDepth;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.08);
      }
      let node = osc;
      if (lowpass) {
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lowpass;
        lp.Q.value = 0.7;
        node.connect(lp);
        node = lp;
      }
      if (highpass) {
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = highpass;
        node.connect(hp);
        node = hp;
      }
      decayEnvelope(amp.gain, t, attack, gain, dur);
      node.connect(amp);
      if (pan && c.createStereoPanner) {
        const panner = c.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        amp.connect(panner);
        panner.connect(master);
      } else {
        amp.connect(master);
      }
      track(osc);
      osc.start(t);
      osc.stop(t + dur + Math.max(0.06, attack) + 0.05);
    } catch (error) { /* audio is feedback only */ }
  }

  function noise({
    type = 'bandpass',
    freq = 1200,
    toFreq = null,
    q = 0.9,
    dur = 0.18,
    gain = 0.06,
    attack = 0.006,
    delay = 0,
    curve = null,
    highpass = null,
    lowpass = null
  }) {
    const c = ensure();
    if (!c || !master) return;
    try {
      const t = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = noiseData();
      const filter = c.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(Math.max(40, freq), t);
      if (toFreq !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), t + dur);
      let node = src;
      node.connect(filter);
      node = filter;
      if (highpass) {
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = highpass;
        node.connect(hp);
        node = hp;
      }
      if (lowpass) {
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = lowpass;
        node.connect(lp);
        node = lp;
      }
      const amp = c.createGain();
      if (curve) {
        const values = new Float32Array(curve.length);
        for (let i = 0; i < curve.length; i += 1) values[i] = Math.max(0.0001, curve[i] * gain);
        amp.gain.setValueCurveAtTime(values, t, dur);
      } else {
        decayEnvelope(amp.gain, t, attack, gain, dur);
      }
      node.connect(amp);
      amp.connect(master);
      track(src);
      src.start(t);
      src.stop(t + dur + 0.1);
    } catch (error) { /* ignore */ }
  }

  /* ------------------------------ human cues ------------------------------ */
  function uiTap() {
    tone({ type: 'triangle', from: 620, to: 520, dur: 0.055, gain: 0.045 });
    noise({ type: 'bandpass', freq: 1800, q: 1.4, dur: 0.035, gain: 0.018 });
  }

  function levelStart() {
    [392, 523.25, 659.25].forEach((f, i) => {
      tone({ type: 'triangle', from: f, to: f, dur: 0.16, gain: 0.05, delay: i * 0.085 });
    });
    tone({ type: 'sine', from: 783.99, to: 783.99, dur: 0.22, gain: 0.03, delay: 0.25 });
  }

  function win() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      tone({ type: 'triangle', from: f, to: f * 1.004, dur: 0.24, gain: 0.055, delay: i * 0.09 });
      tone({ type: 'sine', from: f * 2, to: f * 2, dur: 0.12, gain: 0.017, delay: i * 0.09 });
    });
    tone({ type: 'sine', from: 1568, to: 1568, dur: 0.5, gain: 0.025, delay: 0.48 });
  }

  function lose() {
    [392, 329.63, 261.63].forEach((f, i) => {
      tone({ type: 'triangle', from: f, to: f * 0.94, dur: 0.28, gain: 0.045, delay: i * 0.13 });
    });
  }

  function commandScold() {
    // Finger double-tap: two dry woodblock clicks with a short downward "hup".
    tone({ type: 'square', from: 420, to: 300, dur: 0.055, gain: 0.034 });
    tone({ type: 'triangle', from: 260, to: 170, dur: 0.08, gain: 0.04, delay: 0.065 });
    noise({ type: 'bandpass', freq: 1300, toFreq: 700, q: 1.1, dur: 0.07, gain: 0.038 });
    noise({ type: 'bandpass', freq: 1100, toFreq: 600, q: 1.1, dur: 0.06, gain: 0.027, delay: 0.075 });
  }

  function commandCheer() {
    noise({ type: 'bandpass', freq: 2400, q: 1.2, dur: 0.05, gain: 0.035 });
    tone({ type: 'triangle', from: 659.25, to: 659.25, dur: 0.14, gain: 0.045, delay: 0.03 });
    tone({ type: 'triangle', from: 987.77, to: 987.77, dur: 0.2, gain: 0.04, delay: 0.12 });
    noise({ type: 'bandpass', freq: 2200, q: 1.1, dur: 0.045, gain: 0.03, delay: 0.23 });
    noise({ type: 'bandpass', freq: 2200, q: 1.1, dur: 0.045, gain: 0.032, delay: 0.31 });
  }

  function commandReward() {
    // Crinkly treat bag + toss + a tiny chime.
    for (let i = 0; i < 6; i += 1) {
      noise({
        type: 'highpass',
        freq: 2600 + i * 180,
        q: 0.7,
        dur: 0.045 + (i % 2) * 0.02,
        gain: 0.026 + (i % 3) * 0.006,
        delay: i * 0.045
      });
    }
    tone({ type: 'triangle', from: 520, to: 760, dur: 0.14, gain: 0.04, delay: 0.18 });
    tone({ type: 'sine', from: 1046, to: 1046, dur: 0.12, gain: 0.025, delay: 0.31 });
  }

  function pickUp() {
    noise({ type: 'bandpass', freq: 520, toFreq: 1200, q: 0.8, dur: 0.16, gain: 0.045 });
    tone({ type: 'triangle', from: 300, to: 440, dur: 0.13, gain: 0.025 });
  }

  function putDown() {
    tone({ type: 'sine', from: 150, to: 72, dur: 0.16, gain: 0.065 });
    noise({ type: 'lowpass', freq: 420, q: 0.6, dur: 0.12, gain: 0.05 });
  }

  function commandPoint() {
    tone({ type: 'sine', from: 880, to: 1175, dur: 0.085, gain: 0.04 });
    noise({ type: 'bandpass', freq: 1600, toFreq: 2400, q: 1.4, dur: 0.07, gain: 0.022, delay: 0.02 });
  }

  function throwCue() {
    noise({ type: 'bandpass', freq: 600, toFreq: 2600, q: 0.7, dur: 0.28, gain: 0.055, attack: 0.02 });
    tone({ type: 'sine', from: 320, to: 540, dur: 0.1, gain: 0.022 });
  }

  function jingle(gain = 0.05, delay = 0, brightness = 1) {
    const base = [1760, 2217, 2637, 3136];
    base.forEach((f, i) => {
      tone({ type: 'sine', from: f * brightness, to: f * brightness, dur: 0.22 + i * 0.03, gain: gain * (0.55 + i * 0.07), delay: delay + i * 0.012 });
    });
    noise({ type: 'highpass', freq: 3600, q: 0.8, dur: 0.06, gain: gain * 0.32, delay });
  }

  function throwLand() {
    tone({ type: 'sine', from: 170, to: 78, dur: 0.13, gain: 0.07 });
    noise({ type: 'lowpass', freq: 700, q: 0.7, dur: 0.08, gain: 0.045 });
    jingle(0.052, 0.015, 1);
    jingle(0.026, 0.16, 1.12);
  }

  function patCup() {
    tone({ type: 'triangle', from: 1450, to: 1420, dur: 0.16, gain: 0.05 });
    tone({ type: 'sine', from: 2380, to: 2320, dur: 0.13, gain: 0.032, delay: 0.006 });
    noise({ type: 'bandpass', freq: 900, q: 1.2, dur: 0.045, gain: 0.045 });
  }

  function patBowl() {
    tone({ type: 'sine', from: 740, to: 730, dur: 0.36, gain: 0.055, vibrato: 12, vibratoDepth: 8 });
    tone({ type: 'triangle', from: 1110, to: 1090, dur: 0.3, gain: 0.032 });
    noise({ type: 'bandpass', freq: 480, q: 1.1, dur: 0.055, gain: 0.05 });
  }

  function patBox() {
    tone({ type: 'sine', from: 128, to: 68, dur: 0.18, gain: 0.075 });
    noise({ type: 'lowpass', freq: 380, q: 0.7, dur: 0.14, gain: 0.06 });
    noise({ type: 'bandpass', freq: 1100, q: 1.5, dur: 0.05, gain: 0.02, delay: 0.01 });
  }

  function patToy() {
    tone({ type: 'sine', from: 150, to: 82, dur: 0.11, gain: 0.045 });
    jingle(0.06, 0.01, 0.94);
  }

  function patFloor() {
    tone({ type: 'sine', from: 120, to: 66, dur: 0.13, gain: 0.065 });
    noise({ type: 'bandpass', freq: 760, q: 0.8, dur: 0.07, gain: 0.045 });
    noise({ type: 'highpass', freq: 2600, q: 0.8, dur: 0.03, gain: 0.022, delay: 0.005 });
  }

  /* ------------------------------ cat cues ------------------------------ */
  function catHiss() {
    // Real hiss texture: sputtering high-frequency noise + short "hah" + low growl.
    const sputter = [
      0.12, 0.55, 0.95, 0.72, 0.88, 0.45, 0.84, 0.62,
      0.98, 0.5, 0.76, 0.32, 0.7, 0.56, 0.9, 0.4,
      0.68, 0.3, 0.52, 0.22, 0.38, 0.16, 0.26, 0.1, 0.05
    ];
    noise({ type: 'highpass', freq: 1700, toFreq: 2400, q: 0.6, dur: 0.58, gain: 0.19, curve: sputter });
    noise({ type: 'bandpass', freq: 3400, q: 0.75, dur: 0.58, gain: 0.08, curve: sputter });
    noise({ type: 'bandpass', freq: 950, toFreq: 620, q: 1.9, dur: 0.13, gain: 0.11, attack: 0.008 });
    tone({ type: 'sawtooth', from: 98, to: 76, dur: 0.46, gain: 0.035, lowpass: 320, attack: 0.03 });
    noise({ type: 'bandpass', freq: 2800, q: 1.2, dur: 0.12, gain: 0.06, delay: 0.62 });
  }

  function catMeowBase({ from = 520, peak = 860, to = 480, dur = 0.42, gain = 0.055, delay = 0, rough = false } = {}) {
    tone({
      type: rough ? 'sawtooth' : 'triangle',
      from,
      mid: peak,
      to,
      dur,
      gain: gain * (rough ? 0.7 : 1),
      attack: 0.025,
      delay,
      vibrato: 6.5,
      vibratoDepth: 13,
      lowpass: rough ? 1500 : 2600
    });
    tone({
      type: 'sawtooth',
      from: from * 1.5,
      mid: peak * 1.48,
      to: to * 1.45,
      dur: dur * 0.86,
      gain: gain * 0.28,
      attack: 0.03,
      delay,
      lowpass: 3200
    });
    // Formant sweep gives the vowel-like "me-ow" colour.
    noise({ type: 'bandpass', freq: 1100, toFreq: 1900, q: 2.2, dur: dur * 0.8, gain: gain * 0.35, delay: delay + 0.02 });
  }

  function catResist() {
    catMeowBase({ from: 360, peak: 520, to: 260, dur: 0.42, gain: 0.062, rough: true });
    noise({ type: 'bandpass', freq: 700, toFreq: 1200, q: 1.4, dur: 0.22, gain: 0.05 });
    tone({ type: 'sine', from: 120, to: 70, dur: 0.18, gain: 0.055, delay: 0.02 });
  }

  function catAlert() {
    // Short questioning "mrrp?"
    tone({ type: 'triangle', from: 430, mid: 760, to: 560, dur: 0.17, gain: 0.045, attack: 0.018, vibrato: 14, vibratoDepth: 24 });
    tone({ type: 'sine', from: 1280, to: 1480, dur: 0.07, gain: 0.018, delay: 0.11 });
  }

  function catSniff() {
    [0, 0.13, 0.27].forEach((d, i) => {
      noise({ type: 'bandpass', freq: 2500 + i * 200, toFreq: 3400, q: 1.8, dur: 0.065, gain: 0.037, delay: d });
    });
    tone({ type: 'sine', from: 540, to: 620, dur: 0.24, gain: 0.022 });
  }

  function catPlay() {
    // Playful trill + little bell bat.
    tone({ type: 'triangle', from: 480, mid: 900, to: 620, dur: 0.2, gain: 0.05, attack: 0.02, vibrato: 15, vibratoDepth: 28 });
    jingle(0.028, 0.19, 0.9);
    tone({ type: 'sine', from: 180, to: 120, dur: 0.07, gain: 0.03, delay: 0.42 });
  }

  function catSuccess() {
    catMeowBase({ from: 540, peak: 920, to: 680, dur: 0.34, gain: 0.06 });
    purr(0.42, 0.045, 1.05);
    tone({ type: 'sine', from: 1046, to: 1318, dur: 0.18, gain: 0.035, delay: 0.16 });
  }

  function catFear() {
    tone({ type: 'triangle', from: 760, mid: 1020, to: 520, dur: 0.26, gain: 0.055, attack: 0.012, vibrato: 18, vibratoDepth: 36 });
    noise({ type: 'highpass', freq: 1200, q: 0.7, dur: 0.22, gain: 0.035, curve: [0.9, 0.5, 0.72, 0.36, 0.55, 0.24, 0.35, 0.1] });
    tone({ type: 'sine', from: 150, to: 110, dur: 0.12, gain: 0.03, delay: 0.04 });
  }

  function catFail() {
    catMeowBase({ from: 480, peak: 520, to: 250, dur: 0.42, gain: 0.05, rough: true });
    tone({ type: 'triangle', from: 240, to: 170, dur: 0.22, gain: 0.025, delay: 0.25 });
  }

  function catEat() {
    for (let i = 0; i < 4; i += 1) {
      noise({ type: 'bandpass', freq: 1100 + (i % 2) * 500, q: 1.2, dur: 0.055, gain: 0.055, delay: i * 0.115 });
      tone({ type: 'sine', from: 170, to: 120, dur: 0.05, gain: 0.03, delay: i * 0.115 });
    }
    purr(0.55, 0.035, 1.0, 0.48);
  }

  function purr(dur = 0.7, gain = 0.045, rate = 1, delay = 0) {
    const steps = Math.max(8, Math.floor(dur * 28));
    const curve = new Float32Array(steps);
    for (let i = 0; i < steps; i += 1) {
      const phase = (i / steps) * Math.PI * 2 * Math.max(1, dur * 25 * rate);
      curve[i] = 0.18 + 0.82 * Math.max(0, Math.sin(phase));
    }
    noise({ type: 'lowpass', freq: 260, q: 0.8, dur, gain, curve, delay });
    noise({ type: 'bandpass', freq: 420, q: 1.4, dur, gain: gain * 0.35, curve, delay });
  }

  function catMeow() {
    catMeowBase({ from: 500, peak: 840, to: 520, dur: 0.36, gain: 0.052 });
  }

  function catStep() {
    tone({ type: 'sine', from: 120, to: 68, dur: 0.08, gain: 0.04 });
    noise({ type: 'lowpass', freq: 400, q: 0.6, dur: 0.055, gain: 0.022 });
  }

  /* ------------------------------ mouse cues ------------------------------ */
  function mouseSqueak(pitch = 1, delay = 0, gain = 0.04) {
    tone({
      type: 'sine',
      from: 1880 * pitch,
      mid: 2650 * pitch,
      to: 2140 * pitch,
      dur: 0.085,
      gain,
      attack: 0.006,
      delay,
      vibrato: 32,
      vibratoDepth: 90 * pitch
    });
    tone({
      type: 'triangle',
      from: 3760 * pitch,
      to: 3180 * pitch,
      dur: 0.06,
      gain: gain * 0.25,
      delay: delay + 0.012
    });
  }

  function mouseTense() {
    mouseSqueak(1.04, 0, 0.032);
    mouseSqueak(1.16, 0.09, 0.028);
    noise({ type: 'highpass', freq: 3200, q: 0.8, dur: 0.13, gain: 0.014, delay: 0.02 });
  }

  function mouseFlee() {
    mouseSqueak(1.25, 0, 0.05);
    for (let i = 0; i < 6; i += 1) {
      noise({ type: 'bandpass', freq: 1800 + (i % 2) * 500, q: 1.6, dur: 0.022, gain: 0.022, delay: 0.07 + i * 0.047 });
      tone({ type: 'sine', from: 980 + i * 35, to: 760, dur: 0.03, gain: 0.016, delay: 0.07 + i * 0.047 });
    }
  }

  function mouseFreeze() {
    // Tiny "eep!" then abrupt silence.
    tone({ type: 'sine', from: 1900, mid: 3100, to: 2500, dur: 0.09, gain: 0.05, attack: 0.005, vibrato: 22, vibratoDepth: 70 });
    tone({ type: 'triangle', from: 3100, to: 2200, dur: 0.07, gain: 0.022, delay: 0.085 });
    noise({ type: 'highpass', freq: 2800, q: 1.1, dur: 0.16, gain: 0.02, delay: 0.16, curve: [0.8, 0.36, 0.5, 0.2, 0.3, 0.1] });
  }

  function mouseCounter() {
    mouseSqueak(0.86, 0, 0.05);
    tone({ type: 'sawtooth', from: 190, to: 130, dur: 0.16, gain: 0.05, lowpass: 900, delay: 0.03, vibrato: 22, vibratoDepth: 18 });
    noise({ type: 'bandpass', freq: 1500, toFreq: 2100, q: 1.1, dur: 0.1, gain: 0.036, delay: 0.11 });
  }

  function mouseCall() {
    [0, 0.13, 0.26, 0.4].forEach((d, i) => mouseSqueak(1.08 + (i % 2) * 0.14, d, 0.042));
    tone({ type: 'sine', from: 3100, to: 2600, dur: 0.09, gain: 0.02, delay: 0.53 });
  }

  function mouseNibble() {
    // Tiny quick teeth scrapes on cheese, with a faint contented chirp.
    noise({ type: 'bandpass', freq: 2400, q: 1.6, dur: 0.035, gain: 0.026 });
    noise({ type: 'bandpass', freq: 3100, q: 1.8, dur: 0.028, gain: 0.018, delay: 0.055 });
    noise({ type: 'bandpass', freq: 2700, q: 1.5, dur: 0.03, gain: 0.016, delay: 0.105 });
    mouseSqueak(1.3, 0.13, 0.014);
  }

  function mouseCatch() {
    mouseSqueak(1.42, 0, 0.055);
    tone({ type: 'triangle', from: 1200, to: 1700, dur: 0.12, gain: 0.03, delay: 0.04 });
    noise({ type: 'bandpass', freq: 2200, q: 1.1, dur: 0.07, gain: 0.03, delay: 0.02 });
    tone({ type: 'sine', from: 210, to: 130, dur: 0.1, gain: 0.04, delay: 0.03 });
  }

  function starChime() {
    [1318.5, 1568, 2093].forEach((f, i) => {
      tone({ type: 'sine', from: f, to: f, dur: 0.16, gain: 0.028, delay: 0.56 + i * 0.07 });
    });
  }

  const cues = {
    uiTap, levelStart, win, lose,
    commandScold, commandCheer, commandReward, pickUp, putDown,
    commandPoint, throw: throwCue, throwLand,
    patCup, patBowl, patBox, patToy, patFloor,
    catHiss, catResist, catAlert, catSniff, catPlay,
    catSuccess, catFear, catFail, catEat, catMeow, catStep,
    catPurr: () => purr(0.7, 0.04, 1),
    mouseTense, mouseFlee, mouseFreeze, mouseCounter, mouseCall, mouseNibble, mouseSqueak: () => mouseSqueak(1, 0, 0.035), mouseCatch
  };

  function play(name, options = {}) {
    if (disposed || isMuted()) return false;
    const fn = cues[name];
    if (!fn) return false;
    lastCue = name;
    try {
      if (name === 'win') {
        fn();
        starChime();
      } else {
        fn(options);
      }
    } catch (error) { /* audio is decorative */ }
    return true;
  }

  function unlock() {
    ensure();
  }

  function close() {
    disposed = true;
    voices.forEach((voice) => {
      try { voice.stop(); } catch (error) { /* already stopped */ }
    });
    voices.clear();
    if (ctx) {
      try { ctx.close(); } catch (error) { /* ignore */ }
    }
    ctx = null;
    master = null;
    noiseBuffer = null;
  }

  return {
    play,
    unlock,
    close,
    get lastCue() { return lastCue; },
    get active() { return Boolean(ctx); }
  };
}
