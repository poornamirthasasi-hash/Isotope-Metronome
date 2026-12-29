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
   * Render left & right resonance platforms synced to the calculated cadence.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} metrics
   * @param {import('../game/halfLifeSystem.js').HalfLifeSystem} halfLifeSystem
   * @param {string} accent
   */
  renderPlatforms(ctx, metrics, halfLifeSystem, accent) {
    const { width, cx, cy, arenaRadius } = metrics;
    const cadence = halfLifeSystem.lastCadence;
    if (!cadence || !cadence.items || cadence.items.length === 0) return;

    const qualityColor =
      cadence.matchQuality === 'LOCKED'
        ? accent
        : cadence.matchQuality === 'NEAR'
          ? PALETTE.amber
          : PALETTE.alert;

    // Position platforms flanking the stator ring cleanly if viewport has room
    const offsetX = Math.min(width * 0.41, arenaRadius * 1.98);
    if (offsetX < arenaRadius * 1.56) return;

    const platW = Math.max(48, Math.min(82, arenaRadius * 0.42));
    const platH = 12;
    const flash = halfLifeSystem.platformPulseFlash;

    [-1, 1].forEach((side, idx) => {
      const px = cx + side * offsetX;
      const py = cy + Math.sin((halfLifeSystem.platformPhase + idx * 0.5) * Math.PI * 2) * 8;
      const isActiveSide = cadence.activePlatformIndex === idx;
      const glow = isActiveSide ? 0.55 + flash * 0.45 : 0.16;

      ctx.save();

      // Luminous sync conduit linking stator ring to the platform when LOCKED / NEAR
      if (cadence.matchQuality !== 'DRIFT') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const statorEdgeX = cx + side * (arenaRadius * 1.48);
        ctx.beginPath();
        ctx.moveTo(statorEdgeX, cy);
        ctx.lineTo(px - side * (platW * 0.5), py);
        ctx.strokeStyle = this._withAlpha(qualityColor, isActiveSide ? 0.24 + flash * 0.2 : 0.08);
        ctx.lineWidth = isActiveSide ? 2.5 : 1.2;
        ctx.setLineDash(cadence.matchQuality === 'LOCKED' ? [] : [5, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Platform halo glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = this._withAlpha(qualityColor, glow * 0.3);
      this._roundRect(ctx, px - platW * 0.58, py - platH, platW * 1.16, platH * 2, 8);
      ctx.fill();
      ctx.restore();

      // Metallic platform plate
      ctx.fillStyle = '#0c1724';
      ctx.strokeStyle = this._withAlpha(qualityColor, isActiveSide ? 0.92 : 0.32);
      ctx.lineWidth = isActiveSide ? 2 : 1.2;
      this._roundRect(ctx, px - platW * 0.5, py - platH * 0.5, platW, platH, 5);
      ctx.fill();
      ctx.stroke();

      // Active illuminated strip
      ctx.fillStyle = this._withAlpha(qualityColor, glow);
      this._roundRect(ctx, px - platW * 0.36, py - 2, platW * 0.72, 4, 2);
      ctx.fill();

      // Label above platform
      ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isActiveSide ? '#e8fbff' : 'rgba(142, 172, 188, 0.58)';
      ctx.fillText(idx === 0 ? 'PLAT-A' : 'PLAT-B', px, py - 14);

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
