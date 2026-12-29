/**
 * G1367: Isotope Metronome — Application Entry Point
 * Bootstraps core logic, StateManager FSM, levels, audio, input, rendering, and HUD.
 */

import { GAME_STATES, STABILITY, TIMING } from './game/config.js';
import { EventBus } from './game/events.js';
import { createInitialState, applyLevelToState, resetSessionMetrics } from './game/state.js';
import { StateManager } from './game/stateManager.js';
import { AudioEngine } from './game/audio.js';
import { InputHandler } from './game/input.js';
import { GameEngine } from './game/engine.js';
import { LevelManager } from './levels/levelManager.js';
import { CanvasManager } from './rendering/canvasManager.js';
import { EffectsManager } from './rendering/effects.js';
import { Renderer } from './rendering/renderer.js';
import { HudController } from './rendering/hud.js';

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) {
    throw new Error('Could not find #game-canvas element.');
  }

  const events = new EventBus();
  const state = createInitialState();
  const levelManager = new LevelManager();
  const audio = new AudioEngine();
  const input = new InputHandler(canvas, events);
  const canvasManager = new CanvasManager(canvas);
  const effects = new EffectsManager();
  const renderer = new Renderer(canvasManager, effects);
  const hud = new HudController();

  function loadLevel(index) {
    const level = levelManager.loadByIndex(index);
    state.levelIndex = levelManager.currentIndex;
    applyLevelToState(state, level);
    effects.clear();
    hud.sync(state);
    return level;
  }

  function refreshLevelCards() {
    hud.populateLevelCards(
      levelManager.getAllLevels(),
      state.levelIndex,
      state.bestScores,
      (index) => stateManager.startLevel(index, 'level-card-click'),
    );
  }

  function saveBestScore() {
    const prevBest = state.bestScores[state.levelId] ?? 0;
    if (state.score > prevBest) {
      state.bestScores[state.levelId] = state.score;
    }
  }

  // Centralized State Machine lifecycle handlers
  const stateManager = new StateManager({
    state,
    events,
    handlers: {
      [GAME_STATES.MAIN_MENU]: {
        onEnter: () => {
          effects.clear();
          hud.setOverlay(GAME_STATES.MAIN_MENU);
          hud.sync(state);
          hud.setStatus('Main Menu — press Start Game or open Level Selection.');
        },
      },
      [GAME_STATES.LEVEL_SELECT]: {
        onEnter: () => {
          refreshLevelCards();
          hud.setOverlay(GAME_STATES.LEVEL_SELECT);
          hud.sync(state);
          hud.setStatus('Level Selection — pick an isotope calibration phase.');
        },
      },
      [GAME_STATES.RESTART]: {
        onEnter: ({ meta }) => {
          const targetIndex =
            typeof meta.levelIndex === 'number' ? meta.levelIndex : state.levelIndex;
          const level = loadLevel(targetIndex);
          resetSessionMetrics(state);
          hud.setOverlay(GAME_STATES.RESTART);
          hud.sync(state);
          hud.setStatus(`Restarting ${level.name}...`);
        },
      },
      [GAME_STATES.PLAYING]: {
        onEnter: ({ prevState, meta }) => {
          audio.unlock();
          // Load fresh level data when entering from menus/complete (RESTART already reset state)
          if (
            prevState === GAME_STATES.MAIN_MENU ||
            prevState === GAME_STATES.LEVEL_SELECT ||
            prevState === GAME_STATES.LEVEL_COMPLETE
          ) {
            const targetIndex =
              typeof meta.levelIndex === 'number' ? meta.levelIndex : state.levelIndex;
            loadLevel(targetIndex);
          }
          hud.setOverlay(GAME_STATES.PLAYING);
          hud.sync(state);
          hud.setStatus(
            prevState === GAME_STATES.PAUSED
              ? `Resumed: ${state.levelName}`
              : `Active: ${state.levelName} — tap Space or Click in time with the pulse.`,
          );
        },
      },
      [GAME_STATES.PAUSED]: {
        onEnter: () => {
          hud.setOverlay(GAME_STATES.PAUSED);
          hud.sync(state);
          hud.setStatus('Session paused — press Esc to resume or R to restart.');
        },
      },
      [GAME_STATES.LEVEL_COMPLETE]: {
        onEnter: () => {
          saveBestScore();
          hud.renderCompleteSummary(state);
          hud.setOverlay(GAME_STATES.LEVEL_COMPLETE);
          hud.sync(state);
          hud.setStatus(`Cycle stabilized — ${state.levelName} complete!`);
        },
      },
      [GAME_STATES.GAME_OVER]: {
        onEnter: () => {
          saveBestScore();
          hud.renderGameOverSummary(state);
          hud.setOverlay(GAME_STATES.GAME_OVER);
          hud.sync(state);
          hud.setStatus('Containment breach — press Restart Level or R to retry.');
        },
      },
    },
  });

  function toggleMute() {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    if (!state.muted) audio.unlock();
    hud.sync(state);
    hud.setStatus(state.muted ? 'Audio muted.' : 'Audio enabled.');
  }

  function handlePulseInput() {
    audio.unlock();

    if (stateManager.current === GAME_STATES.MAIN_MENU) {
      if (hud.hasOpenMenuPanel()) return;
      stateManager.startLevel(state.levelIndex, 'pulse-start');
      return;
    }
    if (stateManager.current === GAME_STATES.GAME_OVER) {
      stateManager.restartLevel(state.levelIndex, 'pulse-retry');
      return;
    }
    if (stateManager.current !== GAME_STATES.PLAYING) return;

    const phase = (state.beatAccumulator / state.beatDuration) % 1;
    const distanceToBeat = Math.min(phase, 1 - phase);

    let judgement = 'DRIFT';
    let points = 0;
    let color = '#f26d6d';

    if (distanceToBeat <= TIMING.PERFECT_WINDOW_RATIO) {
      judgement = 'PERFECT';
      points = 100;
      color = '#59e3c6';
      state.perfectHits += 1;
      state.combo += 1;
      state.stability = Math.min(state.maxStability, state.stability + STABILITY.PERFECT_RESTORE);
    } else if (distanceToBeat <= TIMING.GOOD_WINDOW_RATIO) {
      judgement = 'GOOD';
      points = 50;
      color = '#f5b951';
      state.goodHits += 1;
      state.combo += 1;
      state.stability = Math.min(state.maxStability, state.stability + STABILITY.GOOD_RESTORE);
    } else {
      state.driftHits += 1;
      state.combo = 0;
      state.stability = Math.max(0, state.stability - STABILITY.DRIFT_PENALTY);
    }

    if (state.combo > state.maxCombo) {
      state.maxCombo = state.combo;
    }

    state.score += points;
    state.lastJudgement = judgement;
    state.lastJudgementTime = state.elapsedTime;

    audio.playFeedback(judgement);
    const { cx, cy, arenaRadius } = canvasManager.getMetrics();
    effects.spawnRing({
      x: cx,
      y: cy,
      startRadius: arenaRadius * 0.16,
      maxRadius: arenaRadius * 1.18,
      duration: 0.45,
      color,
      lineWidth: judgement === 'PERFECT' ? 3 : 2,
    });

    if (state.stability <= 0) {
      stateManager.triggerGameOver(
        `Containment lost on beat ${state.totalBeats + 1} after ${state.driftHits} drift pulses.`,
      );
      return;
    }

    hud.sync(state);
  }

  // Engine & input event subscriptions
  events.on('metronome:beat', ({ isAccent }) => {
    if (stateManager.current !== GAME_STATES.PLAYING) return;
    audio.playTick(isAccent);
    const level = levelManager.getCurrentLevel();
    const { cx, cy, arenaRadius } = canvasManager.getMetrics();
    effects.spawnRing({
      x: cx,
      y: cy,
      startRadius: arenaRadius * 0.89,
      maxRadius: arenaRadius * 1.48,
      duration: 0.62,
      color: isAccent ? '#e8fbff' : level.accentColor,
      lineWidth: isAccent ? 2.5 : 1.6,
    });
    hud.sync(state);
  });

  events.on('level:complete', () => {
    stateManager.completeLevel('target-beats-reached');
  });

  events.on('input:pulse', handlePulseInput);

  events.on('input:confirm', () => {
    if (stateManager.current === GAME_STATES.MAIN_MENU) {
      if (hud.hasOpenMenuPanel()) {
        hud.closeMenuPanel();
        return;
      }
      stateManager.startLevel(state.levelIndex, 'enter-start');
    } else if (stateManager.current === GAME_STATES.LEVEL_COMPLETE) {
      const nextIndex = (state.levelIndex + 1) % levelManager.getAllLevels().length;
      stateManager.startLevel(nextIndex, 'enter-next-level');
    } else if (stateManager.current === GAME_STATES.GAME_OVER) {
      stateManager.restartLevel(state.levelIndex, 'enter-retry');
    }
  });

  events.on('input:levels', () => {
    if (
      stateManager.current === GAME_STATES.MAIN_MENU ||
      stateManager.current === GAME_STATES.PAUSED ||
      stateManager.current === GAME_STATES.LEVEL_COMPLETE ||
      stateManager.current === GAME_STATES.GAME_OVER
    ) {
      stateManager.goToLevelSelect('shortcut-key-l');
    }
  });

  events.on('input:pause', () => {
    if (hud.closeMenuPanel()) {
      hud.setStatus('Main Menu — press Start Game or open Level Selection.');
      return;
    }
    if (stateManager.current === GAME_STATES.LEVEL_SELECT) {
      stateManager.goToMainMenu('esc-from-levels');
    } else {
      stateManager.togglePause();
    }
  });

  events.on('input:mute', toggleMute);

  events.on('input:restart', () => {
    if (
      stateManager.current === GAME_STATES.PLAYING ||
      stateManager.current === GAME_STATES.PAUSED ||
      stateManager.current === GAME_STATES.LEVEL_COMPLETE ||
      stateManager.current === GAME_STATES.GAME_OVER
    ) {
      stateManager.restartLevel(state.levelIndex, 'shortcut-key-r');
    }
  });

  events.on('input:debug', () => {
    state.debugVisible = !state.debugVisible;
  });

  // UI button bindings mapped cleanly to StateManager functions
  document.getElementById('btn-start')?.addEventListener('click', () =>
    stateManager.startLevel(state.levelIndex, 'menu-play'),
  );
  document.getElementById('btn-level-select')?.addEventListener('click', () =>
    stateManager.goToLevelSelect('menu-level-select'),
  );
  document.getElementById('btn-instructions')?.addEventListener('click', () => {
    hud.openMenuPanel('instructions');
    hud.setStatus('Instructions — press Esc or Back to Menu to close.');
  });
  document.getElementById('btn-controls')?.addEventListener('click', () => {
    hud.openMenuPanel('controls');
    hud.setStatus('Controls — press Esc or Back to Menu to close.');
  });
  document.getElementById('btn-close-instructions')?.addEventListener('click', () => {
    hud.closeMenuPanel();
    hud.setStatus('Main Menu — press Start Game or open Level Selection.');
  });
  document.getElementById('btn-close-controls')?.addEventListener('click', () => {
    hud.closeMenuPanel();
    hud.setStatus('Main Menu — press Start Game or open Level Selection.');
  });
  document.getElementById('panel-instructions')?.addEventListener('click', (event) => {
    if (event.target?.id === 'panel-instructions') hud.closeMenuPanel();
  });
  document.getElementById('panel-controls')?.addEventListener('click', (event) => {
    if (event.target?.id === 'panel-controls') hud.closeMenuPanel();
  });
  document.getElementById('btn-levels-back')?.addEventListener('click', () =>
    stateManager.goToMainMenu('levels-back'),
  );
  document.getElementById('btn-pause')?.addEventListener('click', () =>
    stateManager.togglePause(),
  );
  document.getElementById('btn-mute')?.addEventListener('click', toggleMute);
  document.getElementById('btn-resume')?.addEventListener('click', () =>
    stateManager.resume('pause-resume'),
  );
  document.getElementById('btn-restart')?.addEventListener('click', () =>
    stateManager.restartLevel(state.levelIndex, 'pause-restart'),
  );
  document.getElementById('btn-pause-levels')?.addEventListener('click', () =>
    stateManager.goToLevelSelect('pause-level-select'),
  );
  document.getElementById('btn-menu')?.addEventListener('click', () =>
    stateManager.goToMainMenu('pause-menu'),
  );
  document.getElementById('btn-next-level')?.addEventListener('click', () => {
    const nextIndex = (state.levelIndex + 1) % levelManager.getAllLevels().length;
    stateManager.startLevel(nextIndex, 'complete-next-level');
  });
  document.getElementById('btn-replay')?.addEventListener('click', () =>
    stateManager.restartLevel(state.levelIndex, 'complete-restart'),
  );
  document.getElementById('btn-complete-levels')?.addEventListener('click', () =>
    stateManager.goToLevelSelect('complete-level-select'),
  );
  document.getElementById('btn-complete-menu')?.addEventListener('click', () =>
    stateManager.goToMainMenu('complete-menu'),
  );
  document.getElementById('btn-gameover-restart')?.addEventListener('click', () =>
    stateManager.restartLevel(state.levelIndex, 'gameover-restart'),
  );
  document.getElementById('btn-gameover-levels')?.addEventListener('click', () =>
    stateManager.goToLevelSelect('gameover-level-select'),
  );
  document.getElementById('btn-gameover-menu')?.addEventListener('click', () =>
    stateManager.goToMainMenu('gameover-menu'),
  );

  // Initialize subsystems
  canvasManager.attach();
  input.attach();
  loadLevel(0);
  refreshLevelCards();
  hud.setOverlay(stateManager.current);

  const engine = new GameEngine({
    state,
    events,
    onUpdate: (dt, currentState, beatPhase) => {
      effects.update(dt);
      if (currentState.mode !== GAME_STATES.PAUSED) {
        renderer.update(dt, currentState, beatPhase);
      }
    },
    onRender: (currentState, beatPhase) => {
      renderer.render(currentState, levelManager.getCurrentLevel(), beatPhase);
    },
  });

  engine.start();
}

document.addEventListener('DOMContentLoaded', bootstrap);
