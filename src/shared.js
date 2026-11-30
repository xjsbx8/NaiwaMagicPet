(function initShared(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.NaiwaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function sharedFactory() {
  'use strict';

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
  }

  class ComboTracker {
    constructor(options = {}) {
      this.windowMs = options.windowMs ?? 1200;
      this.threshold = options.threshold ?? 8;
      this.cooldownMs = options.cooldownMs ?? 3600;
      this.hits = [];
      this.lastTrigger = -Infinity;
    }

    add(now) {
      if (!Number.isFinite(now)) throw new TypeError('now must be finite');
      this.hits = this.hits.filter((time) => now - time <= this.windowMs && time <= now);
      this.hits.push(now);
      const count = this.hits.length;
      const triggered = count >= this.threshold && now - this.lastTrigger >= this.cooldownMs;
      if (triggered) this.lastTrigger = now;
      return { count, triggered };
    }

    count(now) {
      this.hits = this.hits.filter((time) => now - time <= this.windowMs && time <= now);
      return this.hits.length;
    }

    reset() {
      this.hits = [];
      this.lastTrigger = -Infinity;
    }
  }

  function chooseLimb(mode, step) {
    const sequences = {
      hands: ['armLeft', 'armRight'],
      feet: ['footLeft', 'footRight'],
      both: ['armLeft', 'footRight', 'armRight', 'footLeft'],
    };
    const sequence = sequences[mode] || sequences.both;
    return sequence[Math.abs(step) % sequence.length];
  }

  function randomItem(items, random = Math.random) {
    return items[Math.floor(random() * items.length) % items.length];
  }

  return { clamp, ComboTracker, chooseLimb, randomItem };
});
