/**
 * G1367: Isotope Metronome — Global Configuration
 * Centralizes constants, state enums, timing defaults, and palette tokens.
 */

export const GAME_STATES = Object.freeze({
  TITLE: 'TITLE',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
});

export const TIMING = Object.freeze({
  /** Maximum frame delta (seconds) to avoid physics/clock tunneling after tab switch. */
  MAX_DELTA: 0.1,
  /** Default beats per minute when no level overrides it. */
  DEFAULT_BPM: 100,
  /** Default beats per measure (time signature numerator). */
  DEFAULT_BEATS_PER_MEASURE: 4,
  /** Tolerance windows (fraction of a beat period) for starter pulse accuracy feedback. */
  PERFECT_WINDOW_RATIO: 0.12,
  GOOD_WINDOW_RATIO: 0.25,
});

export const PALETTE = Object.freeze({
  background: '#070b10',
  gridMinor: 'rgba(126, 208, 224, 0.05)',
  gridMajor: 'rgba(126, 208, 224, 0.11)',
  isotope: '#59e3c6',
  isotopeSoft: 'rgba(89, 227, 198, 0.22)',
  amber: '#f5b951',
  alert: '#f26d6d',
  textPrimary: '#e8f1f5',
  textMuted: '#6d8494',
});

export const KEY_BINDINGS = Object.freeze({
  PULSE: ['Space', 'KeyJ', 'KeyK'],
  PAUSE: ['Escape', 'KeyP'],
  MUTE: ['KeyM'],
  RESTART: ['KeyR'],
  DEBUG: ['KeyD'],
});
