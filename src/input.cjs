'use strict';

const KEY_LABELS = Object.freeze({
  Backspace: '⌫',
  Tab: 'Tab',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  CapsLock: 'Caps',
  Escape: 'Esc',
  Space: 'Space',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  ArrowLeft: '←',
  ArrowUp: '↑',
  ArrowRight: '→',
  ArrowDown: '↓',
  Delete: 'Del',
  Insert: 'Ins',
  NumpadMultiply: '×',
  NumpadAdd: '+',
  NumpadSubtract: '−',
  NumpadDecimal: '.',
  NumpadDivide: '÷',
  Semicolon: ';',
  Equal: '=',
  Comma: ',',
  Minus: '-',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  BracketLeft: '[',
  Backslash: '\\',
  BracketRight: ']',
  Quote: "'",
  Ctrl: 'Ctrl',
  CtrlRight: 'Ctrl',
  Alt: 'Alt',
  AltRight: 'Alt',
  Shift: 'Shift',
  ShiftRight: 'Shift',
  Meta: 'Win',
  MetaRight: 'Win',
  NumLock: 'Num',
  ScrollLock: 'Scroll',
  PrintScreen: 'PrtSc',
});

const SHIFTED = Object.freeze({
  1: '!', 2: '@', 3: '#', 4: '$', 5: '%', 6: '^', 7: '&', 8: '*', 9: '(', 0: ')',
  Semicolon: ':', Equal: '+', Comma: '<', Minus: '_', Period: '>', Slash: '?',
  Backquote: '~', BracketLeft: '{', Backslash: '|', BracketRight: '}', Quote: '"',
});

function formatKeyName(name, shiftKey = false) {
  if (!name) return '?';
  if (/^[A-Z]$/.test(name)) return name;
  if (/^[0-9]$/.test(name)) return shiftKey ? SHIFTED[name] : name;
  if (/^Numpad[0-9]$/.test(name)) return name.slice(-1);
  if (/^F(?:[1-9]|1[0-9]|2[0-4])$/.test(name)) return name;
  if (shiftKey && SHIFTED[name]) return SHIFTED[name];
  return KEY_LABELS[name] || name.replace(/^Numpad/, 'Num ');
}

function createKeyLabeler(keyMap) {
  const codeToName = new Map(Object.entries(keyMap).map(([name, code]) => [code, name]));
  return (event) => formatKeyName(codeToName.get(event.keycode), Boolean(event.shiftKey));
}

function normalizeLocalKey(event) {
  const aliases = {
    ' ': 'Space', Spacebar: 'Space', Esc: 'Escape',
    Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown',
  };
  const raw = aliases[event.key] || event.key || '?';
  if (/^[a-z]$/i.test(raw)) return raw.toUpperCase();
  if (raw.length === 1) return raw;
  return formatKeyName(raw, Boolean(event.shiftKey));
}

function mouseButtonName(button) {
  return ({ 1: 'left', 2: 'right', 3: 'middle', 4: 'back', 5: 'forward' })[button] || 'left';
}

module.exports = { createKeyLabeler, formatKeyName, normalizeLocalKey, mouseButtonName };
