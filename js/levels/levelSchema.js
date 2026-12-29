/**
 * Level Schema & Validator
 * Ensures every level definition conforms to the fields expected by the engine and renderer.
 */

/**
 * @typedef {object} LevelDefinition
 * @property {string} id - Unique identifier (e.g. "phase-01").
 * @property {string} name - Display name of the level.
 * @property {string} description - Short flavor or objective summary.
 * @property {number} bpm - Tempo in beats per minute (> 0).
 * @property {number} beatsPerMeasure - Time signature numerator (>= 1).
 * @property {number} targetBeats - Number of beats to complete the cycle (>= 1).
 * @property {string} accentColor - Hex/CSS color used for isotope accents.
 * @property {number} orbitCount - Visual orbital rings rendered for this isotope phase.
 * @property {number} [halfLife] - Isotope half-life duration in seconds (> 0).
 * @property {number} [driftAmount] - Maximum fractional period drift as isotope decays (0..0.85).
 * @property {number} [minBpm] - Minimum adjustable rail tempo for this level.
 * @property {number} [maxBpm] - Maximum adjustable rail tempo for this level.
 * @property {number} [targetCadenceBpm] - Matching target platform cadence BPM (defaults to bpm).
 * @property {'SINGLE' | 'ALTERNATING' | 'HARMONIC'} [platformMode] - Cadence coupling mode.
 * @property {number} [minTempC] - Coldest ambient temperature during Contraction (°C).
 * @property {number} [maxTempC] - Hottest ambient temperature during Expansion (°C).
 * @property {number} [tempCycleDuration] - Seconds for one full Expansion/Contraction cycle.
 * @property {number} [tempSensitivity] - Max fractional timing shift from ambient temperature.
 */

/**
 * Validate a level definition object and throw a descriptive error if invalid.
 * @param {LevelDefinition} level
 * @returns {LevelDefinition}
 */
export function validateLevel(level) {
  if (!level || typeof level !== 'object') {
    throw new Error('Level definition must be an object.');
  }
  if (typeof level.id !== 'string' || !level.id.trim()) {
    throw new Error('Level definition requires a non-empty string "id".');
  }
  if (typeof level.name !== 'string' || !level.name.trim()) {
    throw new Error(`Level "${level.id}" requires a non-empty string "name".`);
  }
  if (typeof level.bpm !== 'number' || level.bpm <= 0) {
    throw new Error(`Level "${level.id}" requires a positive numeric "bpm".`);
  }
  if (!Number.isInteger(level.beatsPerMeasure) || level.beatsPerMeasure < 1) {
    throw new Error(`Level "${level.id}" requires an integer "beatsPerMeasure" >= 1.`);
  }
  if (!Number.isInteger(level.targetBeats) || level.targetBeats < 1) {
    throw new Error(`Level "${level.id}" requires an integer "targetBeats" >= 1.`);
  }
  return level;
}
