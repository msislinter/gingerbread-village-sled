import type {
  CollectibleEntity,
  CollectibleKind,
  LaneIndex,
  ObstacleEntity,
  ObstacleKind,
  VillageZoneId,
} from '../types';
import { LANES, OBSTACLE_SPECS, laneToX } from './constants';

const LOW_KINDS: readonly ObstacleKind[] = ['fence', 'candy_barrier', 'gift_stack'];
const HIGH_KINDS: readonly ObstacleKind[] = ['overhead_arch', 'candy_gate'];
const FULL_KINDS: readonly ObstacleKind[] = [
  'snowman',
  'mini_cottage',
  'giant_lollipop',
  'snow_tree',
];
const SWEET_KINDS: readonly CollectibleKind[] = ['candy_cane', 'peppermint'];
const POWERUP_KINDS: readonly CollectibleKind[] = [
  'magnet_pickup',
  'shield_pickup',
  'multiplier_pickup',
];

export interface GeneratedWave {
  obstacles: ObstacleEntity[];
  collectibles: CollectibleEntity[];
  nextSpawnZ: number;
}

/**
 * Verifies that no Z-slice of obstacles creates an unsolvable wall of 3 simultaneous
 * full blockers across all 3 lanes, and that every obstacle slice leaves at least
 * one passable lane (open, jumpable low, or duckable high).
 */
export function isWaveSolvable(
  obstacles: readonly ObstacleEntity[],
  zClusterWindow: number = 4.5
): boolean {
  if (obstacles.length === 0) return true;

  for (let i = 0; i < obstacles.length; i++) {
    const anchor = obstacles[i];
    const fullBlockedLanes = new Set<LaneIndex>();

    for (let j = 0; j < obstacles.length; j++) {
      const other = obstacles[j];
      if (Math.abs(other.z - anchor.z) <= zClusterWindow && other.category === 'full') {
        fullBlockedLanes.add(other.lane);
      }
    }

    if (fullBlockedLanes.size >= 3) {
      return false;
    }
  }

  return true;
}

export class PatternGenerator {
  private nextEntityId = 1;
  private waveCount = 0;
  private lastOpenLane: LaneIndex = 0;
  private wavesSincePowerUp = 0;
  private readonly rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  reset(): void {
    this.nextEntityId = 1;
    this.waveCount = 0;
    this.lastOpenLane = 0;
    this.wavesSincePowerUp = 0;
  }

  private allocId(): number {
    return this.nextEntityId++;
  }

  private pick<T>(items: readonly T[]): T {
    const idx = Math.floor(this.rng() * items.length);
    return items[Math.min(idx, items.length - 1)];
  }

  private pickFullForZone(zone: VillageZoneId): ObstacleKind {
    switch (zone) {
      case 'summit_cottages':
        return this.pick(['snowman', 'snow_tree', 'mini_cottage']);
      case 'candy_lane':
        return this.pick(['giant_lollipop', 'snowman', 'mini_cottage']);
      case 'chocolate_bridge':
        return this.pick(['snowman', 'giant_lollipop', 'snow_tree']);
      case 'gingerbread_plaza':
        return this.pick(['mini_cottage', 'giant_lollipop', 'snowman']);
      case 'starlight_valley':
        return this.pick(FULL_KINDS);
    }
  }

  private makeObstacle(kind: ObstacleKind, lane: LaneIndex, z: number): ObstacleEntity {
    const spec = OBSTACLE_SPECS[kind];
    return {
      id: this.allocId(),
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

  private makeCollectible(
    kind: CollectibleKind,
    lane: LaneIndex,
    z: number,
    y: number = 0.85,
    xOverride?: number
  ): CollectibleEntity {
    return {
      id: this.allocId(),
      kind,
      lane,
      x: xOverride ?? laneToX(lane),
      y,
      z,
      collected: false,
      magnetized: false,
      bobPhase: this.rng() * Math.PI * 2,
    };
  }

  private addCoinLine(
    out: CollectibleEntity[],
    lane: LaneIndex,
    startZ: number,
    count: number,
    spacing: number = 3.0,
    y: number = 0.85
  ): void {
    for (let i = 0; i < count; i++) {
      out.push(this.makeCollectible('coin', lane, startZ - i * spacing, y));
    }
  }

  private addDiagonalCoinTrail(
    out: CollectibleEntity[],
    fromLane: LaneIndex,
    toLane: LaneIndex,
    startZ: number,
    endZ: number,
    count: number = 5
  ): void {
    const x0 = laneToX(fromLane);
    const x1 = laneToX(toLane);
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = x0 + (x1 - x0) * t;
      const z = startZ + (endZ - startZ) * t;
      const lane: LaneIndex = t < 0.5 ? fromLane : toLane;
      out.push(this.makeCollectible('coin', lane, z, 0.85, x));
    }
  }

  private addJumpCoinArc(
    out: CollectibleEntity[],
    lane: LaneIndex,
    centerZ: number,
    includeSweetAtApex: boolean = false
  ): void {
    const offsets = [-6.0, -3.2, 0, 3.2, 6.0];
    const heights = [0.95, 1.95, 2.55, 1.95, 0.95];
    for (let i = 0; i < offsets.length; i++) {
      const kind: CollectibleKind =
        includeSweetAtApex && i === 2 ? this.pick(SWEET_KINDS) : 'coin';
      out.push(this.makeCollectible(kind, lane, centerZ + offsets[i], heights[i]));
    }
  }

  /**
   * Generates a guaranteed-solvable downhill wave starting at `startZ` (negative Z).
   */
  generateWave(
    startZ: number,
    speed: number,
    zone: VillageZoneId
  ): GeneratedWave {
    this.waveCount++;
    this.wavesSincePowerUp++;

    const obstacles: ObstacleEntity[] = [];
    const collectibles: CollectibleEntity[] = [];
    const speedFactor = Math.max(1, speed / 24);
    const baseGap = Math.round((22 + speed * 0.42) * 10) / 10;

    // Gentle opening wave for immediate fun coin rush
    if (this.waveCount === 1) {
      const openLane: LaneIndex = 0;
      const blockerLane: LaneIndex = this.rng() < 0.5 ? -1 : 1;
      obstacles.push(this.makeObstacle('snowman', blockerLane, startZ));
      this.addCoinLine(collectibles, openLane, startZ + 12, 6, 3.2);
      this.lastOpenLane = openLane;
      return {
        obstacles,
        collectibles,
        nextSpawnZ: startZ - baseGap,
      };
    }

    // Decide whether to spawn a power-up wave every 6-9 waves
    const shouldSpawnPowerUp =
      this.wavesSincePowerUp >= 6 && (this.wavesSincePowerUp >= 9 || this.rng() < 0.35);

    let waveDepth = 0;

    if (shouldSpawnPowerUp) {
      this.wavesSincePowerUp = 0;
      const powerKind = this.pick(POWERUP_KINDS);
      const powerLane = this.pick(LANES);
      const otherLanes = LANES.filter((l) => l !== powerLane);
      const blockerLane = this.pick(otherLanes);

      obstacles.push(this.makeObstacle(this.pickFullForZone(zone), blockerLane, startZ));

      if (this.rng() < 0.5) {
        // Perched on a fun jump arc over a gift stack or candy barrier
        obstacles.push(this.makeObstacle(this.pick(LOW_KINDS), powerLane, startZ));
        collectibles.push(this.makeCollectible('coin', powerLane, startZ + 4.5, 1.55));
        collectibles.push(this.makeCollectible(powerKind, powerLane, startZ, 2.55));
        collectibles.push(this.makeCollectible('coin', powerLane, startZ - 4.5, 1.55));
      } else {
        // Clear coin runway leading into the glowing power-up
        this.addCoinLine(collectibles, powerLane, startZ + 9, 3, 3.0);
        collectibles.push(this.makeCollectible(powerKind, powerLane, startZ - 1.5, 1.15));
      }
      this.lastOpenLane = powerLane;
      waveDepth = 10;
    } else {
      const roll = this.rng();

      if (roll < 0.18) {
        // Pattern 1: Single full blocker + inviting golden coin trail + sweet
        const blockerLane = this.pick(LANES);
        const safeLanes = LANES.filter((l) => l !== blockerLane);
        const coinLane = this.pick(safeLanes);

        obstacles.push(this.makeObstacle(this.pickFullForZone(zone), blockerLane, startZ));
        this.addCoinLine(collectibles, coinLane, startZ + 9, 5, 3.0);
        if (this.rng() < 0.45) {
          collectibles.push(
            this.makeCollectible(this.pick(SWEET_KINDS), coinLane, startZ - 7.5, 1.0)
          );
        }
        this.lastOpenLane = coinLane;
        waveDepth = 12;
      } else if (roll < 0.36) {
        // Pattern 2: Double full blocker slalom with diagonal switch trail
        const open1 = this.pick(LANES);
        const open2Candidates = LANES.filter((l) => l !== open1);
        const open2 = this.pick(open2Candidates);
        const stepZ = 17 + speedFactor * 4;

        for (const lane of LANES) {
          if (lane !== open1) {
            obstacles.push(this.makeObstacle(this.pickFullForZone(zone), lane, startZ));
          }
        }
        this.addCoinLine(collectibles, open1, startZ + 6, 3, 2.8);
        this.addDiagonalCoinTrail(collectibles, open1, open2, startZ - 3.5, startZ - stepZ + 4, 5);

        for (const lane of LANES) {
          if (lane !== open2) {
            obstacles.push(
              this.makeObstacle(this.pickFullForZone(zone), lane, startZ - stepZ)
            );
          }
        }
        if (this.rng() < 0.5) {
          collectibles.push(
            this.makeCollectible(this.pick(SWEET_KINDS), open2, startZ - stepZ - 3.5, 0.95)
          );
        }
        this.lastOpenLane = open2;
        waveDepth = stepZ + 8;
      } else if (roll < 0.54) {
        // Pattern 3: Low jumpable barriers with parabolic coin jump arc
        const jumpLane = this.pick(LANES);
        const lowKind = this.pick(LOW_KINDS);
        obstacles.push(this.makeObstacle(lowKind, jumpLane, startZ));
        this.addJumpCoinArc(collectibles, jumpLane, startZ, this.rng() < 0.45);

        // Add a second obstacle in another lane (either low or full)
        const otherLanes = LANES.filter((l) => l !== jumpLane);
        const secondLane = this.pick(otherLanes);
        if (this.rng() < 0.55) {
          obstacles.push(this.makeObstacle(this.pick(LOW_KINDS), secondLane, startZ));
        } else {
          obstacles.push(this.makeObstacle(this.pickFullForZone(zone), secondLane, startZ));
        }
        this.lastOpenLane = jumpLane;
        waveDepth = 10;
      } else if (roll < 0.72) {
        // Pattern 4: Overhead candy/wooden arch with low coin + sweet trail underneath
        const archLane = this.pick(LANES);
        const archKind = this.pick(HIGH_KINDS);
        obstacles.push(this.makeObstacle(archKind, archLane, startZ));
        this.addCoinLine(collectibles, archLane, startZ + 6, 4, 3.0, 0.65);
        collectibles.push(
          this.makeCollectible(this.pick(SWEET_KINDS), archLane, startZ - 6, 0.72)
        );

        // Flank with a full blocker on one other lane
        const flankLane = this.pick(LANES.filter((l) => l !== archLane));
        obstacles.push(this.makeObstacle(this.pickFullForZone(zone), flankLane, startZ));
        this.lastOpenLane = archLane;
        waveDepth = 11;
      } else if (roll < 0.88) {
        // Pattern 5: Mixed 3-lane combo (1 full + 1 low jump + 1 high duck arch)
        const shuffled = [...LANES];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(this.rng() * (i + 1));
          const tmp = shuffled[i];
          shuffled[i] = shuffled[j];
          shuffled[j] = tmp;
        }
        const [fullLane, lowLane, highLane] = shuffled;
        obstacles.push(this.makeObstacle(this.pickFullForZone(zone), fullLane, startZ));
        obstacles.push(this.makeObstacle(this.pick(LOW_KINDS), lowLane, startZ));
        obstacles.push(this.makeObstacle(this.pick(HIGH_KINDS), highLane, startZ));

        // Reward both jump and duck paths
        this.addJumpCoinArc(collectibles, lowLane, startZ, true);
        this.addCoinLine(collectibles, highLane, startZ + 4, 3, 3.0, 0.65);

        this.lastOpenLane = lowLane;
        waveDepth = 11;
      } else {
        // Pattern 6: Center gauntlet — jump fence then duck arch, flanked by scenery blockers
        const centerLane: LaneIndex = 0;
        const stepZ = 18 + speedFactor * 4;

        obstacles.push(this.makeObstacle(this.pickFullForZone(zone), -1, startZ));
        obstacles.push(this.makeObstacle(this.pickFullForZone(zone), 1, startZ));
        obstacles.push(this.makeObstacle(this.pick(LOW_KINDS), centerLane, startZ));
        this.addJumpCoinArc(collectibles, centerLane, startZ, false);

        obstacles.push(this.makeObstacle(this.pick(HIGH_KINDS), centerLane, startZ - stepZ));
        this.addCoinLine(collectibles, centerLane, startZ - stepZ + 4.5, 4, 2.8, 0.65);
        collectibles.push(
          this.makeCollectible(this.pick(SWEET_KINDS), centerLane, startZ - stepZ - 7, 0.72)
        );

        this.lastOpenLane = centerLane;
        waveDepth = stepZ + 10;
      }
    }

    // Hard guarantee: never emit an unsolvable wave
    if (!isWaveSolvable(obstacles)) {
      const idx = obstacles.findIndex((o) => o.category === 'full');
      if (idx >= 0) {
        obstacles.splice(idx, 1);
      }
    }

    // Smooth lead-in trail if lane shifted from previous wave
    if (collectibles.length > 0 && this.lastOpenLane !== 0 && this.rng() < 0.25) {
      collectibles.push(
        this.makeCollectible('coin', this.lastOpenLane, startZ + 12, 0.85)
      );
    }

    return {
      obstacles,
      collectibles,
      nextSpawnZ: startZ - waveDepth - baseGap,
    };
  }
}
