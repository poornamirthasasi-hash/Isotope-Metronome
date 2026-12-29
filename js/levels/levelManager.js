/**
 * Level Manager
 * Handles level lookup, validation, selection, and progression.
 */

import { LEVEL_DATA } from './levelData.js';
import { validateLevel } from './levelSchema.js';

export class LevelManager {
  /**
   * @param {import('./levelSchema.js').LevelDefinition[]} [levels]
   */
  constructor(levels = LEVEL_DATA) {
    this.levels = levels.map(validateLevel);
    this.currentIndex = 0;
  }

  /**
   * Return all registered levels.
   * @returns {import('./levelSchema.js').LevelDefinition[]}
   */
  getAllLevels() {
    return this.levels;
  }

  /**
   * Return the active level definition.
   * @returns {import('./levelSchema.js').LevelDefinition}
   */
  getCurrentLevel() {
    return this.levels[this.currentIndex];
  }

  /**
   * Select a level by array index (clamped within bounds).
   * @param {number} index
   * @returns {import('./levelSchema.js').LevelDefinition}
   */
  loadByIndex(index) {
    const safeIndex = Math.max(0, Math.min(index, this.levels.length - 1));
    this.currentIndex = safeIndex;
    return this.levels[this.currentIndex];
  }

  /**
   * Check whether a subsequent level exists.
   * @returns {boolean}
   */
  hasNextLevel() {
    return this.currentIndex < this.levels.length - 1;
  }

  /**
   * Advance to the next level, wrapping back to level 0 if at the end.
   * @returns {import('./levelSchema.js').LevelDefinition}
   */
  advance() {
    this.currentIndex = (this.currentIndex + 1) % this.levels.length;
    return this.levels[this.currentIndex];
  }
}
