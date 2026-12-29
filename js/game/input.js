/**
 * Unified Input Handler
 * Normalizes keyboard and pointer events into high-level semantic actions.
 */

import { KEY_BINDINGS } from './config.js';

export class InputHandler {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('./events.js').EventBus} events
   */
  constructor(canvas, events) {
    this.canvas = canvas;
    this.events = events;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
  }

  /**
   * Attach global and canvas input listeners.
   */
  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
  }

  /**
   * Detach all input listeners cleanly.
   */
  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
  }

  /**
   * @param {KeyboardEvent} event
   */
  _onKeyDown(event) {
    if (event.repeat) return;

    const targetTag = event.target?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA') {
      return;
    }

    const { code } = event;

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
    } else if (KEY_BINDINGS.RESTART.includes(code)) {
      this.events.emit('input:restart');
    } else if (KEY_BINDINGS.DEBUG.includes(code)) {
      this.events.emit('input:debug');
    }
  }

  /**
   * @param {PointerEvent} event
   */
  _onPointerDown(event) {
    if (event.button !== 0) return;
    const rect = this.canvas.getBoundingClientRect();
    this.events.emit('input:pulse', {
      source: 'pointer',
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  }
}
