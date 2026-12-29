/**
 * Core constants, dimensions, difficulty presets, and visual tokens
 * derived directly from the repository's original Flappy Bird sprite dimensions.
 */

export const GAME_WIDTH = 288;
export const GAME_HEIGHT = 512;
export const BASE_HEIGHT = 112;
export const GROUND_Y = GAME_HEIGHT - BASE_HEIGHT; // 400
export const BASE_TILE_WIDTH = 336;
export const BASE_LOOP_PERIOD = 48; // Seamless repeat offset inside base.png (336 - 288)

export const BIRD_WIDTH = 34;
export const BIRD_HEIGHT = 24;
export const BIRD_START_X = 76;
export const BIRD_START_Y = 216;
export const BIRD_MENU_X = 144;
export const BIRD_MENU_Y = 204;
export const BIRD_RADIUS_HITBOX = 9.5; // Slightly forgiving circular hitbox inside 34x24 sprite

export const PIPE_WIDTH = 52;
export const PIPE_HEIGHT = 320;
export const PIPE_MIN_TOP_HEIGHT = 56;
export const PIPE_MIN_BOTTOM_HEIGHT = 56;
export const PIPE_CAP_HEIGHT = 26;

export const FIXED_DT = 1 / 120; // Deterministic 120Hz physics step
export const MAX_FRAME_DT = 0.05; // Clamp large tab-switch deltas

export const GAME_STATES = Object.freeze({
  MENU: 'menu',
  READY: 'ready',
  PLAYING: 'playing',
  PAUSED: 'paused',
  GAMEOVER: 'gameover',
  RESULTS: 'results',
});

export const BIRD_SKINS = Object.freeze(['yellow', 'blue', 'red']);
export const THEME_MODES = Object.freeze(['auto', 'day', 'night']);
export const PIPE_STYLES = Object.freeze(['auto', 'green', 'red']);

export const DIFFICULTY_PRESETS = Object.freeze({
  easy: {
    id: 'easy',
    label: 'Easy',
    gravity: 960,
    flapVelocity: -305,
    terminalVelocity: 460,
    baseSpeed: 108,
    maxSpeed: 148,
    speedRampPerPoint: 1.0,
    baseGap: 126,
    minGap: 104,
    gapShrinkPerPoint: 0.45,
    pipeSpacing: 176,
    minSpacing: 152,
    spacingShrinkPerPoint: 0.35,
    maxDeltaY: 96,
    movingPipesStartScore: Infinity,
    movingPipeAmp: 0,
    movingPipeSpeed: 0,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    gravity: 1120,
    flapVelocity: -322,
    terminalVelocity: 520,
    baseSpeed: 122,
    maxSpeed: 174,
    speedRampPerPoint: 1.25,
    baseGap: 104,
    minGap: 86,
    gapShrinkPerPoint: 0.45,
    pipeSpacing: 158,
    minSpacing: 138,
    spacingShrinkPerPoint: 0.35,
    maxDeltaY: 112,
    movingPipesStartScore: Infinity,
    movingPipeAmp: 0,
    movingPipeSpeed: 0,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    gravity: 1240,
    flapVelocity: -334,
    terminalVelocity: 560,
    baseSpeed: 138,
    maxSpeed: 204,
    speedRampPerPoint: 1.55,
    baseGap: 94,
    minGap: 78,
    gapShrinkPerPoint: 0.4,
    pipeSpacing: 146,
    minSpacing: 128,
    spacingShrinkPerPoint: 0.35,
    maxDeltaY: 126,
    movingPipesStartScore: 10,
    movingPipeAmp: 22,
    movingPipeSpeed: 1.5,
  },
});

export const MEDALS = Object.freeze([
  { id: 'platinum', label: 'Platinum', threshold: 40 },
  { id: 'gold', label: 'Gold', threshold: 30 },
  { id: 'silver', label: 'Silver', threshold: 20 },
  { id: 'bronze', label: 'Bronze', threshold: 10 },
]);

// Exact pixel crop regions verified from sprites/message.png (184x267)
export const MESSAGE_SLICES = Object.freeze({
  logo: { sx: 0, sy: 0, sw: 184, sh: 48 },
  getReady: { sx: 0, sy: 102, sw: 184, sh: 50 },
  ghostBird: { sx: 0, sy: 169, sw: 184, sh: 32 },
  tapHint: { sx: 0, sy: 207, sw: 184, sh: 60 },
});

export const DAY_NIGHT_CYCLE_PIPES = 15;
export const RESULTS_INPUT_LOCK_MS = 420;
export const GAMEOVER_FALL_DELAY_MS = 480;
export const RESUME_COUNTDOWN_DURATION = 1.35; // 3 beats of 0.45s

export const DEFAULT_SETTINGS = Object.freeze({
  muted: false,
  volume: 0.85,
  uiSounds: true,
  birdSkin: 'yellow',
  difficulty: 'normal',
  theme: 'auto',
  pipeStyle: 'auto',
  screenShake: true,
  showBestLine: true,
  resumeCountdown: true,
  reducedMotion: 'system', // 'system' | 'on' | 'off'
});

export const PALETTE = Object.freeze({
  daySky: '#4ec0ca',
  nightSky: '#008793',
  dayGroundTop: '#543847',
  sand: '#ded895',
  ink: '#543847',
  gold: '#f8b733',
  goldBright: '#fad78c',
  orange: '#fca048',
  orangeDeep: '#e46018',
  green: '#73bf2e',
  greenBright: '#9ce659',
  red: '#ff290d',
  white: '#ffffff',
});
