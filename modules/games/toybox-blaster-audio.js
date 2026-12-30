/* ==========================================================================
   TOYBOX_BLASTER.EXE — 8bit Web Audio 工坊
   All BGM and SFX are synthesized live; no audio files, no external assets.
   ========================================================================== */

const NOTE = { C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79, A5: 81, B5: 83, C6: 84 };

const BGM_TRACKS = Object.freeze({
  menu: { bpm: 108, leadType: 'square', leadVol: 0.16, bassType: 'triangle', bassVol: 0.2,
    lead: [76,0,79,0,84,0,79,0, 77,0,81,0,79,0,76,0, 74,0,77,0,81,0,77,0, 72,0,76,0,74,0,0,0],
    bass: [48,0,48,0,55,0,55,0, 53,0,53,0,55,0,55,0, 53,0,53,0,57,0,57,0, 55,0,55,0,48,0,48,0] },
  normal: { bpm: 132, leadType: 'square', leadVol: 0.13, bassType: 'triangle', bassVol: 0.19,
    lead: [72,0,76,79,0,76,72,0, 74,0,77,81,0,77,74,0, 76,0,79,83,0,79,76,0, 79,77,76,74,72,0,0,0],
    bass: [48,48,0,55,48,48,0,52, 53,53,0,57,53,53,0,55, 55,55,0,60,55,55,0,59, 57,57,55,55,48,48,0,0] },
  frenzy: { bpm: 158, leadType: 'square', leadVol: 0.14, bassType: 'sawtooth', bassVol: 0.15,
    lead: [76,76,79,76,81,79,76,74, 77,77,81,77,83,81,77,76, 79,79,83,79,84,83,79,77, 81,81,79,77,76,74,72,0],
    bass: [52,52,55,52,52,52,55,52, 53,53,57,53,53,53,57,53, 55,55,59,55,55,55,59,55, 57,57,55,55,52,52,0,0] },
  boss: { bpm: 144, leadType: 'square', leadVol: 0.14, bassType: 'sawtooth', bassVol: 0.17,
    lead: [64,0,67,0,71,0,70,0, 67,0,64,0,63,0,64,0, 72,0,71,0,67,0,64,0, 63,0,67,0,70,0,71,0],
    bass: [40,0,40,40,0,40,47,0, 40,0,40,40,0,40,43,0, 40,0,40,40,0,40,47,0, 43,0,45,0,46,0,47,0] }
});

const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let sfxGain = null;
  let noiseBuffer = null;
  let settings = { music: true, sfx: true, musicVol: 0.8, sfxVol: 0.9 };
  let intensity = 0;
  let bgmMode = '';
  let timer = null;
  let step = 0;
  let nextTime = 0;
  let sfxCount = 0;
  let lastSfx = '';
  let lastPlayed = Object.create(null);
  let disposed = false;

  const AudioCtor = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

  function makeNoiseBuffer() {
    if (!ctx) return null;
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 2147483648) - 1;
    }
    return buf;
  }

  function unlock() {
    if (!AudioCtor || disposed) return false;
    if (!ctx) {
      try {
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        musicGain = ctx.createGain();
        musicGain.gain.value = settings.music ? settings.musicVol : 0;
        musicGain.connect(master);
        sfxGain = ctx.createGain();
        sfxGain.gain.value = settings.sfx ? settings.sfxVol : 0;
        sfxGain.connect(master);
        noiseBuffer = makeNoiseBuffer();
      } catch (error) {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    if (ctx && bgmMode && settings.music) startScheduler();
    return Boolean(ctx);
  }

  function tone(freq, type, dur, vol, when = 0, slideTo = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(dur, vol, when = 0, highpass = 0) {
    if (!ctx || !noiseBuffer) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = src;
    if (highpass > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpass;
      node.connect(filter);
      node = filter;
    }
    node.connect(g);
    g.connect(sfxGain);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function scheduleStep(track, t) {
    const s = step % 32;
    const leadNote = track.lead[s];
    const bassNote = track.bass[s];
    const stepDur = 60 / track.bpm / 4;
    if (leadNote) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = track.leadType;
      osc.frequency.setValueAtTime(midiToFreq(leadNote), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(track.leadVol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 1.6);
      osc.connect(g); g.connect(musicGain);
      osc.start(t); osc.stop(t + stepDur * 1.8);
    }
    if (bassNote) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = track.bassType;
      osc.frequency.setValueAtTime(midiToFreq(bassNote), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(track.bassVol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 1.9);
      osc.connect(g); g.connect(musicGain);
      osc.start(t); osc.stop(t + stepDur * 2.1);
    }
    // chiptune percussion
    if (noiseBuffer && s % 4 === 0) {
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = noiseBuffer;
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(g); g.connect(musicGain);
      src.start(t); src.stop(t + 0.06);
    }
    if (noiseBuffer && s % 8 === 4) {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = noiseBuffer;
      filter.type = 'highpass'; filter.frequency.value = 1800;
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      src.connect(filter); filter.connect(g); g.connect(musicGain);
      src.start(t); src.stop(t + 0.08);
    }
    // P2 动态音频：Boss 战 / 低血量时叠加更密的 8bit 鼓点与高八度主旋律
    if (intensity > 0) {
      if (noiseBuffer && s % 2 === 0) {
        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        src.buffer = noiseBuffer;
        filter.type = 'highpass'; filter.frequency.value = 2600;
        g.gain.setValueAtTime(0.045 * intensity, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
        src.connect(filter); filter.connect(g); g.connect(musicGain);
        src.start(t); src.stop(t + 0.04);
      }
      if (leadNote && s % 4 === 2) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = track.leadType;
        osc.frequency.setValueAtTime(midiToFreq(leadNote) * 2, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(track.leadVol * 0.32 * intensity, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 1.1);
        osc.connect(g); g.connect(musicGain);
        osc.start(t); osc.stop(t + stepDur * 1.2);
      }
      if (bassNote && s % 8 === 0) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = track.bassType;
        osc.frequency.setValueAtTime(midiToFreq(bassNote) * 1.5, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(track.bassVol * 0.4 * intensity, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 1.4);
        osc.connect(g); g.connect(musicGain);
        osc.start(t); osc.stop(t + stepDur * 1.5);
      }
    }
  }

  function scheduleTick() {
    if (!ctx || disposed || !settings.music || !bgmMode) return;
    if (ctx.state === 'suspended') return;
    const track = BGM_TRACKS[bgmMode];
    if (!track) return;
    const stepDur = 60 / track.bpm / 4;
    if (nextTime < ctx.currentTime - 0.15) nextTime = ctx.currentTime + 0.02;
    while (nextTime < ctx.currentTime + 0.14) {
      scheduleStep(track, nextTime);
      nextTime += stepDur;
      step += 1;
    }
  }

  function startScheduler() {
    if (timer || !ctx || disposed) return;
    nextTime = ctx.currentTime + 0.04;
    timer = setInterval(scheduleTick, 25);
  }

  function stopScheduler() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  function setBgm(mode) {
    if (disposed) return;
    const next = BGM_TRACKS[mode] ? mode : '';
    if (next === bgmMode && (timer || !next)) return;
    bgmMode = next;
    stopScheduler();
    step = 0;
    if (next && ctx && settings.music) startScheduler();
  }

  function setSettings(patch = {}) {
    if ('music' in patch) settings.music = Boolean(patch.music);
    if ('sfx' in patch) settings.sfx = Boolean(patch.sfx);
    if ('musicVol' in patch) settings.musicVol = Math.min(1, Math.max(0, Number(patch.musicVol) || 0));
    if ('sfxVol' in patch) settings.sfxVol = Math.min(1, Math.max(0, Number(patch.sfxVol) || 0));
    const mv = settings.music ? settings.musicVol : 0;
    const sv = settings.sfx ? settings.sfxVol : 0;
    if (musicGain && ctx) musicGain.gain.setTargetAtTime(mv, ctx.currentTime, 0.02);
    if (sfxGain && ctx) sfxGain.gain.setTargetAtTime(sv, ctx.currentTime, 0.02);
    if (!settings.music) stopScheduler();
    else if (bgmMode && ctx) startScheduler();
  }

  function setIntensity(level = 0) {
    intensity = Math.min(1, Math.max(0, Number(level) || 0));
  }

  function sfx(name, options = {}) {
    sfxCount += 1;
    lastSfx = name;
    if (!ctx || !settings.sfx || disposed) return;
    const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const throttle = options.throttle === undefined ? 28 : options.throttle;
    if (throttle > 0 && lastPlayed[name] && nowMs - lastPlayed[name] < throttle) return;
    lastPlayed[name] = nowMs;
    const pitch = options.pitch || 1;
    switch (name) {
      case 'shoot_pistol':
        tone(520 * pitch, 'square', 0.07, 0.1, 0, 260 * pitch); noise(0.035, 0.05, 0, 600);
        break;
      case 'shoot_rifle':
        tone(360 * pitch, 'square', 0.1, 0.12, 0, 180 * pitch); noise(0.05, 0.07, 0, 400);
        break;
      case 'shoot_sniper':
        tone(700 * pitch, 'sawtooth', 0.18, 0.13, 0, 160 * pitch); noise(0.09, 0.09, 0, 300);
        break;
      case 'reload':
        tone(300, 'square', 0.05, 0.08); tone(380, 'square', 0.05, 0.08, 0.08); tone(460, 'square', 0.06, 0.08, 0.16);
        break;
      case 'reload_done':
        tone(620, 'square', 0.06, 0.09); tone(820, 'square', 0.08, 0.08, 0.06);
        break;
      case 'charge_ready':
        tone(660, 'square', 0.08, 0.07); tone(880, 'square', 0.1, 0.07, 0.08);
        break;
      case 'skill_launch':
        tone(260, 'triangle', 0.18, 0.16, 0, 720); noise(0.14, 0.08);
        break;
      case 'skill_pop':
        tone(180, 'square', 0.12, 0.14, 0, 60); noise(0.18, 0.13);
        break;
      case 'hit':
        tone(340 * pitch, 'square', 0.05, 0.09, 0, 220 * pitch); noise(0.04, 0.06);
        break;
      case 'crit':
        tone(1040 * pitch, 'square', 0.07, 0.1, 0, 1320 * pitch); tone(1320 * pitch, 'triangle', 0.09, 0.08, 0.05);
        break;
      case 'kill':
        tone(240, 'square', 0.1, 0.1, 0, 80); noise(0.12, 0.08);
        break;
      case 'hurt':
        tone(180, 'sawtooth', 0.2, 0.16, 0, 70); noise(0.14, 0.12);
        break;
      case 'shield_break':
        tone(900, 'square', 0.08, 0.1, 0, 320); noise(0.16, 0.12, 0, 1600);
        break;
      case 'shield_gain':
        tone(440, 'triangle', 0.12, 0.1, 0, 660); tone(660, 'triangle', 0.12, 0.07, 0.09);
        break;
      case 'pickup_heal':
        tone(520, 'square', 0.08, 0.09); tone(660, 'square', 0.08, 0.09, 0.07); tone(780, 'square', 0.1, 0.09, 0.14);
        break;
      case 'pickup_candy':
        tone(780, 'square', 0.06, 0.08); tone(1040, 'square', 0.08, 0.08, 0.06);
        break;
      case 'pickup_pudding':
        tone(440, 'triangle', 0.08, 0.12); tone(560, 'triangle', 0.1, 0.1, 0.08);
        break;
      case 'step':
        noise(0.025, 0.035, 0, 1600); tone(120, 'triangle', 0.03, 0.04);
        break;
      case 'spring_jump':
        tone(260, 'square', 0.12, 0.1, 0, 620);
        break;
      case 'spring_land':
        tone(140, 'triangle', 0.09, 0.12, 0, 70); noise(0.05, 0.05);
        break;
      case 'balloon_inflate':
        tone(220, 'sine', 0.22, 0.08, 0, 420);
        break;
      case 'balloon_shoot':
        tone(480, 'triangle', 0.1, 0.09, 0, 260); noise(0.05, 0.04);
        break;
      case 'slime_hop':
        tone(180, 'sine', 0.08, 0.08, 0, 300); noise(0.04, 0.04);
        break;
      case 'slime_split':
        tone(360, 'square', 0.06, 0.08); tone(460, 'square', 0.08, 0.07, 0.05);
        break;
      case 'duck_charge':
        tone(140, 'sawtooth', 0.32, 0.1, 0, 360);
        break;
      case 'duck_stun':
        tone(240, 'square', 0.08, 0.08, 0, 140); tone(180, 'square', 0.1, 0.07, 0.09, 110);
        break;
      case 'block_throw':
        noise(0.1, 0.09, 0, 300); tone(130, 'square', 0.08, 0.08);
        break;
      case 'block_armor':
        tone(150, 'square', 0.06, 0.11, 0, 110); noise(0.04, 0.06);
        break;
      case 'mouse_fuse':
        tone(880, 'square', 0.04, 0.05); tone(880, 'square', 0.04, 0.05, 0.08);
        break;
      case 'mouse_boom':
        noise(0.28, 0.2); tone(90, 'sawtooth', 0.25, 0.16, 0, 40);
        break;
      case 'boss_roar':
        tone(90, 'sawtooth', 0.45, 0.2, 0, 55); tone(130, 'square', 0.35, 0.1, 0.08, 70);
        break;
      case 'boss_slam':
        tone(70, 'triangle', 0.28, 0.2, 0, 40); noise(0.16, 0.12);
        break;
      case 'boss_phase':
        tone(300, 'sawtooth', 0.3, 0.15, 0, 760); tone(760, 'square', 0.18, 0.09, 0.12);
        break;
      case 'frenzy_start':
        tone(440, 'square', 0.08, 0.1); tone(550, 'square', 0.08, 0.1, 0.08); tone(660, 'square', 0.12, 0.11, 0.16);
        break;
      case 'boss_start_sfx':
        tone(220, 'sawtooth', 0.22, 0.16, 0, 110); tone(165, 'square', 0.2, 0.12, 0.18, 82); tone(330, 'square', 0.26, 0.11, 0.34, 165);
        break;
      case 'wave_clear':
        tone(523, 'square', 0.09, 0.09); tone(659, 'square', 0.09, 0.09, 0.08); tone(784, 'square', 0.14, 0.1, 0.16);
        break;
      case 'card_hover':
        tone(620, 'square', 0.03, 0.04);
        break;
      case 'card_pick':
        tone(660, 'square', 0.08, 0.1); tone(880, 'square', 0.12, 0.1, 0.07);
        break;
      case 'frenzy_clear':
        tone(660, 'square', 0.1, 0.1); tone(880, 'square', 0.1, 0.1, 0.09); tone(1040, 'square', 0.16, 0.1, 0.18);
        break;
      case 'victory':
        tone(523, 'square', 0.12, 0.11); tone(659, 'square', 0.12, 0.11, 0.12); tone(784, 'square', 0.12, 0.11, 0.24); tone(1046, 'square', 0.28, 0.12, 0.36);
        break;
      case 'defeat':
        tone(392, 'triangle', 0.16, 0.14); tone(330, 'triangle', 0.16, 0.13, 0.16); tone(262, 'triangle', 0.3, 0.14, 0.32, 180);
        break;
      case 'deny':
        tone(160, 'square', 0.08, 0.09);
        break;
      case 'pad':
        tone(380, 'triangle', 0.08, 0.1, 0, 700);
        break;
      case 'spike':
        tone(700, 'square', 0.04, 0.09, 0, 240); noise(0.05, 0.06);
        break;
      case 'armor_break':
        noise(0.18, 0.15, 0, 900); tone(220, 'square', 0.14, 0.1, 0, 80);
        break;
      case 'shoot_laser':
        tone(980 * pitch, 'sawtooth', 0.12, 0.1, 0, 1400 * pitch); tone(1600 * pitch, 'square', 0.06, 0.05, 0.03, 900);
        break;
      case 'pickup_shield':
        tone(520, 'triangle', 0.1, 0.1); tone(780, 'triangle', 0.12, 0.09, 0.08); tone(1040, 'triangle', 0.1, 0.07, 0.16);
        break;
      case 'portal_open':
        tone(260, 'triangle', 0.22, 0.1, 0, 520); tone(390, 'triangle', 0.24, 0.09, 0.1, 780);
        break;
      case 'portal_ready':
        tone(660, 'square', 0.07, 0.07); tone(880, 'square', 0.09, 0.07, 0.07); tone(1100, 'square', 0.12, 0.07, 0.14);
        break;
      case 'portal_enter':
        tone(440, 'sawtooth', 0.2, 0.1, 0, 1320); noise(0.18, 0.05, 0, 2200);
        break;
      case 'mummy_revive':
        tone(220, 'sawtooth', 0.18, 0.13, 0, 440); tone(440, 'square', 0.12, 0.09, 0.16, 660);
        break;
      case 'cannon_wind':
        tone(120, 'sawtooth', 0.28, 0.08, 0, 240);
        break;
      case 'cannon_fire':
        noise(0.16, 0.12, 0, 320); tone(110, 'square', 0.16, 0.12, 0, 55);
        break;
      case 'bouncer_wind':
        tone(420, 'triangle', 0.12, 0.07, 0, 620);
        break;
      case 'bouncer_shoot':
        tone(620, 'square', 0.08, 0.08, 0, 300); noise(0.05, 0.04);
        break;
      case 'bouncer_bounce':
        tone(700 * pitch, 'triangle', 0.05, 0.07, 0, 420);
        break;
      case 'laser_charge':
        tone(300, 'sawtooth', 0.6, 0.08, 0, 1100);
        break;
      case 'laser_fire':
        tone(1400, 'sawtooth', 0.16, 0.12, 0, 500); noise(0.12, 0.07, 0, 2600);
        break;
      case 'shielder_cast':
        tone(520, 'triangle', 0.12, 0.08, 0, 780); tone(780, 'triangle', 0.14, 0.07, 0.1, 1040);
        break;
      case 'blinker_charge':
        tone(280, 'sine', 0.25, 0.07, 0, 520);
        break;
      case 'blinker_teleport':
        tone(880, 'square', 0.06, 0.09, 0, 220); noise(0.08, 0.06, 0, 1800);
        break;
      case 'angel_pick':
        tone(523, 'triangle', 0.12, 0.1); tone(659, 'triangle', 0.12, 0.1, 0.1); tone(784, 'triangle', 0.14, 0.1, 0.2); tone(1046, 'triangle', 0.24, 0.1, 0.32);
        break;
      case 'demon_pick':
        tone(196, 'sawtooth', 0.16, 0.12, 0, 147); tone(262, 'square', 0.16, 0.1, 0.12, 196); tone(330, 'sawtooth', 0.25, 0.11, 0.24, 165);
        break;
      default:
        tone(420, 'square', 0.05, 0.07);
    }
  }

  function setActive(active) {
    if (!ctx) return;
    if (!active) stopScheduler();
    else if (settings.music && bgmMode) startScheduler();
  }

  function dispose() {
    disposed = true;
    stopScheduler();
    bgmMode = '';
    if (ctx) {
      try { ctx.close(); } catch (error) { /* already closed */ }
      ctx = null;
    }
  }

  function getState() {
    return {
      available: Boolean(AudioCtor),
      ctx: Boolean(ctx),
      bgm: bgmMode,
      scheduler: Boolean(timer),
      sfxCount,
      lastSfx,
      music: settings.music,
      sfx: settings.sfx,
      musicVol: settings.musicVol,
      sfxVol: settings.sfxVol,
      intensity
    };
  }

  return { unlock, setBgm, setSettings, setIntensity, setActive, sfx, dispose, getState };
}

export default { createAudio };