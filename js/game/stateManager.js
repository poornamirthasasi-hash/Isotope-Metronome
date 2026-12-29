/**
 * Game State Manager (Finite State Machine)
 * Centralizes state validation, lifecycle hooks, and explicit transitions for:
 * MAIN_MENU, LEVEL_SELECT, PLAYING, PAUSED, LEVEL_COMPLETE, GAME_OVER, and RESTART.
 */

import { GAME_STATES, STATE_TRANSITIONS } from './config.js';

export class StateManager {
  /**
   * @param {object} options
   * @param {object} options.state Shared runtime state object
   * @param {import('./events.js').EventBus} options.events Event bus for broadcasting transitions
   * @param {Record<string, { onEnter?: Function, onExit?: Function }>} [options.handlers]
   */
  constructor({ state, events, handlers = {} }) {
    this.state = state;
    this.events = events;
    this.handlers = handlers;
  }

  /**
   * Current active game state.
   * @returns {string}
   */
  get current() {
    return this.state.mode;
  }

  /**
   * Check whether transitioning to `nextState` is permitted from the current state.
   * @param {string} nextState
   * @returns {boolean}
   */
  canTransitionTo(nextState) {
    const allowed = STATE_TRANSITIONS[this.state.mode];
    return Array.isArray(allowed) && allowed.includes(nextState);
  }

  /**
   * Transition to a new validated state.
   * @param {string} nextState
   * @param {{ reason?: string, force?: boolean, meta?: object }} [options]
   * @returns {boolean} Whether the transition occurred
   */
  transition(nextState, { reason = 'manual', force = false, meta = {} } = {}) {
    if (!Object.values(GAME_STATES).includes(nextState)) {
      console.warn(`[StateManager] Unknown state "${nextState}".`);
      return false;
    }

    const prevState = this.state.mode;
    if (prevState === nextState && !force) {
      return false;
    }

    if (!force && !this.canTransitionTo(nextState)) {
      console.warn(`[StateManager] Blocked invalid transition: ${prevState} -> ${nextState} (${reason}).`);
      return false;
    }

    // Exit hook for previous state
    this.handlers[prevState]?.onExit?.({ nextState, reason, meta });

    // Commit transition metadata to state
    this.state.previousMode = prevState;
    this.state.mode = nextState;
    this.state.lastTransitionReason = reason;
    this.state.transitionCount += 1;
    this.state.stateEnteredAt = this.state.elapsedTime;

    // Enter hook for next state
    this.handlers[nextState]?.onEnter?.({ prevState, reason, meta });

    this.events.emit('state:change', {
      from: prevState,
      to: nextState,
      reason,
      meta,
    });

    return true;
  }

  // --- Organized Transition Helpers ---

  goToMainMenu(reason = 'menu-button') {
    return this.transition(GAME_STATES.MAIN_MENU, { reason });
  }

  goToLevelSelect(reason = 'open-level-select') {
    return this.transition(GAME_STATES.LEVEL_SELECT, { reason });
  }

  /**
   * Start a level by index.
   * @param {number} levelIndex
   * @param {string} [reason]
   */
  startLevel(levelIndex, reason = 'start-level') {
    return this.transition(GAME_STATES.PLAYING, {
      reason,
      meta: { levelIndex },
    });
  }

  pause(reason = 'pause-action') {
    return this.transition(GAME_STATES.PAUSED, { reason });
  }

  resume(reason = 'resume-action') {
    return this.transition(GAME_STATES.PLAYING, { reason });
  }

  togglePause() {
    if (this.state.mode === GAME_STATES.PLAYING) {
      return this.pause('toggle-pause');
    }
    if (this.state.mode === GAME_STATES.PAUSED) {
      return this.resume('toggle-pause');
    }
    return false;
  }

  completeLevel(reason = 'target-beats-reached') {
    return this.transition(GAME_STATES.LEVEL_COMPLETE, { reason });
  }

  /**
   * End the current attempt due to containment failure or custom reason.
   * @param {string} [gameOverReason]
   */
  triggerGameOver(gameOverReason = 'Containment stability depleted.') {
    this.state.gameOverReason = gameOverReason;
    return this.transition(GAME_STATES.GAME_OVER, {
      reason: 'game-over',
      meta: { gameOverReason },
    });
  }

  /**
   * Restart the current (or specified) level through the explicit RESTART state
   * so all reset hooks execute deterministically before entering PLAYING.
   * @param {number} [levelIndex]
   * @param {string} [reason]
   */
  restartLevel(levelIndex = this.state.levelIndex, reason = 'restart-level') {
    const enteredRestart = this.transition(GAME_STATES.RESTART, {
      reason,
      meta: { levelIndex },
    });
    if (!enteredRestart) return false;

    return this.transition(GAME_STATES.PLAYING, {
      reason: 'restart-complete',
      meta: { levelIndex, fromRestart: true },
    });
  }
}
