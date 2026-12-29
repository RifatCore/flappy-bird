/**
 * DOM UI controller for HUD, Main Menu, Pause, Results, and native <dialog> modals.
 * Uses semantic HTML, accessible names, live announcements, and light-dismiss fallbacks.
 */

import { GAME_STATES, DIFFICULTY_PRESETS, MEDALS } from './constants.js';
import { getNextMedal } from './physics.js';

const MEDAL_STAR_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z"/></svg>';

function formatDuration(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  if (s >= 60) {
    const mins = Math.floor(s / 60);
    const rem = Math.floor(s % 60);
    return `${mins}m ${String(rem).padStart(2, '0')}s`;
  }
  return `${s.toFixed(1)}s`;
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

export class UIController {
  constructor({ game, storage, audio }) {
    this.game = game;
    this.storage = storage;
    this.audio = audio;
    this.scoreCountTimer = null;

    this.el = {
      themeMeta: document.getElementById('theme-color-meta'),
      announcer: document.getElementById('announcer'),
      loadingOverlay: document.getElementById('loading-overlay'),
      loadingProgress: document.getElementById('loading-progress'),
      loadingProgressFill: document.getElementById('loading-progress-fill'),
      loadingError: document.getElementById('loading-error'),

      hudBar: document.getElementById('hud-bar'),
      hudModeBadge: document.getElementById('hud-mode-badge'),
      btnPause: document.getElementById('btn-pause'),
      btnMute: document.getElementById('btn-mute'),
      btnStatsHud: document.getElementById('btn-stats-hud'),
      btnSettingsHud: document.getElementById('btn-settings-hud'),

      menuOverlay: document.getElementById('menu-overlay'),
      menuBestValue: document.getElementById('menu-best-value'),
      btnPlay: document.getElementById('btn-play'),
      btnRecords: document.getElementById('btn-records'),
      btnHelp: document.getElementById('btn-help'),
      skinBtns: Array.from(document.querySelectorAll('.skin-btn')),
      diffBtns: Array.from(document.querySelectorAll('.diff-btn')),

      readyTip: document.getElementById('ready-tip'),

      pauseOverlay: document.getElementById('pause-overlay'),
      pauseScore: document.getElementById('pause-score'),
      pauseBest: document.getElementById('pause-best'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      btnPauseSettings: document.getElementById('btn-pause-settings'),
      btnPauseMenu: document.getElementById('btn-pause-menu'),

      resultsOverlay: document.getElementById('results-overlay'),
      medalBadge: document.getElementById('medal-badge'),
      medalLabel: document.getElementById('medal-label'),
      resultsScoreDigits: document.getElementById('results-score-digits'),
      resultsBestDigits: document.getElementById('results-best-digits'),
      resultsNewBadge: document.getElementById('results-new-badge'),
      resultsMode: document.getElementById('results-mode'),
      resultsDuration: document.getElementById('results-duration'),
      resultsAttempt: document.getElementById('results-attempt'),
      nextMedalWrap: document.getElementById('next-medal-wrap'),
      nextMedalText: document.getElementById('next-medal-text'),
      nextMedalCount: document.getElementById('next-medal-count'),
      nextMedalFill: document.getElementById('next-medal-fill'),
      btnRetry: document.getElementById('btn-retry'),
      btnResultsMenu: document.getElementById('btn-results-menu'),
      btnResultsRecords: document.getElementById('btn-results-records'),

      settingsDialog: document.getElementById('settings-dialog'),
      optMuted: document.getElementById('opt-muted'),
      optVolume: document.getElementById('opt-volume'),
      optVolumeOut: document.getElementById('opt-volume-out'),
      optUiSounds: document.getElementById('opt-ui-sounds'),
      optTheme: document.getElementById('opt-theme'),
      optPipes: document.getElementById('opt-pipes'),
      optBestLine: document.getElementById('opt-best-line'),
      optCountdown: document.getElementById('opt-countdown'),
      optShake: document.getElementById('opt-shake'),
      optMotion: document.getElementById('opt-motion'),

      statsDialog: document.getElementById('stats-dialog'),
      statBest: document.getElementById('stat-best'),
      statGames: document.getElementById('stat-games'),
      statPipes: document.getElementById('stat-pipes'),
      statAvg: document.getElementById('stat-avg'),
      statLongest: document.getElementById('stat-longest'),
      statStreak: document.getElementById('stat-streak'),
      statBestEasy: document.getElementById('stat-best-easy'),
      statBestNormal: document.getElementById('stat-best-normal'),
      statBestHard: document.getElementById('stat-best-hard'),
      medalCountBronze: document.getElementById('medal-count-bronze'),
      medalCountSilver: document.getElementById('medal-count-silver'),
      medalCountGold: document.getElementById('medal-count-gold'),
      medalCountPlatinum: document.getElementById('medal-count-platinum'),
      localRunsTbody: document.getElementById('local-runs-tbody'),
      btnResetStats: document.getElementById('btn-reset-stats'),

      confirmResetDialog: document.getElementById('confirm-reset-dialog'),
      helpDialog: document.getElementById('help-dialog'),
    };

    this.bindEvents();
    this.installDialogLightDismissFallback();
    this.syncControlsFromSettings();
  }

  announce(message) {
    if (!this.el.announcer) return;
    this.el.announcer.textContent = '';
    requestAnimationFrame(() => {
      this.el.announcer.textContent = message;
    });
  }

  setLoadingProgress(ratio) {
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    this.el.loadingProgress.setAttribute('aria-valuenow', String(pct));
    this.el.loadingProgressFill.style.width = `${pct}%`;
  }

  showLoadingError(message) {
    this.el.loadingError.textContent = message;
    this.el.loadingError.hidden = false;
  }

  hideLoading() {
    this.el.loadingOverlay.hidden = true;
    this.el.hudBar.hidden = false;
  }

  applyTheme(isNight) {
    document.body.dataset.theme = isNight ? 'night' : 'day';
    if (this.el.themeMeta) {
      this.el.themeMeta.setAttribute('content', isNight ? '#008793' : '#4ec0ca');
    }
  }

  isAnyDialogOpen() {
    return (
      this.el.settingsDialog.open ||
      this.el.statsDialog.open ||
      this.el.confirmResetDialog.open ||
      this.el.helpDialog.open
    );
  }

  installDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  bindEvents() {
    // Primary menu & game actions
    this.el.btnPlay.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.game.startFromMenu();
    });

    this.el.btnRetry.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.game.restart();
    });

    this.el.btnPause.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.game.togglePause();
    });

    this.el.btnMute.addEventListener('click', () => {
      this.audio.unlock();
      const nextMuted = !this.storage.getSettings().muted;
      const updated = this.storage.updateSettings({ muted: nextMuted });
      this.game.applySettings(updated);
      this.syncControlsFromSettings();
      if (!nextMuted) this.audio.playUiClick();
      this.announce(nextMuted ? 'Audio muted' : 'Audio unmuted');
    });

    this.el.btnResume.addEventListener('click', () => {
      this.audio.playUiClick();
      this.game.resume();
    });

    this.el.btnPauseRestart.addEventListener('click', () => {
      this.audio.playUiClick();
      this.game.restart();
    });

    this.el.btnPauseMenu.addEventListener('click', () => {
      this.audio.playUiClick();
      this.game.goToMenu();
    });

    this.el.btnResultsMenu.addEventListener('click', () => {
      this.audio.playUiClick();
      this.game.goToMenu();
    });

    // Dialog openers (auto-pause if playing!)
    const openDialog = (dialog, onBeforeOpen) => {
      this.audio.unlock();
      this.audio.playUiClick();
      if (this.game.state.mode === GAME_STATES.PLAYING) {
        this.game.forcePause();
      }
      if (onBeforeOpen) onBeforeOpen();
      if (!dialog.open) dialog.showModal();
    };

    this.el.btnSettingsHud.addEventListener('click', () =>
      openDialog(this.el.settingsDialog, () => this.syncControlsFromSettings()),
    );
    this.el.btnPauseSettings.addEventListener('click', () =>
      openDialog(this.el.settingsDialog, () => this.syncControlsFromSettings()),
    );
    this.el.btnStatsHud.addEventListener('click', () =>
      openDialog(this.el.statsDialog, () => this.renderStatsDialog()),
    );
    this.el.btnRecords.addEventListener('click', () =>
      openDialog(this.el.statsDialog, () => this.renderStatsDialog()),
    );
    this.el.btnResultsRecords.addEventListener('click', () =>
      openDialog(this.el.statsDialog, () => this.renderStatsDialog()),
    );
    this.el.btnHelp.addEventListener('click', () => openDialog(this.el.helpDialog));

    // Bird skin buttons
    for (const btn of this.el.skinBtns) {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        const skin = btn.dataset.skin;
        const updated = this.storage.updateSettings({ birdSkin: skin });
        this.game.applySettings(updated);
        this.syncControlsFromSettings();
      });
    }

    // Difficulty buttons
    for (const btn of this.el.diffBtns) {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        const difficulty = btn.dataset.diff;
        const updated = this.storage.updateSettings({ difficulty });
        this.game.applySettings(updated);
        this.syncControlsFromSettings();
      });
    }

    // Settings inputs
    const bindSetting = (el, handler) => {
      el.addEventListener('change', () => {
        const patch = handler();
        const updated = this.storage.updateSettings(patch);
        this.game.applySettings(updated);
        this.syncControlsFromSettings();
        this.audio.playUiClick();
      });
    };

    bindSetting(this.el.optMuted, () => ({ muted: !this.el.optMuted.checked }));
    bindSetting(this.el.optUiSounds, () => ({ uiSounds: this.el.optUiSounds.checked }));
    bindSetting(this.el.optTheme, () => ({ theme: this.el.optTheme.value }));
    bindSetting(this.el.optPipes, () => ({ pipeStyle: this.el.optPipes.value }));
    bindSetting(this.el.optBestLine, () => ({ showBestLine: this.el.optBestLine.checked }));
    bindSetting(this.el.optCountdown, () => ({ resumeCountdown: this.el.optCountdown.checked }));
    bindSetting(this.el.optShake, () => ({ screenShake: this.el.optShake.checked }));
    bindSetting(this.el.optMotion, () => ({ reducedMotion: this.el.optMotion.value }));

    this.el.optVolume.addEventListener('input', () => {
      const pct = Number(this.el.optVolume.value);
      this.el.optVolumeOut.textContent = `${pct}%`;
      const updated = this.storage.updateSettings({ volume: pct / 100 });
      this.game.applySettings(updated);
      this.syncMuteButton(updated.muted);
    });

    // Reset data confirmation flow
    this.el.btnResetStats.addEventListener('click', () => {
      this.audio.playUiClick();
      this.el.confirmResetDialog.showModal();
    });

    this.el.confirmResetDialog.addEventListener('close', () => {
      const choice = this.el.confirmResetDialog.returnValue;
      this.el.confirmResetDialog.returnValue = '';
      if (choice === 'confirm') {
        this.storage.resetStats();
        this.renderStatsDialog();
        this.refreshBestDisplay();
        this.audio.playUiClick();
        this.announce('Local statistics cleared');
      }
    });

    // Clear stale returnValue on other dialogs
    for (const dialog of [this.el.settingsDialog, this.el.statsDialog, this.el.helpDialog]) {
      dialog.addEventListener('close', () => {
        dialog.returnValue = '';
      });
    }
  }

  syncMuteButton(muted) {
    this.el.btnMute.dataset.muted = muted ? 'true' : 'false';
    this.el.btnMute.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
  }

  refreshBestDisplay() {
    const settings = this.storage.getSettings();
    const best = this.storage.getBestForDifficulty(settings.difficulty);
    this.el.menuBestValue.textContent = String(best);
    this.el.pauseBest.textContent = String(best);
  }

  syncControlsFromSettings() {
    const s = this.storage.getSettings();
    this.syncMuteButton(s.muted);

    this.el.optMuted.checked = !s.muted;
    this.el.optVolume.value = String(Math.round(s.volume * 100));
    this.el.optVolumeOut.textContent = `${Math.round(s.volume * 100)}%`;
    this.el.optUiSounds.checked = s.uiSounds;
    this.el.optTheme.value = s.theme;
    this.el.optPipes.value = s.pipeStyle;
    this.el.optBestLine.checked = s.showBestLine;
    this.el.optCountdown.checked = s.resumeCountdown;
    this.el.optShake.checked = s.screenShake;
    this.el.optMotion.value = s.reducedMotion;

    for (const btn of this.el.skinBtns) {
      btn.setAttribute('aria-pressed', btn.dataset.skin === s.birdSkin ? 'true' : 'false');
    }
    for (const btn of this.el.diffBtns) {
      btn.setAttribute('aria-pressed', btn.dataset.diff === s.difficulty ? 'true' : 'false');
    }

    const diffLabel = (DIFFICULTY_PRESETS[s.difficulty]?.label || 'Normal').toUpperCase();
    this.el.hudModeBadge.textContent = diffLabel;
    this.refreshBestDisplay();
  }

  handleStateChange(mode, snapshot) {
    if (this.scoreCountTimer) {
      clearInterval(this.scoreCountTimer);
      this.scoreCountTimer = null;
    }

    this.el.menuOverlay.hidden = mode !== GAME_STATES.MENU;
    this.el.readyTip.hidden = mode !== GAME_STATES.READY;
    this.el.pauseOverlay.hidden = mode !== GAME_STATES.PAUSED;
    this.el.resultsOverlay.hidden = mode !== GAME_STATES.RESULTS;

    const showPause = mode === GAME_STATES.PLAYING || mode === GAME_STATES.PAUSED;
    this.el.btnPause.hidden = !showPause;
    this.el.btnPause.setAttribute(
      'aria-label',
      mode === GAME_STATES.PAUSED ? 'Resume game' : 'Pause game',
    );
    this.el.hudModeBadge.hidden = mode === GAME_STATES.MENU;

    if (mode === GAME_STATES.MENU) {
      this.refreshBestDisplay();
      this.el.btnPlay.focus({ preventScroll: true });
    } else if (mode === GAME_STATES.READY) {
      this.announce('Get ready. Tap, click, or press Space to flap.');
    } else if (mode === GAME_STATES.PAUSED) {
      this.el.pauseScore.textContent = String(snapshot.score);
      this.el.pauseBest.textContent = String(snapshot.best);
      this.el.btnResume.focus({ preventScroll: true });
      this.announce('Game paused');
    } else if (mode === GAME_STATES.RESULTS) {
      this.el.btnRetry.focus({ preventScroll: true });
    }
  }

  renderSpriteDigits(container, value) {
    const str = String(Math.max(0, Math.floor(value)));
    container.setAttribute('aria-label', str);
    const frag = document.createDocumentFragment();
    for (let i = 0; i < str.length; i += 1) {
      const img = document.createElement('img');
      img.src = `./sprites/${str[i]}.png`;
      img.alt = '';
      frag.appendChild(img);
    }
    container.replaceChildren(frag);
  }

  showResults(data) {
    // Medal presentation
    if (data.medal) {
      this.el.medalBadge.dataset.medal = data.medal.id;
      this.el.medalBadge.innerHTML = MEDAL_STAR_SVG;
      this.el.medalBadge.setAttribute('aria-label', `${data.medal.label} medal earned`);
      this.el.medalLabel.textContent = data.medal.label;
    } else {
      this.el.medalBadge.dataset.medal = 'none';
      this.el.medalBadge.innerHTML = '<div class="medal-placeholder"></div>';
      this.el.medalBadge.setAttribute('aria-label', 'No medal earned');
      this.el.medalLabel.textContent = 'None';
    }

    // Score metadata
    this.el.resultsNewBadge.hidden = !data.isNewDiffBest;
    this.el.resultsMode.textContent = DIFFICULTY_PRESETS[data.difficulty]?.label || 'Normal';
    this.el.resultsDuration.textContent = formatDuration(data.duration);
    this.el.resultsAttempt.textContent = `#${data.attemptNumber}`;
    this.renderSpriteDigits(this.el.resultsBestDigits, data.currentBest);
    this.refreshBestDisplay();

    // Animated score count-up
    const finalScore = data.score;
    const reduced = this.game.state.reducedMotion;
    if (reduced || finalScore <= 1) {
      this.renderSpriteDigits(this.el.resultsScoreDigits, finalScore);
    } else {
      let current = 0;
      const step = Math.max(1, Math.ceil(finalScore / 18));
      this.renderSpriteDigits(this.el.resultsScoreDigits, 0);
      this.scoreCountTimer = setInterval(() => {
        current = Math.min(finalScore, current + step);
        this.renderSpriteDigits(this.el.resultsScoreDigits, current);
        if (current >= finalScore) {
          clearInterval(this.scoreCountTimer);
          this.scoreCountTimer = null;
        }
      }, 32);
    }

    // Next medal progress bar
    const nextMedal = getNextMedal(finalScore);
    if (nextMedal) {
      const pct = Math.min(100, Math.round((finalScore / nextMedal.threshold) * 100));
      this.el.nextMedalText.textContent = `Next: ${nextMedal.label} (${nextMedal.threshold})`;
      this.el.nextMedalCount.textContent = `${finalScore} / ${nextMedal.threshold}`;
      this.el.nextMedalFill.style.width = `${pct}%`;
    } else {
      const top = MEDALS[0];
      this.el.nextMedalText.textContent = `${top.label} Master!`;
      this.el.nextMedalCount.textContent = `${finalScore} pts`;
      this.el.nextMedalFill.style.width = '100%';
    }

    const bestText = data.isNewDiffBest ? ' New best score!' : ` Best score: ${data.currentBest}.`;
    const medalText = data.medal ? ` Earned ${data.medal.label} medal.` : '';
    this.announce(`Game over. Score: ${finalScore}.${bestText}${medalText}`);
  }

  renderStatsDialog() {
    const stats = this.storage.getStats();
    const runs = this.storage.getLocalRuns();
    const avg = stats.totalGames > 0 ? stats.totalScore / stats.totalGames : 0;

    this.el.statBest.textContent = String(stats.bestScore);
    this.el.statGames.textContent = String(stats.totalGames);
    this.el.statPipes.textContent = String(stats.totalPipes);
    this.el.statAvg.textContent = avg.toFixed(1);
    this.el.statLongest.textContent = formatDuration(stats.longestFlightTime);
    this.el.statStreak.textContent = String(stats.bestStreak);

    this.el.statBestEasy.textContent = String(stats.bestByDifficulty.easy || 0);
    this.el.statBestNormal.textContent = String(stats.bestByDifficulty.normal || 0);
    this.el.statBestHard.textContent = String(stats.bestByDifficulty.hard || 0);

    this.el.medalCountBronze.textContent = String(stats.medals.bronze || 0);
    this.el.medalCountSilver.textContent = String(stats.medals.silver || 0);
    this.el.medalCountGold.textContent = String(stats.medals.gold || 0);
    this.el.medalCountPlatinum.textContent = String(stats.medals.platinum || 0);

    const frag = document.createDocumentFragment();
    if (runs.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.className = 'empty-row';
      td.textContent = 'No runs recorded yet. Take flight!';
      tr.appendChild(td);
      frag.appendChild(tr);
    } else {
      runs.forEach((run, idx) => {
        const tr = document.createElement('tr');
        const cells = [
          `#${idx + 1}`,
          String(run.score),
          DIFFICULTY_PRESETS[run.difficulty]?.label || 'Normal',
          capitalize(run.birdSkin),
          formatDuration(run.duration),
        ];
        cells.forEach((text) => {
          const td = document.createElement('td');
          td.textContent = text;
          tr.appendChild(td);
        });
        frag.appendChild(tr);
      });
    }
    this.el.localRunsTbody.replaceChildren(frag);
  }
}
