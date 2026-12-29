/**
 * Starter Level Definitions
 * Add new isotope phases, custom tempos, or mechanic parameters here.
 */

/** @type {import('./levelSchema.js').LevelDefinition[]} */
export const LEVEL_DATA = Object.freeze([
  {
    id: 'phase-01',
    name: 'Baseline Decay',
    description: 'Steady 4/4 calibration pulse at 96 BPM.',
    bpm: 96,
    beatsPerMeasure: 4,
    targetBeats: 16,
    accentColor: '#59e3c6',
    orbitCount: 2,
  },
  {
    id: 'phase-02',
    name: 'Harmonic Drift',
    description: 'Elevated resonance at 112 BPM with triple orbital guides.',
    bpm: 112,
    beatsPerMeasure: 4,
    targetBeats: 20,
    accentColor: '#5eb8ff',
    orbitCount: 3,
  },
  {
    id: 'phase-03',
    name: 'Odd Half-Life',
    description: 'Asymmetric 3/4 cycle pushing timing precision at 124 BPM.',
    bpm: 124,
    beatsPerMeasure: 3,
    targetBeats: 24,
    accentColor: '#f5b951',
    orbitCount: 4,
  },
]);
