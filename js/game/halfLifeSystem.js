/**
 * Half-Life Metronome & Platform Cadence System
 *
 * Models radioactive isotope decay on one or more metronomes:
 *   N(t) = N0 * 2^(-t / T_half)
 *
 * As an isotope decays over time, its natural oscillation period stretches:
 *   T_eff(t, w) = T_base(w) * (1 + driftAmount * (1 - N(t)))
 *
 * Players slide the pendulum weight along the horizontal rail (changing w in [0, 1])
 * or step the adjustable tempo value to keep the metronome's effective cadence locked
 * onto the level's target platform cadence.
 */

const DEFAULT_MIN_BPM = 60;
const DEFAULT_MAX_BPM = 160;
const LOCK_TOLERANCE_BPM = 2.5;
const NEAR_TOLERANCE_BPM = 10;

export class HalfLifeMetronome {
  /**
   * @param {object} config
   * @param {string} config.id
   * @param {string} [config.label]
   * @param {number} [config.minBpm]
   * @param {number} [config.maxBpm]
   * @param {number} config.targetBpm Target cadence BPM this metronome should match
   * @param {number} [config.halfLife] Half-life duration in seconds (> 0)
   * @param {number} [config.driftAmount] Maximum fractional period drift as isotope decays (0..1)
   * @param {number} [config.initialWeightPosition] Normalized rail position [0, 1]
   */
  constructor({
    id,
    label = id,
    minBpm = DEFAULT_MIN_BPM,
    maxBpm = DEFAULT_MAX_BPM,
    targetBpm,
    halfLife = 24,
    driftAmount = 0.28,
    initialWeightPosition = null,
  }) {
    this.id = id;
    this.label = label;
    this.minBpm = minBpm;
    this.maxBpm = Math.max(minBpm + 10, maxBpm);
    this.targetBpm = targetBpm;
    this.halfLife = Math.max(4, halfLife);
    this.driftAmount = Math.max(0, Math.min(0.85, driftAmount));

    // Elapsed decay clock (seconds); reduced slightly when the player lands PERFECT pulses
    this.age = 0;
    this.remainingFraction = 1;

    // External ambient temperature period multiplier (1 = neutral, >1 expansion, <1 contraction)
    this.thermalFactor = 1;

    // Weight position [0, 1] controls base tempo prior to decay drift
    this.weightPosition =
      initialWeightPosition === null
        ? this.bpmToWeightPosition(targetBpm)
        : Math.max(0, Math.min(1, initialWeightPosition));

    // Oscillator phase [0, 1) advancing at 1 / effectivePeriod per second
    this.phase = 0;
    this.cycleCount = 0;
    this.platformToggle = false;
  }

  /**
   * Convert a base BPM value to a normalized rail coordinate [0, 1].
   * @param {number} bpm
   * @returns {number}
   */
  bpmToWeightPosition(bpm) {
    return Math.max(0, Math.min(1, (bpm - this.minBpm) / (this.maxBpm - this.minBpm)));
  }

  /**
   * Convert a normalized rail coordinate [0, 1] to un-drifted base BPM.
   * @param {number} weightPos
   * @returns {number}
   */
  weightPositionToBaseBpm(weightPos) {
    const clamped = Math.max(0, Math.min(1, weightPos));
    return this.minBpm + clamped * (this.maxBpm - this.minBpm);
  }

  /**
   * Un-drifted base period (seconds) determined purely by weight position.
   * @param {number} [weightPos]
   * @returns {number}
   */
  getBasePeriod(weightPos = this.weightPosition) {
    const baseBpm = this.weightPositionToBaseBpm(weightPos);
    return 60 / baseBpm;
  }

  /**
   * Current decay drift multiplier (>= 1). Approaches (1 + driftAmount) as N(t) -> 0.
   * @returns {number}
   */
  getDriftFactor() {
    const decayProgress = 1 - this.remainingFraction;
    return 1 + this.driftAmount * decayProgress;
  }

  /**
   * Effective oscillation period (seconds) combining weight position, half-life decay,
   * and ambient laboratory temperature expansion/contraction.
   * @returns {number}
   */
  getEffectivePeriod() {
    return this.getBasePeriod(this.weightPosition) * this.getDriftFactor() * this.thermalFactor;
  }

  /**
   * Apply ambient thermal expansion/contraction period multiplier.
   * @param {number} factor (> 1 slows oscillation during EXPANSION, < 1 speeds up during CONTRACTION)
   */
  setThermalFactor(factor) {
    this.thermalFactor = Math.max(0.5, Math.min(1.8, factor));
  }

  /**
   * Effective oscillation frequency (Hz = cycles per second).
   * @returns {number}
   */
  getEffectiveFrequencyHz() {
    return 1 / this.getEffectivePeriod();
  }

  /**
   * Effective tempo (BPM) after applying current isotope half-life decay.
   * @returns {number}
   */
  getEffectiveBpm() {
    return 60 / this.getEffectivePeriod();
  }

  /**
   * Exact rail weight position [0, 1] required RIGHT NOW to compensate for
   * half-life decay and match a desired target cadence BPM.
   * @param {number} [desiredBpm]
   * @returns {number}
   */
  getCompensatedWeightPosition(desiredBpm = this.targetBpm) {
    const compensatedBaseBpm = desiredBpm * this.getDriftFactor() * this.thermalFactor;
    return this.bpmToWeightPosition(compensatedBaseBpm);
  }

  /**
   * Directly adjust the target tempo value (clamped to valid bounds).
   * @param {number} bpm
   */
  setTargetBpm(bpm) {
    this.targetBpm = Math.max(this.minBpm, Math.min(this.maxBpm, bpm));
  }

  /**
   * Set normalized slider weight position [0, 1].
   * @param {number} weightPos
   */
  setWeightPosition(weightPos) {
    this.weightPosition = Math.max(0, Math.min(1, weightPos));
  }

  /**
   * Restore a small amount of isotope life (e.g., rewarded on a PERFECT pulse).
   * @param {number} [seconds=1.2]
   */
  recharge(seconds = 1.2) {
    this.age = Math.max(0, this.age - seconds);
    this.remainingFraction = Math.pow(2, -this.age / this.halfLife);
  }

  /**
   * Reset isotope age, phase, and toggle state back to fresh initial values.
   * @param {number} [newTargetBpm]
   */
  reset(newTargetBpm = this.targetBpm) {
    this.targetBpm = Math.max(this.minBpm, Math.min(this.maxBpm, newTargetBpm));
    this.age = 0;
    this.remainingFraction = 1;
    this.weightPosition = this.bpmToWeightPosition(this.targetBpm);
    this.phase = 0;
    this.cycleCount = 0;
    this.platformToggle = false;
  }

  /**
   * Advance half-life radioactive decay and oscillation phase by dt seconds.
   * @param {number} dt
   * @returns {boolean} True if a full oscillation period rolled over this frame
   */
  update(dt) {
    this.age += dt;
    this.remainingFraction = Math.pow(2, -this.age / this.halfLife);

    const period = this.getEffectivePeriod();
    this.phase += dt / period;

    if (this.phase >= 1) {
      this.phase %= 1;
      this.cycleCount += 1;
      this.platformToggle = !this.platformToggle;
      return true;
    }
    return false;
  }

  /**
   * Snapshot of live physics & cadence metrics for HUD, renderer, and calculators.
   */
  getSnapshot() {
    const effectivePeriod = this.getEffectivePeriod();
    const effectiveBpm = 60 / effectivePeriod;
    const phaseErrorBpm = Math.abs(effectiveBpm - this.targetBpm);
    const matchQuality =
      phaseErrorBpm <= LOCK_TOLERANCE_BPM
        ? 'LOCKED'
        : phaseErrorBpm <= NEAR_TOLERANCE_BPM
          ? 'NEAR'
          : 'DRIFT';

    return {
      id: this.id,
      label: this.label,
      age: this.age,
      halfLife: this.halfLife,
      remainingFraction: this.remainingFraction,
      driftFactor: this.getDriftFactor(),
      weightPosition: this.weightPosition,
      requiredWeightPosition: this.getCompensatedWeightPosition(this.targetBpm),
      baseBpm: this.weightPositionToBaseBpm(this.weightPosition),
      effectiveBpm,
      targetBpm: this.targetBpm,
      periodSeconds: effectivePeriod,
      frequencyHz: 1 / effectivePeriod,
      thermalFactor: this.thermalFactor,
      phase: this.phase,
      phaseErrorBpm,
      matchQuality,
      platformToggle: this.platformToggle,
      cycleCount: this.cycleCount,
    };
  }
}

/**
 * Calculate the matching platform cadence from one or more HalfLifeMetronome snapshots.
 *
 * @param {HalfLifeMetronome[]} metronomes
 * @param {{ mode?: 'SINGLE' | 'ALTERNATING' | 'HARMONIC', targetCadenceBpm?: number }} [options]
 * @returns {object}
 */
export function calculatePlatformCadence(
  metronomes,
  { mode = 'SINGLE', targetCadenceBpm = null } = {},
) {
  if (!Array.isArray(metronomes) || metronomes.length === 0) {
    return {
      mode,
      targetBpm: targetCadenceBpm ?? 96,
      cadenceBpm: 0,
      cadenceHz: 0,
      periodSeconds: Infinity,
      syncRatio: 0,
      phaseErrorBpm: 0,
      syncScore: 0,
      matchQuality: 'DRIFT',
      activePlatformIndex: 0,
      nextFlipInSeconds: 0,
      items: [],
    };
  }

  const items = metronomes.map((m) => m.getSnapshot());
  const targetBpm = targetCadenceBpm ?? items[0].targetBpm;

  let cadenceHz = items[0].frequencyHz;
  if (mode === 'HARMONIC' && items.length > 1) {
    cadenceHz = items.reduce((sum, item) => sum + item.frequencyHz, 0) / items.length;
  } else if (mode === 'ALTERNATING' && items.length > 1) {
    const avgPeriod = items.reduce((sum, item) => sum + item.periodSeconds, 0) / items.length;
    cadenceHz = 1 / avgPeriod;
  }

  const periodSeconds = 1 / cadenceHz;
  const cadenceBpm = cadenceHz * 60;
  const targetPeriod = 60 / targetBpm;
  const syncRatio = periodSeconds > 0 ? targetPeriod / periodSeconds : 0;
  const phaseErrorBpm = Math.abs(cadenceBpm - targetBpm);

  // Smooth sync score: 100% at exact match, tapering smoothly down to 0% at >= 35 BPM off
  const syncScore = Math.max(0, Math.min(100, Math.round((1 - phaseErrorBpm / 35) * 100)));
  const matchQuality =
    phaseErrorBpm <= LOCK_TOLERANCE_BPM
      ? 'LOCKED'
      : phaseErrorBpm <= NEAR_TOLERANCE_BPM
        ? 'NEAR'
        : 'DRIFT';

  const primary = items[0];
  const nextFlipInSeconds = (1 - primary.phase) * primary.periodSeconds;

  return {
    mode,
    targetBpm,
    cadenceBpm,
    cadenceHz,
    periodSeconds,
    syncRatio,
    phaseErrorBpm,
    syncScore,
    matchQuality,
    activePlatformIndex: primary.cycleCount % 2,
    nextFlipInSeconds,
    items,
  };
}

/**
 * Coordinates the level's HalfLifeMetronome instances and emits platform cadence pulses.
 */
export class HalfLifeSystem {
  /**
   * @param {import('./events.js').EventBus} events
   */
  constructor(events) {
    this.events = events;
    /** @type {HalfLifeMetronome[]} */
    this.metronomes = [];
    this.platformMode = 'SINGLE';
    this.targetCadenceBpm = 96;
    this.platformPhase = 0;
    this.platformIndex = 0;
    this.platformPulseFlash = 0;
    this.lastCadence = calculatePlatformCadence([]);
  }

  /**
   * Configure the system from a level definition.
   * Supports optional `level.metronomes` array or builds a primary metronome from level fields.
   * @param {import('../levels/levelSchema.js').LevelDefinition} level
   */
  configureForLevel(level) {
    this.platformMode = level.platformMode || 'SINGLE';
    this.targetCadenceBpm = level.targetCadenceBpm || level.bpm;
    this.platformPhase = 0;
    this.platformIndex = 0;
    this.platformPulseFlash = 0;

    if (Array.isArray(level.metronomes) && level.metronomes.length > 0) {
      this.metronomes = level.metronomes.map(
        (m, idx) =>
          new HalfLifeMetronome({
            id: m.id || `iso-${idx + 1}`,
            label: m.label || `ISO-${idx + 1}`,
            minBpm: m.minBpm ?? level.minBpm ?? DEFAULT_MIN_BPM,
            maxBpm: m.maxBpm ?? level.maxBpm ?? DEFAULT_MAX_BPM,
            targetBpm: m.targetBpm ?? this.targetCadenceBpm,
            halfLife: m.halfLife ?? level.halfLife ?? 24,
            driftAmount: m.driftAmount ?? level.driftAmount ?? 0.28,
          }),
      );
    } else {
      this.metronomes = [
        new HalfLifeMetronome({
          id: `${level.id}-core`,
          label: 'CORE-A',
          minBpm: level.minBpm ?? DEFAULT_MIN_BPM,
          maxBpm: level.maxBpm ?? DEFAULT_MAX_BPM,
          targetBpm: this.targetCadenceBpm,
          halfLife: level.halfLife ?? 24,
          driftAmount: level.driftAmount ?? 0.28,
        }),
      ];
    }

    this.lastCadence = calculatePlatformCadence(this.metronomes, {
      mode: this.platformMode,
      targetCadenceBpm: this.targetCadenceBpm,
    });
  }

  /**
   * Primary interactive metronome bound to the horizontal rail.
   * @returns {HalfLifeMetronome | null}
   */
  getPrimary() {
    return this.metronomes[0] ?? null;
  }

  /**
   * Adjust the target platform cadence BPM interactively (e.g. via +/- controls).
   * @param {number} deltaBpm
   * @returns {number} Updated target cadence BPM
   */
  adjustTargetTempo(deltaBpm) {
    const primary = this.getPrimary();
    if (!primary) return this.targetCadenceBpm;

    const next = Math.max(primary.minBpm, Math.min(primary.maxBpm, this.targetCadenceBpm + deltaBpm));
    this.targetCadenceBpm = next;
    for (const m of this.metronomes) {
      m.setTargetBpm(next);
    }
    this.lastCadence = calculatePlatformCadence(this.metronomes, {
      mode: this.platformMode,
      targetCadenceBpm: this.targetCadenceBpm,
    });
    this.events.emit('tempo:changed', { bpm: next, cadence: this.lastCadence });
    return next;
  }

  /**
   * Set an explicit target tempo BPM.
   * @param {number} bpm
   */
  setTargetTempo(bpm) {
    return this.adjustTargetTempo(bpm - this.targetCadenceBpm);
  }

  /**
   * Synchronize the sliding weight position into the primary half-life metronome.
   * @param {number} weightPosition [0, 1]
   */
  setPrimaryWeightPosition(weightPosition) {
    const primary = this.getPrimary();
    if (primary) {
      primary.setWeightPosition(weightPosition);
    }
  }

  /**
   * Apply ambient temperature period factor to all active metronomes.
   * @param {number} factor
   */
  setThermalFactor(factor) {
    for (const m of this.metronomes) {
      m.setThermalFactor(factor);
    }
  }

  /**
   * Recharge isotope half-life reserve on strong player timing hits.
   * @param {number} [seconds=1.2]
   */
  rechargePrimary(seconds = 1.2) {
    const primary = this.getPrimary();
    if (primary) {
      primary.recharge(seconds);
    }
  }

  /**
   * Advance isotope decay, oscillation periods, and platform cadence toggle state.
   * @param {number} dt
   * @param {{ isPlaying?: boolean }} [options]
   * @returns {object} Fresh platform cadence snapshot
   */
  update(dt, { isPlaying = false } = {}) {
    if (this.platformPulseFlash > 0) {
      this.platformPulseFlash = Math.max(0, this.platformPulseFlash - dt * 3.2);
    }

    if (isPlaying) {
      for (const m of this.metronomes) {
        m.update(dt);
      }
    }

    this.lastCadence = calculatePlatformCadence(this.metronomes, {
      mode: this.platformMode,
      targetCadenceBpm: this.targetCadenceBpm,
    });

    if (isPlaying && Number.isFinite(this.lastCadence.periodSeconds)) {
      this.platformPhase += dt / this.lastCadence.periodSeconds;
      if (this.platformPhase >= 1) {
        this.platformPhase %= 1;
        this.platformIndex = (this.platformIndex + 1) % 2;
        this.platformPulseFlash = 1;
        this.events.emit('cadence:pulse', {
          platformIndex: this.platformIndex,
          cadence: this.lastCadence,
        });
      }
    }

    return this.lastCadence;
  }

  /**
   * Reset decay timers and phases for level restart.
   */
  reset() {
    this.platformPhase = 0;
    this.platformIndex = 0;
    this.platformPulseFlash = 0;
    for (const m of this.metronomes) {
      m.reset(this.targetCadenceBpm);
    }
    this.lastCadence = calculatePlatformCadence(this.metronomes, {
      mode: this.platformMode,
      targetCadenceBpm: this.targetCadenceBpm,
    });
  }
}
