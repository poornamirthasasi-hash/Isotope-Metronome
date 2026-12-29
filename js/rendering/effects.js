/**
 * Visual Effects Manager
 * Lightweight pool for expanding pulse rings / decay ripples on the canvas.
 */

export class EffectsManager {
  constructor() {
    /** @type {Array<{ x: number, y: number, radius: number, maxRadius: number, alpha: number, life: number, maxLife: number, color: string, lineWidth: number }>} */
    this.rings = [];
  }

  /**
   * Spawn an expanding ring effect.
   * @param {object} options
   * @param {number} options.x
   * @param {number} options.y
   * @param {number} options.startRadius
   * @param {number} options.maxRadius
   * @param {number} options.duration
   * @param {string} options.color
   * @param {number} [options.lineWidth=2]
   */
  spawnRing({ x, y, startRadius, maxRadius, duration, color, lineWidth = 2 }) {
    if (this.rings.length >= 24) {
      this.rings.shift();
    }
    this.rings.push({
      x,
      y,
      radius: startRadius,
      maxRadius,
      alpha: 0.9,
      life: 0,
      maxLife: duration,
      color,
      lineWidth,
    });
  }

  /**
   * Advance active effects.
   * @param {number} dt
   */
  update(dt) {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      ring.life += dt;
      if (ring.life >= ring.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const progress = ring.life / ring.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      ring.radius = ring.radius + (ring.maxRadius - ring.radius) * Math.min(dt * 8, 1);
      ring.alpha = (1 - eased) * 0.85;
    }
  }

  /**
   * Clear all active effects (e.g. on level restart).
   */
  clear() {
    this.rings.length = 0;
  }

  /**
   * Draw all active rings.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ring of this.rings) {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = Math.max(0, ring.alpha * 0.35);
      ctx.lineWidth = ring.lineWidth * 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = Math.max(0, ring.alpha);
      ctx.lineWidth = ring.lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }
}
