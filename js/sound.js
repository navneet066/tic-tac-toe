/**
 * Tic-Tac-Pop! Synthesized Sound Effects & Haptics Engine
 * Zero external audio files — crisp Web Audio API tones + Capacitor-ready haptics hook.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  haptic(pattern = 12) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore on unsupported browsers
    }
  }

  _tone({ freq = 440, endFreq = null, type = 'sine', duration = 0.12, gain = 0.14, delay = 0 }) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPop(player = 'X', combo = 0) {
    this.haptic(14);
    const base = player === 'X' ? 460 : 370;
    const pitchBoost = Math.min(combo, 6) * 28;
    this._tone({
      freq: base + pitchBoost,
      endFreq: (base + pitchBoost) * 1.42,
      type: 'triangle',
      duration: 0.11,
      gain: 0.18,
    });
    this._tone({
      freq: (base + pitchBoost) * 1.5,
      endFreq: (base + pitchBoost) * 1.9,
      type: 'sine',
      duration: 0.08,
      gain: 0.09,
      delay: 0.02,
    });
  }

  playTap() {
    this.haptic(8);
    this._tone({ freq: 520, endFreq: 680, type: 'sine', duration: 0.055, gain: 0.09 });
  }

  playVanish() {
    this._tone({ freq: 540, endFreq: 240, type: 'sine', duration: 0.16, gain: 0.09 });
  }

  playBomb() {
    this.haptic([24, 30, 36]);
    this._tone({ freq: 190, endFreq: 42, type: 'sawtooth', duration: 0.28, gain: 0.2 });
    this._tone({ freq: 110, endFreq: 32, type: 'triangle', duration: 0.32, gain: 0.22, delay: 0.02 });
  }

  playSwap() {
    this.haptic([12, 24, 16]);
    this._tone({ freq: 340, endFreq: 660, type: 'triangle', duration: 0.12, gain: 0.15 });
    this._tone({ freq: 660, endFreq: 420, type: 'triangle', duration: 0.14, gain: 0.15, delay: 0.1 });
  }

  playShield() {
    this.haptic(16);
    this._tone({ freq: 523.25, endFreq: 783.99, type: 'sine', duration: 0.16, gain: 0.14 });
    this._tone({ freq: 1046.5, endFreq: 1174.66, type: 'triangle', duration: 0.18, gain: 0.1, delay: 0.06 });
  }

  playTick(urgent = false) {
    this._tone({
      freq: urgent ? 880 : 620,
      endFreq: urgent ? 760 : 540,
      type: 'sine',
      duration: 0.045,
      gain: urgent ? 0.1 : 0.05,
    });
  }

  playWin() {
    this.haptic([20, 40, 20, 40, 45]);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._tone({
        freq,
        endFreq: freq * 1.01,
        type: i === notes.length - 1 ? 'triangle' : 'sine',
        duration: i === notes.length - 1 ? 0.38 : 0.16,
        gain: 0.16,
        delay: i * 0.08,
      });
    });
  }

  playLose() {
    this.haptic([30, 50, 30]);
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      this._tone({
        freq,
        endFreq: freq * 0.96,
        type: 'triangle',
        duration: i === notes.length - 1 ? 0.34 : 0.14,
        gain: 0.14,
        delay: i * 0.1,
      });
    });
  }

  playDraw() {
    this.haptic([15, 30, 15]);
    this._tone({ freq: 440, type: 'triangle', duration: 0.12, gain: 0.12 });
    this._tone({ freq: 440, type: 'triangle', duration: 0.18, gain: 0.12, delay: 0.14 });
  }

  playTrophy() {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, i) => {
      this._tone({ freq, type: 'sine', duration: 0.2, gain: 0.13, delay: i * 0.065 });
    });
  }
}

export const sound = new SoundEngine();
