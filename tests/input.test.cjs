'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createKeyLabeler, formatKeyName, normalizeLocalKey, mouseButtonName } = require('../src/input.cjs');

test('libuiohook 扫描码映射为短小按键标签', () => {
  const label = createKeyLabeler({ A: 30, Space: 57, 1: 2, ArrowLeft: 57419 });
  assert.equal(label({ keycode: 30 }), 'A');
  assert.equal(label({ keycode: 57 }), 'Space');
  assert.equal(label({ keycode: 2, shiftKey: true }), '!');
  assert.equal(label({ keycode: 57419 }), '←');
  assert.equal(label({ keycode: 99999 }), '?');
});

test('数字、小键盘和功能键格式正确', () => {
  assert.equal(formatKeyName('Numpad7'), '7');
  assert.equal(formatKeyName('F12'), 'F12');
  assert.equal(formatKeyName('Semicolon', true), ':');
  assert.equal(formatKeyName('Quote', true), '"');
});

test('窗口演示模式使用浏览器按键名称', () => {
  assert.equal(normalizeLocalKey({ key: 'a' }), 'A');
  assert.equal(normalizeLocalKey({ key: ' ' }), 'Space');
  assert.equal(normalizeLocalKey({ key: 'ArrowUp' }), '↑');
});

test('鼠标按钮名称不会把中键误报成左键', () => {
  assert.equal(mouseButtonName(1), 'left');
  assert.equal(mouseButtonName(2), 'right');
  assert.equal(mouseButtonName(3), 'middle');
});
