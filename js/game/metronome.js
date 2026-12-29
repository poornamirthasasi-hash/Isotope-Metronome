/**
 * Interactive Metronome Mechanism
 * Manages the horizontal calibrated rail, spring-smoothed sliding pendulum weight,
 * mouse/keyboard input state, BPM mapping, target resonance locking, and the
 * swinging cyclotron pendulum arm oscillation.
 */

import { METRONOME } from './config.js';

export class MetronomeMechanism {
  /**
   * @param {import('./events.js').EventBus} events
   */
  constructor(events) {
    this.events = events;

    // Normalized position along the horizontal rail [0, 1]
    this.targetPosition = this.bpmToPosition(96);
    this.position = this.targetPosition;
    this.velocity = 0;

    // Level target BPM & effective half-life-compensated metrics
    this.targetBpm = 96;
    this.effectiveBpm = 96;
    this._externalBpmActive = false;
    this.targetPositionOnRail = this.bpmToPosition(96);
    this.isLocked = true;
    this.lockPulse = 0;

    // Pendulum arm oscillation state
    this.pendulumPhase = 0;
    this.pendulumAngle = 0;
    this.previousPendulumAngle = 0;
    this.pendulumAngularVelocity = 0;
    this.apexFlash = 0;
    this.lastSwingSign = 0;

    // Short trail buffer for smooth swinging arm glow
    /** @type {Array<{ angle: number, life: number }>} */
    this.trail = [];

    // Interaction state
    this.isDragging = false;
    this.isHovering = false;
    this.activePointerId = null;
    this.lastDetentStep = -1;
    this.detentCooldown = 0;

    // Cached rail layout (recomputed from canvas metrics each frame / hit test)
    this.rail = {
      x: 0,
      y: 0,
      width: 300,
      left: 0,
      right: 300,
      hitPaddingY: METRONOME.RAIL_HIT_PADDING_Y,
    };
  }

  /**
   * Convert a BPM value into normalized rail coordinate [0, 1].
   * @param {number} bpm
   * @returns {number}
   */
  bpmToPosition(bpm) {
    const span = METRONOME.MAX_BPM - METRONOME.MIN_BPM;
    return Math.max(0, Math.min(1, (bpm - METRONOME.MIN_BPM) / span));
  }

  /**
   * Convert normalized rail coordinate [0, 1] into BPM.
   * @param {number} pos
   * @returns {number}
   */
  positionToBpm(pos) {
    const clamped = Math.max(0, Math.min(1, pos));
    return METRONOME.MIN_BPM + clamped * (METRONOME.MAX_BPM - METRONOME.MIN_BPM);
  }

  /**
   * Effective rounded BPM accounting for weight position and optional half-life decay.
   * @returns {number}
   */
  getEffectiveBpm() {
    return this.effectiveBpm;
  }

  /**
   * Sync live decay-adjusted tempo and required rail marker from HalfLifeSystem.
   * @param {{ effectiveBpm: number, targetBpm: number, requiredWeightPosition: number }} syncData
   */
  syncFromHalfLife({ effectiveBpm, targetBpm, requiredWeightPosition }) {
    this._externalBpmActive = true;
    this.effectiveBpm = effectiveBpm;
    this.targetBpm = targetBpm;
    this.targetPositionOnRail = Math.max(0, Math.min(1, requiredWeightPosition));
  }

  /**
   * Configure the mechanism for a level's target BPM.
   * Starts slightly offset on request so the player can immediately feel tuning,
   * or aligned directly on the target resonance mark.
   * @param {number} targetBpm
   * @param {{ snapWeight?: boolean }} [options]
   */
  setLevelTarget(targetBpm, { snapWeight = true } = {}) {
    this.targetBpm = targetBpm;
    this.targetPositionOnRail = this.bpmToPosition(targetBpm);

    if (snapWeight) {
      this.targetPosition = this.targetPositionOnRail;
      this.position = this.targetPositionOnRail;
      this.velocity = 0;
    }
    this.effectiveBpm = this.positionToBpm(this.position);

    this.lastDetentStep = Math.round(this.position * 20);
    this._checkResonanceLock(false);
  }

  /**
   * Reset swing phase and interaction flags cleanly (used on Restart).
   */
  reset() {
    this.isDragging = false;
    this.activePointerId = null;
    this.velocity = 0;
    this.pendulumPhase = 0;
    this.pendulumAngle = 0;
    this.previousPendulumAngle = 0;
    this.lastSwingSign = 0;
    this.apexFlash = 0;
    this.trail.length = 0;
  }

  /**
   * Compute responsive horizontal rail geometry from current canvas metrics.
   * Positioned cleanly beneath the central cyclotron core so it never crowds the dial.
   * @param {{ width: number, height: number, cx: number, cy: number, arenaRadius: number }} metrics
   */
  updateLayout(metrics) {
    const { width, height, cx, cy, arenaRadius } = metrics;
    const railWidth = Math.max(210, Math.min(width * 0.72, arenaRadius * 2.55, 520));
    // Place comfortably inside the lower chamber / below the stator core without colliding with footer
    const desiredY = cy + arenaRadius * 1.12;
    const maxY = height - 66;
    const railY = Math.min(desiredY, maxY);

    this.rail.x = cx;
    this.rail.y = railY;
    this.rail.width = railWidth;
    this.rail.left = cx - railWidth * 0.5;
    this.rail.right = cx + railWidth * 0.5;
    this.rail.hitPaddingY = Math.max(METRONOME.RAIL_HIT_PADDING_Y, arenaRadius * 0.16);
  }

  /**
   * Check whether a canvas-space pointer position lies on the rail or sliding weight handle.
   * @param {number} px
   * @param {number} py
   * @returns {boolean}
   */
  isPointOnControl(px, py) {
    const { left, right, y, hitPaddingY } = this.rail;
    const padX = 24;
    return px >= left - padX && px <= right + padX && Math.abs(py - y) <= hitPaddingY;
  }

  /**
   * Begin dragging if the pointer touches the horizontal rail or weight handle.
   * @param {number} px
   * @param {number} py
   * @param {number} pointerId
   * @returns {boolean} True when the rail consumed the pointer event
   */
  handlePointerDown(px, py, pointerId) {
    if (!this.isPointOnControl(px, py)) return false;

    this.isDragging = true;
    this.isHovering = true;
    this.activePointerId = pointerId;
    this._setTargetFromCanvasX(px);
    return true;
  }

  /**
   * Update hover state or dragged weight position on pointer move.
   * @param {number} px
   * @param {number} py
   * @param {number} pointerId
   */
  handlePointerMove(px, py, pointerId) {
    if (this.isDragging && pointerId === this.activePointerId) {
      this._setTargetFromCanvasX(px);
      return;
    }
    this.isHovering = this.isPointOnControl(px, py);
  }

  /**
   * Release active drag when pointer lifts or cancels.
   * @param {number} pointerId
   */
  handlePointerUp(pointerId) {
    if (pointerId === this.activePointerId) {
      this.isDragging = false;
      this.activePointerId = null;
    }
  }

  /**
   * Nudge the weight smoothly via mouse wheel.
   * @param {number} deltaY
   * @param {boolean} isFine
   */
  handleWheel(deltaY, isFine = false) {
    const step = (isFine ? 0.01 : 0.025) * Math.sign(deltaY);
    // Scroll up (negative deltaY) increases BPM / slides right
    this.setTargetPosition(this.targetPosition - step);
  }

  /**
   * Set normalized target position clamped to [0, 1] and emit subtle detent ticks.
   * @param {number} nextPos
   */
  setTargetPosition(nextPos) {
    const clamped = Math.max(0, Math.min(1, nextPos));
    if (Math.abs(clamped - this.targetPosition) < 0.0001) return;
    this.targetPosition = clamped;

    const detentStep = Math.round(clamped * 20);
    if (detentStep !== this.lastDetentStep && this.detentCooldown <= 0) {
      this.lastDetentStep = detentStep;
      this.detentCooldown = 0.032;
      this.events.emit('metronome:detent', { position: clamped, bpm: this.positionToBpm(clamped) });
    }
  }

  /**
   * Advance keyboard sliding, spring-damped weight glide, resonance check,
   * and pendulum harmonic swing.
   * @param {number} dt
   * @param {{ slideDir: number, fine: boolean, isPlaying: boolean, beatPhase: number }} input
   */
  update(dt, { slideDir = 0, fine = false, isPlaying = false, beatPhase = 0 }) {
    if (this.detentCooldown > 0) {
      this.detentCooldown = Math.max(0, this.detentCooldown - dt);
    }

    // Apply continuous keyboard sliding when not overridden by mouse drag
    if (!this.isDragging && slideDir !== 0) {
      const speed =
        METRONOME.KEYBOARD_SLIDE_SPEED *
        (fine ? METRONOME.FINE_SPEED_MULTIPLIER : 1);
      this.setTargetPosition(this.targetPosition + slideDir * speed * dt);
    }

    // Critically smooth exponential approach toward target position
    const prevPos = this.position;
    const blend = 1 - Math.exp(-METRONOME.SMOOTH_DAMPING * dt);
    this.position += (this.targetPosition - this.position) * blend;
    if (Math.abs(this.targetPosition - this.position) < 0.0002) {
      this.position = this.targetPosition;
    }

    this.velocity = dt > 0 ? (this.position - prevPos) / dt : 0;

    // Keep fallback effectiveBpm aligned when running standalone without HalfLifeSystem
    if (!this._externalBpmActive) {
      this.effectiveBpm = this.positionToBpm(this.position);
    }

    // Update resonance lock glow & transition event
    this._checkResonanceLock(true);
    if (this.lockPulse > 0) {
      this.lockPulse = Math.max(0, this.lockPulse - dt * 1.9);
    }

    // Swing the physical cyclotron pendulum arm synced to the weight's effective BPM
    const effectiveBpm = this.getEffectiveBpm();
    const beatsPerSecond = effectiveBpm / 60;
    // One full back-and-forth cycle spans 2 beats (so each reversal hits a beat apex!)
    this.previousPendulumAngle = this.pendulumAngle;
    this.pendulumPhase = (this.pendulumPhase + dt * beatsPerSecond * Math.PI) % (Math.PI * 2);

    const swingAmp = METRONOME.PENDULUM_MAX_ANGLE * (isPlaying ? 1 : 0.72);
    this.pendulumAngle = Math.sin(this.pendulumPhase) * swingAmp;
    this.pendulumAngularVelocity =
      dt > 0 ? (this.pendulumAngle - this.previousPendulumAngle) / dt : 0;

    // Flash softly when the pendulum reaches either swing reversal apex
    const swingSign = Math.cos(this.pendulumPhase) >= 0 ? 1 : -1;
    if (this.lastSwingSign !== 0 && swingSign !== this.lastSwingSign) {
      this.apexFlash = 1;
    }
    this.lastSwingSign = swingSign;
    if (this.apexFlash > 0) {
      this.apexFlash = Math.max(0, this.apexFlash - dt * 3.4);
    }

    // Update soft angular trail for the pendulum arm
    this.trail.unshift({ angle: this.pendulumAngle, life: 1 });
    for (let i = this.trail.length - 1; i >= 0; i -= 1) {
      this.trail[i].life -= dt * 5.2;
      if (this.trail[i].life <= 0) {
        this.trail.splice(i, 1);
      }
    }
    if (this.trail.length > 14) {
      this.trail.length = 14;
    }

    // Subtle coupling pulse when locked & playing
    if (this.isLocked && isPlaying && beatPhase < 0.08) {
      this.apexFlash = Math.max(this.apexFlash, 0.55);
    }
  }

  /**
   * Pixel coordinates of the sliding weight center on the rail.
   * @returns {{ x: number, y: number }}
   */
  getWeightCenter() {
    return {
      x: this.rail.left + this.position * this.rail.width,
      y: this.rail.y,
    };
  }

  /**
   * Pixel coordinates of the level's target BPM notch along the rail.
   * @returns {{ x: number, y: number }}
   */
  getTargetCenter() {
    return {
      x: this.rail.left + this.targetPositionOnRail * this.rail.width,
      y: this.rail.y,
    };
  }

  _setTargetFromCanvasX(px) {
    const normalized = (px - this.rail.left) / Math.max(1, this.rail.width);
    this.setTargetPosition(normalized);
  }

  _checkResonanceLock(emitEvent) {
    const diff = Math.abs(this.getEffectiveBpm() - this.targetBpm);
    const nowLocked = diff <= METRONOME.RESONANCE_TOLERANCE_BPM;

    if (nowLocked && !this.isLocked) {
      this.lockPulse = 1;
      if (emitEvent) {
        this.events.emit('metronome:locked', { bpm: this.targetBpm });
      }
    }
    this.isLocked = nowLocked;
  }
}
