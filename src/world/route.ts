import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CURVE_FACTOR, getTrackCurvePos, getZoneForDistance, LAP_DISTANCE, SLOPE_GRADE, SLOPE_PITCH } from '../game/constants';
import {
  createBakery, createCandyDisplay, createChocolateArchBridge, createChristmasTree,
  createFestoon, createGingerbreadCottage, createLamp, createSideCandyCane, createSideGiftBox, createVillager,
} from './props';
import { getChocolateTexture } from './textures';

// Bake the static details once per model, so each icing bead isn't a separate draw call.
function bake(model: THREE.Group): THREE.Group {
  model.updateMatrixWorld();
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    geo.applyMatrix4(child.matrixWorld);
    const batch = batches.get(child.material) ?? [];
    batch.push(geo);
    batches.set(child.material, batch);
  });
  const baked = new THREE.Group();
  for (const [material, geometries] of batches) {
    baked.add(new THREE.Mesh(mergeGeometries(geometries), material));
  }
  return baked;
}

function createParapet(): THREE.Group {
  const group = new THREE.Group();
  const chocolate = new THREE.MeshStandardMaterial({ map: getChocolateTexture() });
  const icing = new THREE.MeshStandardMaterial({ color: 0xfff8ec });
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.6, 10.1), chocolate);
    wall.position.set(side * 5.96, 0.05, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.24, 10.15), icing);
    cap.position.set(side * 5.96, 1.44, 0);
    group.add(wall, cap);
  }
  return group;
}

interface Landmark {
  mesh: THREE.Group;
  distance: number;
  x: number;
  behind: number;
  parapet: boolean;
}

export function landmarkZ(marker: number, distance: number): number {
  // The far end of the lap can already be behind the sled at the start of a new lap.
  const delta = distance % LAP_DISTANCE - marker;
  return delta - Math.round(delta / LAP_DISTANCE) * LAP_DISTANCE;
}

export class VillageRoute {
  private readonly landmarks: Landmark[] = [];

  constructor(scene: THREE.Scene, private readonly roadHalfWidth: number) {
    const models = {
      cottage: bake(createGingerbreadCottage(2)),
      chalet: bake(createBakery('chalet')),
      stall: bake(createBakery('shop')),
      townhouse: bake(createBakery('townhouse')),
      clock: bake(createBakery('clock')),
      starHouse: bake(createBakery('star')),
      pine: bake(createChristmasTree()),
      cane: bake(createSideCandyCane()),
      candy: bake(createCandyDisplay()),
      gift: bake(createSideGiftBox()),
      lamp: bake(createLamp()),
      bridge: bake(createChocolateArchBridge()),
      parapet: bake(createParapet()),
      lights: bake(createFestoon(false)),
      stars: bake(createFestoon(true)),
      villager: bake(createVillager()),
    };
    const place = (model: keyof typeof models, distance: number, x: number, scale = 1, yaw = 0) => {
      const mesh = models[model].clone();
      mesh.scale.setScalar(scale);
      mesh.rotation.set(-SLOPE_PITCH, yaw, 0);
      const overhead = model === 'bridge' || model === 'stars' || model === 'lights';
      this.landmarks.push({ mesh, distance, x, behind: overhead ? 1.2 : 16, parapet: model === 'parapet' });
      scene.add(mesh);
    };

    for (let d = 5; d < LAP_DISTANCE; d += 10) {
      const zone = getZoneForDistance(d).id;
      const i = (d - 5) / 10;
      if (zone === 'chocolate_bridge') {
        place('parapet', d, 0);
        if (i % 4 === 0) place('bridge', d, 0);
      } else if (zone === 'candy_lane' && i % 4 === 0) {
        place('lights', d, 0);
      } else if (zone === 'gingerbread_plaza' && i % 3 === 0) {
        place('stars', d, 0);
      } else if (zone === 'starlight_valley' && i % 7 === 0) {
        place('stars', d, 0);
      }

      for (const side of [-1, 1]) {
        const n = i + (side === 1 ? 1 : 0);
        const yaw = -side * (0.77 + 0.1 * (n % 3));
        const size = 0.94 + (n % 3) * 0.08;
        const x = side * 11;
        const outer = side * (20 + (n % 3) * 1.5);
        switch (zone) {
          case 'summit_cottages':
            if (n % 3 === 0) place('pine', d, side * 9.5, 1.55);
            else place(n % 3 === 2 ? 'chalet' : 'cottage', d, x, size, yaw);
            if (n % 5 === 2) place('villager', d - 3, side * 7.2, 1, yaw * 0.56);
            else place(n % 2 ? 'lamp' : 'cane', d - 3, side * 6.6, 1, yaw * 0.5);
            place(n % 3 ? 'pine' : 'cottage', d + 3, outer, 1.65, yaw);
            break;
          case 'candy_lane':
            if (n % 3 === 1) place('candy', d, side * 9.4, 1.12, yaw * 0.6);
            else place('stall', d, x, size, yaw);
            if (n % 5 === 3) place('villager', d - 3, side * 7.2, 1, yaw * 0.56);
            else if (i % 4 !== 0) place('cane', d - 3, side * 6.8, 1.64, yaw * 0.4);
            place(n % 2 ? 'cottage' : 'chalet', d + 3, outer, 1.45, yaw);
            break;
          case 'chocolate_bridge':
            if (i % 4 !== 0) place('lamp', d, side * 6.1, 1.25);
            if (n % 3 === 0) place('chalet', d, side * 15, 1.28, yaw);
            if (n % 3 === 1) place('pine', d, outer, 1.65);
            break;
          case 'gingerbread_plaza':
            if (i === 64 && side === -1 || i === 74 && side === 1) place('clock', d, x, 1.22, yaw * 0.58);
            else if (n % 4 === 1) {
              place('pine', d, side * 11.6, 2.75);
              place('gift', d + 3, side * 7.7, 1.75);
            } else place('townhouse', d, side * 11.6, size, yaw);
            if (n % 5 === 1) place('villager', d - 3, side * 7.2, 1.15, yaw * 0.56);
            else place('lamp', d + 3, side * 6.5);
            place('chalet', d + 3, outer, 1.85, yaw);
            break;
          case 'starlight_valley':
            if (n % 3 === 0) place('starHouse', d, x, size, yaw);
            else place('pine', d, side * (10 + n % 3), 1.25 + 0.32 * (n % 4));
            if (n % 6 === 3) place('villager', d - 3, side * 7.2, 1, yaw * 0.56);
            else if (n % 2 === 0) place('lamp', d - 3, side * 6.6, 0.88);
            place(n % 4 === 1 ? 'starHouse' : 'pine', d + 4, outer, 1.9, yaw);
            break;
        }
      }
    }
  }

  update(distance: number, curve: number): void {
    // Keep each building fixed to its stretch of road, including across the lap seam.
    for (const { mesh, distance: marker, x, behind, parapet } of this.landmarks) {
      const z = landmarkZ(marker, distance);
      mesh.visible = z >= -145 && z <= behind;
      if (!mesh.visible) continue;
      const { xOffset } = getTrackCurvePos(z, curve);
      const bank = Math.max(0, Math.abs(x) - this.roadHalfWidth) * 0.075;
      mesh.position.set(x + xOffset, z * SLOPE_GRADE + bank, z);
      if (parapet) mesh.rotation.y = -Math.atan(2 * CURVE_FACTOR * Math.max(0, -z) * curve);
    }
  }
}
