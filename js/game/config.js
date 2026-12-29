/**
 * G1367: Isotope Metronome — Global Configuration
 * Centralizes state enums, allowed transitions, timing/stability rules, and palette tokens.
 */

export const GAME_STATES = Object.freeze({
  MAIN_MENU: 'MAIN_MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  GAME_OVER: 'GAME_OVER',
  RESTART: 'RESTART',
});

/**
 * Valid finite state machine transitions.
 * Prevents unexpected jumps between screens and keeps flow predictable.
 */
export const STATE_TRANSITIONS = Object.freeze({
  [GAME_STATES.MAIN_MENU]: [
    GAME_STATES.LEVEL_SELECT,
    GAME_STATES.PLAYING,
    GAME_STATES.RESTART,
  ],
  [GAME_STATES.LEVEL_SELECT]: [
    GAME_STATES.MAIN_MENU,
    GAME_STATES.PLAYING,
    GAME_STATES.RESTART,
  ],
  [GAME_STATES.PLAYING]: [
    GAME_STATES.PAUSED,
    GAME_STATES.LEVEL_COMPLETE,
    GAME_STATES.GAME_OVER,
    GAME_STATES.RESTART,
    GAME_STATES.MAIN_MENU,
  ],
  [GAME_STATES.PAUSED]: [
    GAME_STATES.PLAYING,
    GAME_STATES.RESTART,
    GAME_STATES.LEVEL_SELECT,
    GAME_STATES.MAIN_MENU,
  ],
  [GAME_STATES.LEVEL_COMPLETE]: [
    GAME_STATES.PLAYING,
    GAME_STATES.RESTART,
    GAME_STATES.LEVEL_SELECT,
    GAME_STATES.MAIN_MENU,
  ],
  [GAME_STATES.GAME_OVER]: [
    GAME_STATES.RESTART,
    GAME_STATES.LEVEL_SELECT,
    GAME_STATES.MAIN_MENU,
  ],
  [GAME_STATES.RESTART]: [
    GAME_STATES.PLAYING,
    GAME_STATES.MAIN_MENU,
  ],
});

export const TIMING = Object.freeze({
  /** Maximum frame delta (seconds) to avoid physics/clock tunneling after tab switch. */
  MAX_DELTA: 0.1,
  /** Default beats per minute when no level overrides it. */
  DEFAULT_BPM: 100,
  /** Default beats per measure (time signature numerator). */
  DEFAULT_BEATS_PER_MEASURE: 4,
  /** Tolerance windows (fraction of a beat period) for pulse accuracy feedback. */
  PERFECT_WINDOW_RATIO: 0.12,
  GOOD_WINDOW_RATIO: 0.25,
});

export const STABILITY = Object.freeze({
  /** Starting and maximum cyclotron containment stability (%). */
  MAX: 100,
  /** Stability lost on an off-beat DRIFT pulse. */
  DRIFT_PENALTY: 25,
  /** Stability recovered on a PERFECT pulse. */
  PERFECT_RESTORE: 6,
  /** Stability recovered on a GOOD pulse. */
  GOOD_RESTORE: 2,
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

export const METRONOME = Object.freeze({
  /** Minimum tempo mapped to the left edge of the horizontal rail. */
  MIN_BPM: 60,
  /** Maximum tempo mapped to the right edge of the horizontal rail. */
  MAX_BPM: 160,
  /** Allowed BPM difference to count as resonance locked on the target marker. */
  RESONANCE_TOLERANCE_BPM: 2.5,
  /** Normalized rail width fraction per second while holding Left/Right or A/D. */
  KEYBOARD_SLIDE_SPEED: 0.62,
  /** Speed multiplier when Shift is held for micro-tuning precision. */
  FINE_SPEED_MULTIPLIER: 0.28,
  /** Smooth exponential damping strength for weight gliding. */
  SMOOTH_DAMPING: 18,
  /** Maximum pendulum swing angle (radians) from vertical center. */
  PENDULUM_MAX_ANGLE: 0.62,
  /** Pointer hit padding around the horizontal rail (px). */
  RAIL_HIT_PADDING_Y: 28,
});

export const HALF_LIFE = Object.freeze({
  /** Step size (BPM) when clicking - / + tempo controls or pressing [ / ]. */
  TEMPO_STEP_BPM: 4,
  /** Isotope half-life seconds restored on a PERFECT on-beat pulse. */
  PERFECT_RECHARGE_SECONDS: 1.4,
});

export const KEY_BINDINGS = Object.freeze({
  PULSE: ['Space', 'KeyJ', 'KeyK'],
  SLIDE_LEFT: ['ArrowLeft', 'KeyA'],
  SLIDE_RIGHT: ['ArrowRight', 'KeyD'],
  TEMPO_DOWN: ['BracketLeft', 'Minus'],
  TEMPO_UP: ['BracketRight', 'Equal'],
  FINE_MOD: ['ShiftLeft', 'ShiftRight'],
  PAUSE: ['Escape', 'KeyP'],
  MUTE: ['KeyM'],
  RESTART: ['KeyR'],
  DEBUG: ['F3', 'Backquote'],
});
