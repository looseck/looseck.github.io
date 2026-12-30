/* --------------------------------------------------------------------------
   Shared synth engine for 乱数游艺厅 (arcade-only, zero audio assets).
   Every cue is synthesized on the fly with Web Audio; the AudioContext is
   only created after the first user gesture and closed when the arcade
   unmounts. Mute state persists in localStorage under mod-rng-sound-v1.
   -------------------------------------------------------------------------- */

import { readJSON, writeJSON } from '../../../shared/storage.js';

const SOUND_KEY = 'mod-rng-sound-v1';

/* A tiny pentatonic-ish scale used by ball / order / result cues. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5, 1174.66];

function safeFreq(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 440;
  return Math.min(12000, Math.max(20, num));
}

export function createSfx() {
  let muted = readJSON(SOUND_KEY, false) === true;
  let disposed = false;
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  const voices = new Set();
  const abort = new AbortController();

  function track(source) {
    voices.add(source);
    const forget = () => voices.delete(source);
    if (typeof source.addEventListener === 'function') {
      source.addEventListener('ended', forget, { once: true });
    } else {
      source.onended = forget;
    }
  }

  function stopAll() {
    [...voices].forEach((source) => {
      try {
        source.stop();
      } catch {}
    });
    voices.clear();
  }

  function ensureContext() {
    if (disposed || muted) return null;
    try {
      if (!ctx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = 0.55;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -16;
          comp.knee.value = 18;
          comp.ratio.value = 5;
          comp.attack.value = 0.003;
          comp.release.value = 0.18;
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch {
      ctx = null;
      master = null;
      noiseBuffer = null;
      return null;
    }
  }

  function unlock() {
    ensureContext();
  }

  function getNoise(c) {
    if (!noiseBuffer) {
      const length = Math.max(1, Math.floor(c.sampleRate * 0.6));
      noiseBuffer = c.createBuffer(1, length, c.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  function tone({ freq, endFreq, type = 'sine', dur = 0.12, gain = 0.06, delay = 0, attack = 0.005 }) {
    const c = ensureContext();
    if (!c) return;
    try {
      const t0 = c.currentTime + Math.max(0, delay);
      const osc = c.createOscillator();
      const g = c.createGain();
      const startFreq = safeFreq(freq);
      const length = Math.max(0.018, dur);
      const atk = Math.max(0.002, Math.min(attack, length * 0.45));
      const peak = Math.max(0.0002, gain);
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, t0);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(safeFreq(endFreq), t0 + length);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + length + 0.035);
      track(osc);
    } catch {}
  }

  function noise({ dur = 0.08, gain = 0.05, delay = 0, filter = 'bandpass', freq = 1200, freqEnd = null, q = 1, attack = 0.004 }) {
    const c = ensureContext();
    if (!c) return;
    try {
      const t0 = c.currentTime + Math.max(0, delay);
      const length = Math.max(0.02, dur);
      const atk = Math.max(0.002, Math.min(attack, length * 0.45));
      const src = c.createBufferSource();
      src.buffer = getNoise(c);
      const biquad = c.createBiquadFilter();
      biquad.type = filter;
      biquad.Q.value = q;
      biquad.frequency.setValueAtTime(safeFreq(freq), t0);
      if (freqEnd) biquad.frequency.exponentialRampToValueAtTime(safeFreq(freqEnd), t0 + length);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
      src.connect(biquad);
      biquad.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + length + 0.035);
      track(src);
    } catch {}
  }

  function beep(freq, delay = 0, dur = 0.09, gain = 0.05, type = 'triangle') {
    tone({ freq, type, dur, gain, delay, endFreq: freq * 0.96 });
  }

  function arpeggio(freqs, { step = 0.075, dur = 0.18, gain = 0.055, type = 'triangle', delay = 0 } = {}) {
    freqs.forEach((freq, index) => {
      tone({ freq, type, dur, gain, delay: delay + index * step });
    });
  }

  function play(cue, options = {}) {
    if (disposed || muted || document.hidden) return;
    const c = ensureContext();
    if (!c) return;
    const opt = options && typeof options === 'object' ? options : {};
    const delay = Number.isFinite(Number(opt.delay)) ? Math.max(0, Number(opt.delay)) : 0;
    const pitch = Number.isFinite(Number(opt.pitch)) && Number(opt.pitch) > 0 ? Number(opt.pitch) : 1;
    const level = Number.isFinite(Number(opt.gain)) && Number(opt.gain) > 0 ? Number(opt.gain) : 1;

    switch (cue) {
      /* ---- Shared UI ---- */
      case 'ui':
      case 'tap':
        tone({ freq: 640 * pitch, endFreq: 520 * pitch, type: 'triangle', dur: 0.04, gain: 0.05 * level, delay, attack: 0.003 });
        break;
      case 'open':
        tone({ freq: 420 * pitch, endFreq: 760 * pitch, type: 'triangle', dur: 0.11, gain: 0.065 * level, delay });
        noise({ dur: 0.03, gain: 0.035 * level, filter: 'bandpass', freq: 1800, q: 1.2, delay });
        break;
      case 'back':
        tone({ freq: 580 * pitch, endFreq: 360 * pitch, type: 'triangle', dur: 0.09, gain: 0.05 * level, delay });
        break;
      case 'toggleOn':
        beep(660 * pitch, delay, 0.085, 0.048 * level, 'triangle');
        beep(990 * pitch, delay + 0.065, 0.1, 0.045 * level, 'sine');
        break;
      case 'copyOk':
        beep(880 * pitch, delay, 0.055, 0.044 * level, 'sine');
        beep(1318.5 * pitch, delay + 0.06, 0.07, 0.04 * level, 'sine');
        break;

      /* ---- Slot / lever ---- */
      case 'lever':
        tone({ freq: 180 * pitch, endFreq: 95 * pitch, type: 'square', dur: 0.07, gain: 0.06 * level, delay });
        noise({ dur: 0.026, gain: 0.055 * level, filter: 'bandpass', freq: 1600, q: 1.2, delay });
        break;
      case 'tick':
        tone({ freq: 1060 * pitch, endFreq: 760 * pitch, type: 'triangle', dur: 0.026, gain: 0.032 * level, delay, attack: 0.002 });
        break;
      case 'reelStop':
        tone({ freq: 260 * pitch, endFreq: 118 * pitch, type: 'triangle', dur: 0.11, gain: 0.12 * level, delay });
        noise({ dur: 0.035, gain: 0.055 * level, filter: 'lowpass', freq: 900, q: 0.8, delay });
        break;
      case 'dishWin':
        arpeggio([783.99, 987.77, 1318.5, 1567.98], { step: 0.068, dur: 0.17, gain: 0.055 * level, delay });
        tone({ freq: 3135.96, type: 'sine', dur: 0.2, gain: 0.018 * level, delay: delay + 0.2 });
        break;

      /* ---- Fate wheel ---- */
      case 'wheelTicks': {
        const duration = Number.isFinite(Number(opt.duration)) ? Math.max(0.2, Number(opt.duration)) : 1.4;
        const count = Math.min(28, Math.max(8, Math.round(Number(opt.count) || 20)));
        for (let i = 1; i <= count; i += 1) {
          const p = i / count;
          // Ease-out spread: clicks start dense and slow down toward the stop.
          const at = delay + 0.04 + (1 - Math.pow(1 - p, 2.4)) * duration * 0.9;
          tone({
            freq: 1300 * pitch * (1 - 0.12 * p),
            endFreq: 900 * pitch * (1 - 0.12 * p),
            type: 'triangle',
            dur: 0.022,
            gain: 0.03 * level,
            delay: at,
            attack: 0.002
          });
        }
        break;
      }
      case 'wheelStop':
        tone({ freq: 196 * pitch, endFreq: 130 * pitch, type: 'triangle', dur: 0.16, gain: 0.085 * level, delay });
        tone({ freq: 783.99 * pitch, type: 'sine', dur: 0.22, gain: 0.055 * level, delay: delay + 0.03 });
        tone({ freq: 1174.66 * pitch, type: 'sine', dur: 0.32, gain: 0.055 * level, delay: delay + 0.11 });
        tone({ freq: 1567.98 * pitch, type: 'sine', dur: 0.26, gain: 0.022 * level, delay: delay + 0.19 });
        break;

      /* ---- Daily fortune ---- */
      case 'fortuneDraw':
        noise({ dur: 0.3, gain: 0.05 * level, filter: 'bandpass', freq: 380, freqEnd: 2400, q: 1.3, delay });
        tone({ freq: 330 * pitch, endFreq: 660 * pitch, type: 'triangle', dur: 0.2, gain: 0.032 * level, delay: delay + 0.02 });
        break;
      case 'fortuneReveal': {
        const levelName = typeof opt.level === 'string' ? opt.level : '';
        tone({ freq: 170 * pitch, endFreq: 100 * pitch, type: 'triangle', dur: 0.12, gain: 0.075 * level, delay: delay + 0.02 });
        if (levelName === '大吉') {
          arpeggio([523.25, 659.25, 783.99, 1046.5], { step: 0.08, dur: 0.24, gain: 0.062 * level, delay });
          tone({ freq: 1567.98 * pitch, type: 'sine', dur: 0.34, gain: 0.022 * level, delay: delay + 0.24 });
        } else if (levelName === '中吉') {
          arpeggio([523.25, 659.25, 783.99], { step: 0.09, dur: 0.22, gain: 0.058 * level, delay });
        } else if (levelName === '小吉') {
          arpeggio([523.25, 659.25], { step: 0.1, dur: 0.2, gain: 0.052 * level, delay });
        } else {
          tone({ freq: 392 * pitch, type: 'triangle', dur: 0.26, gain: 0.05 * level, delay });
          tone({ freq: 293.66 * pitch, type: 'sine', dur: 0.3, gain: 0.03 * level, delay: delay + 0.08 });
        }
        break;
      }

      /* ---- Dice & coin ---- */
      case 'diceShake': {
        const beats = [0, 0.055, 0.12, 0.19, 0.265, 0.34];
        beats.forEach((beat, index) => {
          const p = 1 - index * 0.035;
          noise({ dur: 0.028, gain: 0.05 * level, filter: 'bandpass', freq: 1250 * p, q: 1.15, delay: delay + beat });
          tone({ freq: 320 * p, endFreq: 210 * p, type: 'triangle', dur: 0.026, gain: 0.04 * level, delay: delay + beat });
        });
        break;
      }
      case 'diceLand':
        tone({ freq: 220 * pitch, endFreq: 108 * pitch, type: 'triangle', dur: 0.11, gain: 0.12 * level, delay });
        noise({ dur: 0.04, gain: 0.065 * level, filter: 'lowpass', freq: 1100, q: 0.8, delay });
        tone({ freq: 760 * pitch, endFreq: 520 * pitch, type: 'triangle', dur: 0.03, gain: 0.03 * level, delay: delay + 0.01 });
        break;
      case 'coinFlip':
        tone({ freq: 1320 * pitch, endFreq: 1760 * pitch, type: 'sine', dur: 0.13, gain: 0.032 * level, delay });
        noise({ dur: 0.4, gain: 0.032 * level, filter: 'bandpass', freq: 600, freqEnd: 2400, q: 1.4, delay });
        tone({ freq: 1760 * pitch, type: 'sine', dur: 0.09, gain: 0.022 * level, delay: delay + 0.26 });
        break;
      case 'coinLand': {
        const heads = opt.side === 'heads';
        const base = (heads ? 1567.98 : 1174.66) * pitch;
        tone({ freq: base, type: 'sine', dur: 0.34, gain: 0.07 * level, delay });
        tone({ freq: base * 1.5, type: 'sine', dur: 0.25, gain: 0.03 * level, delay: delay + 0.012 });
        tone({ freq: base * 2, type: 'sine', dur: 0.18, gain: 0.016 * level, delay: delay + 0.024 });
        if (!heads) {
          tone({ freq: 150 * pitch, endFreq: 95 * pitch, type: 'triangle', dur: 0.09, gain: 0.075 * level, delay });
        }
        break;
      }

      /* ---- Lucky pick ---- */
      case 'ballDropBatch': {
        const count = Math.min(12, Math.max(1, Math.round(Number(opt.count) || 7)));
        const stagger = Number.isFinite(Number(opt.stagger)) ? Math.min(0.12, Math.max(0.01, Number(opt.stagger))) : 0.03;
        for (let i = 0; i < count; i += 1) {
          const note = SCALE[i % SCALE.length] * pitch;
          tone({ freq: note, endFreq: note * 0.92, type: 'triangle', dur: 0.12, gain: 0.05 * level, delay: delay + i * stagger + 0.015 });
          noise({ dur: 0.018, gain: 0.024 * level, filter: 'bandpass', freq: 2200, q: 1.4, delay: delay + i * stagger + 0.015 });
        }
        const end = delay + (count - 1) * stagger + 0.26;
        tone({ freq: 1046.5 * pitch, type: 'sine', dur: 0.28, gain: 0.052 * level, delay: end });
        tone({ freq: 1318.5 * pitch, type: 'sine', dur: 0.32, gain: 0.048 * level, delay: end + 0.07 });
        break;
      }
      case 'ballDone':
        arpeggio([783.99, 1046.5, 1318.5], { step: 0.07, dur: 0.24, gain: 0.055 * level, delay });
        break;

      /* ---- Team shuffle ---- */
      case 'shuffleStart':
        tone({ freq: 420 * pitch, endFreq: 640 * pitch, type: 'triangle', dur: 0.09, gain: 0.042 * level, delay });
        noise({ dur: 0.16, gain: 0.032 * level, filter: 'bandpass', freq: 900, freqEnd: 1500, q: 1.2, delay });
        break;
      case 'pickReveal':
        tone({ freq: 880 * pitch, type: 'triangle', dur: 0.16, gain: 0.065 * level, delay });
        tone({ freq: 1318.5 * pitch, type: 'sine', dur: 0.28, gain: 0.058 * level, delay: delay + 0.07 });
        tone({ freq: 1760 * pitch, type: 'sine', dur: 0.2, gain: 0.025 * level, delay: delay + 0.15 });
        break;
      case 'teamReveal': {
        const count = Math.min(10, Math.max(1, Math.round(Number(opt.count) || 2)));
        const notes = [392, 523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < count; i += 1) {
          tone({ freq: notes[i % notes.length] * pitch, type: 'triangle', dur: 0.13, gain: 0.048 * level, delay: delay + i * 0.04 });
        }
        tone({ freq: 1046.5 * pitch, type: 'sine', dur: 0.24, gain: 0.04 * level, delay: delay + count * 0.04 + 0.02 });
        break;
      }
      case 'orderReveal': {
        const count = Math.min(8, Math.max(1, Math.round(Number(opt.count) || 2)));
        for (let i = 0; i < count; i += 1) {
          tone({ freq: SCALE[i % SCALE.length] * 0.75 * pitch, type: 'triangle', dur: 0.13, gain: 0.045 * level, delay: delay + i * 0.03 });
        }
        tone({ freq: SCALE[Math.min(count - 1, SCALE.length - 1)] * 1.5 * pitch, type: 'sine', dur: 0.22, gain: 0.04 * level, delay: delay + (count - 1) * 0.03 + 0.06 });
        break;
      }

      /* ---- Dark kitchen ---- */
      case 'kitchenStart':
        tone({ freq: 150 * pitch, endFreq: 92 * pitch, type: 'square', dur: 0.07, gain: 0.05 * level, delay });
        noise({ dur: 0.42, gain: 0.032 * level, filter: 'bandpass', freq: 1900, freqEnd: 850, q: 0.7, delay: delay + 0.03 });
        noise({ dur: 0.3, gain: 0.02 * level, filter: 'bandpass', freq: 1200, freqEnd: 1600, q: 0.8, delay: delay + 0.32 });
        break;
      case 'kitchenDish': {
        const danger = Math.min(5, Math.max(1, Math.round(Number(opt.level) || 1)));
        tone({ freq: 190 * pitch, endFreq: 110 * pitch, type: 'triangle', dur: 0.12, gain: 0.1 * level, delay });
        if (danger <= 2) {
          tone({ freq: 330, endFreq: 540, type: 'sine', dur: 0.12, gain: 0.055 * level, delay: delay + 0.06 });
          tone({ freq: 540, endFreq: 390, type: 'sine', dur: 0.14, gain: 0.048 * level, delay: delay + 0.17 });
          tone({ freq: 720, endFreq: 980, type: 'sine', dur: 0.07, gain: 0.032 * level, delay: delay + (danger === 1 ? 0.3 : 0.24) });
        } else if (danger === 3) {
          tone({ freq: 440, endFreq: 330, type: 'triangle', dur: 0.18, gain: 0.052 * level, delay: delay + 0.07 });
          tone({ freq: 370, endFreq: 277, type: 'triangle', dur: 0.2, gain: 0.048 * level, delay: delay + 0.2 });
        } else if (danger === 4) {
          tone({ freq: 110, type: 'sawtooth', dur: 0.38, gain: 0.04 * level, delay: delay + 0.06 });
          tone({ freq: 116.5, type: 'square', dur: 0.38, gain: 0.025 * level, delay: delay + 0.06 });
          tone({ freq: 330, endFreq: 220, type: 'triangle', dur: 0.22, gain: 0.045 * level, delay: delay + 0.08 });
        } else {
          tone({ freq: 196, type: 'sawtooth', dur: 0.16, gain: 0.052 * level, delay: delay + 0.07 });
          tone({ freq: 185, type: 'sawtooth', dur: 0.16, gain: 0.052 * level, delay: delay + 0.25 });
          tone({ freq: 155.56, endFreq: 116.54, type: 'sawtooth', dur: 0.5, gain: 0.06 * level, delay: delay + 0.43 });
          tone({ freq: 77.78, type: 'triangle', dur: 0.52, gain: 0.075 * level, delay: delay + 0.43 });
          noise({ dur: 0.24, gain: 0.025 * level, filter: 'bandpass', freq: 520, freqEnd: 260, q: 1.1, delay: delay + 0.45 });
        }
        break;
      }

      /* ---- Worker energy converter ---- */
      case 'alarm':
        for (let i = 0; i < 3; i += 1) {
          const at = delay + i * 0.18;
          tone({ freq: (i % 2 === 0 ? 784 : 622) * pitch, type: 'square', dur: 0.1, gain: 0.032 * level, delay: at });
          tone({ freq: (i % 2 === 0 ? 988 : 740) * pitch, type: 'triangle', dur: 0.09, gain: 0.045 * level, delay: at + 0.005 });
        }
        break;
      case 'stamp':
        tone({ freq: 150 * pitch, endFreq: 64 * pitch, type: 'triangle', dur: 0.16, gain: 0.14 * level, delay });
        noise({ dur: 0.09, gain: 0.075 * level, filter: 'lowpass', freq: 520, q: 0.8, delay: delay + 0.01 });
        tone({ freq: 320 * pitch, type: 'sine', dur: 0.05, gain: 0.03 * level, delay: delay + 0.02 });
        break;

      default:
        break;
    }
  }

  function setMuted(next) {
    const value = Boolean(next);
    if (value === muted) return muted;
    muted = value;
    writeJSON(SOUND_KEY, muted);
    if (muted) {
      stopAll();
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    } else {
      ensureContext();
    }
    return muted;
  }

  function suspendForHidden() {
    stopAll();
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspendForHidden();
  }, { signal: abort.signal });

  function destroy() {
    if (disposed) return;
    disposed = true;
    stopAll();
    abort.abort();
    try {
      if (ctx && typeof ctx.close === 'function') ctx.close().catch(() => {});
    } catch {}
    ctx = null;
    master = null;
    noiseBuffer = null;
  }

  return {
    unlock,
    play,
    stopAll,
    setMuted,
    isMuted: () => muted,
    destroy
  };
}