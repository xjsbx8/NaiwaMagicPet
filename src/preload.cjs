'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('naiwa', Object.freeze({
  getState: () => ipcRenderer.invoke('pet:get-state'),
  onEvent: (callback) => subscribe('pet:event', callback),
  onSettings: (callback) => subscribe('pet:settings', callback),
  onHookStatus: (callback) => subscribe('pet:hook-status', callback),
  showMenu: () => ipcRenderer.send('pet:show-menu'),
  setMuted: (muted) => ipcRenderer.send('pet:set-muted', Boolean(muted)),
  togglePause: () => ipcRenderer.send('pet:toggle-pause'),
  party: () => ipcRenderer.send('pet:party'),
}));
