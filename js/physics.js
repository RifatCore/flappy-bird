/**
 * Pure, deterministic gameplay physics, procedural pipe generation,
 * difficulty scaling, collision detection, and scoring helpers.
 * Free of DOM dependencies so it can be unit-tested directly with Node.js.
 */

import {
  GAME_WIDTH,
  GROUND_Y,
  BIRD_RADIUS_HITBOX,
  PIPE_WIDTH,
  PIPE_MIN_TOP_HEIGHT,
  PIPE_MIN_BOTTOM_HEIGHT,
  DIFFICULTY_PRESETS,
  MEDALS,
} from './constants.js';

export function getPreset(difficulty = 'normal') {
  return DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.normal;
}

export function getDifficultyMetrics(score, difficulty = 'normal') {
  const preset = getPreset(difficulty);
  const s = Math.max(0, score);
  const speed = Math.min(preset.maxSpeed, preset.baseSpeed + s * preset.speedRampPerPoint);
  const gap = Math.max(preset.minGap, preset.baseGap - s * preset.gapShrinkPerPoint);
  const spacing = Math.max(
    preset.minSpacing,
    preset.pipeSpacing - s * preset.spacingShrinkPerPoint,
  );
  return { speed, gap, spacing, preset };
}

export function createBird(x, y) {
  return {
    x,
    y,
    vy: 0,
    rotation: 0,
    wingTime: 0,
    wingFrameIndex: 1, // midflap
    flapSquash: 0,
    alive: true,
    grounded: false,
  };
}

export function applyFlap(bird, difficulty = 'normal') {
  const preset = getPreset(difficulty);
  bird.vy = preset.flapVelocity;
  bird.rotation = -0.46; // ~ -26 deg snappy upward tilt
  bird.flapSquash = 1.0;
  return bird;
}

export function stepBirdPhysics(bird, dt, difficulty = 'normal') {
  const preset = getPreset(difficulty);
  bird.vy = Math.min(preset.terminalVelocity, bird.vy + preset.gravity * dt);
  bird.y += bird.vy * dt;

  // Ceiling clamp keeps bird visible and playable (no silent off-screen death or clipping)
  const minCenterY = BIRD_RADIUS_HITBOX + 2;
  if (bird.y < minCenterY) {
    bird.y = minCenterY;
    if (bird.vy < 0) bird.vy = 0;
  }

  // Classic Flappy Bird rotation mapping: hold nose up on climb, smoothly dive on fall
  let targetRotation;
  if (bird.vy < 120) {
    targetRotation = -0.44;
  } else {
    const fallRatio = Math.min(1, (bird.vy - 120) / 300);
    targetRotation = -0.44 + fallRatio * (Math.PI / 2 + 0.44);
  }
  const rotSpeed = bird.vy < 0 ? 18 : 10;
  bird.rotation += (targetRotation - bird.rotation) * Math.min(1, rotSpeed * dt);

  bird.flapSquash = Math.max(0, bird.flapSquash - dt * 5.2);
  bird.wingTime += dt;
  const wingHz = bird.vy < 160 ? 12 : 6;
  bird.wingFrameIndex = Math.floor(bird.wingTime * wingHz) % 4;
}

export function stepBirdCrashFall(bird, dt, difficulty = 'normal') {
  const preset = getPreset(difficulty);
  bird.vy = Math.min(preset.terminalVelocity + 120, bird.vy + preset.gravity * 1.15 * dt);
  bird.y += bird.vy * dt;

  const targetRot = Math.PI / 2;
  bird.rotation += (targetRot - bird.rotation) * Math.min(1, 14 * dt);

  const floorY = GROUND_Y - BIRD_RADIUS_HITBOX;
  if (bird.y >= floorY) {
    bird.y = floorY;
    bird.vy = 0;
    bird.grounded = true;
  }
}

export function createPipe({
  id,
  x,
  score,
  difficulty = 'normal',
  prevGapCenter = null,
  rng = Math.random,
  isBestMilestone = false,
}) {
  const { gap, preset } = getDifficultyMetrics(score, difficulty);
  const minCenter = PIPE_MIN_TOP_HEIGHT + gap / 2;
  const maxCenter = GROUND_Y - PIPE_MIN_BOTTOM_HEIGHT - gap / 2;

  let low = minCenter;
  let high = maxCenter;
  if (prevGapCenter !== null && Number.isFinite(prevGapCenter)) {
    low = Math.max(minCenter, prevGapCenter - preset.maxDeltaY);
    high = Math.min(maxCenter, prevGapCenter + preset.maxDeltaY);
  }

  const baseCenter = low + rng() * Math.max(0, high - low);
  const moving = score >= preset.movingPipesStartScore && preset.movingPipeAmp > 0;
  const safeAmp = moving
    ? Math.min(preset.movingPipeAmp, baseCenter - minCenter, maxCenter - baseCenter)
    : 0;

  return {
    id,
    x,
    width: PIPE_WIDTH,
    gap,
    baseGapCenter: baseCenter,
    gapCenter: baseCenter,
    topHeight: baseCenter - gap / 2,
    bottomY: baseCenter + gap / 2,
    passed: false,
    spawnAnim: 0,
    moving: moving && safeAmp >= 6,
    moveAmp: safeAmp,
    moveSpeed: preset.movingPipeSpeed,
    movePhase: rng() * Math.PI * 2,
    isBestMilestone,
  };
}

export function updatePipe(pipe, dt, speed, elapsedTime) {
  pipe.x -= speed * dt;
  pipe.spawnAnim = Math.min(1, pipe.spawnAnim + dt * 5);

  if (pipe.moving) {
    pipe.gapCenter =
      pipe.baseGapCenter + Math.sin(elapsedTime * pipe.moveSpeed + pipe.movePhase) * pipe.moveAmp;
    pipe.topHeight = pipe.gapCenter - pipe.gap / 2;
    pipe.bottomY = pipe.gapCenter + pipe.gap / 2;
  }
}

export function circleIntersectsRect(cx, cy, radius, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

export function checkBirdCollisions(bird, pipes, radius = BIRD_RADIUS_HITBOX) {
  // Ground collision
  if (bird.y + radius >= GROUND_Y) {
    return { hit: true, type: 'ground', pipe: null };
  }

  // Pipe collisions (inset horizontally by 1px for crisp fair edge feel matching sprite outline)
  for (let i = 0; i < pipes.length; i += 1) {
    const p = pipes[i];
    if (p.x > bird.x + radius + 4 || p.x + p.width < bird.x - radius - 4) {
      continue;
    }
    const rx = p.x + 1;
    const rw = p.width - 2;

    if (circleIntersectsRect(bird.x, bird.y, radius, rx, -120, rw, p.topHeight + 120)) {
      return { hit: true, type: 'pipe', pipe: p };
    }
    if (circleIntersectsRect(bird.x, bird.y, radius, rx, p.bottomY, rw, GROUND_Y - p.bottomY + 12)) {
      return { hit: true, type: 'pipe', pipe: p };
    }
  }

  return { hit: false, type: null, pipe: null };
}

export function getMedalForScore(score) {
  for (let i = 0; i < MEDALS.length; i += 1) {
    if (score >= MEDALS[i].threshold) {
      return MEDALS[i];
    }
  }
  return null;
}

export function getNextMedal(score) {
  for (let i = MEDALS.length - 1; i >= 0; i -= 1) {
    if (score < MEDALS[i].threshold) {
      return MEDALS[i];
    }
  }
  return null;
}

export function shouldSpawnPipe(pipes, score, difficulty = 'normal') {
  if (pipes.length === 0) return true;
  const { spacing } = getDifficultyMetrics(score, difficulty);
  const lastPipe = pipes[pipes.length - 1];
  return lastPipe.x <= GAME_WIDTH + PIPE_WIDTH - spacing;
}
