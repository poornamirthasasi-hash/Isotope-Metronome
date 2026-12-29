/**
 * Canvas Manager
 * Handles HiDPI / devicePixelRatio scaling, ResizeObserver container tracking,
 * and responsive virtual-coordinate metrics for the cyclotron stage.
 */

export const VIRTUAL_WIDTH = 1280;
export const VIRTUAL_HEIGHT = 720;

export class CanvasManager {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ onResize?: (metrics: object) => void }} [options]
   */
  constructor(canvas, { onResize } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.onResize = onResize;

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.cx = 0;
    this.cy = 0;
    this.scale = 1;
    this.arenaRadius = 180;

    /** @type {ResizeObserver | null} */
    this._resizeObserver = null;
    this.resize = this.resize.bind(this);
  }

  /**
   * Start tracking viewport and container size changes.
   */
  attach() {
    this.resize();
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);

    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.canvas.parentElement);
    }
  }

  /**
   * Stop listening for resize events cleanly.
   */
  detach() {
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('orientationchange', this.resize);
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
  }

  /**
   * Match backing store dimensions to CSS size × capped devicePixelRatio
   * and recompute responsive layout metrics.
   */
  resize() {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : null;
    const cssWidth = Math.max(1, Math.round(rect ? rect.width : window.innerWidth));
    const cssHeight = Math.max(1, Math.round(rect ? rect.height : window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Avoid redundant reallocation if nothing changed.
    if (cssWidth === this.width && cssHeight === this.height && dpr === this.dpr) {
      return;
    }

    this.width = cssWidth;
    this.height = cssHeight;
    this.dpr = dpr;
    this.cx = cssWidth * 0.5;
    this.cy = cssHeight * 0.5;

    // Uniform scale relative to the 1280×720 design frame.
    const rawScale = Math.min(cssWidth / VIRTUAL_WIDTH, cssHeight / VIRTUAL_HEIGHT);
    this.scale = Math.max(0.42, Math.min(rawScale, 1.85));

    // Keep the outer cyclotron containment assembly comfortably framed on every aspect ratio.
    const minDim = Math.min(cssWidth, cssHeight);
    this.arenaRadius = Math.max(84, minDim * 0.255);

    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.onResize) {
      this.onResize(this.getMetrics());
    }
  }

  /**
   * Snapshot of the current responsive canvas geometry.
   */
  getMetrics() {
    return {
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      cx: this.cx,
      cy: this.cy,
      scale: this.scale,
      arenaRadius: this.arenaRadius,
    };
  }

  /**
   * Reset transform to DPR base and clear the full canvas.
   * @param {string} fillColor
   */
  clear(fillColor) {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.globalAlpha = 1;
    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.fillStyle = fillColor;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }
}
