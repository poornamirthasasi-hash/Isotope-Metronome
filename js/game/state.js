/**
 * Central Game State
 * Holds serializable runtime data for the active session.
 */

import { GAME_STATES, TIMING } from './config.js';

/**
 * Create a fresh initial state object.
 * @returns {object}
 */
export function createInitialState() {
  return {
    mode: GAME_STATES.TITLE,
    elapsedTime: 0,
    sessionTime: 0,

    // Level & metronome progression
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

    // Player feedback & scoring placeholders
    score: 0,
    combo: 0,
    lastJudgement: '',
    lastJudgementTime: -1,

    // Audio & developer flags
    muted: false,
    debugVisible: false,

    // Performance telemetry
    fps: 0,
  };
}

/**
 * Apply level settings onto the state object and reset session counters.
 * @param {object} state
 * @param {object} level
 */
export function applyLevelToState(state, level) {
  state.levelId = level.id;
  state.levelName = level.name;
  state.bpm = level.bpm;
  state.beatsPerMeasure = level.beatsPerMeasure;
  state.beatDuration = 60 / level.bpm;
  state.targetBeats = level.targetBeats;

  state.sessionTime = 0;
  state.beatAccumulator = 0;
  state.beatIndex = 0;
  state.totalBeats = 0;
  state.score = 0;
  state.combo = 0;
  state.lastJudgement = '';
  state.lastJudgementTime = -1;
}
