'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sanitizeSettings, SettingsStore } = require('../src/settings.cjs');

test('非法配置回退到安全默认值', () => {
  const value = sanitizeSettings({ scale: 99, muted: 'yes', typingMode: 'chaos', position: { x: NaN, y: 2 } });
  assert.equal(value.scale, 1);
  assert.equal(value.muted, false);
  assert.equal(value.typingMode, 'feet');
  assert.equal(value.position, null);
  assert.equal(value.clickThrough, false);
});

test('1.3.1 将旧版默认手脚并用迁移为脚部模式，新版手动选择仍保留', () => {
  assert.equal(sanitizeSettings({ typingMode: 'both' }).typingMode, 'feet');
  assert.equal(sanitizeSettings({ typingMode: 'both', typingModeRevision: 2 }).typingMode, 'both');
  assert.equal(sanitizeSettings({ typingMode: 'hands' }).typingMode, 'hands');
});

test('合法配置被保留，位置取整', () => {
  const value = sanitizeSettings({ scale: 1.25, muted: true, typingMode: 'feet', clickThrough: true, position: { x: 20.6, y: -40.2 } });
  assert.equal(value.scale, 1.25);
  assert.equal(value.muted, true);
  assert.equal(value.typingMode, 'feet');
  assert.deepEqual(value.position, { x: 21, y: -40 });
});

test('配置只保存显示设置，不包含任何按键内容', async () => {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'naiwa-settings-'));
  const file = path.join(directory, 'settings.json');
  const store = new SettingsStore(file);
  store.load();
  store.update({ scale: 1.5, typingMode: 'feet', muted: true });
  await store.save();
  const raw = await fs.promises.readFile(file, 'utf8');
  const saved = JSON.parse(raw);
  assert.equal(saved.scale, 1.5);
  assert.equal(saved.typingMode, 'feet');
  assert.equal(saved.muted, true);
  assert.equal(Object.hasOwn(saved, 'keys'), false);
  assert.equal(Object.hasOwn(saved, 'history'), false);
  const restored = new SettingsStore(file).load();
  assert.deepEqual(restored, saved);
  await fs.promises.rm(directory, { recursive: true, force: true });
});
