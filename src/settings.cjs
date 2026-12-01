'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SCALES = Object.freeze([0.75, 1, 1.25, 1.5]);
const TYPING_MODES = Object.freeze(['hands', 'feet', 'both']);
const DEFAULT_SETTINGS = Object.freeze({
  scale: 1,
  muted: false,
  typingMode: 'feet',
  typingModeRevision: 2,
  alwaysOnTop: true,
  clickThrough: false,
  position: null,
});

function sanitizeSettings(input = {}) {
  const value = input && typeof input === 'object' ? input : {};
  const position = value.position && Number.isFinite(value.position.x) && Number.isFinite(value.position.y)
    ? { x: Math.round(value.position.x), y: Math.round(value.position.y) }
    : null;
  const legacyBoth = value.typingMode === 'both' && value.typingModeRevision !== 2;
  return {
    scale: SCALES.includes(value.scale) ? value.scale : DEFAULT_SETTINGS.scale,
    muted: typeof value.muted === 'boolean' ? value.muted : DEFAULT_SETTINGS.muted,
    typingMode: legacyBoth ? 'feet' : (TYPING_MODES.includes(value.typingMode) ? value.typingMode : DEFAULT_SETTINGS.typingMode),
    typingModeRevision: 2,
    alwaysOnTop: typeof value.alwaysOnTop === 'boolean' ? value.alwaysOnTop : DEFAULT_SETTINGS.alwaysOnTop,
    clickThrough: typeof value.clickThrough === 'boolean' ? value.clickThrough : DEFAULT_SETTINGS.clickThrough,
    position,
  };
}

class SettingsStore {
  constructor(file) {
    this.file = file;
    this.queue = Promise.resolve();
    this.value = DEFAULT_SETTINGS;
  }

  load() {
    try {
      this.value = sanitizeSettings(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    } catch {
      this.value = sanitizeSettings();
    }
    return this.value;
  }

  update(patch) {
    this.value = sanitizeSettings({ ...this.value, ...patch });
    return this.value;
  }

  save() {
    const snapshot = JSON.stringify(this.value, null, 2);
    this.queue = this.queue.catch(() => {}).then(async () => {
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
      const temporary = `${this.file}.tmp`;
      await fs.promises.writeFile(temporary, snapshot, 'utf8');
      await fs.promises.rename(temporary, this.file);
    });
    return this.queue;
  }
}

module.exports = { DEFAULT_SETTINGS, SCALES, TYPING_MODES, sanitizeSettings, SettingsStore };
