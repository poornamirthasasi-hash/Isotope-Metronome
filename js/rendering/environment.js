/**
 * Cyclotron Laboratory Environment Renderer
 * Draws the futuristic subterranean laboratory chamber, magnetic stator housing,
 * dual "D" cyclotron electrodes, glowing multi-layer containment rings, plasma
 * stream particles, and ambient ionized dust motes.
 *
 * Heavy static geometry is cached on an offscreen canvas and regenerated only
 * when viewport dimensions or the active level accent color change.
 */

const COIL_COUNT = 12;
const BEAM_PARTICLE_COUNT = 18;
const DUST_MOTE_COUNT = 34;

export class CyclotronEnvironment {
  constructor() {
    /** @type {HTMLCanvasElement} */
    this._cacheCanvas = document.createElement('canvas');
    /** @type {CanvasRenderingContext2D | null} */
    this._cacheCtx = this._cacheCanvas.getContext('2d');

    this._cacheKey = '';
    this._coilPhase = 0;

    // Seeded ambient particles normalized to container radius/dimensions.
    this._beamParticles = Array.from({ length: BEAM_PARTICLE_COUNT }, (_, i) => ({
      angle: (i / BEAM_PARTICLE_COUNT) * Math.PI * 2 + (i % 3) * 0.17,
      track: i % 3 === 0 ? 'outer' : i % 3 === 1 ? 'mid' : 'inner',
      speed: (i % 3 === 0 ? 0.52 : i % 3 === 1 ? -0.78 : 1.15) * (0.9 + (i % 4) * 0.08),
      size: i % 3 === 2 ? 2.1 : 2.6,
      tailLength: i % 3 === 2 ? 0.18 : 0.24,
    }));

    this._dustMotes = Array.from({ length: DUST_MOTE_COUNT }, (_, i) => {
      // Deterministic pseudo-random spread so layout feels organic and repeatable.
      const seedA = Math.sin(i * 12.9898) * 43758.5453;
      const seedB = Math.sin(i * 78.233) * 24634.6345;
      const randA = seedA - Math.floor(seedA);
      const randB = seedB - Math.floor(seedB);
      return {
        nx: randA,
        ny: randB,
        vx: (randA - 0.5) * 0.009,
        vy: -0.004 - randB * 0.008,
        radius: 0.9 + (i % 4) * 0.45,
        alpha: 0.14 + (i % 5) * 0.05,
        twinkleOffset: i * 1.37,
      };
    });
  }

  /**
   * Advance animated particles and ambient dust.
   * @param {number} dt
   * @param {number} energyBoost 0..1 extra speed boost on beat pulse or active play
   */
  update(dt, energyBoost = 0) {
    const speedMult = 1 + energyBoost * 0.55;
    this._coilPhase += dt * 1.65 * speedMult;

    for (const p of this._beamParticles) {
      p.angle = (p.angle + p.speed * speedMult * dt) % (Math.PI * 2);
    }

    for (const m of this._dustMotes) {
      m.nx += m.vx * dt;
      m.ny += m.vy * dt;
      if (m.nx < -0.02) m.nx = 1.02;
      if (m.nx > 1.02) m.nx = -0.02;
      if (m.ny < -0.02) m.ny = 1.02;
    }
  }

  /**
   * Render the complete cyclotron chamber backdrop and glowing containment rings.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} metrics From CanvasManager.getMetrics()
   * @param {object} options
   * @param {string} options.accent Primary hex accent color
   * @param {number} options.elapsedTime Elapsed animation clock (seconds)
   * @param {number} options.beatPhase Normalized [0, 1) beat phase
   * @param {number} options.orbitCount Number of decorative orbital guides
   * @param {boolean} options.isPlaying Whether the session is actively running
   */
  render(ctx, metrics, { accent, secondaryAccent = null, changingTrails = false, elapsedTime, beatPhase, orbitCount = 2, isPlaying = false }) {
    const { width, height, cx, cy, arenaRadius, dpr } = metrics;
    const pulse = Math.pow(1 - beatPhase, 3.2);

    this._ensureStaticCache(width, height, dpr, arenaRadius, accent);

    // 1. Blit pre-rendered static laboratory vault, grid, housing & Dee electrodes
    ctx.drawImage(this._cacheCanvas, 0, 0, width, height);

    // 2. Dynamic atmospheric reactor glow breathing with the beat
    this._drawChamberGlow(ctx, cx, cy, width, height, arenaRadius, accent, pulse, isPlaying);

    // 3. Pulsing laboratory corner diagnostic LEDs
    this._drawCornerIndicators(ctx, width, height, elapsedTime, accent, pulse);

    // 4. Illuminated central RF gap energy between the two cyclotron Dee electrodes
    this._drawAccelerationGap(ctx, cx, cy, arenaRadius, elapsedTime, accent, pulse);

    // 5. Energized electromagnetic coil tips around the stator ring
    this._drawMagnetCoils(ctx, cx, cy, arenaRadius, accent, pulse, isPlaying);

    // 6. Multi-layered glowing containment rings & counter-rotating plasma arcs
    this._drawContainmentRings(ctx, cx, cy, arenaRadius, elapsedTime, accent, pulse, orbitCount);

    // 7. Charged plasma stream particles with decaying trails
    const trailAccent =
      changingTrails && secondaryAccent
        ? Math.sin(elapsedTime * 0.9) >= 0
          ? accent
          : secondaryAccent
        : accent;
    this._drawBeamParticles(ctx, cx, cy, arenaRadius, trailAccent, pulse);

    // 8. Ambient floating ionized dust motes
    this._drawDustMotes(ctx, width, height, cx, cy, arenaRadius, elapsedTime, accent);
  }

  /**
   * Rebuild the cached static backdrop only when dimensions, DPR, or accent change.
   */
  _ensureStaticCache(width, height, dpr, arenaRadius, accent) {
    const key = `${width}x${height}@${dpr}:${arenaRadius.toFixed(1)}:${accent}`;
    if (key === this._cacheKey && this._cacheCtx) return;

    this._cacheKey = key;
    this._cacheCanvas.width = Math.max(1, Math.round(width * dpr));
    this._cacheCanvas.height = Math.max(1, Math.round(height * dpr));

    const c = this._cacheCtx;
    if (!c) return;

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxDim = Math.max(width, height);

    // Vault depth radial gradient
    const bgGrad = c.createRadialGradient(cx, cy, arenaRadius * 0.15, cx, cy, maxDim * 0.72);
    bgGrad.addColorStop(0, '#0f2030');
    bgGrad.addColorStop(0.32, '#091522');
    bgGrad.addColorStop(0.68, '#050a12');
    bgGrad.addColorStop(1, '#020408');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, width, height);

    // Perspective chamber floor grid
    this._bakeLabGrid(c, width, height, cx, cy, arenaRadius);

    // Radial structural vault struts radiating outward to the chamber walls
    this._bakeStructuralStruts(c, width, height, cx, cy, arenaRadius, accent);

    // Recessed architectural bay framing panels in the four corners
    this._bakeCornerBays(c, width, height, accent);

    // Heavy brushed-metal outer cyclotron stator housing
    this._bakeStatorHousing(c, cx, cy, arenaRadius, accent);

    // Dual "D" (Dee) cyclotron accelerating electrodes
    this._bakeDeeElectrodes(c, cx, cy, arenaRadius, accent);

    // Fine scanline texture for optical laboratory depth
    c.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let y = 0; y < height; y += 4) {
      c.fillRect(0, y, width, 1);
    }

    // Soft outer vignette pulling visual focus into the containment chamber
    const vignette = c.createRadialGradient(cx, cy, arenaRadius * 0.9, cx, cy, maxDim * 0.68);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(1, 3, 7, 0.68)');
    c.fillStyle = vignette;
    c.fillRect(0, 0, width, height);
  }

  _bakeLabGrid(c, width, height, cx, cy, arenaRadius) {
    const step = Math.max(28, Math.round(arenaRadius * 0.24));
    c.save();
    c.lineWidth = 1;

    // Minor oscilloscope grid
    c.beginPath();
    for (let x = cx % step; x < width; x += step) {
      c.moveTo(x, 0);
      c.lineTo(x, height);
    }
    for (let y = cy % step; y < height; y += step) {
      c.moveTo(0, y);
      c.lineTo(width, y);
    }
    c.strokeStyle = 'rgba(110, 195, 224, 0.045)';
    c.stroke();

    // Major crosshairs and outer chamber measurement rings
    c.beginPath();
    c.moveTo(cx, 0);
    c.lineTo(cx, height);
    c.moveTo(0, cy);
    c.lineTo(width, cy);
    c.strokeStyle = 'rgba(126, 208, 224, 0.11)';
    c.stroke();

    // Concentric floor calibration rings beyond the stator housing
    const floorRings = [1.85, 2.35, 2.95];
    floorRings.forEach((mult, idx) => {
      c.beginPath();
      c.arc(cx, cy, arenaRadius * mult, 0, Math.PI * 2);
      c.strokeStyle = `rgba(115, 185, 214, ${0.075 - idx * 0.018})`;
      c.setLineDash(idx === 1 ? [10, 12] : []);
      c.stroke();
    });
    c.setLineDash([]);

    // Degree tick marks on outer floor measurement ring
    const tickRadius = arenaRadius * 1.85;
    c.beginPath();
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      const len = i % 6 === 0 ? 11 : 5;
      c.moveTo(cx + Math.cos(a) * (tickRadius - len), cy + Math.sin(a) * (tickRadius - len));
      c.lineTo(cx + Math.cos(a) * (tickRadius + 2), cy + Math.sin(a) * (tickRadius + 2));
    }
    c.strokeStyle = 'rgba(126, 208, 224, 0.11)';
    c.stroke();

    c.restore();
  }

  _bakeStructuralStruts(c, width, height, cx, cy, arenaRadius, accent) {
    const outerReach = Math.hypot(width, height) * 0.6;
    const innerStart = arenaRadius * 1.48;

    c.save();
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4 + Math.PI / 8;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      // Thick dark structural bulkhead beam
      c.beginPath();
      c.moveTo(cx + cos * innerStart, cy + sin * innerStart);
      c.lineTo(cx + cos * outerReach, cy + sin * outerReach);
      c.strokeStyle = 'rgba(16, 28, 42, 0.68)';
      c.lineWidth = Math.max(10, arenaRadius * 0.09);
      c.stroke();

      // Twin bevel edge highlights on each strut
      const nx = -sin * Math.max(5, arenaRadius * 0.042);
      const ny = cos * Math.max(5, arenaRadius * 0.042);
      c.beginPath();
      c.moveTo(cx + cos * innerStart + nx, cy + sin * innerStart + ny);
      c.lineTo(cx + cos * outerReach + nx, cy + sin * outerReach + ny);
      c.moveTo(cx + cos * innerStart - nx, cy + sin * innerStart - ny);
      c.lineTo(cx + cos * outerReach - nx, cy + sin * outerReach - ny);
      c.strokeStyle = 'rgba(130, 195, 220, 0.08)';
      c.lineWidth = 1;
      c.stroke();

      // Faint fiber conduit glowing down the center of primary axes
      if (i % 2 === 0) {
        c.beginPath();
        c.moveTo(cx + cos * (innerStart + 8), cy + sin * (innerStart + 8));
        c.lineTo(cx + cos * (arenaRadius * 2.5), cy + sin * (arenaRadius * 2.5));
        c.strokeStyle = this._withAlpha(accent, 0.14);
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
    c.restore();
  }

  _bakeCornerBays(c, width, height, accent) {
    const pad = Math.min(width, height) * 0.045;
    const arm = Math.min(width, height) * 0.12;
    const corners = [
      [pad, pad, 1, 1],
      [width - pad, pad, -1, 1],
      [pad, height - pad, 1, -1],
      [width - pad, height - pad, -1, -1],
    ];

    c.save();
    c.lineWidth = 1.5;

    for (const [x, y, dx, dy] of corners) {
      // Chamfered technical bracket
      c.beginPath();
      c.moveTo(x + dx * arm, y);
      c.lineTo(x + dx * 14, y);
      c.lineTo(x, y + dy * 14);
      c.lineTo(x, y + dy * arm);
      c.strokeStyle = this._withAlpha(accent, 0.25);
      c.stroke();

      // Subtle inner telemetry line
      c.beginPath();
      c.moveTo(x + dx * (arm * 0.65), y + dy * 9);
      c.lineTo(x + dx * 20, y + dy * 9);
      c.strokeStyle = 'rgba(130, 195, 220, 0.12)';
      c.lineWidth = 1;
      c.stroke();
      c.lineWidth = 1.5;
    }

    c.restore();
  }

  _bakeStatorHousing(c, cx, cy, arenaRadius, accent) {
    const outerR = arenaRadius * 1.48;
    const innerR = arenaRadius * 1.24;

    c.save();

    // Recessed chamber shadow beneath the metallic ring
    c.beginPath();
    c.arc(cx, cy, outerR + 14, 0, Math.PI * 2);
    c.fillStyle = 'rgba(2, 5, 10, 0.72)';
    c.fill();

    // Metallic stator ring body
    const metalGrad = c.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    metalGrad.addColorStop(0, '#0a141f');
    metalGrad.addColorStop(0.28, '#172636');
    metalGrad.addColorStop(0.65, '#111d2a');
    metalGrad.addColorStop(1, '#091019');

    c.beginPath();
    c.arc(cx, cy, outerR, 0, Math.PI * 2);
    c.arc(cx, cy, innerR, 0, Math.PI * 2, true);
    c.fillStyle = metalGrad;
    c.fill();

    // Crisp bevel borders
    c.beginPath();
    c.arc(cx, cy, outerR, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(160, 210, 232, 0.18)';
    c.lineWidth = 1.5;
    c.stroke();

    c.beginPath();
    c.arc(cx, cy, innerR, 0, Math.PI * 2);
    c.strokeStyle = this._withAlpha(accent, 0.28);
    c.lineWidth = 1.5;
    c.stroke();

    // Segmented stator plate seam lines and bolted mounting points
    for (let i = 0; i < COIL_COUNT; i += 1) {
      const seamAngle = (i / COIL_COUNT) * Math.PI * 2;
      const cos = Math.cos(seamAngle);
      const sin = Math.sin(seamAngle);

      c.beginPath();
      c.moveTo(cx + cos * (innerR + 2), cy + sin * (innerR + 2));
      c.lineTo(cx + cos * (outerR - 2), cy + sin * (outerR - 2));
      c.strokeStyle = 'rgba(4, 8, 14, 0.85)';
      c.lineWidth = 2;
      c.stroke();

      // Coil housing casing centered between seams
      const coilAngle = seamAngle + Math.PI / COIL_COUNT;
      const coilDist = (innerR + outerR) * 0.5;
      c.save();
      c.translate(cx + Math.cos(coilAngle) * coilDist, cy + Math.sin(coilAngle) * coilDist);
      c.rotate(coilAngle);

      const boxW = (outerR - innerR) * 0.62;
      const boxH = Math.max(12, arenaRadius * 0.14);
      c.fillStyle = '#0c1520';
      c.strokeStyle = 'rgba(130, 200, 224, 0.2)';
      c.lineWidth = 1;
      c.fillRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);
      c.strokeRect(-boxW * 0.5, -boxH * 0.5, boxW, boxH);

      c.restore();
    }

    // Inner pit recessed gradient
    const pitGrad = c.createRadialGradient(cx, cy, arenaRadius * 0.1, cx, cy, innerR);
    pitGrad.addColorStop(0, '#0c1b29');
    pitGrad.addColorStop(0.75, '#07111b');
    pitGrad.addColorStop(1, '#03080e');
    c.beginPath();
    c.arc(cx, cy, innerR, 0, Math.PI * 2);
    c.fillStyle = pitGrad;
    c.fill();

    c.restore();
  }

  _bakeDeeElectrodes(c, cx, cy, arenaRadius, accent) {
    const deeR = arenaRadius * 0.82;
    const gap = Math.max(8, arenaRadius * 0.085);

    c.save();

    // Left "D" electrode chamber shell
    c.beginPath();
    c.arc(cx - gap * 0.5, cy, deeR, Math.PI * 0.5, Math.PI * 1.5);
    c.closePath();
    const leftGrad = c.createLinearGradient(cx - deeR, cy, cx, cy);
    leftGrad.addColorStop(0, 'rgba(16, 30, 44, 0.52)');
    leftGrad.addColorStop(1, 'rgba(26, 48, 66, 0.18)');
    c.fillStyle = leftGrad;
    c.fill();
    c.strokeStyle = this._withAlpha(accent, 0.2);
    c.lineWidth = 1.25;
    c.stroke();

    // Right "D" electrode chamber shell
    c.beginPath();
    c.arc(cx + gap * 0.5, cy, deeR, -Math.PI * 0.5, Math.PI * 0.5);
    c.closePath();
    const rightGrad = c.createLinearGradient(cx + deeR, cy, cx, cy);
    rightGrad.addColorStop(0, 'rgba(16, 30, 44, 0.52)');
    rightGrad.addColorStop(1, 'rgba(26, 48, 66, 0.18)');
    c.fillStyle = rightGrad;
    c.fill();
    c.strokeStyle = this._withAlpha(accent, 0.2);
    c.lineWidth = 1.25;
    c.stroke();

    // Subtle spiral cyclotron track guide etched on the Dee plates
    c.beginPath();
    for (let t = 0; t <= Math.PI * 6; t += 0.12) {
      const r = (t / (Math.PI * 6)) * (deeR * 0.92);
      const px = cx + Math.cos(t) * r;
      const py = cy + Math.sin(t) * r;
      if (t === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.strokeStyle = this._withAlpha(accent, 0.08);
    c.lineWidth = 1;
    c.stroke();

    c.restore();
  }

  _drawChamberGlow(ctx, cx, cy, width, height, arenaRadius, accent, pulse, isPlaying) {
    const intensity = (isPlaying ? 0.17 : 0.12) + pulse * 0.12;
    const grad = ctx.createRadialGradient(cx, cy, arenaRadius * 0.08, cx, cy, arenaRadius * 2.2);
    grad.addColorStop(0, this._withAlpha(accent, intensity));
    grad.addColorStop(0.45, this._withAlpha(accent, intensity * 0.28));
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  _drawCornerIndicators(ctx, width, height, elapsedTime, accent, pulse) {
    const pad = Math.min(width, height) * 0.045;
    const positions = [
      [pad + 10, pad + 10],
      [width - pad - 10, pad + 10],
      [pad + 10, height - pad - 10],
      [width - pad - 10, height - pad - 10],
    ];

    ctx.save();
    positions.forEach(([x, y], idx) => {
      const blink = 0.45 + 0.55 * Math.sin(elapsedTime * 2.2 + idx * 1.4);
      const color = idx % 2 === 0 ? accent : '#f5b951';
      ctx.beginPath();
      ctx.arc(x, y, 2.2 + pulse * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(color, 0.35 + blink * 0.45);
      ctx.fill();
    });
    ctx.restore();
  }

  _drawAccelerationGap(ctx, cx, cy, arenaRadius, elapsedTime, accent, pulse) {
    const halfH = arenaRadius * 0.82;
    const flicker = 0.82 + Math.sin(elapsedTime * 19) * 0.18;
    const alpha = (0.14 + pulse * 0.2) * flicker;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const gapGrad = ctx.createLinearGradient(cx, cy - halfH, cx, cy + halfH);
    gapGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gapGrad.addColorStop(0.5, this._withAlpha(accent, alpha));
    gapGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.strokeStyle = gapGrad;
    ctx.lineWidth = 6 + pulse * 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - halfH);
    ctx.lineTo(cx, cy + halfH);
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.strokeStyle = this._withAlpha('#e8f8ff', alpha * 1.4);
    ctx.stroke();

    ctx.restore();
  }

  _drawMagnetCoils(ctx, cx, cy, arenaRadius, accent, pulse, isPlaying) {
    const innerR = arenaRadius * 1.24;
    const outerR = arenaRadius * 1.48;
    const coilDist = (innerR + outerR) * 0.5;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < COIL_COUNT; i += 1) {
      const coilAngle = (i / COIL_COUNT) * Math.PI * 2 + Math.PI / COIL_COUNT;
      const wave = 0.5 + 0.5 * Math.sin(this._coilPhase - (i / COIL_COUNT) * Math.PI * 2);
      const glowAlpha = (isPlaying ? 0.34 : 0.22) + wave * 0.35 + pulse * 0.2;

      ctx.save();
      ctx.translate(cx + Math.cos(coilAngle) * coilDist, cy + Math.sin(coilAngle) * coilDist);
      ctx.rotate(coilAngle);

      const stripW = (outerR - innerR) * 0.44;
      const stripH = Math.max(4, arenaRadius * 0.04);

      // Soft outer halo on each electromagnet core
      ctx.fillStyle = this._withAlpha(accent, glowAlpha * 0.38);
      ctx.fillRect(-stripW * 0.65, -stripH * 1.1, stripW * 1.3, stripH * 2.2);

      // Hot filament center
      ctx.fillStyle = this._withAlpha('#e6fcff', glowAlpha * 0.9);
      ctx.fillRect(-stripW * 0.5, -stripH * 0.28, stripW, stripH * 0.56);

      // Inward-facing plasma nozzle tip pointing toward containment ring
      ctx.beginPath();
      ctx.arc(-((outerR - innerR) * 0.34), 0, Math.max(2, arenaRadius * 0.014), 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(accent, glowAlpha);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  _drawContainmentRings(ctx, cx, cy, arenaRadius, elapsedTime, accent, pulse, orbitCount) {
    const outerRingR = arenaRadius * 1.24;
    const midRingR = arenaRadius * 1.14;
    const innerRingR = arenaRadius * 0.89;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Outer plasma containment rail (multi-pass bloom stroke)
    this._strokeGlowingRing(ctx, cx, cy, outerRingR, accent, 0.38 + pulse * 0.28, 12, 3.2, 1.2);

    // Mid counter-rotating segmented magnetic stabilizer torus
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-elapsedTime * 0.22);
    const segmentCount = 6;
    const arcSpan = (Math.PI * 2) / segmentCount;
    for (let i = 0; i < segmentCount; i += 1) {
      const start = i * arcSpan + 0.14;
      const end = start + arcSpan * 0.62;
      ctx.beginPath();
      ctx.arc(0, 0, midRingR, start, end);
      ctx.strokeStyle = this._withAlpha(accent, 0.22 + pulse * 0.2);
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, midRingR, start + 0.05, end - 0.05);
      ctx.strokeStyle = this._withAlpha('#e8fbff', 0.48 + pulse * 0.28);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();

    // Inner high-energy focus containment ring
    this._strokeGlowingRing(ctx, cx, cy, innerRingR, accent, 0.28 + pulse * 0.3, 8, 2.2, 1);

    // Subtle tilted 3D-style isotope magnetic field ellipses
    const safeOrbits = Math.max(2, Math.min(orbitCount, 4));
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < safeOrbits; i += 1) {
      const rx = arenaRadius * (1.28 + i * 0.11);
      const ry = arenaRadius * (0.4 + i * 0.055);
      const tilt = (i * Math.PI) / safeOrbits + elapsedTime * 0.055 * (i % 2 === 0 ? 1 : -1);

      ctx.save();
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = this._withAlpha(accent, 0.13 + pulse * 0.07);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.restore();
  }

  _strokeGlowingRing(ctx, cx, cy, radius, color, alpha, haloWidth, midWidth, coreWidth) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = this._withAlpha(color, alpha * 0.26);
    ctx.lineWidth = haloWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = this._withAlpha(color, alpha * 0.72);
    ctx.lineWidth = midWidth;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = this._withAlpha('#f0fdff', Math.min(1, alpha * 1.1));
    ctx.lineWidth = coreWidth;
    ctx.stroke();
  }

  _drawBeamParticles(ctx, cx, cy, arenaRadius, accent, pulse) {
    const trackRadius = {
      outer: arenaRadius * 1.24,
      mid: arenaRadius * 1.14,
      inner: arenaRadius * 0.89,
    };

    const trailSegments = 6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const p of this._beamParticles) {
      const r = trackRadius[p.track];
      const dir = Math.sign(p.speed) || 1;
      const segAngle = p.tailLength / trailSegments;

      // Multi-segment decaying trail that smoothly fades and thins to zero
      for (let s = 0; s < trailSegments; s += 1) {
        const life = 1 - s / trailSegments;
        const a0 = p.angle - dir * (s + 1) * segAngle;
        const a1 = p.angle - dir * s * segAngle;
        const start = dir > 0 ? a0 : a1;
        const end = dir > 0 ? a1 : a0;

        ctx.beginPath();
        ctx.arc(cx, cy, r, start, end);
        ctx.strokeStyle = this._withAlpha(accent, (0.04 + 0.28 * life * life) * (0.85 + pulse * 0.25));
        ctx.lineWidth = Math.max(0.6, p.size * (0.3 + 0.9 * life));
        ctx.lineCap = 'round';
        ctx.stroke();

        // Subtle decaying spark dot at alternating trail nodes
        if (s > 0 && s % 2 === 0 && life > 0.2) {
          const sx = cx + Math.cos(a0) * r;
          const sy = cy + Math.sin(a0) * r;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(0.6, p.size * 0.45 * life), 0, Math.PI * 2);
          ctx.fillStyle = this._withAlpha('#d8fbff', life * 0.28);
          ctx.fill();
        }
      }

      // Bright leading charge particle (soft halo + crisp core, kept subtle)
      const px = cx + Math.cos(p.angle) * r;
      const py = cy + Math.sin(p.angle) * r;
      ctx.beginPath();
      ctx.arc(px, py, p.size * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(accent, 0.14 + pulse * 0.08);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px, py, p.size * 0.95 + pulse * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha('#efffff', 0.86);
      ctx.fill();
    }

    ctx.restore();
  }

  _drawDustMotes(ctx, width, height, cx, cy, arenaRadius, elapsedTime, accent) {
    ctx.save();
    for (const m of this._dustMotes) {
      const x = m.nx * width;
      const y = m.ny * height;
      const distRatio = Math.min(1, Math.hypot(x - cx, y - cy) / (arenaRadius * 2.3));
      const twinkle = 0.55 + 0.45 * Math.sin(elapsedTime * 1.8 + m.twinkleOffset);
      const alpha = m.alpha * twinkle * (1 - distRatio * 0.45);

      if (alpha <= 0.01) continue;
      ctx.beginPath();
      ctx.arc(x, y, m.radius, 0, Math.PI * 2);
      ctx.fillStyle = this._withAlpha(accent, alpha);
      ctx.fill();
    }
    ctx.restore();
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
