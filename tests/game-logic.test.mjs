import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  GAME_WIDTH,
  GROUND_Y,
  BIRD_RADIUS_HITBOX,
  PIPE_MIN_TOP_HEIGHT,
  PIPE_MIN_BOTTOM_HEIGHT,
  DIFFICULTY_PRESETS,
} from '../js/constants.js';
import {
  createBird,
  applyFlap,
  stepBirdPhysics,
  stepBirdCrashFall,
  createPipe,
  updatePipe,
  circleIntersectsRect,
  checkBirdCollisions,
  getDifficultyMetrics,
  getMedalForScore,
  getNextMedal,
  shouldSpawnPipe,
} from '../js/physics.js';
import { StorageManager } from '../js/storage.js';

function createMemoryBackend() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

describe('Bird Physics', () => {
  it('applies upward flap impulse and nose-up tilt', () => {
    const bird = createBird(76, 200);
    applyFlap(bird, 'normal');
    assert.ok(bird.vy < 0, 'Flap velocity should be negative (upward)');
    assert.ok(bird.rotation < 0, 'Rotation should tilt upward immediately after flap');
    assert.equal(bird.flapSquash, 1);
  });

  it('accelerates downward under gravity and clamps terminal velocity', () => {
    const bird = createBird(76, 200);
    for (let i = 0; i < 240; i += 1) {
      stepBirdPhysics(bird, 1 / 120, 'normal');
    }
    assert.equal(bird.vy, DIFFICULTY_PRESETS.normal.terminalVelocity);
    assert.ok(bird.y > 200, 'Bird should fall downward');
    assert.ok(bird.rotation > 1.0, 'Bird should nose-dive during free fall');
  });

  it('clamps bird cleanly at ceiling without escaping top viewport', () => {
    const bird = createBird(76, 12);
    bird.vy = -500;
    stepBirdPhysics(bird, 0.05, 'normal');
    assert.ok(bird.y >= BIRD_RADIUS_HITBOX + 2, 'Bird center should stay below ceiling margin');
    assert.equal(bird.vy, 0, 'Upward velocity should stop on ceiling clamp');
  });

  it('grounds bird cleanly during crash fall', () => {
    const bird = createBird(76, GROUND_Y - 30);
    for (let i = 0; i < 120; i += 1) {
      stepBirdCrashFall(bird, 1 / 120, 'normal');
    }
    assert.equal(bird.grounded, true);
    assert.equal(bird.y, GROUND_Y - BIRD_RADIUS_HITBOX);
  });
});

describe('Pipe Generation & Difficulty Ramp', () => {
  it('ramps speed up and tightens gap within configured bounds', () => {
    const start = getDifficultyMetrics(0, 'normal');
    const mid = getDifficultyMetrics(20, 'normal');
    const high = getDifficultyMetrics(200, 'normal');

    assert.ok(mid.speed > start.speed);
    assert.ok(mid.gap < start.gap);
    assert.equal(high.speed, DIFFICULTY_PRESETS.normal.maxSpeed);
    assert.equal(high.gap, DIFFICULTY_PRESETS.normal.minGap);
    assert.equal(high.spacing, DIFFICULTY_PRESETS.normal.minSpacing);
  });

  it('generates reachable pipes within valid vertical bounds across 200 spawns', () => {
    let prev = null;
    for (let i = 0; i < 200; i += 1) {
      const p = createPipe({
        id: i + 1,
        x: GAME_WIDTH + 52,
        score: i % 40,
        difficulty: 'normal',
        prevGapCenter: prev ? prev.baseGapCenter : null,
      });
      assert.ok(p.topHeight >= PIPE_MIN_TOP_HEIGHT - 0.001);
      assert.ok(GROUND_Y - p.bottomY >= PIPE_MIN_BOTTOM_HEIGHT - 0.001);
      assert.ok(Math.abs(p.bottomY - p.topHeight - p.gap) < 0.001);
      if (prev) {
        const delta = Math.abs(p.baseGapCenter - prev.baseGapCenter);
        assert.ok(delta <= DIFFICULTY_PRESETS.normal.maxDeltaY + 0.001);
      }
      prev = p;
    }
  });

  it('enables gentle moving pipes on Hard mode after threshold score', () => {
    const early = createPipe({ id: 1, x: 300, score: 2, difficulty: 'hard', rng: () => 0.5 });
    const late = createPipe({ id: 2, x: 300, score: 15, difficulty: 'hard', rng: () => 0.5 });
    assert.equal(early.moving, false);
    assert.equal(late.moving, true);

    const startCenter = late.gapCenter;
    updatePipe(late, 0.25, 140, 1.0);
    assert.notEqual(late.gapCenter, startCenter);
  });

  it('spawns next pipe at configured horizontal spacing', () => {
    assert.equal(shouldSpawnPipe([], 0, 'normal'), true);
    const farPipe = { x: GAME_WIDTH + 20 };
    assert.equal(shouldSpawnPipe([farPipe], 0, 'normal'), false);
    const closePipe = { x: 100 };
    assert.equal(shouldSpawnPipe([closePipe], 0, 'normal'), true);
  });
});

describe('Collision Detection', () => {
  it('detects circle-rect intersection accurately', () => {
    assert.equal(circleIntersectsRect(10, 10, 5, 12, 8, 20, 20), true);
    assert.equal(circleIntersectsRect(10, 10, 5, 30, 30, 20, 20), false);
  });

  it('detects ground, top pipe, and bottom pipe hits while allowing clean gap passage', () => {
    const pipe = createPipe({ id: 1, x: 70, score: 0, difficulty: 'normal', rng: () => 0.5 });

    // Bird centered safely in gap
    const safeBird = createBird(pipe.x + pipe.width / 2, pipe.gapCenter);
    assert.equal(checkBirdCollisions(safeBird, [pipe]).hit, false);

    // Bird hitting top pipe
    const topHitBird = createBird(pipe.x + pipe.width / 2, pipe.topHeight - 2);
    const topRes = checkBirdCollisions(topHitBird, [pipe]);
    assert.equal(topRes.hit, true);
    assert.equal(topRes.type, 'pipe');

    // Bird hitting bottom pipe
    const botHitBird = createBird(pipe.x + pipe.width / 2, pipe.bottomY + 2);
    const botRes = checkBirdCollisions(botHitBird, [pipe]);
    assert.equal(botRes.hit, true);
    assert.equal(botRes.type, 'pipe');

    // Bird hitting ground
    const groundBird = createBird(76, GROUND_Y - BIRD_RADIUS_HITBOX + 1);
    const groundRes = checkBirdCollisions(groundBird, []);
    assert.equal(groundRes.hit, true);
    assert.equal(groundRes.type, 'ground');
  });
});

describe('Medals & Persistence', () => {
  it('awards accurate medals and reports next target', () => {
    assert.equal(getMedalForScore(0), null);
    assert.equal(getMedalForScore(9), null);
    assert.equal(getMedalForScore(10).id, 'bronze');
    assert.equal(getMedalForScore(20).id, 'silver');
    assert.equal(getMedalForScore(30).id, 'gold');
    assert.equal(getMedalForScore(45).id, 'platinum');

    assert.equal(getNextMedal(0).id, 'bronze');
    assert.equal(getNextMedal(12).id, 'silver');
    assert.equal(getNextMedal(25).id, 'gold');
    assert.equal(getNextMedal(35).id, 'platinum');
    assert.equal(getNextMedal(40), null);
  });

  it('persists settings, per-difficulty best scores, streaks, medals, and top runs', () => {
    const backend = createMemoryBackend();
    const mgr = new StorageManager(backend);

    mgr.updateSettings({ birdSkin: 'blue', difficulty: 'hard', muted: true });
    const r1 = mgr.recordRun({ score: 12, difficulty: 'hard', birdSkin: 'blue', duration: 9.4, medal: 'bronze' });
    assert.equal(r1.isNewDiffBest, true);
    assert.equal(r1.isNewOverallBest, true);

    const r2 = mgr.recordRun({ score: 5, difficulty: 'normal', birdSkin: 'yellow', duration: 4.1, medal: null });
    assert.equal(r2.isNewDiffBest, true);
    assert.equal(r2.isNewOverallBest, false);

    // Reload from same backend to verify serialization
    const reloaded = new StorageManager(backend);
    assert.equal(reloaded.getSettings().birdSkin, 'blue');
    assert.equal(reloaded.getSettings().muted, true);
    assert.equal(reloaded.getStats().bestScore, 12);
    assert.equal(reloaded.getStats().bestByDifficulty.hard, 12);
    assert.equal(reloaded.getStats().bestByDifficulty.normal, 5);
    assert.equal(reloaded.getStats().totalGames, 2);
    assert.equal(reloaded.getStats().medals.bronze, 1);
    assert.equal(reloaded.getStats().bestStreak, 2);
    assert.equal(reloaded.getLocalRuns().length, 2);
    assert.equal(reloaded.getLocalRuns()[0].score, 12);

    // Reset clears stats while preserving settings
    reloaded.resetStats();
    assert.equal(reloaded.getStats().bestScore, 0);
    assert.equal(reloaded.getLocalRuns().length, 0);
    assert.equal(reloaded.getSettings().birdSkin, 'blue');
  });

  it('handles corrupted storage JSON gracefully', () => {
    const backend = createMemoryBackend();
    backend.setItem('flappy-bird-rifatcore-v1', '{not-valid-json');
    const mgr = new StorageManager(backend);
    assert.equal(mgr.getStats().bestScore, 0);
    assert.equal(mgr.getSettings().difficulty, 'normal');
  });
});
