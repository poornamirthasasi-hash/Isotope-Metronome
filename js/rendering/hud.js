/**
 * HUD & Overlay Controller
 * Bridges runtime game state to DOM indicators, level cards, summary grids,
 * and modal overlays for every game state.
 */

import { GAME_STATES } from '../game/config.js';
import { calculateAccuracy } from '../game/state.js';

export class HudController {
  constructor() {
    this.elLevel = document.getElementById('hud-level');
    this.elBpm = document.getElementById('hud-bpm');
    this.elScore = document.getElementById('hud-score');
    this.elBeat = document.getElementById('hud-beat');
    this.elStability = document.getElementById('hud-stability');
    this.elSync = document.getElementById('hud-sync');
    this.elTimer = document.getElementById('hud-timer');
    this.elAlign = document.getElementById('hud-align');
    this.elTempPhase = document.getElementById('hud-temp-phase');

    this.elMuteBtn = document.getElementById('btn-mute');
    this.elMuteLabel = document.getElementById('mute-label');
    this.elPauseBtn = document.getElementById('btn-pause');
    this.elTempoDownBtn = document.getElementById('btn-tempo-down');
    this.elTempoUpBtn = document.getElementById('btn-tempo-up');

    this.elStatusMessage = document.getElementById('status-message');
    this.elStatusState = document.getElementById('status-state');

    this.elLevelGrid = document.getElementById('level-grid');
    this.elCompleteSummary = document.getElementById('complete-summary');
    this.elCompleteStats = document.getElementById('complete-stats');
    this.elGameOverSummary = document.getElementById('gameover-summary');
    this.elGameOverStats = document.getElementById('gameover-stats');

    this.menuSubPanels = {
      instructions: document.getElementById('panel-instructions'),
      controls: document.getElementById('panel-controls'),
    };
    this.activeSubPanel = null;

    this.overlays = {
      [GAME_STATES.MAIN_MENU]: document.getElementById('overlay-menu'),
      [GAME_STATES.LEVEL_SELECT]: document.getElementById('overlay-levels'),
      [GAME_STATES.PAUSED]: document.getElementById('overlay-pause'),
      [GAME_STATES.LEVEL_COMPLETE]: document.getElementById('overlay-complete'),
      [GAME_STATES.GAME_OVER]: document.getElementById('overlay-gameover'),
    };
  }

  /**
   * Render interactive level cards inside the Level Selection overlay.
   * @param {import('../levels/levelSchema.js').LevelDefinition[]} levels
   * @param {number} activeIndex
   * @param {Record<string, number>} bestScores
   * @param {(index: number) => void} onSelectLevel
   */
  populateLevelCards(levels, activeIndex, bestScores, onSelectLevel, unlockedLevels = levels.length) {
    if (!this.elLevelGrid) return;
    this.elLevelGrid.innerHTML = '';

    levels.forEach((level, index) => {
      const isLocked = index >= unlockedLevels;
      const card = document.createElement('button');
      card.type = 'button';
      card.disabled = isLocked;
      card.className = `level-card${index === activeIndex ? ' is-active' : ''}${isLocked ? ' is-locked' : ''}`;
      card.style.setProperty('--level-accent', level.accentColor || '#59e3c6');
      card.setAttribute('role', 'listitem');

      const best = bestScores[level.id] ?? 0;

      const code = document.createElement('span');
      code.className = 'level-card-code';
      code.textContent = isLocked
        ? `Phase ${String(index + 1).padStart(2, '0')} · LOCKED`
        : `Phase ${String(index + 1).padStart(2, '0')}`;

      const title = document.createElement('h3');
      title.className = 'level-card-title';
      title.textContent = level.name;

      const desc = document.createElement('p');
      desc.className = 'level-card-desc';
      desc.textContent = isLocked
        ? `Complete Phase ${String(index).padStart(2, '0')} to unlock.`
        : level.description;

      const meta = document.createElement('div');
      meta.className = 'level-card-meta';
      meta.innerHTML = `
        <span>${level.bpm} BPM</span>
        <span>${level.beatsPerMeasure}/4</span>
        <span>${level.platforms ? level.platforms.length : 2} platforms</span>
        <span>Best ${best}</span>
      `;

      card.append(code, title, desc, meta);
      if (!isLocked) {
        card.addEventListener('click', () => onSelectLevel(index));
      }
      this.elLevelGrid.appendChild(card);
    });
  }

  /**
   * Update numeric HUD indicators, stability color cue, and status pill.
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
    if (this.elStability) {
      const pct = Math.max(0, Math.round(state.stability));
      this.elStability.textContent = `${pct}%`;
      this.elStability.classList.remove('stability-ok', 'stability-warn', 'stability-crit');
      if (pct <= 25) this.elStability.classList.add('stability-crit');
      else if (pct <= 60) this.elStability.classList.add('stability-warn');
      else this.elStability.classList.add('stability-ok');
    }
    if (this.elTempPhase) {
      const tempVal = Math.round(state.temperatureC ?? 22);
      const isExpansion = state.temperaturePhase !== 'CONTRACTION';
      this.elTempPhase.textContent = `${isExpansion ? 'EXPANSION' : 'CONTRACTION'} ${tempVal}°C`;
      this.elTempPhase.classList.toggle('thermal-expansion', isExpansion);
      this.elTempPhase.classList.toggle('thermal-contraction', !isExpansion);
    }
    if (this.elSync) {
      const synced = state.syncedPlatforms ?? 0;
      const total = state.totalPlatforms ?? 2;
      this.elSync.textContent = `${synced} / ${total}`;
      this.elSync.style.color = synced >= total && total > 0 ? '#59e3c6' : '';
    }
    if (this.elTimer) {
      const totalSec = Math.max(0, Math.floor(state.sessionTime ?? 0));
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      this.elTimer.textContent = `${mins}:${secs}`;
    }
    if (this.elAlign) {
      const locked = Boolean(state.resonanceLocked);
      this.elAlign.textContent = locked ? 'ALIGNED' : 'OFFSET';
      this.elAlign.classList.toggle('align-ok', locked);
      this.elAlign.classList.toggle('align-off', !locked);
    }
    if (this.elStatusState) {
      this.elStatusState.textContent = state.mode;
      this.elStatusState.dataset.state = state.mode;
    }
    const inSession =
      state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED;
    if (this.elTempoDownBtn) this.elTempoDownBtn.disabled = !inSession;
    if (this.elTempoUpBtn) this.elTempoUpBtn.disabled = !inSession;
    if (this.elPauseBtn) {
      this.elPauseBtn.disabled = !inSession;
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
   * Passing `PLAYING` or `RESTART` hides all modal overlays.
   * @param {string} mode
   */
  setOverlay(mode) {
    if (mode !== GAME_STATES.MAIN_MENU) {
      this.closeMenuPanel();
    }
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
   * Open a Main Menu informational sub-panel ('instructions' | 'controls').
   * @param {'instructions' | 'controls'} panelKey
   */
  openMenuPanel(panelKey) {
    this.closeMenuPanel();
    const panel = this.menuSubPanels[panelKey];
    if (!panel) return;
    this.activeSubPanel = panelKey;
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('is-visible'));
  }

  /**
   * Close any currently open Main Menu sub-panel.
   * @returns {boolean} True if a panel was open and closed
   */
  closeMenuPanel() {
    if (!this.activeSubPanel) return false;
    Object.values(this.menuSubPanels).forEach((panel) => {
      if (!panel) return;
      panel.classList.remove('is-visible');
      panel.hidden = true;
    });
    this.activeSubPanel = null;
    return true;
  }

  /**
   * Check whether a Main Menu sub-panel is currently open.
   * @returns {boolean}
   */
  hasOpenMenuPanel() {
    return this.activeSubPanel !== null;
  }

  /**
   * Update footer status message text.
   * @param {string} message
   */
  setStatus(message) {
    if (this.elStatusMessage) {
      this.elStatusMessage.textContent = message;
    }
  }

  /**
   * Populate the Level Complete modal summary and metrics grid.
   * @param {object} state
   */
  renderCompleteSummary(state) {
    if (this.elCompleteSummary) {
      this.elCompleteSummary.textContent = `"${state.levelName}" stabilized successfully.`;
    }
    this._renderStatGrid(this.elCompleteStats, [
      { label: 'Score', value: String(state.score) },
      { label: 'Accuracy', value: `${calculateAccuracy(state)}%` },
      { label: 'Max Combo', value: `${state.maxCombo}x` },
      { label: 'Stability', value: `${Math.max(0, Math.round(state.stability))}%` },
    ]);
  }

  /**
   * Populate the Game Over modal summary and metrics grid.
   * @param {object} state
   */
  renderGameOverSummary(state) {
    if (this.elGameOverSummary) {
      this.elGameOverSummary.textContent =
        state.gameOverReason || 'Containment stability dropped to zero.';
    }
    this._renderStatGrid(this.elGameOverStats, [
      { label: 'Score', value: String(state.score) },
      { label: 'Beats', value: `${state.totalBeats} / ${state.targetBeats}` },
      { label: 'Max Combo', value: `${state.maxCombo}x` },
      { label: 'Drifts', value: String(state.driftHits) },
    ]);
  }

  /**
   * @param {HTMLElement | null} container
   * @param {Array<{ label: string, value: string }>} items
   */
  _renderStatGrid(container, items) {
    if (!container) return;
    container.innerHTML = '';
    for (const item of items) {
      const cell = document.createElement('div');
      cell.className = 'stat-cell';

      const label = document.createElement('span');
      label.className = 'stat-cell-label';
      label.textContent = item.label;

      const value = document.createElement('span');
      value.className = 'stat-cell-value';
      value.textContent = item.value;

      cell.append(label, value);
      container.appendChild(cell);
    }
  }
}
