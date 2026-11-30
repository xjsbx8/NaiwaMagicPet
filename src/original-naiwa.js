'use strict';

(() => {
  const WIDTH = 600;
  const HEIGHT = 560;
  const SCALE = 1.3;
  const ORIGIN_X = 27;
  const BODY_HEIGHT = 212;
  const BODY_X = 196;
  const BODY_BASE_Y = 317;
  const ARM_WIDTH = 36;
  const ARM_SEGMENTS = 16;
  const ARM_SOURCE_RATIO = 0.72;
  const FOOT_SOURCE_Y = 0.887;
  const RESOLUTION = 2;
  const FOOT_REGIONS = [
    { left: 0, right: 0.313, ankle: 0.197, toe: 0.116 },
    { left: 0.665, right: 1, ankle: 0.804, toe: 0.89 },
  ];
  const EYES = [
    { crop: [125, 30, 59, 64], iris: [156.5, 60, 16.5, 24, 0.42], travelX: 4, travelY: 5 },
    { crop: [208, 30, 77, 66], iris: [248.5, 63, 25, 24, 0], travelX: 9, travelY: 8 },
  ];

  const clamp01 = (value) => Math.max(0, Math.min(1, value));
  const smooth = (value) => {
    const t = clamp01(value);
    return t * t * (3 - 2 * t);
  };
  const loadImage = (name) => {
    const image = new Image();
    image.src = `../assets/${name}`;
    return image;
  };

  function pulse(strike, now) {
    if (!strike) return null;
    const elapsed = now - strike.startedAt;
    const duration = strike.duration;
    if (elapsed >= duration) return null;
    const attack = Math.min(106, duration * 0.3);
    const release = Math.min(170, duration * 0.48);
    const reaching = elapsed < attack;
    const linear = reaching ? elapsed / attack : (duration - elapsed) / release;
    const reach = smooth(linear);
    return {
      target: strike.target,
      reach,
      lift: Math.sin(Math.PI * reach) * (reaching ? 16 : 9),
    };
  }

  class OriginalNaiwaRig {
    constructor(bodyCanvas, frontCanvas) {
      this.canvas = bodyCanvas;
      this.frontCanvas = frontCanvas;
      for (const canvas of [bodyCanvas, frontCanvas]) {
        canvas.width = WIDTH * RESOLUTION;
        canvas.height = HEIGHT * RESOLUTION;
      }
      this.ctx = bodyCanvas.getContext('2d');
      this.frontCtx = frontCanvas.getContext('2d');
      this.images = {
        idle: loadImage('original-body.webp'),
        blink: loadImage('original-blink.webp'),
        reach: loadImage('original-arm-reach.webp'),
        relaxed: loadImage('original-arm-relaxed.webp'),
      };
      this.armLayer = document.createElement('canvas');
      this.armLayerCtx = this.armLayer.getContext('2d');
      this.eyeLayers = EYES.map(() => ({ canvas: document.createElement('canvas'), source: null, warped: null, dx: 0, dy: 0 }));
      this.video = document.createElement('video');
      this.video.preload = 'auto';
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.src = '../assets/original-laugh.webm';
      this.video.addEventListener('ended', () => {
        if (!this.video.loop) this.stopLaugh();
      });
      this.video.addEventListener('error', () => {
        this.canvas.dataset.videoError = 'true';
        this.stopLaugh();
      });
      this.mode = 'both';
      this.muted = false;
      this.raging = false;
      this.playing = false;
      this.handStrikes = [null, null];
      this.footStrikes = [null, null];
      this.lastLimb = 'armLeft';
      this.lastPose = '';
      this.lastFrameAt = performance.now();
      this.startedAt = this.lastFrameAt;
      this.nextBlinkAt = this.startedAt + 2200;
      this.blinkUntil = 0;
      this.shy = false;
      this.gaze = { x: 0, y: 0 };
      this.gazeTarget = { x: 0, y: 0 };
      this.canvas.dataset.renderer = 'original-layered-naiwa';
      this.canvas.dataset.assets = 'original-body.webp,original-blink.webp,original-arm-relaxed.webp,original-arm-reach.webp,original-laugh.webm';
      this.canvas.dataset.videoState = 'idle';
      this.tick = this.tick.bind(this);
      requestAnimationFrame(this.tick);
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

    setShy(shy) {
      this.shy = Boolean(shy);
    }

    strike(limb, target, raging = false) {
      const side = /Left/i.test(limb) ? 0 : 1;
      const isFoot = /foot/i.test(limb);
      const logicalTarget = {
        x: (target.x - ORIGIN_X) / SCALE,
        y: target.y / SCALE,
      };
      const strike = {
        target: logicalTarget,
        startedAt: performance.now(),
        duration: raging ? 245 : 360,
      };
      (isFoot ? this.footStrikes : this.handStrikes)[side] = strike;
      this.lastLimb = limb;
      this.canvas.dataset.lastLimb = limb;
    }

    playLaugh(loop = false) {
      if (this.playing) {
        if (loop) this.video.loop = true;
        return;
      }
      this.playing = true;
      this.video.loop = loop;
      this.video.currentTime = 0;
      this.video.muted = this.muted;
      this.canvas.dataset.videoState = loop ? 'looping' : 'playing';
      this.video.play().catch((error) => {
        this.canvas.dataset.videoError = error.name || 'play-failed';
        this.stopLaugh();
      });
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
    }

    prepareContext(ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, WIDTH * RESOLUTION, HEIGHT * RESOLUTION);
      ctx.setTransform(SCALE * RESOLUTION, 0, 0, SCALE * RESOLUTION, ORIGIN_X * RESOLUTION, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    }

    tick(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameAt) / 1000));
      this.lastFrameAt = now;
      const gazeEase = 1 - Math.exp(-16 * dt);
      this.gaze.x += (this.gazeTarget.x - this.gaze.x) * gazeEase;
      this.gaze.y += (this.gazeTarget.y - this.gaze.y) * gazeEase;
      if (now >= this.nextBlinkAt) {
        this.blinkUntil = now + 145;
        this.nextBlinkAt = now + 2500 + Math.random() * 2600;
      }
      const feet = this.footStrikes.map((strike) => pulse(strike, now));
      const hands = this.handStrikes.map((strike) => pulse(strike, now));
      this.footStrikes = this.footStrikes.map((strike, index) => feet[index] ? strike : null);
      this.handStrikes = this.handStrikes.map((strike, index) => hands[index] ? strike : null);
      const footReach = feet.reduce((max, item) => Math.max(max, item ? item.reach : 0), 0);
      const rock = this.raging ? Math.sin(now * 0.045) * 0.055 : Math.sin(now * 0.0022) * 0.008;
      const body = {
        x: BODY_X + feet.reduce((sum, item) => sum + (item ? (item.target.x - BODY_X) * item.reach * 0.12 : 0), 0),
        y: BODY_BASE_Y + footReach * 11 + (this.raging ? Math.sin(now * 0.035) * 2 : 0),
      };
      const bodyScaleY = 1 - footReach * 0.045 + (this.raging ? Math.sin(now * 0.04) * 0.012 : 0);
      const blink = this.shy || now < this.blinkUntil ? 1 : 0;

      this.prepareContext(this.ctx);
      this.prepareContext(this.frontCtx);
      const laughBlend = this.drawLaugh(this.ctx, body);
      const bodyAlpha = 1 - laughBlend;
      if (bodyAlpha > 0.001) {
        this.ctx.save();
        this.ctx.globalAlpha = bodyAlpha;
        this.drawBody(this.ctx, body, rock, bodyScaleY, blink, feet);
        this.ctx.restore();
        this.frontCtx.save();
        this.frontCtx.globalAlpha = bodyAlpha;
        this.drawTypingFeet(this.frontCtx, body, rock, bodyScaleY, feet);
        this.drawArms(this.frontCtx, body, rock, bodyScaleY, hands);
        this.frontCtx.restore();
      }
      this.updatePose(feet, hands);
      requestAnimationFrame(this.tick);
    }

    updatePose(feet, hands) {
      let pose = 'pose-idle';
      if (this.playing && this.raging) pose = 'pose-rage';
      else if (this.playing) pose = 'pose-laugh';
      else if (feet.some(Boolean) || hands.some(Boolean)) {
        pose = {
          armLeft: 'pose-left-hand', armRight: 'pose-right-hand',
          footLeft: 'pose-left-foot', footRight: 'pose-right-foot',
        }[this.lastLimb] || 'pose-idle';
      } else if (this.shy) pose = 'pose-shy';
      if (pose !== this.lastPose) {
        this.canvas.className = `character-pose ${pose}`;
        this.canvas.dataset.pose = pose;
        this.lastPose = pose;
      }
    }

    drawLaugh(ctx, body) {
      if (!this.playing || this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return 0;
      const time = this.video.currentTime;
      const duration = Number.isFinite(this.video.duration) ? this.video.duration : time + 1;
      const blend = smooth(Math.min(time / 0.3, (duration - time) / 0.28));
      const height = 300;
      const width = height * 560 / 700;
      ctx.save();
      ctx.globalAlpha = blend;
      ctx.drawImage(this.video, BODY_X - width / 2, BODY_BASE_Y - height + 14, width, height);
      ctx.restore();
      return blend;
    }

    drawBody(ctx, body, rotation, scaleY, blink, feet) {
      const image = blink > 0.55 && this.images.blink.naturalWidth ? this.images.blink : this.images.idle;
      if (!image.naturalWidth) return;
      const width = BODY_HEIGHT * image.naturalWidth / image.naturalHeight;
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(rotation);
      ctx.scale(1, scaleY);
      if (feet.some(Boolean)) {
        ctx.save();
        const clip = new Path2D();
        clip.rect(-width / 2, -BODY_HEIGHT, width, BODY_HEIGHT);
        feet.forEach((active, index) => {
          if (!active) return;
          const region = FOOT_REGIONS[index];
          clip.rect(
            width * (region.left - 0.5), BODY_HEIGHT * (FOOT_SOURCE_Y - 1),
            width * (region.right - region.left), BODY_HEIGHT * (1 - FOOT_SOURCE_Y),
          );
        });
        ctx.clip(clip, 'evenodd');
      }
      ctx.drawImage(image, -width / 2, -BODY_HEIGHT, width, BODY_HEIGHT);
      if (feet.some(Boolean)) ctx.restore();
      if (image === this.images.idle) {
        ctx.translate(-width / 2, -BODY_HEIGHT);
        const sourceScale = BODY_HEIGHT / image.naturalHeight;
        ctx.scale(sourceScale, sourceScale);
        EYES.forEach((eye, index) => this.drawEye(ctx, eye, this.eyeLayers[index]));
      }
      ctx.restore();
    }

    drawEye(ctx, eye, layer) {
      const dx = Math.round(this.gaze.x * eye.travelX);
      const dy = Math.round(this.gaze.y * eye.travelY);
      if (dx === 0 && dy === 0) return;
      if (dx !== layer.dx || dy !== layer.dy) this.warpEye(eye, layer, dx, dy);
      ctx.drawImage(layer.canvas, eye.crop[0], eye.crop[1]);
    }

    warpEye(eye, layer, dx, dy) {
      const [sx, sy, width, height] = eye.crop;
      const context = layer.canvas.getContext('2d');
      if (!layer.source || !layer.warped) {
        layer.canvas.width = width;
        layer.canvas.height = height;
        context.drawImage(this.images.idle, sx, sy, width, height, 0, 0, width, height);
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
      layer.dx = dx;
      layer.dy = dy;
    }

    drawTypingFeet(ctx, body, rotation, scaleY, feet) {
      const image = this.images.idle;
      if (!image.naturalWidth || !feet.some(Boolean)) return;
      const width = BODY_HEIGHT * image.naturalWidth / image.naturalHeight;
      const sourceY = BODY_HEIGHT * (FOOT_SOURCE_Y - 1);
      const sin = Math.sin(rotation);
      const cos = Math.cos(rotation);
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(rotation);
      ctx.scale(1, scaleY);
      feet.forEach((strike, index) => {
        if (!strike) return;
        const region = FOOT_REGIONS[index];
        const toe = width * (region.toe - 0.5);
        const ankle = width * (region.ankle - 0.5);
        const tx = strike.target.x - body.x;
        const ty = strike.target.y - body.y;
        const squash = 1 - strike.reach * 0.23;
        const dx = (tx * cos + ty * sin - toe) * strike.reach + (toe - ankle) * (1 - squash);
        const dy = ((ty * cos - tx * sin) / scaleY + 5) * strike.reach - strike.lift;
        const length = Math.hypot(dx, dy);
        if (length > 0.6) {
          const midX = ankle + dx * 0.53;
          const midY = sourceY + dy * 0.53;
          const nx = dy / length * 13;
          const ny = -dx / length * 13;
          const gradient = ctx.createLinearGradient(midX - nx, midY - ny, midX + nx, midY + ny);
          gradient.addColorStop(0, '#ad7629');
          gradient.addColorStop(0.32, '#d99e42');
          gradient.addColorStop(0.59, '#efbd61');
          gradient.addColorStop(1, '#be8535');
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.moveTo(ankle - 13, sourceY - 0.35);
          ctx.quadraticCurveTo(ankle + dx * 0.43 - 16, sourceY + dy * 0.25 - 8, ankle + dx - 12 * squash, sourceY + dy + 1.4);
          ctx.lineTo(ankle + dx + 13 * squash, sourceY + dy + 1.4);
          ctx.quadraticCurveTo(ankle + dx * 0.46 + 17, sourceY + dy * 0.38 + 5, ankle + 14, sourceY - 0.35);
          ctx.closePath();
          ctx.fill();
        }
        ctx.save();
        ctx.translate(ankle + dx, dy);
        ctx.scale(squash, 1);
        ctx.drawImage(
          image,
          image.naturalWidth * region.left, image.naturalHeight * FOOT_SOURCE_Y,
          image.naturalWidth * (region.right - region.left), image.naturalHeight * (1 - FOOT_SOURCE_Y),
          width * (region.left - region.ankle), sourceY,
          width * (region.right - region.left), -sourceY,
        );
        ctx.restore();
      });
      ctx.restore();
    }

    drawArms(ctx, body, rotation, scaleY, hands) {
      hands.forEach((strike, index) => {
        const side = index === 0 ? -1 : 1;
        const shoulderX = side * 38;
        const shoulderY = -BODY_HEIGHT * 0.6 * scaleY;
        const start = {
          x: body.x + shoulderX * Math.cos(rotation) - shoulderY * Math.sin(rotation),
          y: body.y + shoulderX * Math.sin(rotation) + shoulderY * Math.cos(rotation),
        };
        const reach = strike ? strike.reach : 0;
        const rest = { x: body.x + side * 48, y: body.y - 17 };
        const target = strike ? strike.target : rest;
        const end = {
          x: rest.x + (target.x - rest.x) * reach,
          y: rest.y + (target.y - rest.y) * reach,
        };
        this.drawArm(ctx, start, end, side, reach);
      });
    }

    drawArm(ctx, start, end, side, reach) {
      const image = reach > 0.55 ? this.images.reach : this.images.relaxed;
      if (!image.naturalWidth) return;
      const control = {
        x: start.x + (end.x - start.x) * 0.43 + side * (16 - reach * 10),
        y: start.y + (end.y - start.y) * 0.54 + 6,
      };
      const vx = end.x - control.x;
      const vy = end.y - control.y;
      const length = Math.hypot(vx, vy) || 1;
      const handDistance = Math.min(24, length * 0.76);
      const handStart = { x: end.x - vx / length * handDistance, y: end.y - vy / length * handDistance };
      const left = Math.floor(Math.min(start.x, control.x, end.x) - ARM_WIDTH);
      const top = Math.floor(Math.min(start.y, control.y, end.y) - ARM_WIDTH);
      const width = Math.ceil(Math.max(start.x, control.x, end.x) + ARM_WIDTH - left);
      const height = Math.ceil(Math.max(start.y, control.y, end.y) + ARM_WIDTH - top);
      const scale = 2;
      if (this.armLayer.width < width * scale) this.armLayer.width = width * scale;
      if (this.armLayer.height < height * scale) this.armLayer.height = height * scale;
      const layer = this.armLayerCtx;
      layer.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
      layer.clearRect(left, top, width, height);
      const upperLength = Math.round(image.naturalHeight * ARM_SOURCE_RATIO);
      let previous = start;
      for (let segment = 1; segment <= ARM_SEGMENTS; segment += 1) {
        const t = segment / ARM_SEGMENTS;
        const inv = 1 - t;
        const point = {
          x: inv * inv * start.x + 2 * inv * t * control.x + t * t * handStart.x,
          y: inv * inv * start.y + 2 * inv * t * control.y + t * t * handStart.y,
        };
        const sourceStart = Math.round(upperLength * (segment - 1) / ARM_SEGMENTS);
        const sourceEnd = Math.round(upperLength * t);
        this.drawArmSegment(layer, image, previous, point, sourceStart, sourceEnd, side, segment > 1);
        previous = point;
      }
      this.drawArmSegment(layer, image, handStart, end, upperLength, image.naturalHeight, side, true);
      const cx = control.x - start.x;
      const cy = control.y - start.y;
      const fadeLength = 18 / (Math.hypot(cx, cy) || 1);
      const fade = layer.createLinearGradient(start.x, start.y, start.x + cx * fadeLength, start.y + cy * fadeLength);
      fade.addColorStop(0, 'transparent');
      fade.addColorStop(0.38, 'rgba(0,0,0,.3)');
      fade.addColorStop(1, '#000');
      layer.save();
      layer.globalCompositeOperation = 'destination-in';
      layer.fillStyle = fade;
      layer.fillRect(left, top, width, height);
      layer.restore();
      ctx.drawImage(this.armLayer, 0, 0, width * scale, height * scale, left, top, width, height);
    }

    drawArmSegment(ctx, image, start, end, sourceStart, sourceEnd, side, overlap) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.01) return;
      const padding = overlap ? 0.8 : 0;
      ctx.save();
      ctx.transform(dy / length, -dx / length, dx / length, dy / length, start.x, start.y);
      if (side === 1) ctx.scale(-1, 1);
      ctx.drawImage(image, 0, sourceStart, image.naturalWidth, sourceEnd - sourceStart, -ARM_WIDTH / 2, -padding, ARM_WIDTH, length + padding);
      ctx.restore();
    }
  }

  window.OriginalNaiwaRig = OriginalNaiwaRig;
})();
