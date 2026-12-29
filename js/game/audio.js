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
}
