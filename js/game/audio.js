/**
 * Web Audio API Sound Engine (Foundation)
 * Synthesizes clean metronome ticks and feedback chimes with zero external files.
 * Replace or extend methods with sample playback from /assets/audio/ as needed.
 */

export class AudioEngine {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    this.muted = false;
  }

  /**
   * Lazily create or resume the AudioContext on a user gesture.
   */
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  /**
   * Enable or mute all synthesized audio.
   * @param {boolean} isMuted
   */
  setMuted(isMuted) {
    this.muted = Boolean(isMuted);
  }

  /**
   * Play a metronome tick.
   * @param {boolean} [isAccent=false] Emphasize the downbeat of a measure.
   */
  playTick(isAccent = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isAccent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isAccent ? 880 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(isAccent ? 440 : 260, now + 0.055);

    gain.gain.setValueAtTime(isAccent ? 0.16 : 0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.075);
  }

  /**
   * Play a short harmonic tone corresponding to player input accuracy.
   * @param {'PERFECT' | 'GOOD' | 'DRIFT'} judgement
   */
  playFeedback(judgement) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const frequencyMap = {
      PERFECT: 1046.5,
      GOOD: 784.0,
      DRIFT: 246.9,
    };

    osc.type = judgement === 'DRIFT' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(frequencyMap[judgement] ?? 520, now);

    gain.gain.setValueAtTime(judgement === 'DRIFT' ? 0.05 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * Play a soft mechanical rail detent click as the player slides the pendulum weight.
   * @param {number} [normalizedPos=0.5]
   */
  playDetent(normalizedPos = 0.5) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const baseFreq = 320 + Math.max(0, Math.min(1, normalizedPos)) * 340;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.6, now + 0.024);

    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.03);
  }

  /**
   * Play a subtle resonant harmonic chime when the sliding weight locks onto target BPM.
   */
  playLock() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(659.25, now);
    osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.09);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.17);
  }

  /**
   * Start a subtle ambient cyclotron laboratory drone pad.
   */
  startMusic() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (this._musicGain) return;

    const now = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 1.2);

    const oscA = this.ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(55, now); // Low A1 hum

    const oscB = this.ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(110, now); // A2 harmonic

    const oscC = this.ctx.createOscillator();
    oscC.type = 'sine';
    oscC.frequency.setValueAtTime(164.81, now); // E3 fifth

    oscA.connect(filter);
    oscB.connect(filter);
    oscC.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    oscA.start(now);
    oscB.start(now);
    oscC.start(now);

    this._musicNodes = [oscA, oscB, oscC];
    this._musicGain = gain;
  }

  /**
   * Smoothly fade out and stop the ambient drone pad.
   */
  stopMusic() {
    if (!this._musicGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const gain = this._musicGain;
    const nodes = this._musicNodes || [];
    this._musicGain = null;
    this._musicNodes = null;

    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      nodes.forEach((n) => {
        try {
          n.stop(now + 0.5);
        } catch {
          // Ignore already stopped oscillators
        }
      });
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Play a crisp futuristic UI button click.
   */
  playButton() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.045);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /**
   * Play a delicate descending particle decay shimmer.
   */
  playDecay() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.12);
    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * Play an uplifting two-note resonance chime on platform synchronization.
   */
  playSyncSuccess() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.055;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }
}
