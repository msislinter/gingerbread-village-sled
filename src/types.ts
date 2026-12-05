export type LaneIndex = -1 | 0 | 1;
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type InputAction = 'left' | 'right' | 'jump' | 'duck';

export type ObstacleCategory = 'low' | 'high' | 'full';
export type ObstacleKind =
  | 'fence'
  | 'candy_barrier'
  | 'gift_stack'
  | 'overhead_arch'
  | 'candy_gate'
  | 'snowman'
  | 'mini_cottage'
  | 'giant_lollipop'
  | 'snow_tree';

export type CollectibleKind =
  | 'coin'
  | 'candy_cane'
  | 'peppermint'
  | 'magnet_pickup'
  | 'shield_pickup'
  | 'multiplier_pickup';

export type PowerUpType = 'magnet' | 'shield' | 'multiplier';

export type VillageZoneId =
  | 'summit_cottages'
  | 'candy_lane'
  | 'chocolate_bridge'
  | 'gingerbread_plaza'
  | 'starlight_valley';

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  category: ObstacleCategory;
  lane: LaneIndex;
  z: number; // negative Z is ahead downhill; player is at z = 0
  width: number;
  height: number;
  depth: number;
  clearanceY?: number;
  passed: boolean;
  hit: boolean;
}

export interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  lane: LaneIndex;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  magnetized: boolean;
  bobPhase: number;
}

export interface PlayerState {
  lane: LaneIndex;
  targetLane: LaneIndex;
  x: number;
  y: number;
  vy: number;
  isJumping: boolean;
  isDucking: boolean;
  duckTimer: number;
  tiltRoll: number;
  pitchAngle: number;
  invulnerableTimer: number;
  crashAnimTimer: number;
}

export interface ActivePowerUps {
  magnetTimer: number;
  magnetMax: number;
  shieldActive: boolean;
  multiplierTimer: number;
  multiplierMax: number;
}

export interface ZoneInfo {
  id: VillageZoneId;
  name: string;
  progress: number; // 0..1 from mountain top to village bottom
  lap: number;
  altitudeMeters: number;
}

export interface GameEvent {
  type:
    | 'coin'
    | 'sweet'
    | 'powerup'
    | 'jump'
    | 'duck'
    | 'lane'
    | 'near_miss'
    | 'shield_break'
    | 'crash'
    | 'zone_change'
    | 'magnet_activate';
  value?: number;
  label?: string;
  powerUp?: PowerUpType;
  worldX?: number;
  worldY?: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  coins: number;
  sweets: number;
  distance: number;
  speed: number;
  multiplier: number;
  magnetCharges: number;
  player: PlayerState;
  powerUps: ActivePowerUps;
  zone: ZoneInfo;
  obstacles: readonly ObstacleEntity[];
  collectibles: readonly CollectibleEntity[];
  trackCurveOffset: number;
  slopePitch: number;
  runTime: number;
}
