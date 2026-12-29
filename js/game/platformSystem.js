/**
 * Multi-Platform Cadence Synchronization System
 *
 * Manages multiple laboratory resonance platforms, each oscillating at its own
 * distinct target tempo. Players adjust the metronome weight along the horizontal
 * rail to match each platform's target BPM and hold synchronization until locked.
 */

const SYNC_TOLERANCE_BPM = 4.0;
const NEAR_TOLERANCE_BPM = 11.0;
const SYNC_HOLD_SECONDS = 1.6;

export class PlatformSystem {
  /**
   * @param {import('./events.js').EventBus} events
   */
  constructor(events) {
    this.events = events;
    /** @type {Array<object>} */
    this.platforms = [];
    this.activeIndex = 0;
  }

  /**
   * Build platform instances for the active level.
   * @param {import('../levels/levelSchema.js').LevelDefinition} level
   */
  configureForLevel(level) {
    const defs = Array.isArray(level.platforms) && level.platforms.length > 0
      ? level.platforms
      : [
          { id: 'plat-a', label: 'PLAT-A', targetBpm: Math.max(64, level.bpm - 12), side: -1, slot: 0 },
          { id: 'plat-b', label: 'PLAT-B', targetBpm: level.bpm, side: 1, slot: 0 },
        ];

    this.platforms = defs.map((def, idx) => ({
      id: def.id || `plat-${idx + 1}`,
      label: def.label || `PLAT-${String.fromCharCode(65 + idx)}`,
      targetBpm: def.targetBpm,
      side: def.side ?? (idx % 2 === 0 ? -1 : 1),
      slot: def.slot ?? Math.floor(idx / 2),
      accentColor: def.accentColor || level.accentColor || '#59e3c6',
      phase: (idx * 0.33) % 1,
      pulseFlash: 0,
      syncProgress: 0,
      synced: false,
      matchQuality: 'DRIFT',
      errorBpm: 0,
      // Cached screen bounds for click-to-select
      bounds: { x: 0, y: 0, w: 0, h: 0 },
    }));

    this.activeIndex = 0;
  }

  /**
   * Return the currently targeted platform.
   */
  getActivePlatform() {
    return this.platforms[this.activeIndex] ?? null;
  }

  /**
   * Count how many platforms are fully synchronized.
   */
  getSyncedCount() {
    return this.platforms.filter((p) => p.synced).length;
  }

  /**
   * Select a platform by index.
   * @param {number} index
   * @returns {object | null}
   */
  selectIndex(index) {
    if (this.platforms.length === 0) return null;
    const clamped = ((index % this.platforms.length) + this.platforms.length) % this.platforms.length;
    this.activeIndex = clamped;
    const plat = this.platforms[clamped];
    this.events.emit('platform:selected', { platform: plat, index: clamped });
    return plat;
  }

  /**
   * Cycle to the next platform (preferring an unsynced one if available).
   */
  cycleNext() {
    if (this.platforms.length <= 1) return this.getActivePlatform();
    for (let step = 1; step <= this.platforms.length; step += 1) {
      const idx = (this.activeIndex + step) % this.platforms.length;
      if (!this.platforms[idx].synced) {
        return this.selectIndex(idx);
      }
    }
    return this.selectIndex(this.activeIndex + 1);
  }

  /**
   * Check whether a canvas pointer click hit any platform card.
   * @param {number} px
   * @param {number} py
   * @returns {object | null}
   */
  handlePointerDown(px, py) {
    for (let i = 0; i < this.platforms.length; i += 1) {
      const b = this.platforms[i].bounds;
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        return this.selectIndex(i);
      }
    }
    return null;
  }

  /**
   * Reset all platforms' sync state and phases.
   */
  reset() {
    this.activeIndex = 0;
    this.platforms.forEach((p, idx) => {
      p.phase = (idx * 0.33) % 1;
      p.pulseFlash = 0;
      p.syncProgress = 0;
      p.synced = false;
      p.matchQuality = 'DRIFT';
      p.errorBpm = 0;
    });
  }

  /**
   * Advance each platform's own oscillation animation and evaluate player sync.
   * @param {number} dt
   * @param {{ effectiveBpm: number, isPlaying: boolean }} context
   */
  update(dt, { effectiveBpm, isPlaying }) {
    for (let i = 0; i < this.platforms.length; i += 1) {
      const p = this.platforms[i];
      const beatsPerSecond = p.targetBpm / 60;

      // Each platform oscillates continuously at its own target tempo
      p.phase += dt * beatsPerSecond;
      if (p.phase >= 1) {
        p.phase %= 1;
        p.pulseFlash = 1;
      }
      if (p.pulseFlash > 0) {
        p.pulseFlash = Math.max(0, p.pulseFlash - dt * 3.0);
      }

      p.errorBpm = Math.abs(effectiveBpm - p.targetBpm);
      p.matchQuality = p.synced
        ? 'SYNCED'
        : p.errorBpm <= SYNC_TOLERANCE_BPM
          ? 'LOCKED'
          : p.errorBpm <= NEAR_TOLERANCE_BPM
            ? 'NEAR'
            : 'DRIFT';

      if (!isPlaying || p.synced) continue;

      // Fill sync progress when the player holds the metronome weight on this platform's tempo
      if (p.errorBpm <= SYNC_TOLERANCE_BPM) {
        p.syncProgress = Math.min(1, p.syncProgress + dt / SYNC_HOLD_SECONDS);
        if (p.syncProgress >= 1) {
          p.synced = true;
          p.matchQuality = 'SYNCED';
          this.events.emit('platform:synced', {
            platform: p,
            index: i,
            syncedCount: this.getSyncedCount(),
            totalCount: this.platforms.length,
          });
          if (i === this.activeIndex) {
            this.cycleNext();
          }
        }
      } else {
        // Gentle decay when weight drifts off target
        p.syncProgress = Math.max(0, p.syncProgress - dt * 0.35);
      }
    }
  }
}
