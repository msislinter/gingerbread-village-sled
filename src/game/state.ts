import type {
  ActivePowerUps,
  CollectibleEntity,
  GameEvent,
  GamePhase,
  GameSnapshot,
  InputAction,
  LaneIndex,
  ObstacleEntity,
  PlayerState,
  ZoneInfo,
} from '../types';
import {
  BASE_SPEED,
  COIN_SCORE,
  COLLECTIBLE_PICKUP_RADIUS_X,
  COLLECTIBLE_PICKUP_RADIUS_Y,
  COLLECTIBLE_PICKUP_RADIUS_Z,
  DESPAWN_BEHIND_Z,
  DISTANCE_SCORE_PER_METER,
  DUCK_DURATION,
  FAST_FALL_VELOCITY,
  GRAVITY,
  INITIAL_SAFE_DISTANCE,
  JUMP_VELOCITY,
  LANE_SWITCH_SPEED,
  LANE_WIDTH,
  LATERAL_FORGIVENESS,
  LOW_OBSTACLE_CLEAR_Y,
  MAGNET_DURATION,
  MAGNET_PULL_SPEED,
  MAGNET_RANGE_Z,
  MAX_MAGNET_CHARGES,
  MULTIPLIER_DURATION,
  NEAR_MISS_MARGIN,
  NEAR_MISS_SCORE,
  PLAYER_HALF_DEPTH,
  PLAYER_HALF_WIDTH,
  SHIELD_BREAK_INVULN,
  SLOPE_PITCH,
  SPAWN_AHEAD_Z,
  STARTING_MAGNET_CHARGES,
  SWEET_SCORE,
  clampLane,
  getZoneForDistance,
  laneToX,
  speedForDistance,
} from './constants';
import { DEFAULT_INPUT_BUFFER_MS, InputBuffer } from './input';
import { PatternGenerator } from './patterns';

const BEST_SCORE_STORAGE_KEY = 'gingerbread_village_sled_best_score_v1';

function readStoredBestScore(): number {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return 0;
    }
    const raw = globalThis.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredBestScore(score: number): void {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return;
    }
    globalThis.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(Math.floor(score)));
  } catch {
    // Ignore storage failures (e.g., private browsing or Node test environments)
  }
}

export interface GameEngineOptions {
  rng?: () => number;
  inputBufferMs?: number;
  autoSpawn?: boolean;
}

export class GameEngine {
  private phase: GamePhase = 'title';
  private scoreFloat = 0;
  private bestScore: number;
  private isNewBest = false;
  private coins = 0;
  private sweets = 0;
  private distance = 0;
  private speed = BASE_SPEED;
  private multiplier = 1;
  private magnetCharges = STARTING_MAGNET_CHARGES;

  private player: PlayerState;
  private powerUps: ActivePowerUps;
  private zone: ZoneInfo;

  private obstacles: ObstacleEntity[] = [];
  private collectibles: CollectibleEntity[] = [];
  private nextWaveSpawnZ = -INITIAL_SAFE_DISTANCE;

  private trackCurveOffset = 0;
  private runTime = 0;
  private clockMs = 0;

  private readonly inputBuffer: InputBuffer;
  private readonly patternGenerator: PatternGenerator;
  private readonly autoSpawn: boolean;
  private pendingEvents: GameEvent[] = [];

  constructor(options: GameEngineOptions = {}) {
    this.patternGenerator = new PatternGenerator(options.rng);
    this.inputBuffer = new InputBuffer(options.inputBufferMs ?? DEFAULT_INPUT_BUFFER_MS);
    this.autoSpawn = options.autoSpawn ?? true;
    this.bestScore = readStoredBestScore();

    this.player = this.createInitialPlayer();
    this.powerUps = this.createInitialPowerUps();
    this.zone = getZoneForDistance(0);

    if (this.autoSpawn) {
      this.populatePreviewTrack();
    }
  }

  private createInitialPlayer(): PlayerState {
    return {
      lane: 0,
      targetLane: 0,
      x: 0,
      y: 0,
      vy: 0,
      isJumping: false,
      isDucking: false,
      duckTimer: 0,
      tiltRoll: 0,
      pitchAngle: SLOPE_PITCH,
      invulnerableTimer: 0,
      crashAnimTimer: 0,
    };
  }

  private createInitialPowerUps(): ActivePowerUps {
    return {
      magnetTimer: 0,
      magnetMax: MAGNET_DURATION,
      shieldActive: false,
      multiplierTimer: 0,
      multiplierMax: MULTIPLIER_DURATION,
    };
  }

  /**
   * Populates a scenic downhill coin curve and village obstacles for the title screen.
   */
  private populatePreviewTrack(): void {
    this.obstacles = [];
    this.collectibles = [];
    this.patternGenerator.reset();

    // Inviting curved golden star coin trail right ahead of the sled (matching reference)
    for (let i = 0; i < 8; i++) {
      const z = -9 - i * 3.4;
      const curveLane: LaneIndex = i < 4 ? 1 : 0;
      const x = laneToX(curveLane) * (i < 4 ? 0.55 : 0.15);
      this.collectibles.push({
        id: 90000 + i,
        kind: 'coin',
        lane: curveLane,
        x,
        y: 0.9,
        z,
        collected: false,
        magnetized: false,
        bobPhase: i * 0.45,
      });
    }

    this.nextWaveSpawnZ = -42;
    this.ensureWavesAhead();
  }

  private reset(phase: 'playing' | 'title'): void {
    if (this.isNewBest && this.phase !== 'gameover') writeStoredBestScore(this.bestScore);
    this.phase = phase;
    this.scoreFloat = 0;
    this.isNewBest = false;
    this.coins = 0;
    this.sweets = 0;
    this.distance = 0;
    this.speed = BASE_SPEED;
    this.multiplier = 1;
    this.magnetCharges = STARTING_MAGNET_CHARGES;

    this.player = this.createInitialPlayer();
    this.powerUps = this.createInitialPowerUps();
    this.zone = getZoneForDistance(0);
    this.trackCurveOffset = 0;
    this.runTime = 0;
    this.clockMs = 0;

    this.obstacles = [];
    this.collectibles = [];
    this.pendingEvents = [];
    this.inputBuffer.clear();
    this.patternGenerator.reset();
    this.nextWaveSpawnZ = -INITIAL_SAFE_DISTANCE;
  }

  returnToTitle(): void {
    this.reset('title');
    if (this.autoSpawn) this.populatePreviewTrack();
  }

  startRun(): void {
    this.reset('playing');
    if (this.autoSpawn) {
      // Friendly lead-in coin line so the player gets immediate chime feedback
      for (let i = 0; i < 5; i++) {
        this.collectibles.push({
          id: 80000 + i,
          kind: 'coin',
          lane: 0,
          x: 0,
          y: 0.85,
          z: -12 - i * 3.2,
          collected: false,
          magnetized: false,
          bobPhase: i * 0.4,
        });
      }
      this.ensureWavesAhead();
    }
  }

  restart(): void {
    this.startRun();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  activateMagnet(): boolean {
    if (this.phase !== 'playing') return false;
    if (this.magnetCharges <= 0) return false;
    // Prevent accidental double-tap wasting charges while freshly active
    if (this.powerUps.magnetTimer > MAGNET_DURATION - 0.5) return false;

    this.magnetCharges -= 1;
    this.powerUps.magnetTimer = MAGNET_DURATION;
    this.pendingEvents.push({
      type: 'magnet_activate',
      label: 'MAGNET!',
      powerUp: 'magnet',
      worldX: this.player.x,
      worldY: this.player.y + 1.4,
    });
    return true;
  }

  queueAction(action: InputAction): void {
    if (this.phase !== 'playing') return;
    this.inputBuffer.enqueue(action, this.clockMs);
  }

  /**
   * Test / scenario helpers (non-invasive, keep simulation clean).
   */
  clearEntities(): void {
    this.obstacles = [];
    this.collectibles = [];
  }

  addObstacle(obstacle: ObstacleEntity): void {
    this.obstacles.push(obstacle);
  }

  addCollectible(collectible: CollectibleEntity): void {
    this.collectibles.push(collectible);
  }

  grantShield(): void {
    this.powerUps.shieldActive = true;
  }

  step(dt: number): GameEvent[] {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    const events: GameEvent[] = this.pendingEvents.splice(0, this.pendingEvents.length);

    if (this.phase === 'title') {
      this.runTime += clampedDt;
      this.trackCurveOffset = Math.sin(this.runTime * 0.45) * 0.35;
      this.player.pitchAngle = SLOPE_PITCH + Math.sin(this.runTime * 2.2) * 0.015;
      return events;
    }

    if (this.phase === 'paused') {
      return events;
    }

    if (this.phase === 'gameover') {
      this.runTime += clampedDt;
      this.player.crashAnimTimer = Math.max(0, this.player.crashAnimTimer - clampedDt);
      return events;
    }

    // Playing phase
    this.runTime += clampedDt;
    this.clockMs += clampedDt * 1000;

    // 1. Process buffered player inputs
    this.processBufferedInputs(events);

    // 2. Player physics (lane carving, jumping, fast-fall, duck slide)
    this.updatePlayerPhysics(clampedDt, events);

    // 3. Power-up timers
    this.powerUps.magnetTimer = Math.max(0, this.powerUps.magnetTimer - clampedDt);
    this.powerUps.multiplierTimer = Math.max(0, this.powerUps.multiplierTimer - clampedDt);
    this.multiplier = this.powerUps.multiplierTimer > 0 ? 2 : 1;

    // 4. Downhill forward travel, curve, distance score, and village zone tracking
    this.speed = speedForDistance(this.distance);
    const dz = this.speed * clampedDt;
    this.distance += dz;
    this.scoreFloat += dz * DISTANCE_SCORE_PER_METER * this.multiplier;

    this.trackCurveOffset =
      Math.sin(this.distance * 0.0085) * 0.55 + Math.sin(this.distance * 0.0032) * 0.35;

    const nextZone = getZoneForDistance(this.distance);
    if (nextZone.id !== this.zone.id || nextZone.lap !== this.zone.lap) {
      this.zone = nextZone;
      events.push({
        type: 'zone_change',
        label: nextZone.name,
      });
    } else {
      this.zone = nextZone;
    }

    // 5. Advance entities downhill toward player (z = 0)
    this.nextWaveSpawnZ += dz;
    for (const obs of this.obstacles) {
      obs.z += dz;
    }
    for (const col of this.collectibles) {
      col.z += dz;
    }

    if (this.autoSpawn) {
      this.ensureWavesAhead();
    }

    // 6. Magnet pull + collectible pickup
    this.updateCollectibles(clampedDt, events);

    // 7. Obstacle collisions + near-miss detection
    this.checkObstacleCollisions(events);

    // 8. Cull entities behind the camera
    this.obstacles = this.obstacles.filter((o) => o.z <= DESPAWN_BEHIND_Z);
    this.collectibles = this.collectibles.filter(
      (c) => !c.collected && c.z <= DESPAWN_BEHIND_Z
    );

    // 9. Update live high score
    const intScore = Math.floor(this.scoreFloat);
    if (intScore > this.bestScore) {
      this.bestScore = intScore;
      this.isNewBest = true;
    }

    return events;
  }

  private processBufferedInputs(events: GameEvent[]): void {
    // Allow executing up to 2 distinct buffered actions in one frame (e.g., lane switch + jump)
    for (let attempt = 0; attempt < 2; attempt++) {
      const action = this.inputBuffer.consume(
        (candidate) => this.canExecuteAction(candidate),
        this.clockMs
      );
      if (!action) break;
      this.executeAction(action, events);
    }
  }

  private canExecuteAction(action: InputAction): boolean {
    if (action === 'left' || action === 'right') {
      const targetX = laneToX(this.player.targetLane);
      const distToTarget = Math.abs(this.player.x - targetX);
      // Responsive switching: allow queuing next lane once within 72% of current target
      return distToTarget <= LANE_WIDTH * 0.72;
    }
    if (action === 'jump') {
      return !this.player.isJumping && this.player.y <= 0.001;
    }
    if (action === 'duck') {
      return true;
    }
    return false;
  }

  private executeAction(action: InputAction, events: GameEvent[]): void {
    if (action === 'left') {
      const nextLane = clampLane(this.player.targetLane - 1);
      if (nextLane !== this.player.targetLane) {
        this.player.targetLane = nextLane;
        events.push({ type: 'lane', value: -1 });
      }
      return;
    }

    if (action === 'right') {
      const nextLane = clampLane(this.player.targetLane + 1);
      if (nextLane !== this.player.targetLane) {
        this.player.targetLane = nextLane;
        events.push({ type: 'lane', value: 1 });
      }
      return;
    }

    if (action === 'jump') {
      this.player.isJumping = true;
      this.player.vy = JUMP_VELOCITY;
      this.player.isDucking = false;
      this.player.duckTimer = 0;
      events.push({ type: 'jump' });
      return;
    }

    if (action === 'duck') {
      if (this.player.isJumping || this.player.y > 0.05) {
        // Fast-fall slam into crouch slide!
        this.player.vy = Math.min(this.player.vy, FAST_FALL_VELOCITY);
      }
      this.player.isDucking = true;
      this.player.duckTimer = DUCK_DURATION;
      events.push({ type: 'duck' });
    }
  }

  private updatePlayerPhysics(dt: number, events: GameEvent[]): void {
    // Horizontal lane carving
    const targetX = laneToX(this.player.targetLane);
    const diffX = targetX - this.player.x;
    const maxMove = LANE_SWITCH_SPEED * dt;
    let vx = 0;

    if (Math.abs(diffX) <= maxMove) {
      vx = dt > 0 ? diffX / dt : 0;
      this.player.x = targetX;
    } else {
      const stepX = Math.sign(diffX) * maxMove;
      vx = Math.sign(diffX) * LANE_SWITCH_SPEED;
      this.player.x += stepX;
    }

    this.player.lane = clampLane(Math.round(this.player.x / LANE_WIDTH));

    // Smooth sled lean roll proportional to lateral carving
    const desiredRoll = Math.max(-0.34, Math.min(0.34, -vx * 0.02));
    const rollLerp = Math.min(1, dt * 14);
    this.player.tiltRoll += (desiredRoll - this.player.tiltRoll) * rollLerp;

    // Vertical jump & gravity
    if (this.player.isJumping || this.player.y > 0) {
      this.player.y += this.player.vy * dt;
      this.player.vy -= GRAVITY * dt;

      if (this.player.y <= 0) {
        this.player.y = 0;
        this.player.vy = 0;
        this.player.isJumping = false;

        // Immediately execute buffered jump on the exact landing frame
        const bufferedOnLand = this.inputBuffer.consume(
          (candidate) => candidate === 'jump' && this.canExecuteAction(candidate),
          this.clockMs
        );
        if (bufferedOnLand) {
          this.executeAction(bufferedOnLand, events);
        }
      }
    }

    // Duck timer counts down once on the snow so fast-fall still gets a clean slide
    if (this.player.isDucking) {
      if (!this.player.isJumping && this.player.y <= 0.01) {
        this.player.duckTimer -= dt;
        if (this.player.duckTimer <= 0) {
          this.player.duckTimer = 0;
          this.player.isDucking = false;
        }
      }
    }

    // Sled pitch angle
    let desiredPitch = SLOPE_PITCH;
    if (this.player.isJumping) {
      desiredPitch = SLOPE_PITCH + Math.max(-0.28, Math.min(0.32, this.player.vy * 0.018));
    } else if (this.player.isDucking) {
      desiredPitch = SLOPE_PITCH + 0.08;
    }
    const pitchLerp = Math.min(1, dt * 12);
    this.player.pitchAngle += (desiredPitch - this.player.pitchAngle) * pitchLerp;

    // Invulnerability cooldown
    if (this.player.invulnerableTimer > 0) {
      this.player.invulnerableTimer = Math.max(0, this.player.invulnerableTimer - dt);
    }
  }

  private ensureWavesAhead(): void {
    while (this.nextWaveSpawnZ > SPAWN_AHEAD_Z) {
      const wave = this.patternGenerator.generateWave(
        this.nextWaveSpawnZ,
        this.speed,
        getZoneForDistance(this.distance - this.nextWaveSpawnZ).id
      );
      this.obstacles.push(...wave.obstacles);
      this.collectibles.push(...wave.collectibles);
      this.nextWaveSpawnZ = wave.nextSpawnZ;
    }
  }

  private updateCollectibles(dt: number, events: GameEvent[]): void {
    const magnetActive = this.powerUps.magnetTimer > 0;
    const playerCenterY = this.player.y + (this.player.isDucking ? 0.55 : 0.9);
    const magnetTargetY = this.player.y + 0.85;

    for (const col of this.collectibles) {
      if (col.collected) continue;

      const isMagnetizable =
        col.kind === 'coin' || col.kind === 'candy_cane' || col.kind === 'peppermint';

      if (magnetActive && isMagnetizable && col.z >= -MAGNET_RANGE_Z && col.z <= 3.5) {
        col.magnetized = true;
      }

      if (col.magnetized) {
        const toX = this.player.x - col.x;
        const toY = magnetTargetY - col.y;
        const toZ = 0 - col.z;
        const dist = Math.hypot(toX, toY, toZ);
        if (dist > 0.001) {
          const pullStep = Math.min(dist, MAGNET_PULL_SPEED * dt * (1 + 14 / (dist + 4)));
          col.x += (toX / dist) * pullStep;
          col.y += (toY / dist) * pullStep;
          col.z += (toZ / dist) * pullStep;
        }
      }

      const dx = Math.abs(col.x - this.player.x);
      const dy = Math.abs(col.y - playerCenterY);
      const dz = Math.abs(col.z);

      const standardPickup =
        dx <= COLLECTIBLE_PICKUP_RADIUS_X &&
        dy <= COLLECTIBLE_PICKUP_RADIUS_Y &&
        dz <= COLLECTIBLE_PICKUP_RADIUS_Z;
      const magnetPickup =
        col.magnetized && Math.hypot(dx, dy, dz) <= 1.65;

      if (standardPickup || magnetPickup) {
        this.collectItem(col, events);
      }
    }
  }

  private collectItem(col: CollectibleEntity, events: GameEvent[]): void {
    col.collected = true;

    switch (col.kind) {
      case 'coin': {
        this.coins += 1;
        const pts = COIN_SCORE * this.multiplier;
        this.scoreFloat += pts;
        events.push({
          type: 'coin',
          value: pts,
          worldX: col.x,
          worldY: col.y,
        });
        break;
      }
      case 'candy_cane':
      case 'peppermint': {
        this.sweets += 1;
        const pts = SWEET_SCORE * this.multiplier;
        this.scoreFloat += pts;
        events.push({
          type: 'sweet',
          value: pts,
          label: `SWEET +${pts}!`,
          worldX: col.x,
          worldY: col.y,
        });
        break;
      }
      case 'magnet_pickup': {
        if (this.powerUps.magnetTimer > 0 && this.magnetCharges < MAX_MAGNET_CHARGES) {
          this.magnetCharges += 1;
        }
        this.powerUps.magnetTimer = MAGNET_DURATION;
        events.push({
          type: 'powerup',
          powerUp: 'magnet',
          label: 'MAGNET!',
          worldX: col.x,
          worldY: col.y,
        });
        break;
      }
      case 'shield_pickup': {
        this.powerUps.shieldActive = true;
        events.push({
          type: 'powerup',
          powerUp: 'shield',
          label: 'SHIELD!',
          worldX: col.x,
          worldY: col.y,
        });
        break;
      }
      case 'multiplier_pickup': {
        this.powerUps.multiplierTimer = MULTIPLIER_DURATION;
        this.multiplier = 2;
        events.push({
          type: 'powerup',
          powerUp: 'multiplier',
          label: '2X SCORE!',
          worldX: col.x,
          worldY: col.y,
        });
        break;
      }
    }
  }

  private checkObstacleCollisions(events: GameEvent[]): void {
    for (const obs of this.obstacles) {
      if (obs.hit) continue;

      const obsX = laneToX(obs.lane);
      const halfDepthZ = obs.depth * 0.5 + PLAYER_HALF_DEPTH;
      const hitHalfW = obs.width * 0.5 + PLAYER_HALF_WIDTH - LATERAL_FORGIVENESS;
      const dx = Math.abs(this.player.x - obsX);

      // Z overlap check
      if (Math.abs(obs.z) < halfDepthZ) {
        if (dx < hitHalfW) {
          const clearedVertically = this.isVerticallyCleared(obs);
          if (!clearedVertically) {
            if (this.player.invulnerableTimer > 0) {
              continue;
            }

            if (this.powerUps.shieldActive) {
              this.powerUps.shieldActive = false;
              this.player.invulnerableTimer = SHIELD_BREAK_INVULN;
              obs.hit = true;
              events.push({
                type: 'shield_break',
                label: 'SHIELD SAVED!',
                worldX: obsX,
                worldY: 1.25,
              });
              continue;
            }

            // Crash -> Game Over
            obs.hit = true;
            this.phase = 'gameover';
            this.player.crashAnimTimer = 0.85;
            const finalScore = Math.floor(this.scoreFloat);
            if (finalScore >= this.bestScore && finalScore > 0) {
              if (finalScore > this.bestScore) {
                this.bestScore = finalScore;
                this.isNewBest = true;
              }
              writeStoredBestScore(this.bestScore);
            }
            events.push({
              type: 'crash',
              worldX: this.player.x,
              worldY: this.player.y + 0.85,
            });
            return;
          }
        }
      }

      // Near-miss reward once obstacle passes cleanly behind the player
      if (!obs.passed && obs.z > halfDepthZ) {
        obs.passed = true;
        if (dx >= hitHalfW && dx < hitHalfW + NEAR_MISS_MARGIN) {
          const pts = NEAR_MISS_SCORE * this.multiplier;
          this.scoreFloat += pts;
          events.push({
            type: 'near_miss',
            value: pts,
            label: `NEAR MISS +${pts}!`,
            worldX: this.player.x,
            worldY: this.player.y + 1.3,
          });
        }
      }
    }
  }

  private isVerticallyCleared(obs: ObstacleEntity): boolean {
    if (obs.category === 'low') {
      return this.player.y >= LOW_OBSTACLE_CLEAR_Y;
    }
    if (obs.category === 'high') {
      return this.player.isDucking || this.player.y >= obs.height;
    }
    return false;
  }

  getSnapshot(): GameSnapshot {
    return {
      phase: this.phase,
      score: Math.floor(this.scoreFloat),
      bestScore: this.bestScore,
      isNewBest: this.isNewBest,
      coins: this.coins,
      sweets: this.sweets,
      distance: this.distance,
      speed: this.speed,
      multiplier: this.multiplier,
      magnetCharges: this.magnetCharges,
      player: { ...this.player },
      powerUps: { ...this.powerUps },
      zone: { ...this.zone },
      obstacles: this.obstacles,
      collectibles: this.collectibles,
      trackCurveOffset: this.trackCurveOffset,
      slopePitch: SLOPE_PITCH,
      runTime: this.runTime,
    };
  }
}
