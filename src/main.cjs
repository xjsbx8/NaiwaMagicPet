'use strict';

const path = require('node:path');
const {
  app, BrowserWindow, Tray, Menu, ipcMain, screen, globalShortcut,
  nativeImage, dialog, session,
} = require('electron');
const { createKeyLabeler, mouseButtonName } = require('./input.cjs');
const { SettingsStore, SCALES, TYPING_MODES } = require('./settings.cjs');

const BASE_WIDTH = 600;
const BASE_HEIGHT = 560;
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const PAUSE_SHORTCUT = 'CommandOrControl+Alt+P';
const PARTY_SHORTCUT = 'CommandOrControl+Alt+J';

let win = null;
let tray = null;
let store = null;
let settings = null;
let paused = false;
let quitting = false;
let uIOhook = null;
let hookStatus = { running: false, demo: false, message: '正在连接键盘和鼠标…' };
let lastPointerSent = 0;
let savePositionTimer = null;

function send(channel, payload) {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) {
    win.webContents.send(channel, payload);
  }
}

function publicSettings() {
  return { ...settings, paused };
}

function sendSettings() {
  send('pet:settings', publicSettings());
}

function sizeForScale(scale) {
  return {
    width: Math.round(BASE_WIDTH * scale),
    height: Math.round(BASE_HEIGHT * scale),
  };
}

function positionIsUsable(position) {
  if (!position) return false;
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return position.x >= area.x - 120 && position.x < area.x + area.width
      && position.y >= area.y - 120 && position.y < area.y + area.height;
  });
}

function resetPosition(save = true) {
  if (!win) return;
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const { width, height } = sizeForScale(settings.scale);
  const bounds = {
    x: Math.round(display.workArea.x + display.workArea.width - width - 22),
    y: Math.round(display.workArea.y + display.workArea.height - height - 12),
    width,
    height,
  };
  win.setBounds(bounds, true);
  settings = store.update({ position: { x: bounds.x, y: bounds.y } });
  if (save) store.save();
}

function applyWindowSettings() {
  if (!win) return;
  win.setAlwaysOnTop(settings.alwaysOnTop, settings.alwaysOnTop ? 'screen-saver' : undefined);
  win.setIgnoreMouseEvents(settings.clickThrough, { forward: true });
}

function setScale(scale) {
  if (!SCALES.includes(scale) || !win) return;
  const old = win.getBounds();
  const size = sizeForScale(scale);
  const bounds = {
    ...size,
    x: Math.round(old.x + old.width - size.width),
    y: Math.round(old.y + old.height - size.height),
  };
  settings = store.update({ scale, position: { x: bounds.x, y: bounds.y } });
  win.setBounds(bounds, true);
  store.save();
  sendSettings();
  refreshMenus();
}

function setTypingMode(typingMode) {
  if (!TYPING_MODES.includes(typingMode)) return;
  settings = store.update({ typingMode, typingModeRevision: 2 });
  store.save();
  sendSettings();
  refreshMenus();
}

function setMuted(muted) {
  settings = store.update({ muted: Boolean(muted) });
  store.save();
  sendSettings();
  refreshMenus();
}

function togglePause() {
  paused = !paused;
  if (!win) return;
  if (paused) {
    sendSettings();
    win.hide();
  } else {
    win.show();
    sendSettings();
  }
  refreshMenus();
}

function toggleVisibility() {
  if (!win) return;
  if (win.isVisible()) {
    win.hide();
  } else {
    paused = false;
    win.show();
    sendSettings();
  }
  refreshMenus();
}

function triggerParty() {
  if (!win) return;
  paused = false;
  if (!win.isVisible()) win.show();
  send('pet:event', { type: 'party', at: Date.now() });
  sendSettings();
  refreshMenus();
}

function buildMenu() {
  return Menu.buildFromTemplate([
    { label: win && win.isVisible() ? '暂时藏起来' : '把奶蛙叫出来', click: toggleVisibility },
    { label: '立刻发癫  Ctrl+Alt+J', click: triggerParty },
    { type: 'separator' },
    {
      label: '打字动作',
      submenu: TYPING_MODES.map((mode) => ({
        label: { hands: '只用手', feet: '只用脚（更离谱）', both: '手脚并用' }[mode],
        type: 'radio',
        checked: settings.typingMode === mode,
        click: () => setTypingMode(mode),
      })),
    },
    {
      label: '奶蛙大小',
      submenu: SCALES.map((scale) => ({
        label: `${Math.round(scale * 100)}%`,
        type: 'radio',
        checked: settings.scale === scale,
        click: () => setScale(scale),
      })),
    },
    { label: '魔性音效', type: 'checkbox', checked: !settings.muted, click: (item) => setMuted(!item.checked) },
    { label: '鼠标穿透（托盘恢复）', type: 'checkbox', checked: settings.clickThrough, click: (item) => {
      settings = store.update({ clickThrough: item.checked });
      store.save();
      applyWindowSettings();
      sendSettings();
      refreshMenus();
    } },
    { label: '置顶显示', type: 'checkbox', checked: settings.alwaysOnTop, click: (item) => {
      settings = store.update({ alwaysOnTop: item.checked });
      store.save();
      applyWindowSettings();
      sendSettings();
      refreshMenus();
    } },
    { type: 'separator' },
    { label: paused ? '恢复监听并显示  Ctrl+Alt+P' : '暂停监听并隐藏  Ctrl+Alt+P', click: togglePause },
    { label: '重置到屏幕右下角', click: () => { paused = false; win.show(); resetPosition(); sendSettings(); } },
    { label: '玩法说明', click: showAbout },
    { type: 'separator' },
    { label: '退出奶蛙', click: () => { quitting = true; app.quit(); } },
  ]);
}

function refreshMenus() {
  if (tray && !tray.isDestroyed()) tray.setContextMenu(buildMenu());
}

function showAbout() {
  dialog.showMessageBox(win, {
    type: 'info',
    title: '奶蛙疯宠',
    message: '奶蛙疯宠 1.3.1 · 3D',
    detail: [
      '打字：奶蛙跟着敲迷你键盘，头顶显示最近按键。',
      '连击：1.2 秒内敲满 8 次，进入边敲边笑的暴走状态。',
      '点击：任意鼠标点击触发后仰狂笑；双击奶蛙直接暴走。',
      '拖动：按住奶蛙移动；右键打开设置。',
      `隐私：${PAUSE_SHORTCUT} 暂停监听并隐藏。`,
      '',
      '所有输入只在本地内存中即时响应，不保存按键日志，不上传。',
      '本地 Three.js 真 3D 奶蛙、独立机械键帽与程序合成音效。非官方奶蛙作品。',
    ].join('\n'),
    buttons: ['知道啦'],
  });
}

function createWindow() {
  const size = sizeForScale(settings.scale);
  win = new BrowserWindow({
    width: size.width,
    height: size.height,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    title: '奶蛙疯宠',
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  win.setMenuBarVisibility(false);
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });
  win.on('close', (event) => {
    if (!quitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on('move', () => {
    if (!settings || quitting) return;
    clearTimeout(savePositionTimer);
    savePositionTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      const bounds = win.getBounds();
      settings = store.update({ position: { x: bounds.x, y: bounds.y } });
      store.save();
    }, 250);
  });
  win.once('ready-to-show', () => {
    if (positionIsUsable(settings.position)) {
      const { width, height } = sizeForScale(settings.scale);
      win.setBounds({ ...settings.position, width, height });
    } else {
      resetPosition(false);
    }
    applyWindowSettings();
    win.show();
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'icon.png'));
  tray = new Tray(icon.resize({ width: 32, height: 32 }));
  tray.setToolTip('奶蛙疯宠 · 右键设置');
  tray.on('click', toggleVisibility);
  refreshMenus();
}

function updateHookStatus(status) {
  hookStatus = status;
  send('pet:hook-status', hookStatus);
}

function startInput() {
  if (process.argv.includes('--demo') || process.env.NAIWA_DISABLE_HOOK === '1') {
    updateHookStatus({ running: false, demo: true, message: '演示模式：在桌宠窗口内打字或点击' });
    return;
  }
  try {
    ({ uIOhook } = require('uiohook-napi'));
    const { UiohookKey } = require('uiohook-napi');
    const keyLabel = createKeyLabeler(UiohookKey);

    uIOhook.on('keydown', (event) => {
      if (paused || !win || !win.isVisible()) return;
      send('pet:event', {
        type: 'key',
        label: keyLabel(event),
        shiftKey: Boolean(event.shiftKey),
        at: Date.now(),
      });
    });
    uIOhook.on('mousedown', (event) => {
      if (paused || !win || !win.isVisible()) return;
      send('pet:event', {
        type: 'mouse',
        button: mouseButtonName(Number(event.button)),
        at: Date.now(),
      });
    });
    uIOhook.on('mousemove', (event) => {
      if (paused || !win || !win.isVisible()) return;
      const now = Date.now();
      if (now - lastPointerSent < 50) return;
      lastPointerSent = now;
      const bounds = win.getBounds();
      send('pet:event', {
        type: 'pointer',
        x: (event.x - (bounds.x + bounds.width / 2)) / bounds.width,
        y: (event.y - (bounds.y + bounds.height / 2)) / bounds.height,
      });
    });
    uIOhook.start();
    updateHookStatus({ running: true, demo: false, message: '本地键鼠联动中 · 输入不会保存或上传' });
  } catch (error) {
    updateHookStatus({
      running: false,
      demo: true,
      message: `全局监听未启动，可在窗口内演示（${error.message}）`,
    });
  }
}

ipcMain.handle('pet:get-state', () => ({ ...publicSettings(), hookStatus }));
ipcMain.on('pet:show-menu', () => { if (win) buildMenu().popup({ window: win }); });
ipcMain.on('pet:set-muted', (_event, muted) => setMuted(muted));
ipcMain.on('pet:toggle-pause', togglePause);
ipcMain.on('pet:party', triggerParty);

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    paused = false;
    win.show();
    sendSettings();
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('fun.naiwa.magicpet');
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
    store = new SettingsStore(path.join(app.getPath('userData'), 'settings.json'));
    settings = store.load();
    createWindow();
    createTray();
    startInput();
    globalShortcut.register(PAUSE_SHORTCUT, togglePause);
    globalShortcut.register(PARTY_SHORTCUT, triggerParty);
  });

  app.on('activate', () => {
    if (win) win.show();
  });

  app.on('before-quit', () => {
    quitting = true;
    clearTimeout(savePositionTimer);
    if (store) store.save();
    if (uIOhook) {
      try { uIOhook.stop(); } catch { /* native hook is already stopped */ }
    }
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });
}
