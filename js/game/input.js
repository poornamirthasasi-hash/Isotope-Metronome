/**
 * Unified Input Handler
 * Normalizes discrete keyboard/pointer actions as well as continuous held keys,
 * pointer drag/hover coordinates, and scroll wheel tuning.
 */

import { KEY_BINDINGS } from './config.js';

export class InputHandler {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('./events.js').EventBus} events
   * @param {{
   *   onPointerDown?: (x: number, y: number, pointerId: number) => boolean,
   *   onPointerMove?: (x: number, y: number, pointerId: number) => void,
   *   onPointerUp?: (pointerId: number) => void,
   *   onWheel?: (deltaY: number, isFine: boolean) => void,
   * }} [pointerHooks]
   */
  constructor(canvas, events, pointerHooks = {}) {
    this.canvas = canvas;
    this.events = events;
    this.pointerHooks = pointerHooks;

    /** @type {Set<string>} */
    this.pressedKeys = new Set();

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onWindowBlur = this._onWindowBlur.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
  }

  /**
   * Attach global and canvas input listeners.
   */
  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onWindowBlur);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  /**
   * Detach all input listeners cleanly.
   */
  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onWindowBlur);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.pressedKeys.clear();
  }

  /**
   * Continuous horizontal slide direction derived from held keys (-1, 0, or 1).
   * @returns {number}
   */
  getSlideDirection() {
    const left = KEY_BINDINGS.SLIDE_LEFT.some((code) => this.pressedKeys.has(code));
    const right = KEY_BINDINGS.SLIDE_RIGHT.some((code) => this.pressedKeys.has(code));
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  /**
   * Whether the fine precision modifier (Shift) is currently held.
   * @returns {boolean}
   */
  isFinePressed() {
    return KEY_BINDINGS.FINE_MOD.some((code) => this.pressedKeys.has(code));
  }

  /**
   * @param {KeyboardEvent} event
   */
  _onKeyDown(event) {
    const targetTag = event.target?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA') {
      return;
    }

    const { code } = event;
    this.pressedKeys.add(code);

    // Prevent browser scrolling on arrow keys / spacebar
    if (
      KEY_BINDINGS.SLIDE_LEFT.includes(code) ||
      KEY_BINDINGS.SLIDE_RIGHT.includes(code)
    ) {
      event.preventDefault();
      return;
    }

    if (event.repeat) return;

    if (KEY_BINDINGS.PULSE.includes(code)) {
      event.preventDefault();
      this.events.emit('input:pulse', { source: 'keyboard', code });
    } else if (code === 'Enter') {
      event.preventDefault();
      this.events.emit('input:confirm');
    } else if (code === 'KeyL') {
      this.events.emit('input:levels');
    } else if (KEY_BINDINGS.PAUSE.includes(code)) {
      event.preventDefault();
      this.events.emit('input:pause');
    } else if (KEY_BINDINGS.MUTE.includes(code)) {
      this.events.emit('input:mute');
    } else if (KEY_BINDINGS.TEMPO_DOWN.includes(code)) {
      event.preventDefault();
      this.events.emit('input:tempo', { direction: -1 });
    } else if (KEY_BINDINGS.TEMPO_UP.includes(code)) {
      event.preventDefault();
      this.events.emit('input:tempo', { direction: 1 });
    } else if (KEY_BINDINGS.RESTART.includes(code)) {
      this.events.emit('input:restart');
    } else if (KEY_BINDINGS.DEBUG.includes(code)) {
      event.preventDefault();
      this.events.emit('input:debug');
    }
  }

  /**
   * @param {KeyboardEvent} event
   */
  _onKeyUp(event) {
    this.pressedKeys.delete(event.code);
  }

  _onWindowBlur() {
    this.pressedKeys.clear();
  }

  /**
   * @param {PointerEvent} event
   */
  _onPointerDown(event) {
    if (event.button !== 0) return;
    const { x, y } = this._getCanvasPoint(event);

    // Allow the interactive metronome rail to consume drags without firing a rhythm pulse
    if (this.pointerHooks.onPointerDown?.(x, y, event.pointerId)) {
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if capture is unsupported in the current environment
      }
      return;
    }

    this.events.emit('input:pulse', {
      source: 'pointer',
      x,
      y,
    });
  }

  /**
   * @param {PointerEvent} event
   */
  _onPointerMove(event) {
    const { x, y } = this._getCanvasPoint(event);
    this.pointerHooks.onPointerMove?.(x, y, event.pointerId);
  }

  /**
   * @param {PointerEvent} event
   */
  _onPointerUp(event) {
    this.pointerHooks.onPointerUp?.(event.pointerId);
    try {
      if (this.canvas.hasPointerCapture?.(event.pointerId)) {
        this.canvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }

  /**
   * @param {WheelEvent} event
   */
  _onWheel(event) {
    if (!this.pointerHooks.onWheel) return;
    event.preventDefault();
    this.pointerHooks.onWheel(event.deltaY, event.shiftKey || this.isFinePressed());
  }

  /**
   * Convert client coordinates to CSS-pixel coordinates relative to the canvas.
   * @param {PointerEvent} event
   */
  _getCanvasPoint(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }
}
