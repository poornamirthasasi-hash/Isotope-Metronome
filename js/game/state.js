/**
 * Central Game State
 * Holds organized runtime state variables for lifecycle, level timing,
 * player performance, stability, persistent best scores, and developer flags.
 */

import { GAME_STATES, STABILITY, TIMING } from './config.js';

/**
 * Create a fresh initial runtime state object.
 * @returns {object}
 */
export function createInitialState() {
  return {
    // --- Lifecycle & Transition Tracking ---
    mode: GAME_STATES.MAIN_MENU,
    previousMode: null,
    transitionCount: 0,
    lastTransitionReason: 'init',
    stateEnteredAt: 0,
    elapsedTime: 0,
    sessionTime: 0,

    // --- Active Level & Metronome Clock ---
    levelIndex: 0,
    levelId: 'phase-01',
    levelName: 'Baseline Decay',
    bpm: TIMING.DEFAULT_BPM,
    beatsPerMeasure: TIMING.DEFAULT_BEATS_PER_MEASURE,
    beatDuration: 60 / TIMING.DEFAULT_BPM,
    beatAccumulator: 0,
    beatIndex: 0,
    totalBeats: 0,
    targetBeats: 16,

    // --- Player Score, Combo & Accuracy ---
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfectHits: 0,
    goodHits: 0,
    driftHits: 0,
    lastJudgement: '',
    lastJudgementTime: -1,

    // --- Containment Integrity / Game Over State ---
    stability: STABILITY.MAX,
    maxStability: STABILITY.MAX,
    gameOverReason: '',

    // --- Interactive Metronome & Half-Life Cadence ---
    weightPosition: 0.36,
    weightBpm: TIMING.DEFAULT_BPM,
    resonanceLocked: true,
    pendulumAngle: 0,
    isotopeRemaining: 1,
    oscillationPeriod: 60 / TIMING.DEFAULT_BPM,
    platformCadenceBpm: TIMING.DEFAULT_BPM,
    platformSyncScore: 100,
    platformMatchQuality: 'LOCKED',

    // --- Ambient Temperature Simulation ---
    temperatureC: 22,
    temperaturePhase: 'EXPANSION',
    temperatureNormalized: 0,
    thermalFactor: 1,
    thermalRodScale: 1,

    // --- Session Progress ---
    /** @type {Record<string, number>} Best score keyed by levelId */
    bestScores: {},
    /** Number of unlocked levels (Level 1 unlocked initially; completing it unlocks Level 2) */
    unlockedLevels: 1,

    // --- Audio & Developer Flags ---
    muted: false,
    debugVisible: false,

    // --- Performance Telemetry ---
    fps: 0,
  };
}

/**
 * Apply level configuration to state and reset all per-attempt gameplay variables.
 * Preserves persistent fields such as `bestScores`, `muted`, `debugVisible`, and `elapsedTime`.
 * @param {object} state
 * @param {import('../levels/levelSchema.js').LevelDefinition} level
 */
export function applyLevelToState(state, level) {
  state.levelId = level.id;
  state.levelName = level.name;
  state.bpm = level.bpm;
  state.beatsPerMeasure = level.beatsPerMeasure;
  state.beatDuration = 60 / level.bpm;
  state.targetBeats = level.targetBeats;

  resetSessionMetrics(state);
}

/**
 * Reset all per-attempt counters, timing clocks, stability, and judgement feedback.
 * @param {object} state
 */
export function resetSessionMetrics(state) {
  state.sessionTime = 0;
  state.beatAccumulator = 0;
  state.beatIndex = 0;
  state.totalBeats = 0;

  state.score = 0;
  state.combo = 0;
  state.maxCombo = 0;
  state.perfectHits = 0;
  state.goodHits = 0;
  state.driftHits = 0;
  state.lastJudgement = '';
  state.lastJudgementTime = -1;

  state.stability = state.maxStability;
  state.gameOverReason = '';
}

/**
 * Compute session accuracy percentage (0–100) from recorded judgements.
 * @param {object} state
 * @returns {number}
 */
export function calculateAccuracy(state) {
  const totalJudged = state.perfectHits + state.goodHits + state.driftHits;
  if (totalJudged === 0) return 100;
  const weighted = state.perfectHits * 1 + state.goodHits * 0.6;
  return Math.round((weighted / totalJudged) * 100);
}
