/**
 * Canvas Manager
 * Handles HiDPI / devicePixelRatio scaling and responsive container resizing.
 */

export class CanvasManager {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.resize = this.resize.bind(this);
  }

  /**
   * Initialize resize listener and perform initial sizing.
   */
  attach() {
    this.resize();
    window.addEventListener('resize', this.resize);
  }

  /**
   * Remove resize listener.
   */
  detach() {
    window.removeEventListener('resize', this.resize);
  }

  /**
   * Match internal backing store resolution to CSS size × devicePixelRatio.
   */
  resize() {
    const parent = this.canvas.parentElement;
    const cssWidth = parent ? parent.clientWidth : window.innerWidth;
    const cssHeight = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.width = Math.max(1, cssWidth);
    this.height = Math.max(1, cssHeight);
    this.dpr = dpr;

    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /**
   * Clear the full viewport using CSS pixel dimensions.
   * @param {string} fillColor
   */
  clear(fillColor) {
    this.ctx.fillStyle = fillColor;
    this.ctx.fillRect(0, 0, this.width, this.height);
  }
}
