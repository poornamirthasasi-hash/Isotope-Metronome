/**
 * G1367: Isotope Metronome — Application Entry Point
 * Bootstraps core logic, StateManager FSM, levels, audio, input, rendering, and HUD.
 */

import { GAME_STATES, HALF_LIFE, STABILITY, TIMING } from './game/config.js';
import { EventBus } from './game/events.js';
import { createInitialState, applyLevelToState, resetSessionMetrics } from './game/state.js';
import { StateManager } from './game/stateManager.js';
import { AudioEngine } from './game/audio.js';
import { InputHandler } from './game/input.js';
import { GameEngine } from './game/engine.js';
import { MetronomeMechanism } from './game/metronome.js';
import { HalfLifeSystem } from './game/halfLifeSystem.js';
import { TemperatureSystem } from './game/temperatureSystem.js';
import { PlatformSystem } from './game/platformSystem.js';
import { CollisionSystem } from './game/collisionSystem.js';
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
  const metronome = new MetronomeMechanism(events);
  const halfLifeSystem = new HalfLifeSystem(events);
  const temperatureSystem = new TemperatureSystem(events);
  const platformSystem = new PlatformSystem(events);
  const collisionSystem = new CollisionSystem(events);
  const canvasManager = new CanvasManager(canvas);
  const effects = new EffectsManager();
  const renderer = new Renderer(canvasManager, effects);
  const hud = new HudController();

  const input = new InputHandler(canvas, events, {
    onPointerDown: (x, y, pointerId) => {
      if (state.mode !== GAME_STATES.PLAYING) return false;
      audio.unlock();
      metronome.updateLayout(canvasManager.getMetrics());
      const captured = metronome.handlePointerDown(x, y, pointerId);
      if (captured) {
        canvas.style.cursor = 'grabbing';
        return true;
      }
      // Clicking a platform selects it as the active cadence target
      const selected = platformSystem.handlePointerDown(x, y);
      if (selected) {
        halfLifeSystem.setTargetTempo(selected.targetBpm);
        state.bpm = selected.targetBpm;
        state.beatDuration = 60 / selected.targetBpm;
        syncMetronomeState();
        hud.sync(state);
        hud.setStatus(`Targeting ${selected.label} (${selected.targetBpm} BPM) — slide weight to synchronize.`);
        return true;
      }
      return false;
    },
    onPointerMove: (x, y, pointerId) => {
      if (state.mode !== GAME_STATES.PLAYING) {
        canvas.style.cursor = 'default';
        return;
      }
      metronome.updateLayout(canvasManager.getMetrics());
      metronome.handlePointerMove(x, y, pointerId);
      canvas.style.cursor = metronome.isDragging
        ? 'grabbing'
        : metronome.isHovering
          ? 'grab'
          : 'crosshair';
    },
    onPointerUp: (pointerId) => {
      metronome.handlePointerUp(pointerId);
      if (state.mode === GAME_STATES.PLAYING) {
        canvas.style.cursor = metronome.isHovering ? 'grab' : 'crosshair';
      }
    },
    onWheel: (deltaY, isFine) => {
      if (state.mode !== GAME_STATES.PLAYING) return;
      audio.unlock();
      metronome.handleWheel(deltaY, isFine);
    },
  });

  function loadLevel(index) {
    const level = levelManager.loadByIndex(index);
    state.levelIndex = levelManager.currentIndex;
    applyLevelToState(state, level);
    halfLifeSystem.configureForLevel(level);
    temperatureSystem.configureForLevel(level);
    platformSystem.configureForLevel(level);
    collisionSystem.configureForLevel(level);
    const firstPlat = platformSystem.getActivePlatform();
    if (firstPlat) {
      halfLifeSystem.setTargetTempo(firstPlat.targetBpm);
      state.bpm = firstPlat.targetBpm;
      state.beatDuration = 60 / firstPlat.targetBpm;
    }
    syncThermalState();
    metronome.reset();
    metronome.setLevelTarget(halfLifeSystem.targetCadenceBpm, { snapWeight: true });
    syncMetronomeState();
    effects.clear();
    hud.sync(state);
    return level;
  }

  function syncThermalState() {
    const snap = temperatureSystem.getSnapshot();
    const prevTempRounded = Math.round(state.temperatureC);
    const prevPhase = state.temperaturePhase;

    state.temperatureC = snap.temperatureC;
    state.temperaturePhase = snap.phase;
    state.temperatureNormalized = snap.normalizedTemp;
    state.thermalFactor = snap.thermalPeriodFactor;
    state.thermalRodScale = snap.rodScale;

    halfLifeSystem.setThermalFactor(snap.thermalPeriodFactor);

    // Refresh DOM HUD only when displayed integer °C or phase actually changes
    if (Math.round(snap.temperatureC) !== prevTempRounded || snap.phase !== prevPhase) {
      hud.sync(state);
    }
  }

  function syncMetronomeState() {
    const cadence = halfLifeSystem.lastCadence;
    const primarySnap = cadence?.items?.[0];
    if (primarySnap) {
      metronome.syncFromHalfLife({
        effectiveBpm: primarySnap.effectiveBpm,
        targetBpm: primarySnap.targetBpm,
        requiredWeightPosition: primarySnap.requiredWeightPosition,
      });
      state.isotopeRemaining = primarySnap.remainingFraction;
      state.oscillationPeriod = primarySnap.periodSeconds;
    }
    state.weightPosition = metronome.position;
    state.weightBpm = metronome.getEffectiveBpm();
    state.resonanceLocked = metronome.isLocked;
    state.pendulumAngle = metronome.pendulumAngle;
    state.platformCadenceBpm = cadence.cadenceBpm;
    state.platformSyncScore = cadence.syncScore;
    state.platformMatchQuality = cadence.matchQuality;
    state.syncedPlatforms = platformSystem.getSyncedCount();
    state.totalPlatforms = platformSystem.platforms.length;
  }

  function adjustTempo(deltaBpm) {
    if (state.mode !== GAME_STATES.PLAYING && state.mode !== GAME_STATES.PAUSED) return;
    const nextBpm = halfLifeSystem.adjustTargetTempo(deltaBpm);
    state.bpm = nextBpm;
    state.beatDuration = 60 / nextBpm;
    syncMetronomeState();
    hud.sync(state);
    hud.setStatus(`Target platform cadence adjusted to ${nextBpm} BPM.`);
  }

  function refreshLevelCards() {
    hud.populateLevelCards(
      levelManager.getAllLevels(),
      state.levelIndex,
      state.bestScores,
      (index) => stateManager.startLevel(index, 'level-card-click'),
      state.unlockedLevels,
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
          audio.stopMusic();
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
          audio.startMusic();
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
          audio.stopMusic();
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
    if (state.muted) {
      audio.stopMusic();
    } else {
      audio.unlock();
      if (stateManager.current === GAME_STATES.PLAYING) {
        audio.startMusic();
      }
    }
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
      halfLifeSystem.rechargePrimary(HALF_LIFE.PERFECT_RECHARGE_SECONDS);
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

  events.on('metronome:detent', ({ position }) => {
    audio.playDetent(position);
  });

  events.on('metronome:locked', () => {
    audio.playLock();
    const { x, y } = metronome.getWeightCenter();
    effects.spawnRing({
      x,
      y,
      startRadius: 12,
      maxRadius: 56,
      duration: 0.4,
      color: '#59e3c6',
      lineWidth: 2,
    });
  });

  events.on('temperature:phase-change', ({ to, temperatureC }) => {
    if (stateManager.current === GAME_STATES.PLAYING) {
      hud.setStatus(
        to === 'EXPANSION'
          ? `Thermal EXPANSION (${Math.round(temperatureC)}°C) — period stretching slower.`
          : `Thermal CONTRACTION (${Math.round(temperatureC)}°C) — period tightening faster.`,
      );
    }
    hud.sync(state);
  });

  events.on('collision:obstacle', ({ obstacle, x, y }) => {
    effects.spawnRing({
      x,
      y,
      startRadius: 4,
      maxRadius: 34,
      duration: 0.35,
      color: '#f26d6d',
      lineWidth: 2,
    });
    if (stateManager.current === GAME_STATES.PLAYING) {
      state.combo = 0;
      state.stability = Math.max(0, state.stability - 10);
      audio.playFeedback('DRIFT');
      hud.setStatus(`Blocked route hit (${obstacle.id})! -10% stability.`);
      if (state.stability <= 0) {
        stateManager.triggerGameOver('Containment breached after hitting blocked routes.');
        return;
      }
      hud.sync(state);
    }
  });

  events.on('collision:ring', ({ x, y }) => {
    effects.spawnRing({
      x,
      y,
      startRadius: 5,
      maxRadius: 28,
      duration: 0.3,
      color: '#f5b951',
      lineWidth: 1.8,
    });
  });

  events.on('platform:synced', ({ platform, syncedCount, totalCount }) => {
    audio.playSyncSuccess();
    state.score += 150;
    state.stability = Math.min(state.maxStability, state.stability + 8);
    effects.spawnRing({
      x: platform.bounds.x + platform.bounds.w * 0.5,
      y: platform.bounds.y + platform.bounds.h * 0.5,
      startRadius: 10,
      maxRadius: 72,
      duration: 0.55,
      color: '#59e3c6',
      lineWidth: 2.5,
    });

    // Complete level objective & unlock the next level when all platforms are synchronized
    if (syncedCount >= totalCount) {
      const totalLevels = levelManager.getAllLevels().length;
      if (state.levelIndex + 1 < totalLevels) {
        state.unlockedLevels = Math.max(state.unlockedLevels, state.levelIndex + 2);
      }
      hud.sync(state);
      hud.setStatus(`All ${totalCount} platforms synchronized! Level ${state.levelIndex + 2 <= totalLevels ? state.levelIndex + 2 + ' unlocked!' : 'complete!'}`);
      stateManager.completeLevel('all-platforms-synced');
      return;
    }

    const nextPlat = platformSystem.getActivePlatform();
    if (nextPlat && !nextPlat.synced) {
      halfLifeSystem.setTargetTempo(nextPlat.targetBpm);
      state.bpm = nextPlat.targetBpm;
      state.beatDuration = 60 / nextPlat.targetBpm;
    }
    hud.sync(state);
    hud.setStatus(
      `${platform.label} synchronized! (${syncedCount}/${totalCount}) +150 pts`,
    );
  });

  events.on('level:complete', () => {
    // Only auto-complete on targetBeats if all platforms are synced
    const syncedCount = platformSystem.getSyncedCount();
    const totalCount = platformSystem.platforms.length;
    if (totalCount > 0 && syncedCount < totalCount) {
      hud.setStatus(`Sync all platforms (${syncedCount}/${totalCount}) to complete the level.`);
      return;
    }
    const totalLevels = levelManager.getAllLevels().length;
    if (state.levelIndex + 1 < totalLevels) {
      state.unlockedLevels = Math.max(state.unlockedLevels, state.levelIndex + 2);
    }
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

  events.on('input:tempo', ({ direction }) => {
    adjustTempo(direction * HALF_LIFE.TEMPO_STEP_BPM);
  });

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
  document.getElementById('btn-tempo-down')?.addEventListener('click', () =>
    adjustTempo(-HALF_LIFE.TEMPO_STEP_BPM),
  );
  document.getElementById('btn-tempo-up')?.addEventListener('click', () =>
    adjustTempo(HALF_LIFE.TEMPO_STEP_BPM),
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

  // Global UI button click sound effect
  document.addEventListener('click', (event) => {
    if (event.target?.closest?.('button')) {
      audio.unlock();
      audio.playButton();
    }
  });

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
        const isPlaying = currentState.mode === GAME_STATES.PLAYING;
        metronome.update(dt, {
          slideDir: isPlaying ? input.getSlideDirection() : 0,
          fine: isPlaying && input.isFinePressed(),
          isPlaying,
          beatPhase,
        });
        // Gently advance ambient temperature during play (and softly on menus)
        temperatureSystem.update(isPlaying ? dt : dt * 0.35);
        syncThermalState();

        halfLifeSystem.setPrimaryWeightPosition(metronome.position);
        halfLifeSystem.update(dt, { isPlaying });
        platformSystem.update(dt, {
          effectiveBpm: metronome.getEffectiveBpm(),
          isPlaying,
        });
        collisionSystem.update(dt, {
          metrics: canvasManager.getMetrics(),
          metronome,
          platformSystem,
          rodScale: currentState.thermalRodScale ?? 1,
          isPlaying,
        });
        syncMetronomeState();

        renderer.update(dt, currentState, beatPhase);
      }
    },
    onRender: (currentState, beatPhase) => {
      renderer.render(
        currentState,
        levelManager.getCurrentLevel(),
        beatPhase,
        metronome,
        halfLifeSystem,
        platformSystem,
        collisionSystem,
      );
    },
  });

  engine.start();
}

document.addEventListener('DOMContentLoaded', bootstrap);
