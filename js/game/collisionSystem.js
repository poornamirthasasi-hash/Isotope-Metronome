/**
 * Collision Detection & Physics Resolution System
 *
 * Enforces physical boundaries and detects reliable contacts between:
 *  - Player-controlled sliding pendulum weight & horizontal rail bounds
 *  - Swinging pendulum bob & cyclotron glowing containment rings
 *  - Pendulum bob / weight & moving resonance platforms
 *  - Pendulum bob & rotating magnetic baffle obstacles
 */

export class CollisionSystem {
  /**
   * @param {import('./events.js').EventBus} events
   */
  constructor(events) {
    this.events = events;

    /** @type {Array<{ id: string, angle: number, speed: number, orbitFactor: number, radius: number, x: number, y: number, hitFlash: number }>} */
    this.obstacles = [];

    // Per-target cooldowns to prevent spamming collision events every frame
    this.ringCooldown = 0;
    this.obstacleCooldown = 0;
    this.platformCooldown = 0;
    this.ringWarningFlash = 0;

    // Last collision telemetry for debug HUD
    this.lastEventLabel = 'none';
    this.totalCollisions = 0;
  }

  /**
   * Configure environmental obstacles for the active level.
   * @param {import('../levels/levelSchema.js').LevelDefinition} level
   */
  configureForLevel(level) {
    // Keep the tutorial room calm and obstacle-free
    if (level.isTutorial) {
      this.obstacles = [];
      this.reset();
      return;
    }

    const count = Math.max(2, Math.min(4, level.orbitCount || 2));
    this.obstacles = Array.from({ length: count }, (_, i) => ({
      id: `baffle-${i + 1}`,
      angle: (i / count) * Math.PI * 2 + 0.4,
      speed: (i % 2 === 0 ? 1 : -1) * (0.42 + i * 0.1),
      orbitFactor: 1.08 + (i % 2) * 0.1,
      radius: 9,
      x: 0,
      y: 0,
      hitFlash: 0,
    }));

    this.reset();
  }

  /**
   * Reset cooldowns and flash timers.
   */
  reset() {
    this.ringCooldown = 0;
    this.obstacleCooldown = 0;
    this.platformCooldown = 0;
    this.ringWarningFlash = 0;
    this.lastEventLabel = 'none';
    this.totalCollisions = 0;
    for (const obs of this.obstacles) {
      obs.hitFlash = 0;
    }
  }

  /**
   * Advance obstacle motion, enforce rail bounds, and run collision checks.
   * @param {number} dt
   * @param {object} context
   * @param {object} context.metrics CanvasManager.getMetrics()
   * @param {import('./metronome.js').MetronomeMechanism} context.metronome
   * @param {import('./platformSystem.js').PlatformSystem} context.platformSystem
   * @param {number} context.rodScale Current thermal rod scale
   * @param {boolean} context.isPlaying
   */
  update(dt, { metrics, metronome, platformSystem, rodScale = 1, isPlaying = false }) {
    this.ringCooldown = Math.max(0, this.ringCooldown - dt);
    this.obstacleCooldown = Math.max(0, this.obstacleCooldown - dt);
    this.platformCooldown = Math.max(0, this.platformCooldown - dt);
    this.ringWarningFlash = Math.max(0, this.ringWarningFlash - dt * 3.0);

    const { cx, cy, arenaRadius } = metrics;

    // 1. Update rotating magnetic baffle obstacles
    for (const obs of this.obstacles) {
      if (isPlaying) {
        obs.angle = (obs.angle + obs.speed * dt) % (Math.PI * 2);
      }
      const r = arenaRadius * obs.orbitFactor;
      obs.x = cx + Math.cos(obs.angle) * r;
      obs.y = cy + Math.sin(obs.angle) * r;
      obs.hitFlash = Math.max(0, obs.hitFlash - dt * 3.5);
    }

    // 2. Enforce strict horizontal rail boundaries on the sliding weight (prevent invalid movement)
    if (metronome.position < 0) {
      metronome.position = 0;
      metronome.targetPosition = Math.max(0, metronome.targetPosition);
      metronome.velocity = Math.max(0, metronome.velocity);
    } else if (metronome.position > 1) {
      metronome.position = 1;
      metronome.targetPosition = Math.min(1, metronome.targetPosition);
      metronome.velocity = Math.min(0, metronome.velocity);
    }

    if (!isPlaying) return;

    // Compute world coordinates of the swinging pendulum bob tip
    const pivotY = cy + arenaRadius * 0.62;
    const armLength = arenaRadius * 1.18 * rodScale;
    const armTheta = -Math.PI * 0.5 + metronome.pendulumAngle;
    const bobX = cx + Math.cos(armTheta) * armLength;
    const bobY = pivotY + Math.sin(armTheta) * armLength;
    const bobRadius = 7;

    // 3. Containment ring boundary check (outer plasma rail, squared distance avoids sqrt)
    const outerRingRadius = arenaRadius * 1.24;
    const dxCenter = bobX - cx;
    const dyCenter = bobY - cy;
    const maxAllowed = outerRingRadius - bobRadius;
    const distSqCenter = dxCenter * dxCenter + dyCenter * dyCenter;
    if (distSqCenter >= maxAllowed * maxAllowed && this.ringCooldown <= 0) {
      this.ringCooldown = 0.75;
      this.ringWarningFlash = 1;
      this.totalCollisions += 1;
      this.lastEventLabel = 'containment-ring';
      this.events.emit('collision:ring', {
        x: bobX,
        y: bobY,
        distance: Math.sqrt(distSqCenter),
        radius: outerRingRadius,
      });
    }

    // 4. Environmental obstacle collisions (squared circle-circle distance)
    for (const obs of this.obstacles) {
      const dx = bobX - obs.x;
      const dy = bobY - obs.y;
      const hitRadius = bobRadius + obs.radius;
      if (dx * dx + dy * dy <= hitRadius * hitRadius && this.obstacleCooldown <= 0) {
        this.obstacleCooldown = 0.6;
        obs.hitFlash = 1;
        this.totalCollisions += 1;
        this.lastEventLabel = obs.id;
        this.events.emit('collision:obstacle', {
          obstacle: obs,
          x: (bobX + obs.x) * 0.5,
          y: (bobY + obs.y) * 0.5,
        });
        break;
      }
    }

    // 5. Platform AABB vs pendulum bob check (squared distance)
    if (platformSystem && this.platformCooldown <= 0) {
      const bobRadiusSq = bobRadius * bobRadius;
      for (const plat of platformSystem.platforms) {
        const b = plat.bounds;
        if (b.w <= 0 || b.h <= 0) continue;
        const nearestX = Math.max(b.x, Math.min(bobX, b.x + b.w));
        const nearestY = Math.max(b.y, Math.min(bobY, b.y + b.h));
        const dx = bobX - nearestX;
        const dy = bobY - nearestY;
        if (dx * dx + dy * dy <= bobRadiusSq) {
          this.platformCooldown = 0.5;
          this.totalCollisions += 1;
          this.lastEventLabel = plat.label;
          this.events.emit('collision:platform', { platform: plat, x: nearestX, y: nearestY });
          break;
        }
      }
    }
  }

  /**
   * Render environmental magnetic baffle obstacles and containment contact flash.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} metrics
   * @param {string} accent
   */
  render(ctx, metrics, accent) {
    const { cx, cy, arenaRadius } = metrics;

    // Brief ring highlight when the pendulum bob brushes the outer containment ring
    if (this.ringWarningFlash > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.arc(cx, cy, arenaRadius * 1.24, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(245, 185, 81, ${this.ringWarningFlash * 0.55})`;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }

    // Draw rotating magnetic baffle obstacle nodes
    for (const obs of this.obstacles) {
      ctx.save();
      ctx.translate(obs.x, obs.y);
      ctx.rotate(obs.angle);

      const isHit = obs.hitFlash > 0.05;
      const strokeColor = isHit ? '#f26d6d' : 'rgba(180, 224, 240, 0.55)';
      const fillColor = isHit ? 'rgba(242, 109, 109, 0.45)' : 'rgba(12, 24, 38, 0.9)';

      ctx.fillStyle = fillColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isHit ? 2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -obs.radius);
      ctx.lineTo(obs.radius, 0);
      ctx.lineTo(0, obs.radius);
      ctx.lineTo(-obs.radius, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = isHit ? '#fff' : accent;
      ctx.fill();

      ctx.restore();
    }
  }
}
