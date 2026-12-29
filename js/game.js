/**
 * Core game loop and state machine controller.
 * Manages fixed-timestep physics, transitions across MENU / READY / PLAYING / PAUSED /
 * GAMEOVER / RESULTS, difficulty ramp, day/night cycling, and lifecycle hooks.
 */

import {
  GAME_WIDTH,
  GAME_HEIGHT,
  GROUND_Y,
  BASE_LOOP_PERIOD,
  BIRD_START_X,
  BIRD_START_Y,
  BIRD_MENU_X,
  BIRD_MENU_Y,
  BIRD_RADIUS_HITBOX,
  FIXED_DT,
  MAX_FRAME_DT,
  GAME_STATES,
  DAY_NIGHT_CYCLE_PIPES,
  GAMEOVER_FALL_DELAY_MS,
  RESULTS_INPUT_LOCK_MS,
  RESUME_COUNTDOWN_DURATION,
  PIPE_WIDTH,
} from './constants.js';
import {
  createBird,
  applyFlap,
  stepBirdPhysics,
  stepBirdCrashFall,
  createPipe,
  updatePipe,
  checkBirdCollisions,
  getDifficultyMetrics,
  getMedalForScore,
  shouldSpawnPipe,
} from './physics.js';
import { ParticleSystem } from './particles.js';

export class FlappyGame {
  constructor({ renderer, audio, storage, onStateChange, onScoreChange, onResults, onThemeChange }) {
    this.renderer = renderer;
    this.audio = audio;
    this.storage = storage;
    this.particles = new ParticleSystem();

    this.onStateChange = onStateChange || (() => {});
    this.onScoreChange = onScoreChange || (() => {});
    this.onResults = onResults || (() => {});
    this.onThemeChange = onThemeChange || (() => {});

    this.rafId = null;
    this.lastFrameTime = 0;
    this.accumulator = 0;
    this.hitStopTimer = 0;
    this.nextPipeId = 1;
    this.lastCountdownBeat = 0;
    this.lastReportedNight = null;
    this.dieSoundTimeout = null;

    this.state = {
      mode: GAME_STATES.MENU,
      score: 0,
      runStartBest: 0,
      beatBestMidRun: false,
      runDuration: 0,
      elapsedTime: 0,
      baseX: 0,
      bgX: 0,
      pipes: [],
      bird: createBird(BIRD_MENU_X, BIRD_MENU_Y),
      birdSkin: 'yellow',
      difficulty: 'normal',
      theme: 'auto',
      pipeStyle: 'auto',
      screenShake: true,
      showBestLine: true,
      resumeCountdown: true,
      reducedMotion: false,
      nightFactor: 0,
      targetNightFactor: 0,
      activePipeColor: 'green',
      scorePop: 1.0,
      shakeTime: 0,
      shakeDuration: 0.22,
      shakeIntensity: 0,
      flashAlpha: 0,
      gameoverTimer: 0,
      resultsOpenedAt: 0,
      countdownTimer: 0,
      pendingResume: false,
    };

    this.applySettings(this.storage.getSettings());
    this.updateThemeTargets();
    this.state.nightFactor = this.state.targetNightFactor;
  }

  isSystemReducedMotion() {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  applySettings(settings) {
    this.state.birdSkin = settings.birdSkin;
    this.state.difficulty = settings.difficulty;
    this.state.theme = settings.theme;
    this.state.pipeStyle = settings.pipeStyle;
    this.state.screenShake = settings.screenShake;
    this.state.showBestLine = settings.showBestLine;
    this.state.resumeCountdown = settings.resumeCountdown;
    this.state.reducedMotion =
      settings.reducedMotion === 'on'
        ? true
        : settings.reducedMotion === 'off'
          ? false
          : this.isSystemReducedMotion();

    this.particles.setReducedMotion(this.state.reducedMotion);
    this.audio.setMuted(settings.muted);
    this.audio.setVolume(settings.volume);
    this.audio.setUiSounds(settings.uiSounds);
    this.updateThemeTargets();
    this.syncPipeColor();
  }

  updateThemeTargets() {
    if (this.state.theme === 'night') {
      this.state.targetNightFactor = 1;
    } else if (this.state.theme === 'day') {
      this.state.targetNightFactor = 0;
    } else {
      const cycleIndex = Math.floor(this.state.score / DAY_NIGHT_CYCLE_PIPES);
      this.state.targetNightFactor = cycleIndex % 2 === 1 ? 1 : 0;
    }

    const isNightLook = this.state.targetNightFactor >= 0.5;
    if (isNightLook !== this.lastReportedNight) {
      this.lastReportedNight = isNightLook;
      this.onThemeChange(isNightLook);
    }
  }

  syncPipeColor() {
    if (this.state.pipeStyle === 'red') {
      this.state.activePipeColor = 'red';
    } else if (this.state.pipeStyle === 'green') {
      this.state.activePipeColor = 'green';
    } else {
      this.state.activePipeColor = this.state.targetNightFactor >= 0.5 ? 'red' : 'green';
    }
  }

  start() {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(MAX_FRAME_DT, Math.max(0, rawDt));

      this.frame(dt);
      this.renderer.render(this.state, this.particles);

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
    this.onStateChange(this.state.mode, this.getSnapshot());
  }

  clearDieSoundTimer() {
    if (this.dieSoundTimeout !== null) {
      clearTimeout(this.dieSoundTimeout);
      this.dieSoundTimeout = null;
    }
  }

  stop() {
    this.clearDieSoundTimer();
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getSnapshot() {
    return {
      mode: this.state.mode,
      score: this.state.score,
      best: this.storage.getBestForDifficulty(this.state.difficulty),
      overallBest: this.storage.getStats().bestScore,
      difficulty: this.state.difficulty,
      birdSkin: this.state.birdSkin,
      isNight: this.state.targetNightFactor >= 0.5,
      countdownActive: this.state.countdownTimer > 0,
    };
  }

  setMode(newMode) {
    if (this.state.mode === newMode) return;
    this.state.mode = newMode;
    this.onStateChange(newMode, this.getSnapshot());
  }

  goToMenu() {
    this.clearDieSoundTimer();
    this.audio.stopGameplaySounds();
    this.audio.play('swoosh');
    this.particles.clear();
    this.state.pipes = [];
    this.state.score = 0;
    this.state.runDuration = 0;
    this.state.beatBestMidRun = false;
    this.state.scorePop = 1.0;
    this.state.flashAlpha = 0;
    this.state.shakeTime = 0;
    this.state.countdownTimer = 0;
    this.state.pendingResume = false;
    this.state.gameoverTimer = 0;
    this.hitStopTimer = 0;
    this.state.bird = createBird(BIRD_MENU_X, BIRD_MENU_Y);
    this.updateThemeTargets();
    this.syncPipeColor();
    this.setMode(GAME_STATES.MENU);
  }

  prepareReady({ playSwoosh = true } = {}) {
    this.clearDieSoundTimer();
    this.audio.stopGameplaySounds();
    if (playSwoosh) {
      this.audio.play('swoosh');
    }
    this.particles.clear();
    this.state.pipes = [];
    this.state.score = 0;
    this.state.runDuration = 0;
    this.state.beatBestMidRun = false;
    this.state.runStartBest = this.storage.getBestForDifficulty(this.state.difficulty);
    this.state.scorePop = 1.0;
    this.state.flashAlpha = 0;
    this.state.shakeTime = 0;
    this.state.countdownTimer = 0;
    this.state.pendingResume = false;
    this.state.gameoverTimer = 0;
    this.hitStopTimer = 0;
    this.accumulator = 0;
    this.state.bird = createBird(BIRD_START_X, BIRD_START_Y);
    this.updateThemeTargets();
    this.syncPipeColor();
    this.onScoreChange(0);
    this.setMode(GAME_STATES.READY);
  }

  restart() {
    this.prepareReady({ playSwoosh: true });
  }

  startFromMenu() {
    this.audio.unlock();
    this.prepareReady({ playSwoosh: true });
  }

  flap() {
    this.audio.unlock();

    if (this.state.mode === GAME_STATES.READY) {
      this.setMode(GAME_STATES.PLAYING);
      applyFlap(this.state.bird, this.state.difficulty);
      this.particles.emitFlap(this.state.bird.x, this.state.bird.y, this.state.birdSkin);
      this.audio.play('wing');
      return true;
    }

    if (this.state.mode === GAME_STATES.PLAYING) {
      if (this.state.countdownTimer > 0) return false;
      applyFlap(this.state.bird, this.state.difficulty);
      this.particles.emitFlap(this.state.bird.x, this.state.bird.y, this.state.birdSkin);
      this.audio.play('wing');
      return true;
    }

    if (this.state.mode === GAME_STATES.RESULTS) {
      const elapsedSinceResults = performance.now() - this.state.resultsOpenedAt;
      if (elapsedSinceResults >= RESULTS_INPUT_LOCK_MS) {
        this.restart();
        return true;
      }
    }

    return false;
  }

  togglePause() {
    if (this.state.mode === GAME_STATES.PLAYING) {
      this.state.countdownTimer = 0;
      this.state.pendingResume = false;
      this.audio.stopSound('wing');
      this.setMode(GAME_STATES.PAUSED);
      return true;
    }
    if (this.state.mode === GAME_STATES.PAUSED) {
      this.resume();
      return true;
    }
    return false;
  }

  forcePause() {
    if (this.state.mode === GAME_STATES.PLAYING) {
      this.state.countdownTimer = 0;
      this.state.pendingResume = false;
      this.audio.stopSound('wing');
      this.setMode(GAME_STATES.PAUSED);
    }
  }

  resume() {
    if (this.state.mode !== GAME_STATES.PAUSED) return;
    if (this.state.resumeCountdown) {
      this.state.countdownTimer = RESUME_COUNTDOWN_DURATION;
      this.lastCountdownBeat = 3;
      this.state.pendingResume = true;
      this.setMode(GAME_STATES.PLAYING);
      this.audio.playCountdownTick(false);
    } else {
      this.state.countdownTimer = 0;
      this.state.pendingResume = false;
      this.setMode(GAME_STATES.PLAYING);
    }
  }

  triggerGameOver(collisionType) {
    this.state.bird.alive = false;
    this.state.gameoverTimer = 0;
    this.hitStopTimer = this.state.reducedMotion ? 0 : 0.065;
    this.state.flashAlpha = this.state.reducedMotion ? 0.25 : 0.7;

    if (this.state.screenShake && !this.state.reducedMotion) {
      this.state.shakeDuration = 0.24;
      this.state.shakeTime = 0.24;
      this.state.shakeIntensity = collisionType === 'pipe' ? 6.5 : 4.5;
    }

    this.particles.emitImpact(this.state.bird.x, this.state.bird.y, this.state.birdSkin);
    this.audio.stopSound('wing');
    this.audio.play('hit');

    if (collisionType === 'pipe') {
      // Slight nudge down-tumble after pipe hit + die sound
      this.state.bird.vy = Math.min(this.state.bird.vy, -85);
      this.clearDieSoundTimer();
      this.dieSoundTimeout = setTimeout(() => {
        this.dieSoundTimeout = null;
        if (this.state.mode === GAME_STATES.GAMEOVER) {
          this.audio.play('die');
        }
      }, 150);
    } else {
      this.state.bird.grounded = true;
      this.state.bird.y = GROUND_Y - BIRD_RADIUS_HITBOX;
    }

    this.setMode(GAME_STATES.GAMEOVER);
  }

  finalizeResults() {
    const medalObj = getMedalForScore(this.state.score);
    const medalId = medalObj ? medalObj.id : null;
    const recordMeta = this.storage.recordRun({
      score: this.state.score,
      difficulty: this.state.difficulty,
      birdSkin: this.state.birdSkin,
      duration: this.state.runDuration,
      medal: medalId,
    });

    this.state.resultsOpenedAt = performance.now();
    this.setMode(GAME_STATES.RESULTS);

    if (recordMeta.isNewDiffBest && this.state.score > 0) {
      this.particles.emitBestConfetti(GAME_WIDTH / 2, 132);
    }

    this.onResults({
      score: this.state.score,
      medal: medalObj,
      duration: this.state.runDuration,
      difficulty: this.state.difficulty,
      birdSkin: this.state.birdSkin,
      isNight: this.state.targetNightFactor >= 0.5,
      ...recordMeta,
    });
  }

  frame(dt) {
    // Smooth atmospheric crossfade always updates (except frozen pause)
    if (this.state.mode !== GAME_STATES.PAUSED) {
      const fadeSpeed = this.state.reducedMotion ? 8 : 0.85;
      const diff = this.state.targetNightFactor - this.state.nightFactor;
      if (Math.abs(diff) < 0.005) {
        this.state.nightFactor = this.state.targetNightFactor;
      } else {
        this.state.nightFactor += Math.sign(diff) * Math.min(Math.abs(diff), fadeSpeed * dt);
      }
      this.syncPipeColor();
    }

    // Visual decay (flash, shake, score pop)
    this.state.flashAlpha = Math.max(0, this.state.flashAlpha - dt * 2.6);
    this.state.shakeTime = Math.max(0, this.state.shakeTime - dt);
    this.state.scorePop += (1.0 - this.state.scorePop) * Math.min(1, dt * 14);

    if (this.state.mode === GAME_STATES.PAUSED) {
      return;
    }

    // Hit-stop micro freeze on impact for arcade punch
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    // Resume countdown before returning active physics
    if (this.state.mode === GAME_STATES.PLAYING && this.state.countdownTimer > 0) {
      this.state.countdownTimer = Math.max(0, this.state.countdownTimer - dt);
      const currentBeat = Math.ceil(this.state.countdownTimer / 0.45);
      if (currentBeat > 0 && currentBeat < this.lastCountdownBeat) {
        this.lastCountdownBeat = currentBeat;
        this.audio.playCountdownTick(false);
      }
      if (this.state.countdownTimer === 0 && this.state.pendingResume) {
        this.state.pendingResume = false;
        this.audio.playCountdownTick(true);
      }
      this.particles.update(dt);
      return;
    }

    this.state.elapsedTime += dt;
    this.accumulator += dt;

    while (this.accumulator >= FIXED_DT) {
      this.fixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    this.particles.update(dt);
  }

  fixedUpdate(dt) {
    const mode = this.state.mode;

    if (mode === GAME_STATES.MENU || mode === GAME_STATES.READY) {
      const idleSpeed = mode === GAME_STATES.MENU ? 46 : 72;
      this.scrollWorld(dt, idleSpeed);

      const baseY = mode === GAME_STATES.MENU ? BIRD_MENU_Y : BIRD_START_Y;
      const amp = this.state.reducedMotion ? 2 : 7;
      this.state.bird.y = baseY + Math.sin(this.state.elapsedTime * 4.2) * amp;
      this.state.bird.rotation = 0;
      this.state.bird.wingTime += dt;
      this.state.bird.wingFrameIndex = Math.floor(this.state.bird.wingTime * 8) % 4;
      return;
    }

    if (mode === GAME_STATES.PLAYING) {
      const { speed } = getDifficultyMetrics(this.state.score, this.state.difficulty);
      this.state.runDuration += dt;
      this.scrollWorld(dt, speed);

      stepBirdPhysics(this.state.bird, dt, this.state.difficulty);

      // Spawn new pipes procedurally
      if (shouldSpawnPipe(this.state.pipes, this.state.score, this.state.difficulty)) {
        const lastPipe = this.state.pipes[this.state.pipes.length - 1] || null;
        const nextScoreNumber = this.state.score + this.state.pipes.filter((p) => !p.passed).length + 1;
        const isBestMilestone =
          this.state.runStartBest > 0 && nextScoreNumber === this.state.runStartBest + 1;
        const pipe = createPipe({
          id: this.nextPipeId++,
          x: GAME_WIDTH + PIPE_WIDTH,
          score: this.state.score,
          difficulty: this.state.difficulty,
          prevGapCenter: lastPipe ? lastPipe.baseGapCenter : null,
          isBestMilestone,
        });
        this.state.pipes.push(pipe);
      }

      // Advance pipes and check scoring
      for (let i = this.state.pipes.length - 1; i >= 0; i -= 1) {
        const p = this.state.pipes[i];
        updatePipe(p, dt, speed, this.state.elapsedTime);

        if (!p.passed && p.x + p.width / 2 < this.state.bird.x) {
          p.passed = true;
          this.handleScorePoint(p);
        }

        if (p.x + p.width < -16) {
          this.state.pipes.splice(i, 1);
        }
      }

      // Collision check
      const collision = checkBirdCollisions(this.state.bird, this.state.pipes);
      if (collision.hit) {
        this.triggerGameOver(collision.type);
      }
      return;
    }

    if (mode === GAME_STATES.GAMEOVER) {
      this.state.gameoverTimer += dt;
      if (!this.state.bird.grounded) {
        stepBirdCrashFall(this.state.bird, dt, this.state.difficulty);
      }
      const readyDelay = this.state.reducedMotion ? 0.25 : GAMEOVER_FALL_DELAY_MS / 1000;
      if (this.state.bird.grounded && this.state.gameoverTimer >= readyDelay) {
        this.finalizeResults();
      }
    }
  }

  handleScorePoint(pipe) {
    this.state.score += 1;
    this.state.scorePop = this.state.reducedMotion ? 1.0 : 1.38;
    this.onScoreChange(this.state.score);

    const isMilestone = this.state.score % 10 === 0;
    const isNewBestLive =
      this.state.runStartBest > 0 &&
      !this.state.beatBestMidRun &&
      this.state.score > this.state.runStartBest;

    if (isNewBestLive) {
      this.state.beatBestMidRun = true;
      this.particles.emitBestConfetti(this.state.bird.x + 12, this.state.bird.y);
      this.particles.emitPopup(GAME_WIDTH / 2, 118, 'NEW BEST!', '#fad78c', '#543847');
      this.audio.play('point', { pitch: 1.15 });
    } else if (isMilestone) {
      this.particles.emitScoreSparkle(this.state.bird.x + 12, this.state.bird.y, true);
      this.particles.emitPopup(pipe.x + pipe.width / 2, pipe.gapCenter, `${this.state.score}!`, '#fad78c');
      this.audio.play('point', { pitch: 1.08 });
    } else {
      this.particles.emitScoreSparkle(this.state.bird.x + 10, this.state.bird.y - 6, false);
      this.particles.emitPopup(this.state.bird.x + 2, this.state.bird.y - 22, '+1', '#ffffff');
      this.audio.play('point', { pitch: 1.0 });
    }

    this.updateThemeTargets();
  }

  scrollWorld(dt, speed) {
    this.state.baseX = (this.state.baseX - speed * dt) % BASE_LOOP_PERIOD;
    if (this.state.baseX > 0) this.state.baseX -= BASE_LOOP_PERIOD;

    this.state.bgX = (this.state.bgX - speed * 0.16 * dt) % GAME_WIDTH;
    if (this.state.bgX > 0) this.state.bgX -= GAME_WIDTH;
  }
}

export { GAME_WIDTH, GAME_HEIGHT };
