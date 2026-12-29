/**
 * Interactive Metronome & Pendulum Renderer
 * Draws the swinging cyclotron pendulum arm with trail, the horizontal calibrated
 * rail, the target resonance notch, and the smooth sliding pendulum weight handle
 * with live velocity tilt, hover/drag glow, and BPM readout feedback.
 */

import { METRONOME, PALETTE } from '../game/config.js';

export class MetronomeRenderer {
  /**
   * Draw the swinging pendulum arm inside the cyclotron chamber.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} metrics
   * @param {import('../game/metronome.js').MetronomeMechanism} mechanism
   * @param {string} accent
   * @param {number} [rodScale=1] Subtle thermal expansion (>1) / contraction (<1) scale
   */
  renderPendulum(ctx, metrics, mechanism, accent, rodScale = 1) {
    const { cx, cy, arenaRadius } = metrics;
    const pivotY = cy + arenaRadius * 0.62;
    const armLength = arenaRadius * 1.18 * rodScale;
    const activeColor = mechanism.isLocked ? accent : PALETTE.amber;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Subtle swing arc guide behind the pendulum arm
    ctx.beginPath();
    ctx.arc(
      cx,
      pivotY,
      armLength,
      -Math.PI * 0.5 - METRONOME.PENDULUM_MAX_ANGLE,
      -Math.PI * 0.5 + METRONOME.PENDULUM_MAX_ANGLE,
    );
    ctx.strokeStyle = this._withAlpha(activeColor, 0.14);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Motion trail behind the swinging arm tip
    for (let i = 1; i < mechanism.trail.length; i += 1) {
      const point = mechanism.trail[i];
      const theta = -Math.PI * 0.5 + point.angle;
      const tipX = cx + Math.cos(theta) * armLength;
      const tipY = pivotY + Math.sin(theta) * armLength;
      const radius = 3.5 + point.life * 4;

      ctx.beginPath();
      ctx.arc(tipX, tipY, radius, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(activeColor, point.life * 0.14);
      ctx.fill();
    }

    // Current pendulum arm vector
    const armTheta = -Math.PI * 0.5 + mechanism.pendulumAngle;
    const bobX = cx + Math.cos(armTheta) * armLength;
    const bobY = pivotY + Math.sin(armTheta) * armLength;

    // Soft glowing outer rod stroke
    ctx.beginPath();
    ctx.moveTo(cx, pivotY);
    ctx.lineTo(bobX, bobY);
    ctx.strokeStyle = this._withAlpha(activeColor, 0.25 + mechanism.apexFlash * 0.28);
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp core metallic rod
    ctx.beginPath();
    ctx.moveTo(cx, pivotY);
    ctx.lineTo(bobX, bobY);
    ctx.strokeStyle = this._withAlpha('#e8fbff', 0.82);
    ctx.lineWidth = 2;
    ctx.stroke();

    // Counter-weight bob riding along the arm at the player's slider position
    const weightRatio = 0.28 + (1 - mechanism.position) * 0.44;
    const counterX = cx + Math.cos(armTheta) * (armLength * weightRatio);
    const counterY = pivotY + Math.sin(armTheta) * (armLength * weightRatio);
    ctx.save();
    ctx.translate(counterX, counterY);
    ctx.rotate(mechanism.pendulumAngle);
    ctx.fillStyle = this._withAlpha(activeColor, 0.42);
    ctx.strokeStyle = '#e8fbff';
    ctx.lineWidth = 1.4;
    this._roundRect(ctx, -9, -5, 18, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Glowing pendulum tip bob (flashes softly at beat reversal apex)
    const tipHaloR = 14 + mechanism.apexFlash * 10;
    const tipGrad = ctx.createRadialGradient(bobX, bobY, 1, bobX, bobY, tipHaloR);
    tipGrad.addColorStop(0, this._withAlpha('#f2fdff', 0.85));
    tipGrad.addColorStop(0.45, this._withAlpha(activeColor, 0.45 + mechanism.apexFlash * 0.35));
    tipGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.beginPath();
    ctx.arc(bobX, bobY, tipHaloR, 0, Math.PI * 2);
    ctx.fillStyle = tipGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bobX, bobY, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#f2fdff';
    ctx.fill();

    // Pivot hub anchor at bottom of inner dial
    ctx.beginPath();
    ctx.arc(cx, pivotY, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1622';
    ctx.fill();
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, pivotY, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#e8fbff';
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw the interactive horizontal rail and sliding pendulum weight handle.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../game/metronome.js').MetronomeMechanism} mechanism
   * @param {string} accent
   * @param {number} elapsedTime
   */
  renderRailControl(ctx, mechanism, accent, elapsedTime) {
    const { left, right, y, width } = mechanism.rail;
    const weight = mechanism.getWeightCenter();
    const target = mechanism.getTargetCenter();
    const statusColor = mechanism.isLocked ? accent : PALETTE.amber;
    const isActive = mechanism.isDragging || mechanism.isHovering;

    ctx.save();

    // Sleek recessed housing plate behind the rail
    const platePadX = 24;
    const plateH = 42;
    ctx.fillStyle = 'rgba(6, 13, 22, 0.78)';
    ctx.strokeStyle = this._withAlpha(isActive ? statusColor : accent, isActive ? 0.45 : 0.2);
    ctx.lineWidth = 1.25;
    this._roundRect(ctx, left - platePadX, y - plateH * 0.5, width + platePadX * 2, plateH, 10);
    ctx.fill();
    ctx.stroke();

    // Calibrated BPM tick marks along the track
    const bpmStep = 10;
    const bpmRange = METRONOME.MAX_BPM - METRONOME.MIN_BPM;
    ctx.textAlign = 'center';
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

    for (let bpm = METRONOME.MIN_BPM; bpm <= METRONOME.MAX_BPM; bpm += bpmStep) {
      const t = (bpm - METRONOME.MIN_BPM) / bpmRange;
      const tx = left + t * width;
      const isMajor = bpm % 20 === 0;

      ctx.beginPath();
      ctx.moveTo(tx, y - (isMajor ? 10 : 6));
      ctx.lineTo(tx, y + (isMajor ? 10 : 6));
      ctx.strokeStyle = isMajor ? 'rgba(176, 224, 238, 0.36)' : 'rgba(130, 185, 205, 0.16)';
      ctx.lineWidth = isMajor ? 1.4 : 1;
      ctx.stroke();

      if (isMajor && width >= 280) {
        ctx.fillStyle = 'rgba(142, 172, 188, 0.68)';
        ctx.fillText(String(bpm), tx, y + 32);
      }
    }

    // Metallic horizontal rail slot
    ctx.fillStyle = '#040910';
    this._roundRect(ctx, left, y - 4, width, 8, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(135, 204, 224, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Rail end-cap brackets
    [left, right].forEach((capX) => {
      ctx.fillStyle = '#19293a';
      ctx.strokeStyle = this._withAlpha(accent, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(capX, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Glowing energy bridge connecting the current weight position and target notch
    const segLeft = Math.min(weight.x, target.x);
    const segW = Math.abs(weight.x - target.x);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (segW > 2) {
      ctx.fillStyle = this._withAlpha(statusColor, 0.42);
      this._roundRect(ctx, segLeft, y - 3, segW, 6, 3);
      ctx.fill();
    } else {
      // Resonant full-rail shimmer when locked on target BPM
      ctx.fillStyle = this._withAlpha(accent, 0.2 + mechanism.lockPulse * 0.3);
      this._roundRect(ctx, left, y - 2, width, 4, 2);
      ctx.fill();
    }
    ctx.restore();

    // Target BPM diamond marker on the rail
    const beaconPulse = 0.6 + 0.4 * Math.sin(elapsedTime * 4.5);
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = this._withAlpha(accent, 0.25 + beaconPulse * 0.25);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeRect(-6, -6, 12, 12);
    ctx.restore();

    // Kinetic sliding pendulum weight handle
    const lean = Math.max(-0.14, Math.min(0.14, mechanism.velocity * 0.08));
    const handleW = isActive ? 34 : 30;
    const handleH = isActive ? 28 : 24;

    ctx.save();
    ctx.translate(weight.x, weight.y);
    ctx.rotate(lean);

    // Outer glow halo on hover, drag, or resonance lock
    if (isActive || mechanism.lockPulse > 0.02 || mechanism.isLocked) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const haloAlpha = mechanism.isDragging
        ? 0.48
        : mechanism.isHovering
          ? 0.32
          : mechanism.lockPulse * 0.5 + 0.16;
      const haloGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
      haloGrad.addColorStop(0, this._withAlpha(statusColor, haloAlpha));
      haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fillStyle = haloGrad;
      ctx.fill();
      ctx.restore();
    }

    // Weight body gradient (futuristic brushed titanium)
    const bodyGrad = ctx.createLinearGradient(0, -handleH * 0.5, 0, handleH * 0.5);
    bodyGrad.addColorStop(0, '#2a4055');
    bodyGrad.addColorStop(0.45, '#132130');
    bodyGrad.addColorStop(1, '#0b141f');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = isActive ? '#e8fbff' : statusColor;
    ctx.lineWidth = isActive ? 2 : 1.6;
    this._roundRect(ctx, -handleW * 0.5, -handleH * 0.5, handleW, handleH, 6);
    ctx.fill();
    ctx.stroke();

    // Precision grip ribs
    ctx.strokeStyle = 'rgba(220, 244, 255, 0.25)';
    ctx.lineWidth = 1;
    [-8, 8].forEach((rx) => {
      ctx.beginPath();
      ctx.moveTo(rx, -handleH * 0.28);
      ctx.lineTo(rx, handleH * 0.28);
      ctx.stroke();
    });

    // Central illuminated status core bar
    ctx.fillStyle = statusColor;
    this._roundRect(ctx, -2.5, -handleH * 0.34, 5, handleH * 0.68, 2.5);
    ctx.fill();
    ctx.restore();

    // Floating BPM readout badge directly above the sliding weight
    const bpmText = `${Math.round(mechanism.getEffectiveBpm())} BPM`;
    const delta = mechanism.targetBpm - mechanism.getEffectiveBpm();
    const guide = mechanism.isLocked ? ' LOCK' : delta > 0 ? ' ►' : ' ◄';
    const label = `${bpmText}${guide}`;

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const badgeW = ctx.measureText(label).width + 16;
    const badgeH = 20;
    const badgeX = Math.max(left - 18, Math.min(right + 18 - badgeW, weight.x - badgeW * 0.5));
    const badgeY = y - plateH * 0.5 - badgeH - 7;

    ctx.fillStyle = 'rgba(6, 13, 22, 0.9)';
    ctx.strokeStyle = this._withAlpha(statusColor, 0.72);
    ctx.lineWidth = 1.2;
    this._roundRect(ctx, badgeX, badgeY, badgeW, badgeH, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mechanism.isLocked ? '#eafffb' : PALETTE.amber;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);

    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  _withAlpha(hex, alpha) {
    if (!hex || typeof hex !== 'string' || !hex.startsWith('#')) return hex;
    const clean = hex.slice(1);
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
  }
}
