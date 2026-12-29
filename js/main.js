/**
 * Application entry point.
 * Loads original repository assets, wires engine + renderer + audio + UI + input,
 * and handles responsive resize and app lifecycle events cleanly.
 */

import { loadAssets } from './assets.js';
import { AudioManager } from './audio.js';
import { StorageManager } from './storage.js';
import { GameRenderer } from './renderer.js';
import { FlappyGame } from './game.js';
import { UIController } from './ui.js';
import { GAME_STATES } from './constants.js';

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const storage = new StorageManager();
  const audio = new AudioManager(storage.getSettings());

  // Start preloading audio in parallel (non-blocking)
  audio.preload().catch(() => {});

  const progressFill = document.getElementById('loading-progress-fill');
  const progressBar = document.getElementById('loading-progress');
  const loadingError = document.getElementById('loading-error');

  let assets;
  try {
    assets = await loadAssets((ratio) => {
      const pct = Math.round(ratio * 100);
      if (progressFill) progressFill.style.width = `${pct}%`;
      if (progressBar) progressBar.setAttribute('aria-valuenow', String(pct));
    });
  } catch (err) {
    if (loadingError) {
      loadingError.textContent = `${err.message}. Please serve this project over HTTP (e.g., python3 -m http.server).`;
      loadingError.hidden = false;
    }
    return;
  }

  const renderer = new GameRenderer(canvas, assets);

  let ui = null;
  const game = new FlappyGame({
    renderer,
    audio,
    storage,
    onStateChange: (mode, snapshot) => {
      if (ui) ui.handleStateChange(mode, snapshot);
    },
    onScoreChange: () => {
      // Score is rendered crisply on canvas with original sprite digits each frame
    },
    onResults: (data) => {
      if (ui) ui.showResults(data);
    },
    onThemeChange: (isNight) => {
      if (ui) ui.applyTheme(isNight);
    },
  });

  ui = new UIController({ game, storage, audio });
  ui.applyTheme(game.state.targetNightFactor >= 0.5);
  ui.hideLoading();

  // Pointer input on canvas (works uniformly for mouse, touch, and stylus with zero lag)
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (ui.isAnyDialogOpen()) return;
    e.preventDefault();
    game.flap();
  });

  // Prevent context menu on long-press mobile tapping on canvas
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  // Keyboard controls
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (ui.isAnyDialogOpen()) return;

    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    const isFormField = tag === 'input' || tag === 'select' || tag === 'textarea';
    if (isFormField) return;

    const code = e.code;

    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      // Allow Enter/Space on focused buttons in non-playing menus to behave naturally
      if (
        tag === 'button' &&
        (game.state.mode === GAME_STATES.MENU ||
          game.state.mode === GAME_STATES.PAUSED ||
          game.state.mode === GAME_STATES.RESULTS)
      ) {
        return;
      }

      e.preventDefault();
      if (game.state.mode === GAME_STATES.MENU) {
        game.startFromMenu();
      } else {
        game.flap();
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (game.state.mode === GAME_STATES.PLAYING || game.state.mode === GAME_STATES.PAUSED) {
        e.preventDefault();
        game.togglePause();
      }
      return;
    }

    if (code === 'KeyR') {
      if (
        game.state.mode === GAME_STATES.READY ||
        game.state.mode === GAME_STATES.PLAYING ||
        game.state.mode === GAME_STATES.PAUSED ||
        game.state.mode === GAME_STATES.RESULTS
      ) {
        e.preventDefault();
        game.restart();
      }
      return;
    }

    if (code === 'KeyM') {
      e.preventDefault();
      const nextMuted = !storage.getSettings().muted;
      const updated = storage.updateSettings({ muted: nextMuted });
      game.applySettings(updated);
      ui.syncControlsFromSettings();
      ui.announce(nextMuted ? 'Audio muted' : 'Audio unmuted');
      return;
    }

    if (code === 'Enter') {
      if (tag === 'button') return;
      if (game.state.mode === GAME_STATES.MENU) {
        e.preventDefault();
        game.startFromMenu();
      } else if (game.state.mode === GAME_STATES.RESULTS) {
        e.preventDefault();
        game.flap();
      }
    }
  });

  // Responsive DPR resize handling
  const handleResize = () => {
    renderer.resize();
  };
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  // Follow OS reduced-motion changes live when set to 'system'
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => game.applySettings(storage.getSettings());
    if (mq.addEventListener) mq.addEventListener('change', onMotionChange);
  }

  // App lifecycle events: auto-pause active gameplay on tab hide / window blur
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      game.forcePause();
      audio.stopGameplaySounds();
    }
  });

  window.addEventListener('blur', () => {
    if (game.state.mode === GAME_STATES.PLAYING) {
      game.forcePause();
    }
  });

  // Start main animation loop
  game.start();
}

boot();
