'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ComboTracker, chooseLimb, clamp } = require('../src/shared.js');

test('连击在第 8 次触发，之前不触发', () => {
  const combo = new ComboTracker({ threshold: 8, windowMs: 1200, cooldownMs: 3600 });
  for (let index = 1; index <= 7; index += 1) {
    assert.equal(combo.add(index * 50).triggered, false);
  }
  assert.deepEqual(combo.add(400), { count: 8, triggered: true });
});

test('暴走触发有冷却，冷却结束后可再次触发', () => {
  const combo = new ComboTracker({ threshold: 3, windowMs: 1000, cooldownMs: 1500 });
  combo.add(0); combo.add(100);
  assert.equal(combo.add(200).triggered, true);
  assert.equal(combo.add(300).triggered, false);
  assert.equal(combo.add(1700).triggered, false);
  combo.add(1750);
  assert.equal(combo.add(1800).triggered, true);
});

test('超出时间窗的连击会过期', () => {
  const combo = new ComboTracker({ threshold: 3, windowMs: 500 });
  combo.add(0); combo.add(100);
  assert.equal(combo.count(700), 0);
  assert.equal(combo.add(701).count, 1);
});

test('手脚动作可独立选择，也能按顺序轮换', () => {
  assert.equal(chooseLimb('hands', 3), 'armRight');
  assert.equal(chooseLimb('feet', 3), 'footRight');
  assert.equal(chooseLimb('both', 0), 'armLeft');
  assert.equal(chooseLimb('both', 1), 'footRight');
  assert.equal(chooseLimb('both', 2), 'armRight');
  assert.equal(chooseLimb('both', 3), 'footLeft');
});

test('数值钳制能处理非有限数', () => {
  assert.equal(clamp(2, -1, 1), 1);
  assert.equal(clamp(-2, -1, 1), -1);
  assert.equal(clamp(NaN, -1, 1), -1);
});
