'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { app, BrowserWindow } = require('electron');

const output = process.env.NAIWA_SMOKE_OUTPUT || path.join(__dirname, '..', 'release', 'smoke');
fs.mkdirSync(output, { recursive: true });
app.setPath('userData', path.join(output, 'user-data'));
require('../src/main.cjs');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function capture(win, name) {
  const image = await win.webContents.capturePage();
  await fs.promises.writeFile(path.join(output, `${name}.png`), image.toPNG());
}

app.whenReady().then(async () => {
  try {
    await wait(1800);
    const win = BrowserWindow.getAllWindows()[0];
    assert.ok(win, '主窗口应已创建');
    assert.equal(win.isVisible(), true, '主窗口应显示');
    const resources = await win.webContents.executeJavaScript("performance.getEntriesByType('resource').map(entry => ({ name: entry.name, duration: entry.duration }))");
    await fs.promises.writeFile(path.join(output, 'resources.json'), JSON.stringify(resources, null, 2));
    await capture(win, 'idle');

    const expectedLimbPoses = ['pose-left-hand', 'pose-right-foot', 'pose-right-hand', 'pose-left-foot'];
    for (const expectedPose of expectedLimbPoses) {
      await win.webContents.executeJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }))");
      await wait(35);
      const actualPose = await win.webContents.executeJavaScript("document.getElementById('characterPose').className");
      assert.ok(actualPose.includes(expectedPose), `键击应切换到 ${expectedPose}`);
      await wait(145);
    }
    await wait(1300);

    await win.webContents.executeJavaScript(`(() => {
      const keys = 'qwerqwer'.split('');
      keys.forEach((key, index) => setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { key })), index * 55));
    })()`);
    await wait(1100);
    const rage = await win.webContents.executeJavaScript(`({
      raging: document.getElementById('app').classList.contains('is-rage'),
      keycaps: document.getElementById('keyStream').childElementCount,
      particles: document.getElementById('particleLayer').childElementCount,
      pose: document.getElementById('characterPose').className,
      renderer: document.getElementById('characterPose').dataset.renderer,
      assets: document.getElementById('characterPose').dataset.assets,
      videoState: document.getElementById('characterPose').dataset.videoState
    })`);
    assert.equal(rage.raging, true, '八连击应进入暴走状态');
    assert.equal(rage.keycaps, 6, '按键气泡最多保留六个');
    assert.ok(rage.particles > 0, '暴走应产生笑声粒子');
    assert.ok(rage.pose.includes('pose-rage'), '暴走应播放原版边敲边笑视频');
    assert.equal(rage.renderer, 'original-layered-naiwa', '角色应使用原版分层渲染器');
    assert.ok(rage.assets.includes('original-body.webp') && rage.assets.includes('original-laugh.webm'), '原版身体与视频素材应已加载');
    assert.equal(rage.videoState, 'looping', '暴走应循环播放原版狂笑视频');
    await capture(win, 'rage');

    await win.webContents.executeJavaScript('window.naiwa.togglePause()');
    await wait(120);
    const pausedState = await win.webContents.executeJavaScript('window.naiwa.getState()');
    assert.equal(pausedState.paused, true, '暂停状态应同步');
    assert.equal(win.isVisible(), false, '暂停应隐藏窗口');
    const keysAfterPause = await win.webContents.executeJavaScript("document.getElementById('keyStream').childElementCount");
    assert.equal(keysAfterPause, 0, '暂停应清空按键气泡');

    await win.webContents.executeJavaScript('window.naiwa.togglePause()');
    await wait(120);
    assert.equal(win.isVisible(), true, '恢复后应显示窗口');
    await wait(3300);
    await win.webContents.executeJavaScript("document.getElementById('petStage').dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))");
    await wait(800);
    const laughing = await win.webContents.executeJavaScript("document.getElementById('app').classList.contains('is-laughing')");
    assert.equal(laughing, true, '鼠标点击应触发狂笑');
    const laughPose = await win.webContents.executeJavaScript("document.getElementById('characterPose').className");
    assert.ok(laughPose.includes('pose-laugh'), '点击应播放原版抱肚狂笑视频');
    const videoState = await win.webContents.executeJavaScript("document.getElementById('characterPose').dataset.videoState");
    assert.equal(videoState, 'playing', '原版狂笑视频应正在播放');
    await capture(win, 'laugh');

    await win.webContents.executeJavaScript('window.naiwa.setMuted(true)');
    await wait(80);
    const mutedState = await win.webContents.executeJavaScript('window.naiwa.getState()');
    assert.equal(mutedState.muted, true, '静音设置应同步到主进程');

    const result = { ok: true, rage, paused: true, resumed: true, laughing, muted: true };
    await fs.promises.writeFile(path.join(output, 'ui-result.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    app.quit();
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
