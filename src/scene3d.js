'use strict';

(() => {
  const THREE = window.THREE;
  if (!THREE || !window.NaiwaOutlines) return;

  const WIDTH = 600;
  const HEIGHT = 560;
  const BODY_HEIGHT = 2.43;
  const BODY_WIDTH = BODY_HEIGHT * 468 / 567;
  const BODY_BASE = 0.3;
  const ARM_HEIGHT = BODY_HEIGHT * 0.65;
  const ARM_WIDTH = ARM_HEIGHT * 207 / 625;
  const UP = new THREE.Vector3(0, 1, 0);
  const EYES = [
    { crop: [125, 30, 59, 64], iris: [156.5, 60, 16.5, 24, 0.42], travelX: 4, travelY: 5 },
    { crop: [208, 30, 77, 66], iris: [248.5, 63, 25, 24, 0], travelX: 9, travelY: 8 },
  ];
  const FOOT_CROPS = [[0, 500, 147, 567], [311, 500, 468, 567]];
  const clamp01 = (value) => Math.max(0, Math.min(1, value));
  const smooth = (value) => {
    const t = clamp01(value);
    return t * t * (3 - 2 * t);
  };

  function roundedShape(width, height, radius) {
    const x = -width / 2;
    const y = -height / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x + radius, y);
    shape.lineTo(x + width - radius, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + radius);
    shape.lineTo(x + width, y + height - radius);
    shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    shape.lineTo(x + radius, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);
    return shape;
  }

  function extrudedRoundedBox(width, height, depth, radius, bevel = 0.025) {
    const geometry = new THREE.ExtrudeGeometry(roundedShape(width, height, radius), {
      depth, bevelEnabled: true, bevelSegments: 3, steps: 1,
      bevelSize: bevel, bevelThickness: bevel, curveSegments: 6,
    });
    geometry.rotateX(-Math.PI / 2);
    geometry.center();
    return geometry;
  }

  function texturedGeometry(outline, width, height, depth, bevel, origin = 'center') {
    const shape = new THREE.Shape();
    outline.points.forEach(([u, v], index) => {
      const x = (u - 0.5) * width;
      const y = (1 - v) * height;
      if (index === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: bevel > 0, bevelSegments: 4, steps: 1,
      bevelSize: bevel, bevelThickness: bevel, curveSegments: 4,
    });
    const positions = geometry.getAttribute('position');
    const uv = new Float32Array(positions.count * 2);
    for (let index = 0; index < positions.count; index += 1) {
      uv[index * 2] = positions.getX(index) / width + 0.5;
      uv[index * 2 + 1] = positions.getY(index) / height;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.translate(0, origin === 'top' ? -height : -height / 2, -depth / 2);
    geometry.computeVertexNormals();
    return geometry;
  }

  function mesh(geometry, material, parent, position = null) {
    const item = new THREE.Mesh(geometry, material);
    if (position) item.position.set(...position);
    item.castShadow = true;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  function physical(color, options = {}) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.42, metalness: 0,
      clearcoat: 0.35, clearcoatRoughness: 0.35, ...options,
    });
  }

  function loadImage(name, onload) {
    const image = new Image();
    image.onload = () => onload && onload(image);
    image.src = `../assets/${name}`;
    return image;
  }

  function labelTexture(label) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = '#2d4038';
    context.font = `700 ${label.length > 2 ? 29 : 58}px Arial, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, 64, 68);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  function shadowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(128, 128, 8, 128, 128, 126);
    gradient.addColorStop(0, 'rgba(3,12,10,.44)');
    gradient.addColorStop(0.45, 'rgba(3,12,10,.20)');
    gradient.addColorStop(1, 'rgba(3,12,10,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(canvas);
  }

  class Naiwa3DRig {
    constructor(canvas) {
      this.canvas = canvas;
      this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(WIDTH, HEIGHT, false);
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.98;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(33, WIDTH / HEIGHT, 0.1, 60);
      this.camera.position.set(0, 3.35, 9.2);
      this.camera.lookAt(0, 1.48, 0.4);
      this.root = new THREE.Group();
      this.scene.add(this.root);

      this.mode = 'both';
      this.muted = false;
      this.raging = false;
      this.playing = false;
      this.shy = false;
      this.gaze = { x: 0, y: 0 };
      this.gazeTarget = { x: 0, y: 0 };
      this.textureGaze = { x: 99, y: 99 };
      this.handStrikes = [null, null];
      this.footStrikes = [null, null];
      this.hiddenFeet = [false, false];
      this.keys = new Map();
      this.lastLimb = 'armLeft';
      this.lastPose = '';
      this.lastFrameAt = performance.now();
      this.startedAt = this.lastFrameAt;
      this.nextBlinkAt = this.startedAt + 2200;
      this.blinkUntil = 0;
      this.blinkActive = false;
      this.lastTextureAt = 0;
      this.mouseUntil = 0;
      this.laughAmount = 0;
      this.fadeMaterials = [];

      this.canvas.dataset.renderer = 'threejs-original-textured-3d';
      this.canvas.dataset.assets = 'local-three-r160,original-body.webp,original-blink.webp,original-arm-relaxed.webp,original-arm-reach.webp,original-laugh.webm';
      this.canvas.dataset.videoState = 'idle';
      this.canvas.dataset.geometry = 'extruded-original-body,original-texture-eyes,extruded-original-arms,extruded-keycaps';
      this.canvas.dataset.dimensions = '3d';
      this.canvas.dataset.shapeSource = '1.2.0-original-alpha-contours';

      this.createLighting();
      this.createGround();
      this.createCharacter();
      this.createKeyboard();
      this.createMouse();
      this.createParticles();
      this.tick = this.tick.bind(this);
      requestAnimationFrame(this.tick);
    }

    createLighting() {
      this.scene.add(new THREE.HemisphereLight(0xfff5dc, 0x142d2a, 1.15));
      const key = new THREE.DirectionalLight(0xfff1cf, 2.5);
      key.position.set(-3.5, 6.5, 5.5);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = key.shadow.camera.bottom = -5;
      key.shadow.camera.right = 5;
      key.shadow.camera.top = 6;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.025;
      this.scene.add(key);
      const rim = new THREE.DirectionalLight(0x8de8d1, 1.8);
      rim.position.set(4, 4, -4);
      this.scene.add(rim);
      const fill = new THREE.DirectionalLight(0xb7c9ff, 0.8);
      fill.position.set(4, 1, 5);
      this.scene.add(fill);
      this.keyboardLight = new THREE.PointLight(0x8fffc6, 0.25, 4.5, 2);
      this.keyboardLight.position.set(0, 0.9, 1.5);
      this.scene.add(this.keyboardLight);
    }

    createGround() {
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.6), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(0, -0.22, 0.85);
      this.root.add(shadow);
      const receiver = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ color: 0x07110e, opacity: 0.13, transparent: true }));
      receiver.rotation.x = -Math.PI / 2;
      receiver.position.y = -0.225;
      receiver.receiveShadow = true;
      this.root.add(receiver);
    }

    createCharacter() {
      this.body = new THREE.Group();
      this.body.position.set(0, BODY_BASE + BODY_HEIGHT / 2, 0);
      this.root.add(this.body);
      this.bodyCanvas = document.createElement('canvas');
      this.bodyCanvas.width = 468;
      this.bodyCanvas.height = 567;
      this.bodyContext = this.bodyCanvas.getContext('2d');
      this.bodyTexture = new THREE.CanvasTexture(this.bodyCanvas);
      this.bodyTexture.colorSpace = THREE.SRGBColorSpace;
      this.bodyTexture.anisotropy = 4;
      this.eyeLayers = EYES.map(() => ({ canvas: document.createElement('canvas'), source: null, warped: null, dx: 0, dy: 0 }));
      this.images = {
        body: loadImage('original-body.webp', () => this.updateBodyTexture(true)),
        blink: loadImage('original-blink.webp', () => this.updateBodyTexture(true)),
      };
      this.bodyFront = new THREE.MeshBasicMaterial({ map: this.bodyTexture, transparent: true, alphaTest: 0.035, side: THREE.FrontSide });
      this.bodySide = physical(0xffd64d, { transparent: true });
      this.fadeMaterials.push(this.bodyFront, this.bodySide);
      const bodyGeometry = texturedGeometry(window.NaiwaOutlines.body, BODY_WIDTH, BODY_HEIGHT, 0.12, 0.012);
      this.bodyShell = mesh(bodyGeometry, [this.bodyFront, this.bodySide], this.body);
      this.bodyShell.name = 'original-1.2.0-body-extrusion';

      const relaxed = new THREE.TextureLoader().load('../assets/original-arm-relaxed.webp');
      const reach = new THREE.TextureLoader().load('../assets/original-arm-reach.webp');
      relaxed.colorSpace = reach.colorSpace = THREE.SRGBColorSpace;
      this.armFronts = [relaxed, reach].map((map) => new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.035, side: THREE.FrontSide }));
      this.armSide = physical(0xffd64d, { transparent: true });
      this.fadeMaterials.push(...this.armFronts, this.armSide);
      const armGeometry = texturedGeometry(window.NaiwaOutlines.arm, ARM_WIDTH, ARM_HEIGHT, 0.04, 0.004, 'top');
      this.arms = [-1, 1].map((side) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.63, BODY_BASE + ARM_HEIGHT + 0.17, 0.08);
        pivot.scale.x = side < 0 ? 1 : -1;
        this.root.add(pivot);
        const item = mesh(armGeometry, [this.armFronts[0], this.armSide], pivot);
        item.name = side < 0 ? 'original-left-arm' : 'original-right-arm';
        return { side, pivot, item, restZ: 0.08 };
      });
      this.createFeet();

      this.video = document.createElement('video');
      this.video.preload = 'auto';
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.src = '../assets/original-laugh.webm';
      this.video.addEventListener('ended', () => { if (!this.video.loop) this.stopLaugh(); });
      this.video.addEventListener('error', () => { this.canvas.dataset.videoError = 'true'; this.stopLaugh(); });
      this.videoTexture = new THREE.VideoTexture(this.video);
      this.videoTexture.colorSpace = THREE.SRGBColorSpace;
      this.laughMaterial = new THREE.MeshBasicMaterial({ map: this.videoTexture, transparent: true, opacity: 0, alphaTest: 0.025, side: THREE.FrontSide });
      this.laughSide = new THREE.MeshBasicMaterial({ visible: false });
      const rectangle = { points: [[0, 0], [1, 0], [1, 1], [0, 1]] };
      const laughHeight = 3.35;
      const laughWidth = laughHeight * 560 / 700;
      this.laughMesh = mesh(texturedGeometry(rectangle, laughWidth, laughHeight, 0.16, 0.025), [this.laughMaterial, this.laughSide], this.root);
      this.laughMesh.position.set(0, 0.12 + laughHeight / 2, 0.12);
      this.laughMesh.visible = false;
      this.laughMesh.name = 'original-standing-laugh-extrusion';
    }

    createFeet() {
      const legGeometry = new THREE.CylinderGeometry(0.1, 0.14, 1, 12);
      const legMaterial = physical(0xe6ad43, { transparent: true, roughness: 0.62 });
      this.fadeMaterials.push(legMaterial);
      this.feet = FOOT_CROPS.map((crop, index) => {
        const [x0, y0, x1, y1] = crop;
        const canvas = document.createElement('canvas');
        canvas.width = x1 - x0;
        canvas.height = y1 - y0;
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        const front = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.035, side: THREE.FrontSide });
        const sideMaterial = physical(0xc8a56a, { transparent: true });
        const width = (x1 - x0) / 468 * BODY_WIDTH;
        const height = (y1 - y0) / 567 * BODY_HEIGHT;
        const outline = index === 0 ? window.NaiwaOutlines.footLeft : window.NaiwaOutlines.footRight;
        this.fadeMaterials.push(front, sideMaterial);
        const item = mesh(texturedGeometry(outline, width, height, 0.08, 0.008), [front, sideMaterial], this.root);
        item.visible = false;
        const leg = mesh(legGeometry, legMaterial, this.root);
        leg.name = index === 0 ? 'original-left-leg-connection' : 'original-right-leg-connection';
        leg.visible = false;
        const rest = new THREE.Vector3(((x0 + x1) / 2 / 468 - 0.5) * BODY_WIDTH, BODY_BASE + (1 - (y0 + y1) / 2 / 567) * BODY_HEIGHT, 0.11);
        return { item, leg, canvas, texture, rest, crop, height, side: index === 0 ? -1 : 1 };
      });
    }

    createKeyboard() {
      this.keyboard = new THREE.Group();
      this.keyboard.position.set(0.12, -0.28, 0);
      this.root.add(this.keyboard);
      this.keyboardCase = mesh(extrudedRoundedBox(3.72, 1.42, 0.22, 0.15, 0.055), physical(0x173f35, { roughness: 0.22, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, transparent: true, opacity: 0.96 }), this.keyboard, [0, 0.29, 1.42]);
      const trim = mesh(extrudedRoundedBox(3.48, 1.19, 0.035, 0.1, 0.015), physical(0x92b6a0, { metalness: 0.72, roughness: 0.25 }), this.keyboard, [0, 0.425, 1.42]);
      trim.castShadow = false;
      const rows = [
        { labels: '1234567890'.split(''), z: 0.99, offset: 0 },
        { labels: 'QWERTYUIOP'.split(''), z: 1.27, offset: 0.07 },
        { labels: 'ASDFGHJKL'.split(''), z: 1.55, offset: 0.15 },
        { labels: 'ZXCVBNM'.split(''), z: 1.83, offset: 0.35 },
      ];
      rows.forEach((row) => row.labels.forEach((label, index) => {
        const x = (index - (row.labels.length - 1) / 2) * 0.315 + row.offset;
        this.addKey(label, x, row.z, 0.275, 0.22);
      }));
      this.addKey('Space', 0.02, 2.075, 1.32, 0.16);
      this.keyboardLed = mesh(new THREE.BoxGeometry(2.95, 0.018, 0.018), new THREE.MeshBasicMaterial({ color: 0x8fffc6, transparent: true, opacity: 0.65 }), this.keyboard, [0, 0.32, 2.16]);
      this.keyboardLed.castShadow = false;
      this.canvas.dataset.keyCount = this.canvas.dataset.switchCount = String(this.keys.size);
    }

    addKey(label, x, z, width, depth) {
      const group = new THREE.Group();
      group.position.set(x, 0.56, z);
      this.keyboard.add(group);
      const housing = mesh(extrudedRoundedBox(Math.min(width * 0.72, 0.24), depth * 0.68, 0.07, 0.025, 0.009), physical(0x243a35, { transparent: true, opacity: 0.88 }), this.keyboard, [x, 0.485, z]);
      housing.castShadow = false;
      const stem = mesh(new THREE.BoxGeometry(0.055, 0.07, 0.055), physical(0x9ddfae), this.keyboard, [x, 0.525, z]);
      stem.castShadow = false;
      const material = physical(0xe8eddb, { roughness: 0.28, clearcoat: 0.62, clearcoatRoughness: 0.2, emissive: 0x000000, emissiveIntensity: 0 });
      const cap = mesh(extrudedRoundedBox(width, depth, 0.14, 0.035, 0.018), material, group);
      const legend = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.76, depth * 0.78), new THREE.MeshBasicMaterial({ map: labelTexture(label), transparent: true, depthWrite: false }));
      legend.rotation.x = -Math.PI / 2;
      legend.position.y = 0.092;
      group.add(legend);
      this.keys.set(label, { group, cap, material, baseY: group.position.y, pressedUntil: 0, strength: 0 });
    }

    createMouse() {
      this.mouse = new THREE.Group();
      this.mouse.position.set(-1.83, 0.24, 1.62);
      this.mouse.rotation.y = -0.24;
      this.mouse.scale.setScalar(0.68);
      this.root.add(this.mouse);
      const body = mesh(new THREE.SphereGeometry(1, 40, 28), physical(0x214c40, { roughness: 0.25, clearcoat: 0.85, metalness: 0.15 }), this.mouse);
      body.scale.set(0.34, 0.23, 0.49);
      this.mouseButtons = [-1, 1].map((side) => {
        const button = mesh(extrudedRoundedBox(0.27, 0.29, 0.055, 0.08, 0.015), physical(0x527a67, { clearcoat: 0.7 }), this.mouse, [side * 0.145, 0.18, 0.19]);
        button.rotation.x = -0.28;
        return button;
      });
      const wheel = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 20), physical(0xd5d8b8), this.mouse, [0, 0.235, 0.18]);
      wheel.rotation.z = Math.PI / 2;
      this.mouseLed = new THREE.PointLight(0xb5ff72, 0.1, 1.3, 2);
      this.mouseLed.position.set(0, 0.15, -0.25);
      this.mouse.add(this.mouseLed);
    }

    createParticles() {
      const count = 110;
      const positions = new Float32Array(count * 3);
      for (let index = 0; index < count; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 1.35 + Math.random() * 1.45;
        positions[index * 3] = Math.cos(angle) * radius;
        positions[index * 3 + 1] = 0.3 + Math.random() * 3.25;
        positions[index * 3 + 2] = Math.sin(angle) * radius * 0.55;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.particles = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffeaa0, size: 0.035, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.root.add(this.particles);
      this.rageRing = mesh(new THREE.TorusGeometry(1.72, 0.012, 8, 96), new THREE.MeshBasicMaterial({ color: 0xa8ffcf, transparent: true, opacity: 0 }), this.root, [0, 1.65, -0.65]);
      this.rageRing.castShadow = false;
    }

    setMode(mode) {
      this.mode = ['hands', 'feet', 'both'].includes(mode) ? mode : 'both';
      this.handStrikes.fill(null);
      this.footStrikes.fill(null);
      this.canvas.dataset.typingMode = this.mode;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this.video.muted = !this.playing || this.muted;
    }

    setGaze(x, y) {
      this.gazeTarget.x = Math.max(-1, Math.min(1, x));
      this.gazeTarget.y = Math.max(-1, Math.min(1, y));
    }

    setShy(shy) { this.shy = Boolean(shy); }

    normalizeLabel(label) {
      const value = String(label || '');
      if (/^[a-z]$/i.test(value)) return value.toUpperCase();
      return value === ' ' ? 'Space' : value;
    }

    highlightKey(label) {
      const entry = this.keys.get(this.normalizeLabel(label));
      if (entry) entry.pressedUntil = performance.now() + 170;
    }

    keyPosition(label, side) {
      const entry = this.keys.get(this.normalizeLabel(label));
      return entry ? new THREE.Vector3(entry.group.position.x + this.keyboard.position.x, entry.group.position.y + this.keyboard.position.y + 0.15, entry.group.position.z + this.keyboard.position.z) : new THREE.Vector3(side * 0.65, 0.72, 1.55);
    }

    strike(limb, target, raging = false, label = '') {
      const side = /Left/i.test(limb) ? 0 : 1;
      const strike = { id: (this.strikeSerial = (this.strikeSerial || 0) + 1), label, target: this.keyPosition(label, side === 0 ? -1 : 1), startedAt: performance.now(), duration: raging ? 340 : 560 };
      (/foot/i.test(limb) ? this.footStrikes : this.handStrikes)[side] = strike;
      this.lastLimb = limb;
      this.canvas.dataset.lastLimb = limb;
      this.highlightKey(label);
    }

    playLaugh(loop = false) {
      if (this.playing) {
        if (loop) this.video.loop = true;
        return;
      }
      this.playing = true;
      this.handStrikes.fill(null);
      this.footStrikes.fill(null);
      this.video.loop = loop;
      this.video.currentTime = 0;
      this.video.muted = this.muted;
      this.canvas.dataset.videoState = loop ? 'looping' : 'playing';
      this.mouseUntil = performance.now() + 170;
      this.video.play().catch((error) => { this.canvas.dataset.videoError = error.name || 'play-failed'; this.stopLaugh(); });
    }

    stopLaugh() {
      this.playing = false;
      this.video.loop = false;
      this.video.pause();
      this.video.muted = true;
      try { this.video.currentTime = 0; } catch { /* Metadata may not be ready. */ }
      this.canvas.dataset.videoState = 'idle';
    }

    setRaging(raging) {
      const next = Boolean(raging);
      if (next === this.raging) return;
      this.raging = next;
      if (next) this.playLaugh(true);
      else if (this.video.loop) this.stopLaugh();
    }

    reset() {
      this.handStrikes.fill(null);
      this.footStrikes.fill(null);
      this.raging = false;
      this.stopLaugh();
      this.keys.forEach((entry) => { entry.pressedUntil = 0; });
    }

    pulse(strike, now) {
      if (!strike) return null;
      const elapsed = now - strike.startedAt;
      if (elapsed >= strike.duration) return null;
      const attack = Math.min(105, strike.duration * 0.3);
      const release = Math.min(175, strike.duration * 0.48);
      const linear = elapsed < attack ? elapsed / attack : (strike.duration - elapsed) / release;
      return { id: strike.id, label: strike.label, target: strike.target, reach: smooth(linear) };
    }

    warpEye(eye, layer, dx, dy) {
      const [sx, sy, width, height] = eye.crop;
      const context = layer.canvas.getContext('2d');
      if (!layer.source || !layer.warped) {
        layer.canvas.width = width;
        layer.canvas.height = height;
        context.drawImage(this.images.body, sx, sy, width, height, 0, 0, width, height);
        layer.source = context.getImageData(0, 0, width, height);
        layer.warped = context.createImageData(width, height);
      }
      const source = layer.source.data;
      const output = layer.warped.data;
      const [cx, cy, rx, ry, angle] = eye.iris;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const px = x + sx - cx;
          const py = y + sy - cy;
          const distance = Math.hypot((px * cos + py * sin) / rx, (-px * sin + py * cos) / ry);
          if (distance >= 0.97) continue;
          const weight = smooth((0.93 - distance) / 0.37);
          const sampleX = Math.max(0, Math.min(width - 1.01, x - dx * weight));
          const sampleY = Math.max(0, Math.min(height - 1.01, y - dy * weight));
          const x0 = Math.floor(sampleX);
          const y0 = Math.floor(sampleY);
          const fx = sampleX - x0;
          const fy = sampleY - y0;
          const top = (y0 * width + x0) * 4;
          const bottom = top + width * 4;
          const target = (y * width + x) * 4;
          for (let channel = 0; channel < 4; channel += 1) {
            const a = source[top + channel] * (1 - fx) + source[top + channel + 4] * fx;
            const b = source[bottom + channel] * (1 - fx) + source[bottom + channel + 4] * fx;
            output[target + channel] = a * (1 - fy) + b * fy;
          }
          output[target + 3] *= Math.min(1, (0.97 - distance) / 0.12);
        }
      }
      context.putImageData(layer.warped, 0, 0);
      this.bodyContext.drawImage(layer.canvas, sx, sy);
    }

    updateBodyTexture(force = false) {
      if (!this.images.body || !this.images.body.naturalWidth) return;
      const now = performance.now();
      if (!force && now - this.lastTextureAt < 55) return;
      this.lastTextureAt = now;
      const useBlink = this.blinkActive && this.images.blink.naturalWidth;
      this.bodyContext.clearRect(0, 0, 468, 567);
      this.bodyContext.drawImage(useBlink ? this.images.blink : this.images.body, 0, 0);
      if (!useBlink) {
        EYES.forEach((eye, index) => {
          const dx = Math.round(this.gaze.x * eye.travelX);
          const dy = Math.round(this.gaze.y * eye.travelY);
          if (dx || dy) this.warpEye(eye, this.eyeLayers[index], dx, dy);
        });
      }
      this.hiddenFeet.forEach((hidden, index) => {
        if (!hidden) return;
        const [x0, y0, x1, y1] = FOOT_CROPS[index];
        this.bodyContext.clearRect(x0, y0, x1 - x0, y1 - y0);
      });
      this.bodyTexture.needsUpdate = true;
      this.textureGaze.x = this.gaze.x;
      this.textureGaze.y = this.gaze.y;
      this.feet.forEach((foot) => {
        const [x0, y0, x1, y1] = foot.crop;
        const context = foot.canvas.getContext('2d');
        context.clearRect(0, 0, foot.canvas.width, foot.canvas.height);
        context.drawImage(this.images.body, x0, y0, x1 - x0, y1 - y0, 0, 0, foot.canvas.width, foot.canvas.height);
        foot.texture.needsUpdate = true;
      });
    }

    updateArms(hands) {
      this.arms.forEach((arm, index) => {
        const active = hands[index];
        const reach = active ? active.reach : 0;
        const moveReach = smooth(Math.max(0, Math.min(1, (reach - 0.12) / 0.88)));
        const depthReach = smooth(Math.min(1, reach / 0.32));
        const restAngle = arm.side * 0.08;
        let angle = restAngle;
        let lengthScale = 1;
        if (active) {
          const dx = active.target.x - arm.pivot.position.x;
          const dy = active.target.y - arm.pivot.position.y;
          const targetAngle = Math.atan2(dx, -dy);
          angle = restAngle + (targetAngle - restAngle) * moveReach;
          lengthScale = 1 + (Math.hypot(dx, dy) / ARM_HEIGHT - 1) * moveReach;
        }
        arm.pivot.rotation.z = angle;
        arm.pivot.scale.y = lengthScale;
        arm.pivot.position.z = THREE.MathUtils.lerp(arm.restZ, active ? active.target.z + 0.14 : arm.restZ, depthReach);
        arm.item.position.z = depthReach * 0.04;
        arm.item.material[0] = this.armFronts[reach > 0.5 ? 1 : 0];
        if (active && reach > 0.7 && active.id === this.strikeSerial) {
          this.canvas.dataset.lastHandContactId = String(active.id);
          this.canvas.dataset.lastHandContact = active.label;
          this.canvas.dataset.lastHandClearance = (arm.pivot.position.z + arm.item.position.z - active.target.z).toFixed(3);
        }
      });
    }

    updateFeet(feet) {
      let clipChanged = false;
      feet.forEach((active, index) => {
        const foot = this.feet[index];
        const reach = active ? active.reach : 0;
        foot.item.visible = Boolean(active) && this.laughAmount < 0.8;
        foot.leg.visible = foot.item.visible;
        if (active) {
          const moveReach = smooth(Math.max(0, Math.min(1, (reach - 0.12) / 0.88)));
          const depthReach = smooth(Math.min(1, reach / 0.32));
          foot.item.position.copy(foot.rest).lerp(active.target, moveReach);
          foot.item.position.y += 0.14 + Math.sin(reach * Math.PI) * 0.16;
          foot.item.position.z = THREE.MathUtils.lerp(foot.rest.z, active.target.z + 0.14, depthReach);
          foot.item.rotation.z = foot.side * 0.08 * reach;
          const legStart = foot.rest.clone();
          legStart.y += foot.height * 0.34;
          legStart.z = foot.rest.z + 0.04;
          const legEnd = foot.item.position.clone();
          legEnd.y += foot.height * 0.12;
          legEnd.z -= 0.04;
          const direction = legEnd.clone().sub(legStart);
          const length = Math.max(0.001, direction.length());
          foot.leg.position.copy(legStart).add(legEnd).multiplyScalar(0.5);
          foot.leg.scale.set(1, length, 1);
          foot.leg.quaternion.setFromUnitVectors(UP, direction.normalize());
          if (reach > 0.7 && active.id === this.strikeSerial) {
            this.canvas.dataset.lastFootContactId = String(active.id);
            this.canvas.dataset.lastFootContact = active.label;
            this.canvas.dataset.lastFootClearance = (foot.item.position.z - active.target.z).toFixed(3);
          }
        } else foot.item.position.copy(foot.rest);
        const hidden = Boolean(active);
        if (hidden !== this.hiddenFeet[index]) { this.hiddenFeet[index] = hidden; clipChanged = true; }
      });
      if (clipChanged) this.updateBodyTexture(true);
    }

    updateKeys(now, dt) {
      this.keys.forEach((entry) => {
        const target = now < entry.pressedUntil ? 1 : 0;
        entry.strength += (target - entry.strength) * (1 - Math.exp(-28 * dt));
        entry.group.position.y = entry.baseY - entry.strength * 0.085;
        entry.material.emissive.set(entry.strength > 0.03 ? 0xb6ff72 : 0x000000);
        entry.material.emissiveIntensity = entry.strength * (this.raging ? 0.9 : 0.55);
      });
      this.keyboardLight.intensity = 0.25 + (this.raging ? 1.35 + Math.sin(now * 0.02) * 0.35 : 0);
      this.keyboardLed.material.opacity = this.raging ? 0.75 + Math.sin(now * 0.025) * 0.22 : 0.55;
      const click = now < this.mouseUntil ? 1 : 0;
      this.mouseButtons.forEach((button) => { button.position.y = 0.18 - click * 0.035; });
      this.mouseLed.intensity = 0.1 + click * 1.6;
    }

    updatePose(feet, hands) {
      let pose = 'pose-idle';
      if (this.playing && this.raging) pose = 'pose-rage';
      else if (this.playing) pose = 'pose-laugh';
      else if (feet.some(Boolean) || hands.some(Boolean)) pose = { armLeft: 'pose-left-hand', armRight: 'pose-right-hand', footLeft: 'pose-left-foot', footRight: 'pose-right-foot' }[this.lastLimb] || 'pose-idle';
      else if (this.shy) pose = 'pose-shy';
      if (pose !== this.lastPose) {
        this.canvas.className = `character-pose ${pose}`;
        this.canvas.dataset.pose = pose;
        this.lastPose = pose;
      }
    }

    tick(now) {
      const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameAt) / 1000));
      this.lastFrameAt = now;
      const gazeEase = 1 - Math.exp(-16 * dt);
      this.gaze.x += (this.gazeTarget.x - this.gaze.x) * gazeEase;
      this.gaze.y += (this.gazeTarget.y - this.gaze.y) * gazeEase;
      if (now >= this.nextBlinkAt) {
        this.blinkUntil = now + 145;
        this.nextBlinkAt = now + 2500 + Math.random() * 2700;
      }
      const blink = this.shy || now < this.blinkUntil;
      if (blink !== this.blinkActive) { this.blinkActive = blink; this.updateBodyTexture(true); }
      if (Math.abs(this.gaze.x - this.textureGaze.x) + Math.abs(this.gaze.y - this.textureGaze.y) > 0.08) this.updateBodyTexture();

      const feet = this.footStrikes.map((strike) => this.pulse(strike, now));
      const hands = this.handStrikes.map((strike) => this.pulse(strike, now));
      this.footStrikes = this.footStrikes.map((strike, index) => feet[index] ? strike : null);
      this.handStrikes = this.handStrikes.map((strike, index) => hands[index] ? strike : null);
      let blend = 0;
      if (this.playing && this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const time = this.video.currentTime;
        const duration = Number.isFinite(this.video.duration) ? this.video.duration : time + 1;
        blend = smooth(Math.min(time / 0.3, (duration - time) / 0.28));
      }
      this.laughAmount = blend;
      this.fadeMaterials.forEach((material) => { material.opacity = 1 - blend; });
      this.laughMaterial.opacity = blend;
      this.laughMesh.visible = blend > 0.005;
      this.body.visible = blend < 0.995;
      this.arms.forEach((arm) => { arm.pivot.visible = blend < 0.995; });
      const time = (now - this.startedAt) / 1000;
      this.body.position.y = BODY_BASE + BODY_HEIGHT / 2 + Math.sin(time * 2.1) * 0.015;
      this.body.rotation.x = Math.sin(time * 1.4) * 0.012;
      this.body.rotation.z = Math.sin(time * 1.25) * 0.008;
      this.laughMesh.rotation.z = this.raging ? Math.sin(now * 0.03) * 0.035 : 0;
      this.laughMesh.position.y = 0.12 + 3.35 / 2 + blend * Math.abs(Math.sin(now * 0.009)) * 0.035;
      this.updateArms(hands);
      this.updateFeet(feet);
      this.updateKeys(now, dt);
      this.updatePose(feet, hands);
      this.particles.rotation.y = time * (this.raging ? 0.55 : 0.055);
      this.particles.material.opacity += ((this.raging ? 0.85 : 0.16) - this.particles.material.opacity) * (1 - Math.exp(-5 * dt));
      this.particles.material.size = this.raging ? 0.065 + Math.sin(now * 0.018) * 0.012 : 0.035;
      this.rageRing.material.opacity += ((this.raging ? 0.55 : 0) - this.rageRing.material.opacity) * (1 - Math.exp(-7 * dt));
      this.rageRing.rotation.z = time * 0.18;
      this.rageRing.scale.setScalar(1 + (this.raging ? Math.sin(now * 0.01) * 0.08 : 0));
      this.camera.position.x += (this.gaze.x * 0.13 - this.camera.position.x) * (1 - Math.exp(-3 * dt));
      this.camera.position.y += ((3.35 - this.gaze.y * 0.06) - this.camera.position.y) * (1 - Math.exp(-3 * dt));
      this.camera.lookAt(0, 1.48, 0.4);
      this.renderer.render(this.scene, this.camera);
      if (this.images.body.naturalWidth && !this.canvas.dataset.ready) this.canvas.dataset.ready = 'true';
      requestAnimationFrame(this.tick);
    }
  }

  window.Naiwa3DRig = Naiwa3DRig;
})();
