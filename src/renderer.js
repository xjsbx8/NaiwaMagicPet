'use strict';

(() => {
  const { ComboTracker, chooseLimb, clamp, randomItem } = window.NaiwaCore;
  const api = window.naiwa || null;
  const app = document.getElementById('app');
  const keyStream = document.getElementById('keyStream');
  const speech = document.getElementById('speech');
  const comboBadge = document.getElementById('comboBadge');
  const comboCount = document.getElementById('comboCount');
  const partyTitle = document.getElementById('partyTitle');
  const particleLayer = document.getElementById('particleLayer');
  const status = document.getElementById('status');
  const soundButton = document.getElementById('soundButton');
  const characterPose = document.getElementById('characterPose');
  const petRig = createPetRig();
  Object.defineProperty(characterPose, '__rig', { value: petRig });

  function createPetRig() {
    if (window.Naiwa3DRig) {
      try {
        return new window.Naiwa3DRig(characterPose);
      } catch (error) {
        console.warn('WebGL 3D 初始化失败，回退到原版 2D 渲染器。', error);
      }
    }
    characterPose.hidden = true;
    document.getElementById('characterRig').hidden = false;
    document.getElementById('petSvg').hidden = false;
    return new window.OriginalNaiwaRig(
      document.getElementById('characterPose2d'),
      document.getElementById('characterFront'),
    );
  }

  const settings = { scale: 1, muted: false, typingMode: 'feet', paused: false };
  const combo = new ComboTracker({ windowMs: 1200, threshold: 8, cooldownMs: 3600 });
  const keyElements = new Map();
  const laughWords = ['哈', '呱', '嘿', '吼', 'HA', '嘎'];
  const clickQuips = ['哈哈哈哈哈！', '你点了个啥？笑死蛙了', '肚皮要笑裂啦', '嘎——嘎嘎嘎！', '别点了，真停不下来了'];
  const comboQuips = ['键盘冒烟啦！', '手速已经脱离人类！', '蛙疯了，你也别停！', '哈哈哈哈哈哈呱！', '这破班越上越精神！'];
  const idleQuips = ['双击我，直接发疯', '敲快点，我要绷不住了', '右键可以让我只用脚打字'];

  let localMode = !api;
  let typingStep = 0;
  let lastKeyAt = -Infinity;
  let laughUntil = -Infinity;
  let rageUntil = -Infinity;
  let lastParticleAt = 0;
  let lastState = '';
  let speechTimer = null;
  let mouseTimer = null;
  let statusTimer = null;
  let lastClickQuip = 0;
  let lastLimb = 'armLeft';

  class MagicAudio {
    constructor() {
      this.context = null;
      this.master = null;
      this.noiseBuffer = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted) return null;
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return null;
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = 0.32;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
      return this.context;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.context) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.32, this.context.currentTime, 0.015);
      }
    }

    tone(frequency, start, duration, type = 'square', volume = 0.08, endFrequency = frequency) {
      const context = this.ensure();
      if (!context) return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(30, frequency), start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(.018, duration / 3));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain).connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + duration + .02);
    }

    noise(start, duration, volume = .035, frequency = 1400) {
      const context = this.ensure();
      if (!context) return;
      if (!this.noiseBuffer) {
        this.noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
        const channel = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < channel.length; i += 1) channel[i] = Math.random() * 2 - 1;
      }
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      source.buffer = this.noiseBuffer;
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 1.8;
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(start);
      source.stop(start + duration + .01);
    }

    key(step) {
      const context = this.ensure();
      if (!context) return;
      const now = context.currentTime;
      const pitch = 170 + (step % 4) * 24 + Math.random() * 15;
      this.tone(pitch, now, .047, 'square', .055, pitch * .55);
      this.noise(now, .025, .025, 2100 + (step % 2) * 600);
    }

    laugh() {
      const context = this.ensure();
      if (!context) return;
      const now = context.currentTime;
      const notes = [210, 260, 185, 245, 175, 220];
      notes.forEach((note, index) => {
        const at = now + index * .105;
        this.tone(note, at, .13, 'sawtooth', .055, note * .72);
        this.tone(note * 2.02, at, .1, 'triangle', .035, note * 1.4);
      });
      this.noise(now + .1, .5, .012, 650);
    }

    party() {
      const context = this.ensure();
      if (!context) return;
      const now = context.currentTime;
      [220, 330, 440, 660].forEach((note, index) => {
        this.tone(note, now + index * .07, .12, 'square', .055, note * 1.3);
      });
    }
  }

  const audio = new MagicAudio();

  function buildKeyboard() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const container = document.getElementById('keyboardKeys');
    const rows = [
      { labels: '1234567890'.split(''), x: 28, y: 16, width: 29, gap: 4 },
      { labels: 'QWERTYUIOP'.split(''), x: 34, y: 33, width: 29, gap: 4 },
      { labels: 'ASDFGHJKL'.split(''), x: 49, y: 50, width: 31, gap: 4 },
      { labels: 'ZXCVBNM'.split(''), x: 82, y: 67, width: 34, gap: 4 },
    ];
    rows.forEach((row) => {
      row.labels.forEach((label, index) => {
        const group = document.createElementNS(svgNS, 'g');
        group.setAttribute('class', 'mini-key');
        group.setAttribute('transform', `translate(${row.x + index * (row.width + row.gap)} ${row.y})`);
        const rect = document.createElementNS(svgNS, 'rect');
        rect.setAttribute('width', String(row.width));
        rect.setAttribute('height', '13');
        rect.setAttribute('rx', '3');
        rect.setAttribute('fill', '#e2e5ce');
        rect.setAttribute('stroke', '#8b9b83');
        rect.setAttribute('stroke-width', '1.5');
        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', String(row.width / 2));
        text.setAttribute('y', '9.7');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('font-size', '8');
        text.setAttribute('font-weight', '800');
        text.setAttribute('fill', '#3c5145');
        text.textContent = label;
        group.append(rect, text);
        container.appendChild(group);
        if (!keyElements.has(label)) keyElements.set(label, []);
        keyElements.get(label).push(group);
      });
    });
    keyElements.set('Space', [document.querySelector('.space-key')]);
  }

  function applySettings(next) {
    if (!next) return;
    Object.assign(settings, next);
    document.documentElement.style.setProperty('--scale', settings.scale || 1);
    app.classList.remove('mode-hands', 'mode-feet', 'mode-both');
    app.classList.add(`mode-${settings.typingMode || 'feet'}`);
    soundButton.textContent = settings.muted ? '🔇' : '🔊';
    soundButton.title = settings.muted ? '打开魔性音效' : '关闭魔性音效';
    petRig.setMode(settings.typingMode || 'feet');
    audio.setMuted(Boolean(settings.muted));
    petRig.setMuted(Boolean(settings.muted));
    if (settings.paused) {
      keyStream.replaceChildren();
      combo.reset();
      petRig.reset();
    }
  }

  function updateHookStatus(next) {
    if (!next) return;
    localMode = !next.running;
    status.textContent = next.message || (next.running ? '本地键鼠联动中' : '窗口演示模式');
    status.classList.toggle('warning', !next.running);
    status.classList.add('show-status');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => status.classList.remove('show-status'), 5000);
  }

  function showSpeech(text, duration = 1350) {
    speech.textContent = text;
    speech.classList.remove('visible');
    void speech.offsetWidth;
    speech.classList.add('visible');
    clearTimeout(speechTimer);
    speechTimer = setTimeout(() => speech.classList.remove('visible'), duration);
  }

  function spawnParticles(amount = 4) {
    for (let index = 0; index < amount; index += 1) {
      while (particleLayer.childElementCount > 42) particleLayer.firstElementChild.remove();
      const particle = document.createElement('span');
      particle.className = 'laugh-particle';
      particle.textContent = randomItem(laughWords);
      particle.style.left = `${155 + Math.random() * 290}px`;
      particle.style.top = `${240 + Math.random() * 135}px`;
      particle.style.setProperty('--drift', `${-100 + Math.random() * 200}px`);
      particle.style.setProperty('--spin', `${-80 + Math.random() * 160}deg`);
      particle.style.setProperty('--duration', `${.65 + Math.random() * .6}s`);
      particleLayer.appendChild(particle);
      particle.addEventListener('animationend', () => particle.remove(), { once: true });
      setTimeout(() => particle.remove(), 1500);
    }
  }

  function addKeycap(label) {
    const safeLabel = String(label || '?').slice(0, 12);
    const key = document.createElement('span');
    key.className = 'keycap latest';
    key.textContent = safeLabel;
    keyStream.querySelectorAll('.latest').forEach((node) => node.classList.remove('latest'));
    keyStream.appendChild(key);
    while (keyStream.childElementCount > 6) keyStream.firstElementChild.remove();
  }

  function highlightKey(label) {
    if (typeof petRig.highlightKey === 'function') petRig.highlightKey(label);
    const candidates = keyElements.get(label) || keyElements.get(String(label).toUpperCase()) || [];
    candidates.forEach((group) => {
      const rect = group.tagName.toLowerCase() === 'rect' ? group : group.querySelector('rect');
      if (!rect) return;
      rect.setAttribute('fill', '#fff176');
      rect.animate([
        { transform: 'translateY(0)' },
        { transform: 'translateY(3px)' },
        { transform: 'translateY(0)' },
      ], { duration: 115, easing: 'ease-out' });
      setTimeout(() => rect.setAttribute('fill', '#e2e5ce'), 125);
    });
  }

  function keyTarget(label, limb) {
    const candidates = keyElements.get(label) || keyElements.get(String(label).toUpperCase()) || [];
    const appBounds = app.getBoundingClientRect();
    if (candidates.length && appBounds.width && appBounds.height) {
      const bounds = candidates[0].getBoundingClientRect();
      return {
        x: (bounds.left + bounds.width / 2 - appBounds.left) * 600 / appBounds.width,
        y: (bounds.top + bounds.height / 2 - appBounds.top) * 560 / appBounds.height,
      };
    }
    return {
      x: /Left/i.test(limb) ? 245 : 385,
      y: 452,
    };
  }

  function animateLimb(raging, label) {
    lastLimb = chooseLimb(settings.typingMode, typingStep);
    petRig.strike(lastLimb, keyTarget(label, lastLimb), raging, label);
    typingStep += 1;
  }

  function triggerLaugh(button = 'left') {
    if (settings.paused) return;
    const now = performance.now();
    laughUntil = Math.min(Math.max(now + 1250, laughUntil + 380), now + 2600);
    if (now < rageUntil) rageUntil = Math.min(rageUntil + 220, now + 4200);
    app.classList.add('mouse-click');
    clearTimeout(mouseTimer);
    mouseTimer = setTimeout(() => app.classList.remove('mouse-click'), 150);
    spawnParticles(now < rageUntil ? 5 : 3);
    petRig.playLaugh(false);
    if (now - lastClickQuip > 950) {
      showSpeech(button === 'right' ? '右键也算？哈哈哈哈哈！' : randomItem(clickQuips));
      lastClickQuip = now;
    }
  }

  function triggerParty(fromCombo = false) {
    if (settings.paused) return;
    const now = performance.now();
    rageUntil = now + 3200;
    laughUntil = rageUntil;
    partyTitle.textContent = randomItem(['笑 不 活 了', '呱 呱 暴 走', '键 盘 冒 烟']);
    showSpeech(fromCombo ? randomItem(comboQuips) : '发疯不需要理由！呱呱呱！', 1900);
    spawnParticles(16);
    audio.party();
  }

  function handleKey(label) {
    if (settings.paused) return;
    const now = performance.now();
    const result = combo.add(now);
    lastKeyAt = now;
    addKeycap(label);
    highlightKey(label);
    animateLimb(now < rageUntil, label);
    audio.key(typingStep);
    comboCount.textContent = String(result.count);
    comboBadge.classList.toggle('visible', result.count >= 3);
    if (result.triggered) triggerParty(true);
    if (now < rageUntil && now - lastParticleAt > 95) {
      spawnParticles(2);
      lastParticleAt = now;
    }
  }

  function updateGaze(x, y) {
    const lookX = clamp(x, -1, 1);
    const lookY = clamp(y, -1, 1);
    document.documentElement.style.setProperty('--look-x', lookX.toFixed(3));
    document.documentElement.style.setProperty('--look-y', lookY.toFixed(3));
    petRig.setGaze(lookX, lookY);
  }

  function browserKeyLabel(event) {
    if (event.key === ' ') return 'Space';
    if (event.key === 'Esc') return 'Esc';
    if (/^Arrow/.test(event.key)) return event.key.replace('Arrow', '') === 'Left' ? '←'
      : event.key.replace('Arrow', '') === 'Right' ? '→'
        : event.key.replace('Arrow', '') === 'Up' ? '↑' : '↓';
    if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
    return String(event.key || '?').slice(0, 10);
  }

  function handleEvent(event) {
    if (!event || settings.paused) return;
    if (event.type === 'key') handleKey(event.label);
    if (event.type === 'mouse') triggerLaugh(event.button);
    if (event.type === 'pointer') updateGaze(event.x, event.y);
    if (event.type === 'party') triggerParty(false);
  }

  function animationLoop() {
    const now = performance.now();
    const raging = now < rageUntil;
    const laughing = raging || now < laughUntil;
    const typing = now - lastKeyAt < (raging ? 230 : 175);
    const signature = `${Number(raging)}${Number(laughing)}${Number(typing)}`;
    if (signature !== lastState) {
      app.classList.toggle('is-rage', raging);
      app.classList.toggle('is-laughing', laughing);
      app.classList.toggle('is-typing', typing);
      lastState = signature;
    }

    petRig.setRaging(raging);

    if (!typing && combo.count(now) < 3) comboBadge.classList.remove('visible');
    requestAnimationFrame(animationLoop);
  }

  document.getElementById('partyButton').addEventListener('click', (event) => {
    event.stopPropagation();
    if (api) api.party(); else triggerParty(false);
  });
  soundButton.addEventListener('click', (event) => {
    event.stopPropagation();
    const muted = !settings.muted;
    applySettings({ muted });
    if (api) api.setMuted(muted);
  });
  document.getElementById('pauseButton').addEventListener('click', (event) => {
    event.stopPropagation();
    if (api) api.togglePause(); else showSpeech('Windows 版可用 Ctrl+Alt+P 暂停并隐藏');
  });
  document.getElementById('menuButton').addEventListener('click', (event) => {
    event.stopPropagation();
    if (api) api.showMenu(); else showSpeech(randomItem(idleQuips));
  });
  app.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    if (api) api.showMenu(); else showSpeech(randomItem(idleQuips));
  });
  document.getElementById('petStage').addEventListener('dblclick', (event) => {
    event.preventDefault();
    triggerParty(false);
  });
  document.getElementById('faceHit').addEventListener('pointerenter', () => {
    app.classList.add('is-shy');
    petRig.setShy(true);
  });
  document.getElementById('faceHit').addEventListener('pointerleave', () => {
    app.classList.remove('is-shy');
    petRig.setShy(false);
  });

  window.addEventListener('keydown', (event) => {
    if (!localMode || settings.paused) return;
    handleKey(browserKeyLabel(event));
  });
  window.addEventListener('mousedown', (event) => {
    if (!localMode || settings.paused || event.target.closest('.toolbar')) return;
    triggerLaugh(event.button === 2 ? 'right' : 'left');
  });
  window.addEventListener('pointermove', (event) => {
    if (!localMode) return;
    const bounds = app.getBoundingClientRect();
    updateGaze((event.clientX - bounds.left - bounds.width / 2) / bounds.width,
      (event.clientY - bounds.top - bounds.height / 2) / bounds.height);
  });

  buildKeyboard();
  applySettings(settings);
  if (api) {
    api.onEvent(handleEvent);
    api.onSettings(applySettings);
    api.onHookStatus(updateHookStatus);
    api.getState().then((state) => {
      applySettings(state);
      updateHookStatus(state.hookStatus);
    }).catch(() => updateHookStatus({ running: false, message: '主程序连接失败，已进入窗口演示' }));
  } else {
    updateHookStatus({ running: false, message: '网页预览：在页面内打字或点击，双击奶蛙暴走' });
  }
  requestAnimationFrame(animationLoop);
})();
