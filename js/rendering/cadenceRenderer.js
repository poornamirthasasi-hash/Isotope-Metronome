/**
 * Platform Cadence & Half-Life Telemetry Renderer
 * Draws flanking cyclotron resonance platforms that flip/pulse in exact sync
 * with the calculated platform cadence, plus a compact lab telemetry card
 * showing isotope half-life N(t), effective oscillation period T, frequency f,
 * and platform sync status.
 */

import { PALETTE } from '../game/config.js';

export class CadenceRenderer {
  /**
   * Render multiple animated resonance platforms, each moving and pulsing at its
   * own distinct target tempo with visual cadence and sync progress indicators.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} metrics
   * @param {import('../game/halfLifeSystem.js').HalfLifeSystem} halfLifeSystem
   * @param {string} accent
   * @param {import('../game/platformSystem.js').PlatformSystem | null} [platformSystem]
   */
  renderPlatforms(ctx, metrics, halfLifeSystem, accent, platformSystem = null) {
    const { width, height, cx, cy, arenaRadius } = metrics;
    const platforms = platformSystem?.platforms ?? [];
    if (platforms.length === 0) return;

    // Position platforms flanking the stator ring cleanly if viewport has room
    const offsetX = Math.min(width * 0.41, arenaRadius * 2.02);
    if (offsetX < arenaRadius * 1.42) return;

    const platW = Math.max(82, Math.min(118, arenaRadius * 0.62));
    const platH = 44;

    const leftCount = platforms.filter((p) => p.side < 0).length;
    const rightCount = platforms.filter((p) => p.side >= 0).length;

    platforms.forEach((plat, idx) => {
      const side = plat.side < 0 ? -1 : 1;
      const sideTotal = side < 0 ? leftCount : rightCount;
      const slotSpacing = Math.min(92, (height - 180) / Math.max(1, sideTotal));
      const baseY = cy + (plat.slot - (sideTotal - 1) * 0.5) * slotSpacing;

      // Animated vertical movement synced to this platform's own target tempo
      const bounce = Math.sin(plat.phase * Math.PI * 2) * 9;
      const px = cx + side * offsetX;
      const py = baseY + bounce;

      const isActive = platformSystem.activeIndex === idx;
      const color = plat.synced
        ? '#59e3c6'
        : plat.matchQuality === 'LOCKED'
          ? accent
          : plat.matchQuality === 'NEAR'
            ? PALETTE.amber
            : plat.accentColor || accent;

      // Save screen bounds for click-to-target interaction
      plat.bounds.x = px - platW * 0.5;
      plat.bounds.y = py - platH * 0.5;
      plat.bounds.w = platW;
      plat.bounds.h = platH;

      ctx.save();

      // Luminous sync conduit linking stator ring to the active/synced platform
      if (isActive || plat.synced) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const statorEdgeX = cx + side * (arenaRadius * 1.48);
        ctx.beginPath();
        ctx.moveTo(statorEdgeX, cy);
        ctx.lineTo(px - side * (platW * 0.5), py);
        ctx.strokeStyle = this._withAlpha(
          color,
          plat.synced ? 0.34 : 0.16 + plat.pulseFlash * 0.22,
        );
        ctx.lineWidth = plat.synced ? 2.4 : isActive ? 2 : 1.2;
        ctx.setLineDash(plat.synced || plat.matchQuality === 'LOCKED' ? [] : [5, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Expanding beat pulse ring around the platform cadence orb
      const orbX = px - side * (platW * 0.33);
      const orbY = py - 5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (plat.pulseFlash > 0.04) {
        ctx.beginPath();
        ctx.arc(orbX, orbY, 5 + (1 - plat.pulseFlash) * 14, 0, Math.PI * 2);
        ctx.strokeStyle = this._withAlpha(color, plat.pulseFlash * 0.65);
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(orbX, orbY, 4.2 + plat.pulseFlash * 1.8, 0, Math.PI * 2);
      ctx.fillStyle = plat.synced ? '#eafffb' : color;
      ctx.fill();
      ctx.restore();

      // Platform metallic card body
      ctx.fillStyle = isActive ? 'rgba(12, 26, 40, 0.92)' : 'rgba(8, 17, 28, 0.84)';
      ctx.strokeStyle = this._withAlpha(color, plat.synced ? 0.95 : isActive ? 0.85 : 0.36);
      ctx.lineWidth = isActive || plat.synced ? 2 : 1.2;
      this._roundRect(ctx, px - platW * 0.5, py - platH * 0.5, platW, platH, 8);
      ctx.fill();
      ctx.stroke();

      // Re-draw cadence orb on top of card body so it reads cleanly
      ctx.beginPath();
      ctx.arc(orbX, orbY, 4 + plat.pulseFlash * 1.6, 0, Math.PI * 2);
      ctx.fillStyle = plat.synced ? '#eafffb' : color;
      ctx.fill();

      // Label & target tempo readout
      const textX = px + side * -6;
      ctx.textAlign = 'center';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = isActive || plat.synced ? '#e8fbff' : 'rgba(162, 192, 208, 0.82)';
      ctx.fillText(plat.label, textX, py - 7);

      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = color;
      ctx.fillText(`${plat.targetBpm} BPM`, textX, py + 7);

      // Sync progress bar along bottom edge of platform
      const barW = platW - 16;
      const barX = px - barW * 0.5;
      const barY = py + platH * 0.5 - 7;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      this._roundRect(ctx, barX, barY, barW, 3.5, 2);
      ctx.fill();

      const fillPct = plat.synced ? 1 : plat.syncProgress;
      if (fillPct > 0.01) {
        ctx.fillStyle = color;
        this._roundRect(ctx, barX, barY, Math.max(4, barW * fillPct), 3.5, 2);
        ctx.fill();
      }

      // Status micro-tag above card
      const statusText = plat.synced
        ? 'SYNCED'
        : isActive
          ? plat.matchQuality === 'LOCKED'
            ? 'HOLD...'
            : 'TARGET'
          : '';
      if (statusText) {
        ctx.font = '700 8px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText(statusText, px, py - platH * 0.5 - 5);
      }

      ctx.restore();
    });
  }

  /**
   * Draw the compact Half-Life & Platform Cadence telemetry panel on the top-left.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} metrics
   * @param {import('../game/halfLifeSystem.js').HalfLifeSystem} halfLifeSystem
   * @param {string} accent
   * @param {object} [options]
   */
  renderTelemetry(ctx, metrics, halfLifeSystem, accent, { hideForDebug = false, thermal = null } = {}) {
    if (hideForDebug || metrics.width < 520) return;

    const primary = halfLifeSystem.getPrimary();
    const cadence = halfLifeSystem.lastCadence;
    if (!primary || !cadence || !cadence.items.length) return;

    const snap = cadence.items[0];
    const qualityColor =
      cadence.matchQuality === 'LOCKED'
        ? accent
        : cadence.matchQuality === 'NEAR'
          ? PALETTE.amber
          : PALETTE.alert;

    const x = 16;
    const y = 16;
    const w = 236;
    const h = thermal ? 132 : 114;

    ctx.save();

    // Panel backdrop
    ctx.fillStyle = 'rgba(6, 13, 22, 0.8)';
    ctx.strokeStyle = this._withAlpha(qualityColor, 0.34);
    ctx.lineWidth = 1.2;
    this._roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    // Header + status badge
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillStyle = 'rgba(142, 172, 188, 0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(`HALF-LIFE  T½ ${snap.halfLife}s`, x + 12, y + 20);

    ctx.textAlign = 'right';
    ctx.fillStyle = qualityColor;
    ctx.fillText(cadence.matchQuality, x + w - 12, y + 20);

    // Isotope decay bar N(t)
    const barX = x + 12;
    const barY = y + 30;
    const barW = w - 24;
    const barH = 7;
    const rem = Math.max(0, Math.min(1, snap.remainingFraction));
    const decayColor = rem > 0.5 ? accent : rem > 0.25 ? PALETTE.amber : PALETTE.alert;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    this._roundRect(ctx, barX, barY, barW, barH, 3.5);
    ctx.fill();

    ctx.fillStyle = decayColor;
    this._roundRect(ctx, barX, barY, Math.max(4, barW * rem), barH, 3.5);
    ctx.fill();

    // Numeric metrics rows
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const rows = [
      ['Isotope N(t)', `${Math.round(rem * 100)}%`],
      ['Period T', `${snap.periodSeconds.toFixed(3)} s`],
      ['Cadence f', `${cadence.cadenceHz.toFixed(2)} Hz (${Math.round(cadence.cadenceBpm)})`],
      ['Sync Match', `${cadence.syncScore}%  [${cadence.mode}]`],
    ];
    if (thermal) {
      const sign = thermal.temperatureC >= 0 ? '+' : '';
      rows.push([
        thermal.phase === 'EXPANSION' ? 'Expansion' : 'Contraction',
        `${sign}${Math.round(thermal.temperatureC)}°C (${thermal.thermalPeriodFactor.toFixed(2)}x)`,
      ]);
    }

    rows.forEach(([label, value], i) => {
      const ry = y + 54 + i * 16;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(130, 160, 178, 0.78)';
      ctx.fillText(label, x + 12, ry);

      ctx.textAlign = 'right';
      if (i === 4 && thermal) {
        ctx.fillStyle = thermal.phase === 'EXPANSION' ? '#ff9c59' : '#70d6ff';
      } else {
        ctx.fillStyle = i === 3 ? qualityColor : '#e8f1f5';
      }
      ctx.fillText(value, x + w - 12, ry);
    });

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
