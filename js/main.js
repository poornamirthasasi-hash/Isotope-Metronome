/**
 * G1367: Isotope Metronome — Application Entry Point
 * Bootstraps core logic, levels, audio, input, rendering, and HUD modules.
 */

import { GAME_STATES, TIMING } from './game/config.js';
import { EventBus } from './game/events.js';
import { createInitialState, applyLevelToState } from './game/state.js';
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

  hud.populateLevels(levelManager.getAllLevels());

  function loadLevel(index) {
    const level = levelManager.loadByIndex(index);
    state.levelIndex = levelManager.currentIndex;
    applyLevelToState(state, level);
    effects.clear();
    hud.sync(state);
    return level;
  }

  function startSession(levelIndex = hud.getSelectedLevelIndex()) {
    audio.unlock();
    const level = loadLevel(levelIndex);
    state.mode = GAME_STATES.PLAYING;
    hud.setOverlay(state.mode);
    hud.sync(state);
    hud.setStatus(`Active: ${level.name} — tap Space or Click in time with the pulse.`);
  }

  function togglePause() {
    if (state.mode === GAME_STATES.PLAYING) {
      state.mode = GAME_STATES.PAUSED;
      hud.setOverlay(state.mode);
      hud.sync(state);
      hud.setStatus('Session paused.');
    } else if (state.mode === GAME_STATES.PAUSED) {
      state.mode = GAME_STATES.PLAYING;
      hud.setOverlay(state.mode);
      hud.sync(state);
      hud.setStatus(`Resumed: ${state.levelName}`);
    }
  }

  function returnToTitle() {
    state.mode = GAME_STATES.TITLE;
    effects.clear();
    hud.setOverlay(state.mode);
    hud.sync(state);
    hud.setStatus('Ready — press Launch Session or Space to begin.');
  }

  function toggleMute() {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
    if (!state.muted) audio.unlock();
    hud.sync(state);
    hud.setStatus(state.muted ? 'Audio muted.' : 'Audio enabled.');
  }

  function handlePulseInput() {
    audio.unlock();

    if (state.mode === GAME_STATES.TITLE) {
      startSession();
      return;
    }
    if (state.mode !== GAME_STATES.PLAYING) return;

    const phase = (state.beatAccumulator / state.beatDuration) % 1;
    const distanceToBeat = Math.min(phase, 1 - phase);

    let judgement = 'DRIFT';
    let points = 0;
    let color = '#f26d6d';

    if (distanceToBeat <= TIMING.PERFECT_WINDOW_RATIO) {
      judgement = 'PERFECT';
      points = 100;
      color = '#59e3c6';
      state.combo += 1;
    } else if (distanceToBeat <= TIMING.GOOD_WINDOW_RATIO) {
      judgement = 'GOOD';
      points = 50;
      color = '#f5b951';
      state.combo += 1;
    } else {
      state.combo = 0;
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

    hud.sync(state);
  }

  // Event bus subscriptions
  events.on('metronome:beat', ({ isAccent }) => {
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

  events.on('level:complete', ({ levelName, score }) => {
    state.mode = GAME_STATES.LEVEL_COMPLETE;
    hud.setCompleteSummary(`Completed "${levelName}" with a calibration score of ${score}.`);
    hud.setOverlay(state.mode);
    hud.sync(state);
    hud.setStatus(`Cycle stabilized — ${levelName} complete.`);
  });

  events.on('input:pulse', handlePulseInput);
  events.on('input:pause', togglePause);
  events.on('input:mute', toggleMute);
  events.on('input:restart', () => {
    if (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED) {
      startSession(state.levelIndex);
    }
  });
  events.on('input:debug', () => {
    state.debugVisible = !state.debugVisible;
  });

  // UI button bindings
  document.getElementById('btn-start')?.addEventListener('click', () => startSession());
  document.getElementById('btn-pause')?.addEventListener('click', togglePause);
  document.getElementById('btn-mute')?.addEventListener('click', toggleMute);
  document.getElementById('btn-resume')?.addEventListener('click', togglePause);
  document.getElementById('btn-restart')?.addEventListener('click', () => startSession(state.levelIndex));
  document.getElementById('btn-menu')?.addEventListener('click', returnToTitle);
  document.getElementById('btn-replay')?.addEventListener('click', () => startSession(state.levelIndex));
  document.getElementById('btn-complete-menu')?.addEventListener('click', returnToTitle);
  document.getElementById('btn-next-level')?.addEventListener('click', () => {
    const nextLevel = levelManager.advance();
    startSession(levelManager.currentIndex);
    hud.setStatus(`Loaded ${nextLevel.name} (${nextLevel.bpm} BPM).`);
  });

  // Initialize subsystems
  canvasManager.attach();
  input.attach();
  loadLevel(0);
  hud.setOverlay(state.mode);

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
