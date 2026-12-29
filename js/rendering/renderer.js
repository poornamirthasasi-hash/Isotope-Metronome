/**
 * Master Canvas Renderer
 * Coordinates the futuristic cyclotron laboratory environment, calibrated
 * metronome core, progress ring, shockwave effects, judgement text, and debug HUD.
 */

import { GAME_STATES, PALETTE } from '../game/config.js';
import { CyclotronEnvironment } from './environment.js';
import { MetronomeRenderer } from './metronomeRenderer.js';
import { CadenceRenderer } from './cadenceRenderer.js';

export class Renderer {
  /**
   * @param {import('./canvasManager.js').CanvasManager} canvasManager
   * @param {import('./effects.js').EffectsManager} effects
   * @param {CyclotronEnvironment} [environment]
   * @param {MetronomeRenderer} [metronomeRenderer]
   * @param {CadenceRenderer} [cadenceRenderer]
   */
  constructor(
    canvasManager,
    effects,
    environment = new CyclotronEnvironment(),
    metronomeRenderer = new MetronomeRenderer(),
    cadenceRenderer = new CadenceRenderer(),
  ) {
    this.canvasManager = canvasManager;
    this.effects = effects;
    this.environment = environment;
    this.metronomeRenderer = metronomeRenderer;
    this.cadenceRenderer = cadenceRenderer;
  }

  /**
   * Advance animated environment layers.
   * @param {number} dt
   * @param {object} state
   * @param {number} beatPhase
   */
  update(dt, state, beatPhase) {
    const pulse = Math.pow(1 - beatPhase, 3);
    const activeBoost = state.mode === GAME_STATES.PLAYING ? 0.35 : 0;
    this.environment.update(dt, activeBoost + pulse * 0.45);
  }

  /**
   * Render a complete frame.
   * @param {object} state
   * @param {import('../levels/levelSchema.js').LevelDefinition} level
   * @param {number} beatPhase Normalized [0, 1) position within the current beat
   * @param {import('../game/metronome.js').MetronomeMechanism} [metronome]
   * @param {import('../game/halfLifeSystem.js').HalfLifeSystem} [halfLifeSystem]
   */
  render(
    state,
    level,
    beatPhase,
    metronome = null,
    halfLifeSystem = null,
    platformSystem = null,
    collisionSystem = null,
  ) {
    const metrics = this.canvasManager.getMetrics();
    const { ctx } = this.canvasManager;
    const { cx, cy, arenaRadius } = metrics;
    const accent =
      state.mode === GAME_STATES.GAME_OVER
        ? PALETTE.alert
        : level.accentColor || PALETTE.isotope;

    this.canvasManager.clear(PALETTE.background);

    // 1. Futuristic cyclotron laboratory chamber & glowing containment rings
    this.environment.render(ctx, metrics, {
      accent,
      secondaryAccent: level.secondaryColor || null,
      changingTrails: Boolean(level.changingTrails),
      elapsedTime: state.elapsedTime,
      beatPhase,
      orbitCount: level.orbitCount || 2,
      isPlaying: state.mode === GAME_STATES.PLAYING,
    });

    // Subtle ambient thermal tint haze (warm amber in EXPANSION, cool ice-blue in CONTRACTION)
    this._drawThermalAtmosphere(ctx, metrics, state);

    // 2. Flanking resonance platforms driven by their own target tempos
    if (
      halfLifeSystem &&
      (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED)
    ) {
      this.cadenceRenderer.renderPlatforms(ctx, metrics, halfLifeSystem, accent, platformSystem);
    }

    // 3. Session progress arc riding cleanly inside the outer containment track
    this._drawProgressRing(ctx, cx, cy, arenaRadius * 1.02, state, accent);

    // 4. Swinging cyclotron pendulum arm synced to the sliding weight's BPM & thermal expansion
    if (metronome) {
      metronome.updateLayout(metrics);
      this.metronomeRenderer.renderPendulum(
        ctx,
        metrics,
        metronome,
        accent,
        state.thermalRodScale ?? 1,
      );
    }

    // 5. Calibrated metronome dial, beam sweep, and glowing isotope nucleus
    this._drawMetronomeCore(ctx, cx, cy, arenaRadius * 0.72, beatPhase, state, level, accent);

    // 6. Environmental magnetic baffle obstacles & collision flashes
    if (
      collisionSystem &&
      (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED)
    ) {
      collisionSystem.render(ctx, metrics, accent);
    }

    // 7. Expanding beat / player pulse shockwave rings
    this.effects.render(ctx);

    // 7. Interactive horizontal rail & sliding pendulum weight (during play & pause)
    if (
      metronome &&
      (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED)
    ) {
      this.metronomeRenderer.renderRailControl(ctx, metronome, accent, state.elapsedTime);
    }

    // 8. Half-life decay, platform cadence & thermal telemetry card
    if (
      halfLifeSystem &&
      (state.mode === GAME_STATES.PLAYING || state.mode === GAME_STATES.PAUSED)
    ) {
      this.cadenceRenderer.renderTelemetry(ctx, metrics, halfLifeSystem, accent, {
        hideForDebug: state.debugVisible,
        thermal: {
          phase: state.temperaturePhase,
          temperatureC: state.temperatureC,
          thermalPeriodFactor: state.thermalFactor,
        },
      });
    }

    // 9. Timing judgement feedback clearly above the cyclotron core
    this._drawJudgement(ctx, cx, cy - arenaRadius * 0.96, state);

    // 9b. Guided on-canvas instruction banner during Level 1 Tutorial Room
    if (level.isTutorial && state.mode === GAME_STATES.PLAYING) {
      this._drawTutorialBanner(ctx, metrics, state, platformSystem, accent);
    }

    // 10. Optional developer telemetry overlay (press F3 or `)
    if (state.debugVisible) {
      this._drawDebugOverlay(ctx, metrics, state, level, beatPhase);
    }
  }

  _drawThermalAtmosphere(ctx, metrics, state) {
    const norm = state.temperatureNormalized ?? 0;
    const strength = Math.abs(norm);
    if (strength < 0.04) return;

    const { width, height, cx, cy, arenaRadius } = metrics;
    const tint = norm > 0 ? '255, 138, 66' : '90, 206, 255';
    const alpha = Math.min(0.14, strength * 0.13);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(
      cx,
      cy,
      arenaRadius * 0.8,
      cx,
      cy,
      Math.max(width, height) * 0.65,
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, `rgba(${tint}, ${alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  _drawProgressRing(ctx, cx, cy, radius, state, accent) {
    const progress =
      state.targetBeats > 0 ? Math.min(1, state.totalBeats / state.targetBeats) : 0;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (progress > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.strokeStyle = this._withAlpha(accent, 0.32);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMetronomeCore(ctx, cx, cy, dialRadius, beatPhase, state, level, accent) {
    const pulse = Math.pow(1 - beatPhase, 3.5);
    const coreRadius = Math.max(12, dialRadius * 0.14) + pulse * (dialRadius * 0.065);

    ctx.save();

    // Inner calibrated timing track
    ctx.beginPath();
    ctx.arc(cx, cy, dialRadius, 0, Math.PI * 2);
    ctx.strokeStyle = this._withAlpha(accent, 0.3 + pulse * 0.28);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Beat division tick markers around the dial
    for (let i = 0; i < level.beatsPerMeasure; i += 1) {
      const markerAngle = -Math.PI / 2 + (i / level.beatsPerMeasure) * Math.PI * 2;
      const isActive = state.mode === GAME_STATES.PLAYING && i === state.beatIndex;
      const inner = dialRadius - (i === 0 ? 12 : 8);
      const outer = dialRadius + (i === 0 ? 10 : 6);

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(markerAngle) * inner, cy + Math.sin(markerAngle) * inner);
      ctx.lineTo(cx + Math.cos(markerAngle) * outer, cy + Math.sin(markerAngle) * outer);
      ctx.strokeStyle = isActive ? '#ffffff' : this._withAlpha(accent, i === 0 ? 0.92 : 0.45);
      ctx.lineWidth = i === 0 ? 3 : 2;
      ctx.stroke();
    }

    // Sweeping metronome phase beam with soft trailing wedge
    const measureProgress =
      ((state.beatIndex + beatPhase) / level.beatsPerMeasure) % 1;
    const handAngle = -Math.PI / 2 + measureProgress * Math.PI * 2;
    const trailSpan = 0.52;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, dialRadius, handAngle - trailSpan, handAngle);
    ctx.closePath();
    const wedgeGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, dialRadius);
    wedgeGrad.addColorStop(0, this._withAlpha(accent, 0.04));
    wedgeGrad.addColorStop(1, this._withAlpha(accent, 0.16 + pulse * 0.08));
    ctx.fillStyle = wedgeGrad;
    ctx.fill();

    // Crisp luminous hand beam
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(handAngle) * dialRadius,
      cy + Math.sin(handAngle) * dialRadius,
    );
    ctx.strokeStyle = this._withAlpha(accent, 0.85);
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Hand tip glowing orb
    const tipX = cx + Math.cos(handAngle) * dialRadius;
    const tipY = cy + Math.sin(handAngle) * dialRadius;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 7 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = this._withAlpha(accent, 0.35);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(tipX, tipY, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f2fdff';
    ctx.fill();

    // Central isotope core halo + nucleus
    const haloGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coreRadius * 2.1);
    haloGrad.addColorStop(0, this._withAlpha(accent, 0.42 + pulse * 0.25));
    haloGrad.addColorStop(0.55, this._withAlpha(accent, 0.1));
    haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = haloGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.fillStyle = this._withAlpha(accent, 0.22 + pulse * 0.3);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, coreRadius * 0.24), 0, Math.PI * 2);
    ctx.fillStyle = '#f2fdff';
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  _drawTutorialBanner(ctx, metrics, state, platformSystem, accent) {
    const syncedCount = platformSystem?.getSyncedCount?.() ?? 0;
    const activePlat = platformSystem?.getActivePlatform?.();
    const totalPlats = platformSystem?.platforms?.length ?? 2;

    let stepTitle = 'STEP 1 / 3  ·  ADJUST WEIGHT';
    let stepBody = 'Drag the bottom rail (or hold ← / →) to match the glowing target diamond.';

    if (syncedCount === 0 && activePlat && state.resonanceLocked) {
      stepTitle = `STEP 2 / 3  ·  SYNC ${activePlat.label} (${activePlat.targetBpm} BPM)`;
      stepBody = 'Hold your weight locked on the tempo until the platform bar fills.';
    } else if (syncedCount > 0 && syncedCount < totalPlats) {
      stepTitle = `STEP 2 / 3  ·  SYNC NEXT PLATFORM (${syncedCount}/${totalPlats})`;
      stepBody = activePlat
        ? `Slide weight to ${activePlat.targetBpm} BPM to synchronize ${activePlat.label}.`
        : 'All platforms synced!';
    } else if (syncedCount >= totalPlats) {
      stepTitle = 'STEP 3 / 3  ·  PULSE ON BEAT';
      stepBody = 'Tap Space or Click when the sweeping beam crosses a dial marker.';
    }

    const { width } = metrics;
    const boxW = Math.min(480, width - 36);
    const boxH = 48;
    const bx = (width - boxW) * 0.5;
    const by = 14;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 15, 24, 0.88)';
    ctx.strokeStyle = this._withAlpha(accent, 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(bx, by, boxW, boxH);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = accent;
    ctx.fillText(stepTitle, bx + boxW * 0.5, by + 18);

    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e8f1f5';
    ctx.fillText(stepBody, bx + boxW * 0.5, by + 36);
    ctx.restore();
  }

  _drawJudgement(ctx, x, y, state) {
    if (!state.lastJudgement || state.lastJudgementTime < 0) return;
    const age = state.elapsedTime - state.lastJudgementTime;
    if (age > 0.75) return;

    const alpha = Math.max(0, 1 - age / 0.75);
    const colorMap = {
      PERFECT: PALETTE.isotope,
      GOOD: PALETTE.amber,
      DRIFT: PALETTE.alert,
    };

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = colorMap[state.lastJudgement] || PALETTE.textPrimary;
    ctx.fillText(state.lastJudgement, x, y - age * 14);
    ctx.restore();
  }

  _drawDebugOverlay(ctx, metrics, state, level, beatPhase) {
    const lines = [
      `FPS: ${state.fps}`,
      `CANVAS: ${metrics.width}x${metrics.height} @ ${metrics.dpr}x`,
      `SCALE: ${metrics.scale.toFixed(2)} | RADIUS: ${metrics.arenaRadius.toFixed(0)}px`,
      `STATE: ${state.mode} (prev: ${state.previousMode ?? 'none'})`,
      `TRANSITIONS: ${state.transitionCount} (${state.lastTransitionReason})`,
      `LEVEL: ${level.id} (${level.bpm} BPM, ${level.beatsPerMeasure}/4)`,
      `BEAT: ${state.totalBeats}/${state.targetBeats} (phase ${beatPhase.toFixed(2)})`,
      `STABILITY: ${Math.round(state.stability)}% | COMBO: ${state.combo}`,
      `WEIGHT: ${Math.round(state.weightBpm)} BPM (${(state.weightPosition * 100).toFixed(0)}%) ${state.resonanceLocked ? 'LOCK' : 'OFFSET'}`,
      `HALF-LIFE: ${Math.round(state.isotopeRemaining * 100)}% | T=${state.oscillationPeriod.toFixed(3)}s | SYNC=${state.platformSyncScore}%`,
      `TEMP: ${state.temperaturePhase} ${Math.round(state.temperatureC)}°C (${state.thermalFactor.toFixed(2)}x)`,
    ];

    const panelW = 310;
    const panelH = 20 + lines.length * 16;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 10, 18, 0.84)';
    ctx.fillRect(14, 14, panelW, panelH);
    ctx.strokeStyle = PALETTE.gridMajor;
    ctx.strokeRect(14, 14, panelW, panelH);

    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = PALETTE.isotope;
    lines.forEach((line, index) => {
      ctx.fillText(line, 24, 34 + index * 16);
    });
    ctx.restore();
  }

  _withAlpha(hex, alpha) {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
  }
}
