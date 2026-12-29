/**
 * Core Game Engine
 * Drives the requestAnimationFrame loop, metronome timing clock, and update/render callbacks.
 */

import { GAME_STATES, TIMING } from './config.js';

export class GameEngine {
  /**
   * @param {object} options
   * @param {object} options.state
   * @param {import('./events.js').EventBus} options.events
   * @param {(dt: number, state: object) => void} [options.onUpdate]
   * @param {(state: object, beatPhase: number) => void} [options.onRender]
   */
  constructor({ state, events, onUpdate, onRender }) {
    this.state = state;
    this.events = events;
    this.onUpdate = onUpdate;
    this.onRender = onRender;

    this._rafId = null;
    this._lastTimestamp = 0;
    this._fpsFrames = 0;
    this._fpsTimer = 0;

    this._loop = this._loop.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);
  }

  /**
   * Start the animation loop.
   */
  start() {
    if (this._rafId !== null) return;
    document.addEventListener('visibilitychange', this._onVisibilityChange);
    this._lastTimestamp = performance.now();
    this._rafId = requestAnimationFrame(this._loop);
  }

  /**
   * Stop the animation loop.
   */
  stop() {
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  /**
   * Reset delta clock when returning to a hidden tab to prevent visual jumps.
   */
  _onVisibilityChange() {
    if (!document.hidden) {
      this._lastTimestamp = performance.now();
    }
  }

  /**
   * Main frame tick.
   * @param {number} timestamp
   */
  _loop(timestamp) {
    const rawDelta = (timestamp - this._lastTimestamp) / 1000;
    this._lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDelta, 0), TIMING.MAX_DELTA);

    this._updateFps(dt);
    this.state.elapsedTime += dt;

    if (this.state.mode === GAME_STATES.PLAYING) {
      this._updateMetronome(dt);
    }

    const beatPhase = this._computeBeatPhase();
    if (this.onUpdate) {
      this.onUpdate(dt, this.state, beatPhase);
    }

    if (this.onRender) {
      this.onRender(this.state, beatPhase);
    }

    this._rafId = requestAnimationFrame(this._loop);
  }

  /**
   * Advance the metronome clock during active gameplay.
   * @param {number} dt
   */
  _updateMetronome(dt) {
    this.state.sessionTime += dt;
    this.state.beatAccumulator += dt;

    while (this.state.beatAccumulator >= this.state.beatDuration) {
      this.state.beatAccumulator -= this.state.beatDuration;
      this.state.totalBeats += 1;
      this.state.beatIndex = (this.state.totalBeats - 1) % this.state.beatsPerMeasure;

      const isAccent = this.state.beatIndex === 0;
      this.events.emit('metronome:beat', {
        beatIndex: this.state.beatIndex,
        totalBeats: this.state.totalBeats,
        isAccent,
      });

      if (this.state.targetBeats > 0 && this.state.totalBeats >= this.state.targetBeats) {
        this.events.emit('level:complete', {
          levelId: this.state.levelId,
          levelName: this.state.levelName,
          score: this.state.score,
        });
        break;
      }
    }
  }

  /**
   * Normalized [0, 1) phase within the current beat.
   * Drives a calm ambient pulse while on the title screen.
   * @returns {number}
   */
  _computeBeatPhase() {
    if (this.state.mode === GAME_STATES.PLAYING) {
      return (this.state.beatAccumulator / this.state.beatDuration) % 1;
    }
    if (this.state.mode === GAME_STATES.PAUSED) {
      return (this.state.beatAccumulator / this.state.beatDuration) % 1;
    }
    // Gentle idle preview pulse on Title / Complete screens
    return (this.state.elapsedTime / this.state.beatDuration) % 1;
  }

  /**
   * Track smoothed FPS for the optional debug overlay.
   * @param {number} dt
   */
  _updateFps(dt) {
    this._fpsFrames += 1;
    this._fpsTimer += dt;
    if (this._fpsTimer >= 0.5) {
      this.state.fps = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsFrames = 0;
      this._fpsTimer = 0;
    }
  }
}
