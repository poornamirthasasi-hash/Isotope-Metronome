/**
 * HUD & Overlay Controller
 * Bridges runtime game state to DOM indicators and modal screen overlays.
 */

import { GAME_STATES } from '../game/config.js';

export class HudController {
  constructor() {
    this.elLevel = document.getElementById('hud-level');
    this.elBpm = document.getElementById('hud-bpm');
    this.elScore = document.getElementById('hud-score');
    this.elBeat = document.getElementById('hud-beat');

    this.elMuteBtn = document.getElementById('btn-mute');
    this.elMuteLabel = document.getElementById('mute-label');
    this.elPauseBtn = document.getElementById('btn-pause');

    this.elStatusMessage = document.getElementById('status-message');
    this.elStatusState = document.getElementById('status-state');

    this.elLevelSelect = document.getElementById('level-select');
    this.elCompleteSummary = document.getElementById('complete-summary');

    this.overlays = {
      [GAME_STATES.TITLE]: document.getElementById('overlay-title'),
      [GAME_STATES.PAUSED]: document.getElementById('overlay-pause'),
      [GAME_STATES.LEVEL_COMPLETE]: document.getElementById('overlay-complete'),
    };
  }

  /**
   * Populate the starting level dropdown from registered level definitions.
   * @param {import('../levels/levelSchema.js').LevelDefinition[]} levels
   */
  populateLevels(levels) {
    if (!this.elLevelSelect) return;
    this.elLevelSelect.innerHTML = '';
    levels.forEach((level, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = `${String(index + 1).padStart(2, '0')} — ${level.name} (${level.bpm} BPM)`;
      this.elLevelSelect.appendChild(option);
    });
  }

  /**
   * Return the selected level index from the title screen dropdown.
   * @returns {number}
   */
  getSelectedLevelIndex() {
    const parsed = Number.parseInt(this.elLevelSelect?.value ?? '0', 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  /**
   * Update numeric HUD indicators and status pill.
   * @param {object} state
   */
  sync(state) {
    if (this.elLevel) {
      this.elLevel.textContent = String(state.levelIndex + 1).padStart(2, '0');
    }
    if (this.elBpm) {
      this.elBpm.textContent = `${state.bpm} BPM`;
    }
    if (this.elScore) {
      this.elScore.textContent = String(state.score).padStart(4, '0');
    }
    if (this.elBeat) {
      this.elBeat.textContent = `${state.beatIndex + 1} / ${state.beatsPerMeasure}`;
    }
    if (this.elStatusState) {
      this.elStatusState.textContent = state.mode;
    }
    if (this.elPauseBtn) {
      this.elPauseBtn.disabled =
        state.mode !== GAME_STATES.PLAYING && state.mode !== GAME_STATES.PAUSED;
      const pauseLabel = this.elPauseBtn.querySelector('span');
      const nextText = state.mode === GAME_STATES.PAUSED ? 'Resume' : 'Pause';
      if (pauseLabel) pauseLabel.textContent = nextText;
      else this.elPauseBtn.textContent = nextText;
    }
    if (this.elMuteBtn && this.elMuteLabel) {
      this.elMuteBtn.setAttribute('aria-pressed', String(state.muted));
      this.elMuteLabel.textContent = state.muted ? 'Muted' : 'SFX On';
    }
  }

  /**
   * Show the overlay matching the active game mode and hide all others.
   * @param {string} mode
   */
  setOverlay(mode) {
    Object.entries(this.overlays).forEach(([key, element]) => {
      if (!element) return;
      const shouldShow = key === mode;
      if (shouldShow) {
        element.hidden = false;
        requestAnimationFrame(() => element.classList.add('is-visible'));
      } else {
        element.classList.remove('is-visible');
        element.hidden = true;
      }
    });
  }

  /**
   * Update footer status text.
   * @param {string} message
   */
  setStatus(message) {
    if (this.elStatusMessage) {
      this.elStatusMessage.textContent = message;
    }
  }

  /**
   * Update the completion modal summary text.
   * @param {string} summary
   */
  setCompleteSummary(summary) {
    if (this.elCompleteSummary) {
      this.elCompleteSummary.textContent = summary;
    }
  }
}
