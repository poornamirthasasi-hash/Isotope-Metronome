/**
 * Master Canvas Renderer
 * Draws the oscilloscope grid, isotope orbital rings, metronome hand, effects, and debug HUD.
 */

import { GAME_STATES, PALETTE } from '../game/config.js';

export class Renderer {
  /**
   * @param {import('./canvasManager.js').CanvasManager} canvasManager
   * @param {import('./effects.js').EffectsManager} effects
   */
  constructor(canvasManager, effects) {
    this.canvasManager = canvasManager;
    this.effects = effects;
  }

  /**
   * Render a complete frame.
   * @param {object} state
   * @param {import('../levels/levelSchema.js').LevelDefinition} level
   * @param {number} beatPhase Normalized [0, 1) position within the current beat
   */
  render(state, level, beatPhase) {
    const { ctx, width, height } = this.canvasManager;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const baseRadius = Math.min(width, height) * 0.25;
    const accent = level.accentColor || PALETTE.isotope;

    this.canvasManager.clear(PALETTE.background);

    this._drawAmbientGlow(ctx, cx, cy, baseRadius * 2.1, accent, beatPhase);
    this._drawGrid(ctx, width, height);
    this._drawOrbits(ctx, cx, cy, baseRadius, level.orbitCount || 2, state.elapsedTime, accent);
    this._drawProgressRing(ctx, cx, cy, baseRadius + 28, state, accent);
    this._drawMetronomeCore(ctx, cx, cy, baseRadius, beatPhase, state, level, accent);

    this.effects.render(ctx);

    this._drawJudgement(ctx, cx, cy + baseRadius + 64, state);

    if (state.debugVisible) {
      this._drawDebugOverlay(ctx, state, level, beatPhase);
    }
  }

  _drawAmbientGlow(ctx, cx, cy, radius, accent, beatPhase) {
    const pulse = Math.pow(1 - beatPhase, 3);
    const gradient = ctx.createRadialGradient(cx, cy, 4, cx, cy, radius);
    gradient.addColorStop(0, this._withAlpha(accent, 0.1 + pulse * 0.1));
    gradient.addColorStop(0.5, this._withAlpha(accent, 0.03));
    gradient.addColorStop(1, 'rgba(7, 11, 16, 0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.canvasManager.width, this.canvasManager.height);
  }

  _drawGrid(ctx, width, height) {
    const step = 40;
    ctx.save();
    ctx.lineWidth = 1;

    ctx.beginPath();
    for (let x = (width * 0.5) % step; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = (height * 0.5) % step; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.strokeStyle = PALETTE.gridMinor;
    ctx.stroke();

    // Central axis crosshairs
    ctx.beginPath();
    ctx.moveTo(width * 0.5, 0);
    ctx.lineTo(width * 0.5, height);
    ctx.moveTo(0, height * 0.5);
    ctx.lineTo(width, height * 0.5);
    ctx.strokeStyle = PALETTE.gridMajor;
    ctx.stroke();

    ctx.restore();
  }

  _drawOrbits(ctx, cx, cy, baseRadius, orbitCount, elapsedTime, accent) {
    ctx.save();
    ctx.translate(cx, cy);

    for (let i = 0; i < orbitCount; i += 1) {
      const rx = baseRadius * (1.28 + i * 0.14);
      const ry = baseRadius * (0.44 + i * 0.06);
      const tilt = (i * Math.PI) / orbitCount + elapsedTime * 0.05;

      ctx.save();
      ctx.rotate(tilt);

      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = this._withAlpha(accent, 0.14);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Orbiting isotope electron node
      const angle = elapsedTime * (0.55 + i * 0.22) * (i % 2 === 0 ? 1 : -1);
      const ex = Math.cos(angle) * rx;
      const ey = Math.sin(angle) * ry;

      ctx.beginPath();
      ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(accent, 0.72);
      ctx.fill();

      ctx.restore();
    }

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
      ctx.beginPath();
      ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMetronomeCore(ctx, cx, cy, baseRadius, beatPhase, state, level, accent) {
    const pulse = Math.pow(1 - beatPhase, 3.5);
    const coreRadius = 18 + pulse * 10;

    ctx.save();

    // Outer calibrated dial ring
    ctx.beginPath();
    ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
    ctx.strokeStyle = this._withAlpha(accent, 0.32 + pulse * 0.28);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Beat division markers around the dial
    for (let i = 0; i < level.beatsPerMeasure; i += 1) {
      const markerAngle = -Math.PI / 2 + (i / level.beatsPerMeasure) * Math.PI * 2;
      const isActive = state.mode === GAME_STATES.PLAYING && i === state.beatIndex;
      const inner = baseRadius - (i === 0 ? 14 : 9);
      const outer = baseRadius + (i === 0 ? 10 : 6);

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(markerAngle) * inner, cy + Math.sin(markerAngle) * inner);
      ctx.lineTo(cx + Math.cos(markerAngle) * outer, cy + Math.sin(markerAngle) * outer);
      ctx.strokeStyle = isActive ? '#ffffff' : this._withAlpha(accent, i === 0 ? 0.9 : 0.45);
      ctx.lineWidth = i === 0 ? 3 : 2;
      ctx.stroke();
    }

    // Sweeping metronome hand synced to the current measure
    const measureProgress =
      ((state.beatIndex + beatPhase) / level.beatsPerMeasure) % 1;
    const handAngle = -Math.PI / 2 + measureProgress * Math.PI * 2;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(handAngle) * (baseRadius - 6),
      cy + Math.sin(handAngle) * (baseRadius - 6),
    );
    ctx.strokeStyle = this._withAlpha(accent, 0.85);
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Hand tip node
    ctx.beginPath();
    ctx.arc(
      cx + Math.cos(handAngle) * baseRadius,
      cy + Math.sin(handAngle) * baseRadius,
      5,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = '#e8f1f5';
    ctx.fill();

    // Central isotope nucleus
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
    ctx.fillStyle = this._withAlpha(accent, 0.22 + pulse * 0.35);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = accent;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#e8f1f5';
    ctx.fill();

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

  _drawDebugOverlay(ctx, state, level, beatPhase) {
    const lines = [
      `FPS: ${state.fps}`,
      `STATE: ${state.mode}`,
      `LEVEL: ${level.id} (${level.bpm} BPM, ${level.beatsPerMeasure}/4)`,
      `BEAT: ${state.totalBeats}/${state.targetBeats} (phase ${beatPhase.toFixed(2)})`,
      `COMBO: ${state.combo}`,
    ];

    ctx.save();
    ctx.fillStyle = 'rgba(7, 11, 16, 0.78)';
    ctx.fillRect(14, 14, 290, 20 + lines.length * 16);
    ctx.strokeStyle = PALETTE.gridMajor;
    ctx.strokeRect(14, 14, 290, 20 + lines.length * 16);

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
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
}
