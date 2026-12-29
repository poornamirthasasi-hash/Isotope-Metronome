/**
 * Starter Level Definitions
 * Add new isotope phases, custom tempos, or mechanic parameters here.
 */

/** @type {import('./levelSchema.js').LevelDefinition[]} */
export const LEVEL_DATA = Object.freeze([
  {
    id: 'phase-01',
    name: 'Baseline Decay',
    description: 'Steady 4/4 calibration pulse at 96 BPM with gentle isotope decay.',
    bpm: 96,
    beatsPerMeasure: 4,
    targetBeats: 16,
    accentColor: '#59e3c6',
    orbitCount: 2,
    halfLife: 28,
    driftAmount: 0.24,
    minBpm: 60,
    maxBpm: 160,
    platformMode: 'SINGLE',
  },
  {
    id: 'phase-02',
    name: 'Harmonic Drift',
    description: 'Alternating cadence platforms at 112 BPM with faster decay drift.',
    bpm: 112,
    beatsPerMeasure: 4,
    targetBeats: 20,
    accentColor: '#5eb8ff',
    orbitCount: 3,
    halfLife: 20,
    driftAmount: 0.32,
    minBpm: 60,
    maxBpm: 160,
    platformMode: 'ALTERNATING',
  },
  {
    id: 'phase-03',
    name: 'Odd Half-Life',
    description: 'Asymmetric 3/4 harmonic cycle pushing rapid re-tuning at 124 BPM.',
    bpm: 124,
    beatsPerMeasure: 3,
    targetBeats: 24,
    accentColor: '#f5b951',
    orbitCount: 4,
    halfLife: 15,
    driftAmount: 0.4,
    minBpm: 60,
    maxBpm: 160,
    platformMode: 'HARMONIC',
  },
]);
