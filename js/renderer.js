/**
 * Crisp DPR-aware pixel-art Canvas 2D renderer.
 * Reuses every sprite from ./sprites/ at intended proportions with zero distortion.
 */

import {
  GAME_WIDTH,
  GAME_HEIGHT,
  GROUND_Y,
  BASE_TILE_WIDTH,
  BASE_HEIGHT,
  PIPE_WIDTH,
  PIPE_HEIGHT,
  BIRD_WIDTH,
  BIRD_HEIGHT,
  GAME_STATES,
  MESSAGE_SLICES,
} from './constants.js';

const NIGHT_STARS = Object.freeze([
  { x: 28, y: 54, phase: 0.2, big: false },
  { x: 84, y: 36, phase: 1.4, big: true },
  { x: 148, y: 78, phase: 2.3, big: false },
  { x: 214, y: 42, phase: 0.9, big: false },
  { x: 262, y: 88, phase: 3.1, big: true },
  { x: 52, y: 126, phase: 4.0, big: false },
  { x: 192, y: 132, phase: 2.7, big: false },
  { x: 124, y: 152, phase: 5.1, big: false },
]);

const CLOUDS = Object.freeze([
  { x: 18, y: 56, w: 38, h: 12, speed: 6 },
  { x: 132, y: 92, w: 48, h: 14, speed: 4.5 },
  { x: 244, y: 66, w: 34, h: 11, speed: 5.5 },
]);

export class GameRenderer {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.assets = assets;
    this.dpr = 1;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.dpr = dpr;
    this.canvas.width = Math.round(GAME_WIDTH * dpr);
    this.canvas.height = Math.round(GAME_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  render(state, particles) {
    const ctx = this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Gentle camera shake on impact
    if (state.shakeTime > 0 && state.shakeIntensity > 0) {
      const mag = state.shakeIntensity * (state.shakeTime / state.shakeDuration);
      const ox = (Math.random() - 0.5) * 2 * mag;
      const oy = (Math.random() - 0.5) * 2 * mag;
      ctx.translate(Math.round(ox), Math.round(oy));
    }

    // 1. Background (day/night crossfade with slow horizontal parallax)
    this.drawBackground(ctx, state);

    // 2. Pipes (behind ground)
    if (state.mode !== GAME_STATES.MENU) {
      this.drawPipes(ctx, state);
    }

    // 3. Seamless scrolling ground base
    this.drawBase(ctx, state.baseX);

    // 4. Bird ground shadow when close to ground
    if (state.mode !== GAME_STATES.MENU) {
      this.drawBirdShadow(ctx, state.bird);
    }

    // 5. Bird sprite with squash/stretch and velocity-based tilt
    this.drawBird(ctx, state);

    // 6. Particles & floating callouts
    particles.draw(ctx);

    // 7. State-specific authentic sprite overlays
    if (state.mode === GAME_STATES.READY) {
      this.drawReadyOverlay(ctx, state);
    }

    // 8. Top HUD sprite-digit score during Ready / Playing / Paused
    if (
      state.mode === GAME_STATES.READY ||
      state.mode === GAME_STATES.PLAYING ||
      state.mode === GAME_STATES.PAUSED
    ) {
      const y = state.mode === GAME_STATES.READY ? 44 : 46;
      this.drawScoreDigits(ctx, state.score, GAME_WIDTH / 2, y, state.scorePop);
    }

    // 9. Resume countdown digits (3, 2, 1)
    if (state.countdownTimer > 0) {
      const num = Math.ceil(state.countdownTimer / 0.45);
      const beatProgress = (state.countdownTimer % 0.45) / 0.45;
      const scale = 1.15 + beatProgress * 0.4;
      ctx.save();
      ctx.fillStyle = 'rgba(84, 56, 71, 0.28)';
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      this.drawScoreDigits(ctx, Math.max(1, num), GAME_WIDTH / 2, GAME_HEIGHT * 0.42, scale);
      ctx.restore();
    }

    // 10. Game over drop-in banner sprite (during tumble phase; Results DOM takes over after)
    if (state.mode === GAME_STATES.GAMEOVER) {
      this.drawGameOverBanner(ctx, state.gameoverTimer);
    }

    // 11. Subtle hit flash
    if (state.flashAlpha > 0.005) {
      ctx.fillStyle = `rgba(255, 255, 255, ${state.flashAlpha.toFixed(3)})`;
      ctx.fillRect(-10, -10, GAME_WIDTH + 20, GAME_HEIGHT + 20);
    }

    ctx.restore();
  }

  drawBackground(ctx, state) {
    const bgX = Math.floor(state.bgX);
    const nightAlpha = Math.max(0, Math.min(1, state.nightFactor));

    // Draw day background (tiled smoothly with parallax)
    if (nightAlpha < 1) {
      ctx.drawImage(this.assets.bgDay, bgX, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.drawImage(this.assets.bgDay, bgX + GAME_WIDTH, 0, GAME_WIDTH, GAME_HEIGHT);
    }

    // Crossfade night background over day background
    if (nightAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = nightAlpha;
      ctx.drawImage(this.assets.bgNight, bgX, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.drawImage(this.assets.bgNight, bgX + GAME_WIDTH, 0, GAME_WIDTH, GAME_HEIGHT);
      ctx.restore();
    }

    // Soft pixel clouds drifting in daylight
    if (nightAlpha < 0.85) {
      ctx.save();
      ctx.globalAlpha = (1 - nightAlpha) * 0.28;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < CLOUDS.length; i += 1) {
        const c = CLOUDS[i];
        const totalSpan = GAME_WIDTH + c.w + 24;
        const cx = ((c.x - state.elapsedTime * c.speed) % totalSpan + totalSpan) % totalSpan - c.w;
        const rx = Math.round(cx);
        ctx.fillRect(rx, c.y, c.w, c.h);
        ctx.fillRect(rx + 6, c.y - 5, c.w - 14, 5);
      }
      ctx.restore();
    }

    // Twinkling stars at night
    if (nightAlpha > 0.2 && !state.reducedMotion) {
      ctx.save();
      for (let i = 0; i < NIGHT_STARS.length; i += 1) {
        const s = NIGHT_STARS[i];
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(state.elapsedTime * 1.9 + s.phase));
        ctx.globalAlpha = nightAlpha * twinkle * 0.85;
        ctx.fillStyle = '#ffffff';
        if (s.big) {
          ctx.fillRect(s.x - 1, s.y, 3, 1);
          ctx.fillRect(s.x, s.y - 1, 1, 3);
        } else {
          ctx.fillRect(s.x, s.y, 2, 2);
        }
      }
      ctx.restore();
    }
  }

  drawPipes(ctx, state) {
    const pipeSprite =
      state.activePipeColor === 'red' ? this.assets.pipes.red : this.assets.pipes.green;

    for (let i = 0; i < state.pipes.length; i += 1) {
      const p = state.pipes[i];
      const px = Math.round(p.x);
      const topH = Math.round(p.topHeight);
      const botY = Math.round(p.bottomY);

      // Subtle vertical line marking the player's previous Best Score pipe
      if (p.isBestMilestone && state.showBestLine) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 183, 51, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(px + PIPE_WIDTH / 2, 0);
        ctx.lineTo(px + PIPE_WIDTH / 2, GROUND_Y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tiny gold "BEST" ribbon flag
        const flagX = px + PIPE_WIDTH / 2;
        const flagY = Math.max(24, Math.min(GROUND_Y - 24, p.gapCenter));
        ctx.fillStyle = '#543847';
        ctx.fillRect(flagX - 19, flagY - 9, 38, 17);
        ctx.fillStyle = '#f8b733';
        ctx.fillRect(flagX - 18, flagY - 8, 36, 15);
        ctx.fillStyle = '#543847';
        ctx.font = 'bold 9px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BEST', flagX, flagY);
        ctx.restore();
      }

      // Top pipe: flipped vertically so its cap faces downward at topH
      ctx.save();
      ctx.translate(px + PIPE_WIDTH / 2, topH);
      ctx.scale(1, -1);
      ctx.drawImage(pipeSprite, -PIPE_WIDTH / 2, 0, PIPE_WIDTH, PIPE_HEIGHT);
      ctx.restore();

      // Bottom pipe: drawn naturally starting at bottomY (cropped cleanly behind ground)
      ctx.drawImage(pipeSprite, px, botY, PIPE_WIDTH, PIPE_HEIGHT);
    }
  }

  drawBase(ctx, baseX) {
    const x = Math.floor(baseX);
    ctx.drawImage(this.assets.base, x, GROUND_Y, BASE_TILE_WIDTH, BASE_HEIGHT);
    if (x + BASE_TILE_WIDTH < GAME_WIDTH) {
      ctx.drawImage(this.assets.base, x + BASE_TILE_WIDTH, GROUND_Y, BASE_TILE_WIDTH, BASE_HEIGHT);
    }
  }

  drawBirdShadow(ctx, bird) {
    const dist = Math.max(0, GROUND_Y - bird.y);
    if (dist > 180) return;
    const factor = 1 - dist / 180;
    ctx.save();
    ctx.fillStyle = `rgba(84, 56, 71, ${(0.22 * factor).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.round(bird.x),
      GROUND_Y + 3,
      Math.max(4, 13 * factor),
      Math.max(1.5, 3.2 * factor),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }

  drawBird(ctx, state) {
    const frames = this.assets.birds[state.birdSkin] || this.assets.birds.yellow;
    const frame = frames[state.bird.wingFrameIndex] || frames[1];
    const scaleY = 1 - state.bird.flapSquash * 0.14;
    const scaleX = 1 + state.bird.flapSquash * 0.12;

    ctx.save();
    ctx.translate(Math.round(state.bird.x), Math.round(state.bird.y));
    ctx.rotate(state.bird.rotation);
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(frame, -BIRD_WIDTH / 2, -BIRD_HEIGHT / 2, BIRD_WIDTH, BIRD_HEIGHT);
    ctx.restore();
  }

  drawReadyOverlay(ctx, state) {
    const { getReady, tapHint } = MESSAGE_SLICES;

    // Subtle floating motion for Get Ready banner
    const readyBob = state.reducedMotion ? 0 : Math.sin(state.elapsedTime * 3.2) * 2.5;
    ctx.drawImage(
      this.assets.message,
      getReady.sx,
      getReady.sy,
      getReady.sw,
      getReady.sh,
      Math.round((GAME_WIDTH - getReady.sw) / 2),
      Math.round(104 + readyBob),
      getReady.sw,
      getReady.sh,
    );

    // Crisp tap hand + arrows pulsing gently in open sky above skyline
    const tapBob = state.reducedMotion ? 0 : Math.sin(state.elapsedTime * 5.0) * 3.0;
    ctx.drawImage(
      this.assets.message,
      tapHint.sx,
      tapHint.sy,
      tapHint.sw,
      tapHint.sh,
      Math.round((GAME_WIDTH - tapHint.sw) / 2),
      Math.round(244 + tapBob),
      tapHint.sw,
      tapHint.sh,
    );
  }

  drawGameOverBanner(ctx, timer) {
    // Crisp springy drop-in for gameover.png
    const t = Math.min(1, timer / 0.28);
    const easeOutBack = 1 + 2.1 * Math.pow(t - 1, 3) + 1.1 * Math.pow(t - 1, 2);
    const y = Math.round(70 + easeOutBack * 42);
    const img = this.assets.gameover;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 2.2);
    ctx.drawImage(img, Math.round((GAME_WIDTH - img.width) / 2), y, img.width, img.height);
    ctx.restore();
  }

  drawScoreDigits(ctx, score, centerX, centerY, scale = 1.0) {
    const str = String(Math.max(0, Math.floor(score)));
    const spacing = 2;
    let totalWidth = 0;
    const imgs = [];

    for (let i = 0; i < str.length; i += 1) {
      const digit = Number(str[i]);
      const img = this.assets.digits[digit] || this.assets.digits[0];
      imgs.push(img);
      totalWidth += img.width + (i < str.length - 1 ? spacing : 0);
    }

    ctx.save();
    ctx.translate(Math.round(centerX), Math.round(centerY));
    ctx.scale(scale, scale);

    let cursorX = -totalWidth / 2;
    for (let i = 0; i < imgs.length; i += 1) {
      const img = imgs[i];
      ctx.drawImage(img, Math.round(cursorX), Math.round(-img.height / 2), img.width, img.height);
      cursorX += img.width + spacing;
    }

    ctx.restore();
  }
}
