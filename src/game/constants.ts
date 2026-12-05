import type {
  LaneIndex,
  ObstacleCategory,
  ObstacleKind,
  VillageZoneId,
  ZoneInfo,
} from '../types';

export const LANE_WIDTH = 3.0;
export const LANES: readonly LaneIndex[] = [-1, 0, 1];

export function laneToX(lane: LaneIndex): number {
  return lane * LANE_WIDTH;
}

export function clampLane(value: number): LaneIndex {
  if (value <= -1) return -1;
  if (value >= 1) return 1;
  return 0;
}

// Movement & Subway Surfers feel
export const BASE_SPEED = 24;
export const MAX_SPEED = 54;
export const SPEED_ACCEL_PER_METER = 0.015;
export const JUMP_VELOCITY = 15.8;
export const GRAVITY = 42;
export const FAST_FALL_VELOCITY = -28;
export const DUCK_DURATION = 0.62;
export const LANE_SWITCH_SPEED = 16;

// Track geometry & downhill plunge
export const SLOPE_GRADE = 0.135;
export const SLOPE_PITCH = Math.atan(SLOPE_GRADE);
export const CURVE_FACTOR = 0.0018;

export function getTrackCurvePos(
  z: number,
  curveOffset: number
): { xOffset: number; yOffset: number } {
  const d = Math.max(0, -z);
  return {
    xOffset: curveOffset * d * d * CURVE_FACTOR,
    yOffset: -d * SLOPE_GRADE,
  };
}

// Player & collision dimensions
export const PLAYER_HALF_WIDTH = 0.56;
export const PLAYER_HALF_DEPTH = 0.72;
export const PLAYER_STANDING_HEIGHT = 1.75;
export const PLAYER_DUCK_HEIGHT = 0.85;
export const LOW_OBSTACLE_CLEAR_Y = 0.85;
export const HIGH_OBSTACLE_CLEARANCE_Y = 1.15;
export const LATERAL_FORGIVENESS = 0.24;
export const NEAR_MISS_MARGIN = 0.72;

// Power-ups & scoring
export const STARTING_MAGNET_CHARGES = 2;
export const MAX_MAGNET_CHARGES = 9;
export const MAGNET_DURATION = 10.0;
export const MULTIPLIER_DURATION = 12.0;
export const MAGNET_RANGE_Z = 26.0;
export const MAGNET_PULL_SPEED = 36.0;
export const SHIELD_BREAK_INVULN = 1.4;

export const COIN_SCORE = 10;
export const SWEET_SCORE = 50;
export const NEAR_MISS_SCORE = 25;
export const DISTANCE_SCORE_PER_METER = 2;
export const COLLECTIBLE_PICKUP_RADIUS_X = 1.05;
export const COLLECTIBLE_PICKUP_RADIUS_Y = 1.15;
export const COLLECTIBLE_PICKUP_RADIUS_Z = 1.35;

// Spawning & culling distances
export const SPAWN_AHEAD_Z = -135;
export const DESPAWN_BEHIND_Z = 16;
export const INITIAL_SAFE_DISTANCE = 32;

// Downhill village zones (1000m per summit-to-valley lap)
export const LAP_DISTANCE = 1000;
export const SUMMIT_ALTITUDE_METERS = 1000;

export interface VillageZoneDef {
  id: VillageZoneId;
  name: string;
  startProgress: number;
  endProgress: number;
}

export const VILLAGE_ZONES: readonly VillageZoneDef[] = [
  { id: 'summit_cottages', name: 'Summit Cottages', startProgress: 0.0, endProgress: 0.2 },
  { id: 'candy_lane', name: 'Candy Cane Market', startProgress: 0.2, endProgress: 0.4 },
  { id: 'chocolate_bridge', name: 'Chocolate Bridge', startProgress: 0.4, endProgress: 0.6 },
  { id: 'gingerbread_plaza', name: 'Gingerbread Plaza', startProgress: 0.6, endProgress: 0.8 },
  { id: 'starlight_valley', name: 'Starlight Valley', startProgress: 0.8, endProgress: 1.0 },
];

export function getZoneForDistance(distance: number): ZoneInfo {
  const safeDist = Math.max(0, distance);
  const lap = Math.floor(safeDist / LAP_DISTANCE) + 1;
  const lapDistance = safeDist % LAP_DISTANCE;
  const progress = lapDistance / LAP_DISTANCE;
  const altitudeMeters = Math.max(
    0,
    Math.round(SUMMIT_ALTITUDE_METERS * (1 - progress))
  );

  let matched = VILLAGE_ZONES[0];
  for (const zone of VILLAGE_ZONES) {
    if (progress >= zone.startProgress && progress < zone.endProgress) {
      matched = zone;
      break;
    }
  }

  return {
    id: matched.id,
    name: matched.name,
    progress,
    lap,
    altitudeMeters,
  };
}

export interface ObstacleSpec {
  kind: ObstacleKind;
  category: ObstacleCategory;
  width: number;
  height: number;
  depth: number;
  clearanceY?: number;
}

export const OBSTACLE_SPECS: Record<ObstacleKind, ObstacleSpec> = {
  fence: {
    kind: 'fence',
    category: 'low',
    width: 2.3,
    height: 1.05,
    depth: 0.8,
  },
  candy_barrier: {
    kind: 'candy_barrier',
    category: 'low',
    width: 2.35,
    height: 1.15,
    depth: 0.9,
  },
  gift_stack: {
    kind: 'gift_stack',
    category: 'low',
    width: 2.1,
    height: 1.2,
    depth: 1.25,
  },
  overhead_arch: {
    kind: 'overhead_arch',
    category: 'high',
    width: 2.6,
    height: 2.8,
    depth: 1.1,
    clearanceY: HIGH_OBSTACLE_CLEARANCE_Y,
  },
  candy_gate: {
    kind: 'candy_gate',
    category: 'high',
    width: 2.6,
    height: 2.75,
    depth: 1.15,
    clearanceY: HIGH_OBSTACLE_CLEARANCE_Y,
  },
  snowman: {
    kind: 'snowman',
    category: 'full',
    width: 1.85,
    height: 2.7,
    depth: 1.75,
  },
  mini_cottage: {
    kind: 'mini_cottage',
    category: 'full',
    width: 2.35,
    height: 3.1,
    depth: 2.6,
  },
  giant_lollipop: {
    kind: 'giant_lollipop',
    category: 'full',
    width: 1.8,
    height: 3.4,
    depth: 1.3,
  },
  snow_tree: {
    kind: 'snow_tree',
    category: 'full',
    width: 2.1,
    height: 3.8,
    depth: 2.0,
  },
};

export function speedForDistance(distance: number): number {
  const safeDist = Math.max(0, distance);
  return Math.min(MAX_SPEED, BASE_SPEED + safeDist * SPEED_ACCEL_PER_METER);
}
