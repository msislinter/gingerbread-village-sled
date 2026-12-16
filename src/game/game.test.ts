import { describe, expect, it } from 'vitest';
import type { CollectibleEntity, ObstacleEntity, ObstacleKind } from '../types';
import {
  FAST_FALL_VELOCITY,
  OBSTACLE_SPECS,
  STARTING_MAGNET_CHARGES,
  getTrackCurvePos,
  getZoneForDistance,
  laneToX,
} from './constants';
import { PatternGenerator, isWaveSolvable } from './patterns';
import { GameEngine } from './state';

function makeSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeTestObstacle(
  id: number,
  kind: ObstacleKind,
  lane: -1 | 0 | 1,
  z: number
): ObstacleEntity {
  const spec = OBSTACLE_SPECS[kind];
  return {
    id,
    kind: spec.kind,
    category: spec.category,
    lane,
    z,
    width: spec.width,
    height: spec.height,
    depth: spec.depth,
    clearanceY: spec.clearanceY,
    passed: false,
    hit: false,
  };
}

function makeTestCoin(id: number, lane: -1 | 0 | 1, z: number, y = 0.85): CollectibleEntity {
  return {
    id,
    kind: 'coin',
    lane,
    x: laneToX(lane),
    y,
    z,
    collected: false,
    magnetized: false,
    bobPhase: 0,
  };
}

describe('Gingerbread Village Sled — Core Game Engine', () => {
  it('returns to the preview with the record intact and no stale run inputs or boosts', () => {
    const engine = new GameEngine({ rng: makeSeededRng(42) });
    engine.startRun();
    engine.step(0.1);
    const score = engine.getSnapshot().score;
    expect(score).toBeGreaterThan(0);
    engine.queueAction('jump');
    engine.activateMagnet();
    engine.grantShield();
    engine.togglePause();
    engine.returnToTitle();
    expect(engine.getSnapshot()).toMatchObject({
      phase: 'title', score: 0, bestScore: score, distance: 0, isNewBest: false,
      magnetCharges: STARTING_MAGNET_CHARGES, powerUps: { magnetTimer: 0, shieldActive: false },
    });
    expect(engine.getSnapshot().collectibles.length).toBeGreaterThan(0);
    expect(engine.step(0.1)).toEqual([]);
    engine.startRun();
    expect(engine.step(0.1)).toEqual([]);
    expect(engine.getSnapshot().player.isJumping).toBe(false);
  });

  it('never spawns an impossible 3-full-blocker wall across 200 generated waves', () => {
    const gen = new PatternGenerator(makeSeededRng(42));
    const zones = [
      'summit_cottages',
      'candy_lane',
      'chocolate_bridge',
      'gingerbread_plaza',
      'starlight_valley',
    ] as const;

    let spawnZ = -35;
    for (let i = 0; i < 200; i++) {
      const speed = 24 + (i % 30);
      const zone = zones[i % zones.length];
      const wave = gen.generateWave(spawnZ, speed, zone);
      expect(isWaveSolvable(wave.obstacles)).toBe(true);
      spawnZ = wave.nextSpawnZ;
    }

    // Confirm isWaveSolvable detects an invalid 3-full-blocker wall
    const impossibleWall: ObstacleEntity[] = [
      makeTestObstacle(1, 'snowman', -1, -40),
      makeTestObstacle(2, 'mini_cottage', 0, -40.5),
      makeTestObstacle(3, 'snow_tree', 1, -39.8),
    ];
    expect(isWaveSolvable(impossibleWall)).toBe(false);
  });

  it('clears low obstacles when jumping and crashes when standing', () => {
    const lowKinds: ObstacleKind[] = ['fence', 'candy_barrier', 'gift_stack'];

    for (const kind of lowKinds) {
      // Standing hits the low obstacle -> gameover
      const hitEngine = new GameEngine({ autoSpawn: false });
      hitEngine.startRun();
      hitEngine.addObstacle(makeTestObstacle(1, kind, 0, -6));

      let crashed = false;
      for (let i = 0; i < 40; i++) {
        const events = hitEngine.step(1 / 60);
        if (events.some((e) => e.type === 'crash')) {
          crashed = true;
          break;
        }
      }
      expect(crashed).toBe(true);
      expect(hitEngine.getSnapshot().phase).toBe('gameover');

      // Jumping clears the low obstacle cleanly
      const jumpEngine = new GameEngine({ autoSpawn: false });
      jumpEngine.startRun();
      jumpEngine.addObstacle(makeTestObstacle(2, kind, 0, -9));
      jumpEngine.queueAction('jump');

      for (let i = 0; i < 50; i++) {
        jumpEngine.step(1 / 60);
      }
      expect(jumpEngine.getSnapshot().phase).toBe('playing');
    }
  });

  it('clears high overhead obstacles when ducking and crashes when standing', () => {
    const highKinds: ObstacleKind[] = ['overhead_arch', 'candy_gate'];

    for (const kind of highKinds) {
      // Standing hits overhead arch -> gameover
      const hitEngine = new GameEngine({ autoSpawn: false });
      hitEngine.startRun();
      hitEngine.addObstacle(makeTestObstacle(10, kind, 0, -6));

      for (let i = 0; i < 40; i++) {
        hitEngine.step(1 / 60);
      }
      expect(hitEngine.getSnapshot().phase).toBe('gameover');

      // Ducking clears overhead arch cleanly
      const duckEngine = new GameEngine({ autoSpawn: false });
      duckEngine.startRun();
      duckEngine.addObstacle(makeTestObstacle(11, kind, 0, -6));
      duckEngine.queueAction('duck');

      for (let i = 0; i < 35; i++) {
        duckEngine.step(1 / 60);
      }
      expect(duckEngine.getSnapshot().phase).toBe('playing');
    }
  });

  it('fast-falls immediately when ducking mid-air', () => {
    const normalJump = new GameEngine({ autoSpawn: false });
    normalJump.startRun();
    normalJump.queueAction('jump');

    const fastFall = new GameEngine({ autoSpawn: false });
    fastFall.startRun();
    fastFall.queueAction('jump');

    // Rise for 0.15s
    for (let i = 0; i < 9; i++) {
      normalJump.step(1 / 60);
      fastFall.step(1 / 60);
    }

    // Trigger mid-air duck on fastFall
    fastFall.queueAction('duck');
    fastFall.step(1 / 60);
    normalJump.step(1 / 60);

    const ffSnap = fastFall.getSnapshot();
    expect(ffSnap.player.isDucking).toBe(true);
    expect(ffSnap.player.vy).toBeLessThanOrEqual(FAST_FALL_VELOCITY);

    // Count frames to land: fastFall lands significantly sooner
    let normalFrames = 0;
    while (normalJump.getSnapshot().player.isJumping && normalFrames < 120) {
      normalJump.step(1 / 60);
      normalFrames++;
    }

    let fastFrames = 0;
    while (fastFall.getSnapshot().player.isJumping && fastFrames < 120) {
      fastFall.step(1 / 60);
      fastFrames++;
    }

    expect(fastFrames).toBeLessThan(normalFrames);
  });

  it('executes buffered jump on landing and buffered lane switches cleanly', () => {
    const engine = new GameEngine({ autoSpawn: false });
    engine.startRun();

    // Start initial jump
    engine.queueAction('jump');
    engine.step(1 / 60);
    expect(engine.getSnapshot().player.isJumping).toBe(true);

    // Step until descending close to ground (within ~100ms of landing)
    while (
      engine.getSnapshot().player.isJumping &&
      (engine.getSnapshot().player.vy > 0 || engine.getSnapshot().player.y > 0.9)
    ) {
      engine.step(1 / 60);
    }

    // Queue a jump BEFORE touching down (inside 150ms buffer window)
    engine.queueAction('jump');

    let secondJumpFired = false;
    for (let i = 0; i < 15; i++) {
      const events = engine.step(1 / 60);
      if (events.some((e) => e.type === 'jump')) {
        secondJumpFired = true;
        break;
      }
    }
    expect(secondJumpFired).toBe(true);
    expect(engine.getSnapshot().player.isJumping).toBe(true);

    // Queue double right lane switch (0 -> 1) and left back to 0
    engine.queueAction('right');
    engine.step(1 / 60);
    expect(engine.getSnapshot().player.targetLane).toBe(1);

    // Buffer left while carving toward lane 1
    engine.queueAction('left');
    for (let i = 0; i < 20; i++) {
      engine.step(1 / 60);
    }
    expect(engine.getSnapshot().player.targetLane).toBe(0);
    expect(engine.getSnapshot().player.lane).toBe(0);
  });

  it('absorbs a collision with shield and grants invulnerability instead of gameover', () => {
    const engine = new GameEngine({ autoSpawn: false });
    engine.startRun();
    engine.grantShield();
    engine.addObstacle(makeTestObstacle(20, 'snowman', 0, -5));

    let shieldBroke = false;
    for (let i = 0; i < 35; i++) {
      const events = engine.step(1 / 60);
      if (events.some((e) => e.type === 'shield_break')) {
        shieldBroke = true;
        break;
      }
    }

    const snap = engine.getSnapshot();
    expect(shieldBroke).toBe(true);
    expect(snap.phase).toBe('playing');
    expect(snap.powerUps.shieldActive).toBe(false);
    expect(snap.player.invulnerableTimer).toBeGreaterThan(0.5);
  });

  it('activates magnet, decrements magnetCharges, and pulls off-lane coins into the player', () => {
    const engine = new GameEngine({ autoSpawn: false });
    engine.startRun();

    expect(engine.getSnapshot().magnetCharges).toBe(STARTING_MAGNET_CHARGES);

    // Place coins in left (-1) and right (+1) lanes while player stays in center (0)
    engine.addCollectible(makeTestCoin(101, -1, -14));
    engine.addCollectible(makeTestCoin(102, 1, -18));

    const activated = engine.activateMagnet();
    expect(activated).toBe(true);
    expect(engine.getSnapshot().magnetCharges).toBe(STARTING_MAGNET_CHARGES - 1);
    expect(engine.getSnapshot().powerUps.magnetTimer).toBeGreaterThan(0);

    let magnetEventSeen = false;
    for (let i = 0; i < 65; i++) {
      const events = engine.step(1 / 60);
      if (events.some((e) => e.type === 'magnet_activate')) {
        magnetEventSeen = true;
      }
    }

    expect(magnetEventSeen).toBe(true);
    expect(engine.getSnapshot().coins).toBe(2);
  });

  it('computes downhill slope curve and summit-to-valley zones accurately', () => {
    const ahead = getTrackCurvePos(-50, 0.5);
    expect(ahead.yOffset).toBeLessThan(0);
    expect(ahead.xOffset).toBeGreaterThan(0);

    const summit = getZoneForDistance(0);
    expect(summit.id).toBe('summit_cottages');
    expect(summit.altitudeMeters).toBe(1000);

    const bridge = getZoneForDistance(450);
    expect(bridge.id).toBe('chocolate_bridge');
    expect(bridge.altitudeMeters).toBe(550);

    const valley = getZoneForDistance(900);
    expect(valley.id).toBe('starlight_valley');
    expect(valley.altitudeMeters).toBe(100);
  });
});
