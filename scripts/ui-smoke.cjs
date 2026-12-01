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
    const initialState = await win.webContents.executeJavaScript('window.naiwa.getState()');
    assert.equal(initialState.typingMode, 'feet', '1.3.1 默认应只用脚敲键盘');

    const footChecks = [
      { key: 'q', limb: 'footLeft' },
      { key: 'z', limb: 'footRight' },
      { key: 'q', limb: 'footLeft' },
      { key: 'z', limb: 'footRight' },
    ];
    const contacts = [];
    for (const check of footChecks) {
      await win.webContents.executeJavaScript("delete document.getElementById('characterPose').dataset.lastFootContactId");
      await win.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '${check.key}' }))`);
      await win.webContents.executeJavaScript(`(() => {
        const rig = document.getElementById('characterPose').__rig;
        const strike = [...rig.footStrikes, ...rig.handStrikes].find(item => item && item.id === rig.strikeSerial);
        if (strike) { strike.duration = 1600; strike.startedAt = performance.now(); }
      })()`);
      const actualLimb = await win.webContents.executeJavaScript("document.getElementById('characterPose').dataset.lastLimb");
      assert.equal(actualLimb, check.limb, `默认应由 ${check.limb} 敲键`);
      let contact;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await wait(40);
        contact = await win.webContents.executeJavaScript(`(() => {
          const data = document.getElementById('characterPose').dataset;
          return data.lastFootContactId ? { label: data.lastFootContact, clearance: Number(data.lastFootClearance) } : null;
        })()`);
        if (contact) break;
      }
      assert.ok(contact, `${check.key.toUpperCase()} 键应检测到脚部接触`);
      assert.equal(contact.label, check.key.toUpperCase(), '脚部应跟随实际键帽标签');
      assert.ok(contact.clearance >= 0.1, `${check.key.toUpperCase()} 键接触时脚部必须位于键帽前方，不能穿模`);
      contacts.push({ key: check.key.toUpperCase(), limb: check.limb, ...contact });
      await wait(120);
    }
    await wait(650);
    await win.webContents.executeJavaScript(`(() => {
      const rig = document.getElementById('characterPose').__rig;
      rig.footStrikes.fill(null);
      rig.handStrikes.fill(null);
    })()`);
    await wait(120);
    await win.webContents.executeJavaScript("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }))");
    await win.webContents.executeJavaScript(`(() => {
      const rig = document.getElementById('characterPose').__rig;
      const strike = rig.footStrikes[0];
      strike.duration = 10000;
      strike.startedAt = performance.now() - 200;
    })()`);
    await wait(120);
    const visualFoot = await win.webContents.executeJavaScript(`(() => {
      const rig = document.getElementById('characterPose').__rig;
      return { active: Boolean(rig.footStrikes[0]), visible: rig.feet[0].item.visible, legVisible: rig.feet[0].leg.visible, position: rig.feet[0].item.position.toArray() };
    })()`);
    assert.ok(visualFoot.active && visualFoot.visible && visualFoot.legVisible, '定格时脚趾与腿腕连接应实际可见');
    await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    await capture(win, 'typing-foot');
    await win.webContents.executeJavaScript("document.getElementById('characterPose').__rig.footStrikes.fill(null)");
    await wait(120);
    await win.webContents.executeJavaScript(`(() => {
      const rig = document.getElementById('characterPose').__rig;
      delete rig.canvas.dataset.lastHandContactId;
      rig.strike('armLeft', null, false, 'Z');
      rig.handStrikes[0].duration = 1600;
      rig.handStrikes[0].startedAt = performance.now();
    })()`);
    let handContact;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await wait(40);
      handContact = await win.webContents.executeJavaScript(`(() => {
        const data = document.getElementById('characterPose').dataset;
        return data.lastHandContactId ? { label: data.lastHandContact, clearance: Number(data.lastHandClearance) } : null;
      })()`);
      if (handContact) break;
    }
    assert.ok(handContact, '手动切换到手部模式后也应检测到接触');
    assert.equal(handContact.label, 'Z');
    assert.ok(handContact.clearance >= 0.14, '手部接触近排键时也不能穿模');
    await win.webContents.executeJavaScript("document.getElementById('characterPose').__rig.handStrikes.fill(null)");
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
      videoState: document.getElementById('characterPose').dataset.videoState,
      geometry: document.getElementById('characterPose').dataset.geometry,
      keyCount: document.getElementById('characterPose').dataset.keyCount,
      ready: document.getElementById('characterPose').dataset.ready
    })`);
    assert.equal(rage.raging, true, '八连击应进入暴走状态');
    assert.equal(rage.keycaps, 6, '按键气泡最多保留六个');
    assert.ok(rage.particles > 0, '暴走应产生笑声粒子');
    assert.ok(rage.pose.includes('pose-rage'), '暴走应播放原版边敲边笑视频');
    assert.equal(rage.renderer, 'threejs-original-textured-3d', '角色应使用本地 Three.js 原版贴图 3D 渲染器');
    assert.ok(rage.assets.includes('local-three-r160') && rage.assets.includes('original-body.webp'), '3D 引擎与原版身体贴图应已加载');
    assert.ok(rage.geometry.includes('extruded-original-body') && rage.geometry.includes('extruded-keycaps'), '奶蛙与键帽应由真实 3D 几何体构成');
    assert.equal(Number(rage.keyCount), 37, '3D 键盘应包含独立键帽');
    assert.equal(rage.ready, 'true', '3D 场景应已完成首帧渲染');
    assert.equal(rage.videoState, 'looping', '暴走应循环播放 3D 狂笑动作');
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const blend = await win.webContents.executeJavaScript("document.getElementById('characterPose').__rig.laughAmount");
      if (blend > 0.9) break;
      await wait(50);
    }
    assert.ok(await win.webContents.executeJavaScript("document.getElementById('characterPose').__rig.laughAmount > 0.9"), '暴走截图应显示完整原版狂笑形象');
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
    assert.ok(laughPose.includes('pose-laugh'), '点击应播放 3D 抱肚狂笑动作');
    const videoState = await win.webContents.executeJavaScript("document.getElementById('characterPose').dataset.videoState");
    assert.equal(videoState, 'playing', '原版狂笑视频应正在播放');
    await capture(win, 'laugh');

    await win.webContents.executeJavaScript('window.naiwa.setMuted(true)');
    await wait(80);
    const mutedState = await win.webContents.executeJavaScript('window.naiwa.getState()');
    assert.equal(mutedState.muted, true, '静音设置应同步到主进程');

    const result = { ok: true, typingMode: initialState.typingMode, contacts, visualFoot, handContact, rage, paused: true, resumed: true, laughing, muted: true };
    await fs.promises.writeFile(path.join(output, 'ui-result.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    app.quit();
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
