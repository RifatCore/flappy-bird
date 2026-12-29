/**
 * Safe, versioned local persistence for settings, personal stats, and local run history.
 * Works gracefully even if localStorage is blocked or unavailable (private browsing / tests).
 */

import { DEFAULT_SETTINGS, DIFFICULTY_PRESETS, BIRD_SKINS, THEME_MODES, PIPE_STYLES } from './constants.js';

export const STORAGE_KEY = 'flappy-bird-rifatcore-v1';
const MAX_LOCAL_RUNS = 10;

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function getDefaultStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = '__fb_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    // Fallback to in-memory storage when storage is restricted
  }
  return createMemoryStorage();
}

export function createInitialData() {
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    stats: {
      totalGames: 0,
      totalPipes: 0,
      totalScore: 0,
      totalFlightTime: 0,
      bestScore: 0,
      bestByDifficulty: {
        easy: 0,
        normal: 0,
        hard: 0,
      },
      bestStreak: 0,
      currentStreak: 0,
      longestFlightTime: 0,
      medals: {
        bronze: 0,
        silver: 0,
        gold: 0,
        platinum: 0,
      },
    },
    localRuns: [],
  };
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeSettings(raw) {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return s;

  s.muted = Boolean(raw.muted);
  s.volume = clampNumber(raw.volume, 0, 1, DEFAULT_SETTINGS.volume);
  s.uiSounds = raw.uiSounds !== undefined ? Boolean(raw.uiSounds) : DEFAULT_SETTINGS.uiSounds;
  s.birdSkin = BIRD_SKINS.includes(raw.birdSkin) ? raw.birdSkin : DEFAULT_SETTINGS.birdSkin;
  s.difficulty = Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, raw.difficulty)
    ? raw.difficulty
    : DEFAULT_SETTINGS.difficulty;
  s.theme = THEME_MODES.includes(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme;
  s.pipeStyle = PIPE_STYLES.includes(raw.pipeStyle) ? raw.pipeStyle : DEFAULT_SETTINGS.pipeStyle;
  s.screenShake = raw.screenShake !== undefined ? Boolean(raw.screenShake) : DEFAULT_SETTINGS.screenShake;
  s.showBestLine = raw.showBestLine !== undefined ? Boolean(raw.showBestLine) : DEFAULT_SETTINGS.showBestLine;
  s.resumeCountdown = raw.resumeCountdown !== undefined ? Boolean(raw.resumeCountdown) : DEFAULT_SETTINGS.resumeCountdown;
  s.reducedMotion = ['system', 'on', 'off'].includes(raw.reducedMotion)
    ? raw.reducedMotion
    : DEFAULT_SETTINGS.reducedMotion;
  return s;
}

function sanitizeStats(raw) {
  const base = createInitialData().stats;
  if (!raw || typeof raw !== 'object') return base;

  base.totalGames = Math.max(0, Math.floor(Number(raw.totalGames) || 0));
  base.totalPipes = Math.max(0, Math.floor(Number(raw.totalPipes) || 0));
  base.totalScore = Math.max(0, Math.floor(Number(raw.totalScore) || 0));
  base.totalFlightTime = Math.max(0, Number(raw.totalFlightTime) || 0);
  base.bestScore = Math.max(0, Math.floor(Number(raw.bestScore) || 0));
  base.bestStreak = Math.max(0, Math.floor(Number(raw.bestStreak) || 0));
  base.currentStreak = Math.max(0, Math.floor(Number(raw.currentStreak) || 0));
  base.longestFlightTime = Math.max(0, Number(raw.longestFlightTime) || 0);

  if (raw.bestByDifficulty && typeof raw.bestByDifficulty === 'object') {
    for (const key of Object.keys(DIFFICULTY_PRESETS)) {
      base.bestByDifficulty[key] = Math.max(0, Math.floor(Number(raw.bestByDifficulty[key]) || 0));
    }
  }

  if (raw.medals && typeof raw.medals === 'object') {
    for (const medal of ['bronze', 'silver', 'gold', 'platinum']) {
      base.medals[medal] = Math.max(0, Math.floor(Number(raw.medals[medal]) || 0));
    }
  }

  return base;
}

function sanitizeRuns(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r) => r && typeof r === 'object' && Number.isFinite(Number(r.score)))
    .map((r) => ({
      score: Math.max(0, Math.floor(Number(r.score))),
      difficulty: Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, r.difficulty)
        ? r.difficulty
        : 'normal',
      birdSkin: BIRD_SKINS.includes(r.birdSkin) ? r.birdSkin : 'yellow',
      duration: Math.max(0, Number(r.duration) || 0),
      medal: ['bronze', 'silver', 'gold', 'platinum'].includes(r.medal) ? r.medal : null,
      timestamp: Number.isFinite(Number(r.timestamp)) ? Number(r.timestamp) : Date.now(),
    }))
    .sort((a, b) => b.score - a.score || b.timestamp - a.timestamp)
    .slice(0, MAX_LOCAL_RUNS);
}

export class StorageManager {
  constructor(backend = getDefaultStorage()) {
    this.backend = backend;
    this.data = this.load();
  }

  load() {
    try {
      const raw = this.backend.getItem(STORAGE_KEY);
      if (!raw) return createInitialData();
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        settings: sanitizeSettings(parsed.settings),
        stats: sanitizeStats(parsed.stats),
        localRuns: sanitizeRuns(parsed.localRuns),
      };
    } catch {
      return createInitialData();
    }
  }

  save() {
    try {
      this.backend.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  getSettings() {
    return { ...this.data.settings };
  }

  updateSettings(patch) {
    this.data.settings = sanitizeSettings({ ...this.data.settings, ...patch });
    this.save();
    return this.getSettings();
  }

  getStats() {
    return {
      ...this.data.stats,
      bestByDifficulty: { ...this.data.stats.bestByDifficulty },
      medals: { ...this.data.stats.medals },
    };
  }

  getBestForDifficulty(difficulty) {
    return this.data.stats.bestByDifficulty[difficulty] || 0;
  }

  getLocalRuns() {
    return this.data.localRuns.map((run) => ({ ...run }));
  }

  recordRun({ score, difficulty, birdSkin, duration, medal }) {
    const safeScore = Math.max(0, Math.floor(score));
    const safeDuration = Math.max(0, Number(duration) || 0);
    const diffKey = Object.prototype.hasOwnProperty.call(DIFFICULTY_PRESETS, difficulty)
      ? difficulty
      : 'normal';

    const previousOverallBest = this.data.stats.bestScore;
    const previousDiffBest = this.data.stats.bestByDifficulty[diffKey] || 0;
    const isNewOverallBest = safeScore > 0 && safeScore > previousOverallBest;
    const isNewDiffBest = safeScore > 0 && safeScore > previousDiffBest;

    this.data.stats.totalGames += 1;
    this.data.stats.totalPipes += safeScore;
    this.data.stats.totalScore += safeScore;
    this.data.stats.totalFlightTime += safeDuration;

    if (safeScore > this.data.stats.bestScore) {
      this.data.stats.bestScore = safeScore;
    }
    if (safeScore > previousDiffBest) {
      this.data.stats.bestByDifficulty[diffKey] = safeScore;
    }
    if (safeDuration > this.data.stats.longestFlightTime) {
      this.data.stats.longestFlightTime = safeDuration;
    }

    if (safeScore > 0) {
      this.data.stats.currentStreak += 1;
      if (this.data.stats.currentStreak > this.data.stats.bestStreak) {
        this.data.stats.bestStreak = this.data.stats.currentStreak;
      }
    } else {
      this.data.stats.currentStreak = 0;
    }

    if (medal && Object.prototype.hasOwnProperty.call(this.data.stats.medals, medal)) {
      this.data.stats.medals[medal] += 1;
    }

    if (safeScore > 0) {
      this.data.localRuns.push({
        score: safeScore,
        difficulty: diffKey,
        birdSkin: BIRD_SKINS.includes(birdSkin) ? birdSkin : 'yellow',
        duration: Math.round(safeDuration * 10) / 10,
        medal: medal || null,
        timestamp: Date.now(),
      });
      this.data.localRuns.sort((a, b) => b.score - a.score || b.timestamp - a.timestamp);
      this.data.localRuns = this.data.localRuns.slice(0, MAX_LOCAL_RUNS);
    }

    this.save();

    return {
      isNewOverallBest,
      isNewDiffBest,
      previousBest: previousDiffBest,
      currentBest: this.data.stats.bestByDifficulty[diffKey],
      overallBest: this.data.stats.bestScore,
      attemptNumber: this.data.stats.totalGames,
    };
  }

  resetStats() {
    const keepSettings = this.data.settings;
    this.data = createInitialData();
    this.data.settings = keepSettings;
    this.save();
  }
}
