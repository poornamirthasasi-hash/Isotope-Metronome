/**
 * Ambient Temperature Simulation
 *
 * Models gradual laboratory thermal cycling across two distinct phases:
 *   - EXPANSION:   Chamber temperature rises, thermally expanding the pendulum rod
 *                  and stretching the oscillation period (slower natural BPM).
 *   - CONTRACTION: Chamber temperature falls, contracting the pendulum rod
 *                  and tightening the oscillation period (faster natural BPM).
 */

export const THERMAL_PHASES = Object.freeze({
  EXPANSION: 'EXPANSION',
  CONTRACTION: 'CONTRACTION',
});

const DEFAULT_CONFIG = Object.freeze({
  baselineTempC: 22,
  minTempC: -12,
  maxTempC: 68,
  cycleDuration: 28,
  timingSensitivity: 0.14,
});

export class TemperatureSystem {
  /**
   * @param {import('./events.js').EventBus} events
   */
  constructor(events) {
    this.events = events;

    this.baselineTempC = DEFAULT_CONFIG.baselineTempC;
    this.minTempC = DEFAULT_CONFIG.minTempC;
    this.maxTempC = DEFAULT_CONFIG.maxTempC;
    this.cycleDuration = DEFAULT_CONFIG.cycleDuration;
    this.timingSensitivity = DEFAULT_CONFIG.timingSensitivity;

    // Normalized cycle phase [0, 1):
    //   0.00 -> 0.50: rising leg  (EXPANSION)
    //   0.50 -> 1.00: falling leg (CONTRACTION)
    this.cyclePhase = 0.25; // Start near neutral baseline warming into EXPANSION
    this.temperatureC = this.baselineTempC;
    this.previousTemperatureC = this.baselineTempC;
    this.normalizedTemp = 0; // -1 (coldest) .. 0 (baseline) .. +1 (hottest)
    this.rateCPerSec = 0;
    this.phase = THERMAL_PHASES.EXPANSION;
    this.thermalPeriodFactor = 1;
    this.rodScale = 1;
  }

  /**
   * Configure thermal cycle parameters from a level definition.
   * @param {import('../levels/levelSchema.js').LevelDefinition} level
   */
  configureForLevel(level = {}) {
    this.baselineTempC = level.baselineTempC ?? DEFAULT_CONFIG.baselineTempC;
    this.minTempC = level.minTempC ?? DEFAULT_CONFIG.minTempC;
    this.maxTempC = level.maxTempC ?? DEFAULT_CONFIG.maxTempC;
    this.cycleDuration = Math.max(8, level.tempCycleDuration ?? DEFAULT_CONFIG.cycleDuration);
    this.timingSensitivity = Math.max(
      0,
      Math.min(0.4, level.tempSensitivity ?? DEFAULT_CONFIG.timingSensitivity),
    );
    this.reset();
  }

  /**
   * Reset temperature back to the neutral starting equilibrium (heading into EXPANSION).
   */
  reset() {
    this.cyclePhase = 0.25; // sine(0) = 0, derivative positive -> smooth EXPANSION start
    this.phase = THERMAL_PHASES.EXPANSION;
    this._recomputeValues(0);
    this.previousTemperatureC = this.temperatureC;
    this.rateCPerSec = 0;
  }

  /**
   * Advance the ambient temperature wave gradually by dt seconds.
   * @param {number} dt
   * @returns {object} Current thermal snapshot
   */
  update(dt) {
    if (dt <= 0) return this.getSnapshot();

    this.previousTemperatureC = this.temperatureC;
    this.cyclePhase = (this.cyclePhase + dt / this.cycleDuration) % 1;

    const prevPhase = this.phase;
    this.phase =
      this.cyclePhase < 0.5 ? THERMAL_PHASES.EXPANSION : THERMAL_PHASES.CONTRACTION;

    this._recomputeValues(dt);

    if (this.phase !== prevPhase) {
      this.events.emit('temperature:phase-change', {
        from: prevPhase,
        to: this.phase,
        temperatureC: this.temperatureC,
        thermalPeriodFactor: this.thermalPeriodFactor,
      });
    }

    return this.getSnapshot();
  }

  /**
   * Recompute temperature, normalized deviation, thermal timing multiplier,
   * and physical pendulum rod expansion/contraction scale.
   * @param {number} dt
   */
  _recomputeValues(dt) {
    // Smooth sinusoidal-like wave centered cleanly between minTempC and maxTempC:
    // phase = 0.00 => -1 (coldest), 0.25 => 0, 0.50 => +1 (hottest), 0.75 => 0
    const wave = -Math.cos(this.cyclePhase * Math.PI * 2);
    const halfSpan = (this.maxTempC - this.minTempC) * 0.5;
    const midTemp = (this.maxTempC + this.minTempC) * 0.5;

    this.temperatureC = midTemp + wave * halfSpan;
    this.normalizedTemp = wave;

    // Rate of temperature change (°C/s)
    this.rateCPerSec = dt > 0 ? (this.temperatureC - this.previousTemperatureC) / dt : 0;

    // Expansion (> 0) stretches pendulum period (> 1, slower);
    // Contraction (< 0) tightens pendulum period (< 1, faster).
    this.thermalPeriodFactor = 1 + this.normalizedTemp * this.timingSensitivity;

    // Subtle visual scaling factor for the swinging pendulum rod (±8%)
    this.rodScale = 1 + this.normalizedTemp * 0.08;
  }

  /**
   * Snapshot of live ambient temperature metrics for HUD, renderer, and telemetry.
   */
  getSnapshot() {
    return {
      phase: this.phase,
      temperatureC: this.temperatureC,
      baselineTempC: this.baselineTempC,
      minTempC: this.minTempC,
      maxTempC: this.maxTempC,
      normalizedTemp: this.normalizedTemp,
      rateCPerSec: this.rateCPerSec,
      thermalPeriodFactor: this.thermalPeriodFactor,
      rodScale: this.rodScale,
      cyclePhase: this.cyclePhase,
    };
  }
}
