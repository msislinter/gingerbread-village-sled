import * as THREE from 'three';
import {
  getCandyCaneTexture,
  getChocolateTexture,
  getGingerbreadTexture,
  getGlowingWindowTexture,
  getLollipopSwirlTexture,
  getSnowSpriteTexture,
  getWoodSlatTexture,
} from './textures';

interface SharedMaterials {
  ginger: THREE.MeshStandardMaterial;
  gingerWarm: THREE.MeshStandardMaterial;
  snow: THREE.MeshStandardMaterial;
  window: THREE.MeshStandardMaterial;
  candy: THREE.MeshStandardMaterial;
  chocolate: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  pine: THREE.MeshStandardMaterial;
  pineLight: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  goldGlow: THREE.MeshStandardMaterial;
  swirl: THREE.MeshStandardMaterial;
  biscuit: THREE.MeshStandardMaterial;
  mint: THREE.MeshStandardMaterial;
  bulbColors: THREE.MeshStandardMaterial[];
}

let cachedMats: SharedMaterials | null = null;

function getMats(): SharedMaterials {
  if (cachedMats) return cachedMats;
  const winTex = getGlowingWindowTexture();
  cachedMats = {
    ginger: new THREE.MeshStandardMaterial({ map: getGingerbreadTexture(), roughness: 0.72 }),
    gingerWarm: new THREE.MeshStandardMaterial({
      map: getGingerbreadTexture(),
      color: 0xffd2a8,
      roughness: 0.7,
    }),
    snow: new THREE.MeshStandardMaterial({
      color: 0xf6f9ff,
      roughness: 0.52,
      emissive: 0x2c4a82,
      emissiveIntensity: 0.2,
    }),
    window: new THREE.MeshStandardMaterial({
      map: winTex,
      alphaTest: 0.5,
      emissive: 0xffbe4f,
      emissiveMap: winTex,
      emissiveIntensity: 1.55,
      roughness: 0.25,
    }),
    candy: new THREE.MeshStandardMaterial({ map: getCandyCaneTexture(), roughness: 0.35 }),
    chocolate: new THREE.MeshStandardMaterial({ map: getChocolateTexture(), roughness: 0.65 }),
    wood: new THREE.MeshStandardMaterial({ map: getWoodSlatTexture(), roughness: 0.8 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x1e6b43, roughness: 0.78 }),
    pineLight: new THREE.MeshStandardMaterial({ color: 0x288452, roughness: 0.75 }),
    red: new THREE.MeshStandardMaterial({ color: 0xe62435, roughness: 0.42 }),
    green: new THREE.MeshStandardMaterial({ color: 0x249e4f, roughness: 0.5 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffcf33, metalness: 0.45, roughness: 0.25 }),
    goldGlow: new THREE.MeshStandardMaterial({
      color: 0xffe878,
      emissive: 0xffb824,
      emissiveIntensity: 1.65,
      roughness: 0.2,
    }),
    swirl: new THREE.MeshStandardMaterial({ map: getLollipopSwirlTexture(), roughness: 0.35 }),
    biscuit: new THREE.MeshStandardMaterial({ color: 0xe78a42, roughness: 0.8 }),
    mint: new THREE.MeshStandardMaterial({ color: 0x25bdb0, roughness: 0.38 }),
    bulbColors: [0xffdf7a, 0xff5a5f, 0x4ce07a, 0xffdf7a].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.55 })
    ),
  };
  return cachedMats;
}

function createStarTopper(radius: number): THREE.Group {
  const m = getMats();
  const star = new THREE.Group();
  const s1 = new THREE.Mesh(new THREE.OctahedronGeometry(radius, 0), m.goldGlow);
  s1.scale.set(1.0, 1.35, 0.45);
  star.add(s1);
  const s2 = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.92, 0), m.goldGlow);
  s2.rotation.z = Math.PI * 0.25;
  s2.scale.set(1.25, 0.95, 0.45);
  star.add(s2);
  return star;
}

function part(parent: THREE.Group, geo: THREE.BufferGeometry, material: THREE.Material,
  x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function cookieStar(radius: number): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 5 + 0.5) * Math.PI;
    const r = i % 2 ? 0.52 : 1;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const cookie = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16, bevelSize: 0.05, bevelThickness: 0.04, bevelSegments: 1,
  });
  part(group, cookie, m.biscuit, 0, 0, 0);
  part(group, cookie, m.snow, 0, 0, 0.19).scale.set(0.84, 0.84, 0.4);
  part(group, cookie, m.goldGlow, 0, 0, 0.27).scale.set(0.66, 0.66, 0.3);
  group.scale.setScalar(radius);
  return group;
}

export function createBakery(style: 'chalet' | 'shop' | 'townhouse' | 'clock' | 'star'): THREE.Group {
  const m = getMats();
  const house = new THREE.Group();
  const floors = style === 'clock' ? 3 : style === 'townhouse' ? 2 : 1;
  const h = 3.45 * floors;
  const peak = style === 'star' ? 4.8 : 2.95;
  const trim = style === 'shop' ? m.red : style === 'star' ? m.mint : m.green;
  part(house, new THREE.BoxGeometry(5.5, h, 4.6), m.ginger, 0, h / 2, 0);
  const triangle = new THREE.Shape();
  triangle.moveTo(-2.75, 0);
  triangle.lineTo(2.75, 0);
  triangle.lineTo(0, peak);
  triangle.closePath();
  part(house, new THREE.ExtrudeGeometry(triangle, { depth: 4.6, bevelEnabled: false }),
    m.biscuit, 0, h, -2.3);

  const angle = Math.atan2(peak, 2.75);
  const length = Math.hypot(peak, 2.75) + 0.7;
  const pane = new THREE.PlaneGeometry(1.12, 1.6);
  const drop = new THREE.SphereGeometry(0.18, 8, 6);
  for (const side of [-1, 1]) {
    const x = side * 1.46;
    const y = h + peak * 0.47;
    part(house, new THREE.BoxGeometry(length, 0.45, 5.45), m.chocolate, x, y, 0).rotation.z = -side * angle;
    part(house, new THREE.CapsuleGeometry(0.22, length, 4, 8), m.snow, x, y, 2.77).rotation.z = side * (Math.PI / 2 - angle);
    part(house, new THREE.BoxGeometry(length, 0.24, 5.48), m.snow, x, y + 0.4, 0).rotation.z = -side * angle;
    for (let i = 1; i <= 6; i++) {
      const gum = part(house, drop, m.bulbColors[i % m.bulbColors.length],
        side * i * 0.47, h + peak * (1 - i * 0.47 / 2.75), 2.95);
      gum.scale.z = 0.72;
    }
    part(house, new THREE.CylinderGeometry(0.16, 0.16, h, 8), m.candy, side * 2.72, h / 2, 2.32);
    for (let floor = 0; floor < floors; floor++) {
      const wy = 1.75 + floor * 3.45;
      if (style !== 'clock' || floor < 2) part(house, pane, m.window, side * 1.58, wy, 2.34);
      for (const dz of [-1.05, 1.05]) {
        part(house, pane, m.window, side * 2.78, wy, dz).rotation.y = side * Math.PI / 2;
      }
    }
  }
  part(house, new THREE.BoxGeometry(5.85, 0.4, 4.95), m.snow, 0, 0.1, 0);
  part(house, new THREE.BoxGeometry(1.25, 2.25, 0.16), trim, 0, 1.18, 2.35);
  part(house, new THREE.TorusGeometry(0.38, 0.09, 6, 14), m.green, 0, 1.65, 2.48);
  part(house, drop, m.red, 0, 1.32, 2.55);
  part(house, drop, m.gold, 0.42, 0.94, 2.48).scale.setScalar(0.62);
  for (let i = -7; i <= 7; i++) {
    part(house, drop, m.snow, i * 0.36, h, 2.36).scale.set(1.15, i % 2 ? 1.3 : 2, 1);
  }

  if (style === 'clock') {
    const cy = h - 1.7;
    part(house, new THREE.CircleGeometry(1.67, 32), m.goldGlow, 0, cy, 2.5);
    part(house, new THREE.TorusGeometry(1.67, 0.18, 8, 32), m.snow, 0, cy, 2.51);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      part(house, new THREE.BoxGeometry(0.09, 0.25, 0.1), m.chocolate,
        Math.sin(a) * 1.32, cy + Math.cos(a) * 1.32, 2.56).rotation.z = -a;
    }
    part(house, new THREE.BoxGeometry(0.13, 1.3, 0.1), m.chocolate, 0, cy + 0.55, 2.6);
    part(house, new THREE.BoxGeometry(0.13, 1, 0.1), m.chocolate, -0.33, cy + 0.2, 2.62).rotation.z = 1.04;
  }
  if (style === 'shop' || style === 'townhouse') {
    const stripe = new THREE.BoxGeometry(0.62, 0.18, 1.55);
    for (let i = -4; i <= 4; i++) {
      const color = i % 2 ? m.snow : trim;
      part(house, stripe, color, i * 0.62, 2.85, 3).rotation.x = 0.34;
      part(house, drop, color, i * 0.62, 2.57, 3.7).scale.set(1.75, 1.65, 1);
    }
    part(house, new THREE.BoxGeometry(4.9, 1.12, 0.95), m.biscuit, 0, 0.62, 3.32);
    for (let i = -4; i <= 4; i++) {
      part(house, new THREE.TorusGeometry(0.26, 0.045, 5, 10, Math.PI), m.snow,
        i * 0.52, 0.96, 3.82).rotation.z = Math.PI;
    }
    part(house, new THREE.BoxGeometry(5.04, 0.15, 1.05), m.snow, 0, 1.24, 3.32);
    for (let i = -4; i <= 4; i++) {
      part(house, drop, [m.red, m.mint, m.gold][(i + 4) % 3], i * 0.53, 1.46, 3.32).scale.setScalar(1.45);
    }
  }
  if (style === 'shop') {
    part(house, new THREE.CircleGeometry(0.92, 24), m.swirl, 0, h + 1.1, 2.35);
    part(house, new THREE.TorusGeometry(0.94, 0.09, 6, 24), m.snow, 0, h + 1.1, 2.38);
  } else {
    const star = cookieStar(style === 'star' ? 1.26 : 0.8);
    star.position.set(0, h + peak * 0.39, 2.42);
    house.add(star);
  }
  return house;
}

export function createCandyDisplay(): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  for (const [x, y, r] of [[-0.9, 4, 1.15], [0.85, 5.65, 1.52]]) {
    part(group, new THREE.CylinderGeometry(0.13, 0.13, y, 8), m.candy, x, y / 2, 0);
    part(group, new THREE.CylinderGeometry(r, r, 0.4, 24), m.red, x, y, 0).rotation.x = Math.PI / 2;
    part(group, new THREE.CircleGeometry(r, 24), m.swirl, x, y, 0.21);
    part(group, new THREE.TorusGeometry(r, 0.1, 6, 24), m.snow, x, y, 0.21);
  }
  return group;
}

export function createLamp(): THREE.Group {
  const m = getMats();
  const lamp = new THREE.Group();
  part(lamp, new THREE.CylinderGeometry(0.1, 0.15, 3, 8), m.chocolate, 0, 1.5, 0);
  part(lamp, new THREE.CylinderGeometry(0.39, 0.28, 0.86, 6), m.goldGlow, 0, 3.35, 0);
  part(lamp, new THREE.ConeGeometry(0.62, 0.65, 6), m.chocolate, 0, 4, 0);
  part(lamp, new THREE.ConeGeometry(0.54, 0.54, 6), m.snow, 0, 4.13, 0);
  part(lamp, new THREE.SphereGeometry(0.16, 8, 6), m.red, 0, 4.4, 0);
  return lamp;
}

export function createVillager(): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const dot = new THREE.SphereGeometry(0.1, 8, 6);
  const limb = new THREE.CapsuleGeometry(0.22, 0.69, 4, 8);
  for (const side of [-1, 1]) {
    const arm = part(group, limb, m.biscuit, side * 0.76, 1.82, 0);
    arm.rotation.z = -side * 1.03;
    part(group, limb, m.biscuit, side * 0.38, 0.5, 0).rotation.z = side * 0.46;
    part(group, new THREE.TorusGeometry(0.22, 0.045, 5, 10), m.snow,
      side * 0.9, 1.9, 0).rotation.set(Math.PI / 2, -side * 1.03, 0, 'YXZ');
    part(group, new THREE.TorusGeometry(0.22, 0.045, 5, 10), m.snow,
      side * 0.46, 0.35, 0).rotation.set(Math.PI / 2, 0, side * 0.46, 'ZXY');
    part(group, dot, m.chocolate, side * 0.26, 2.8, 0.37);
    part(group, dot, m.red, side * 0.46, 2.55, 0.31).scale.set(1.15, 0.85, 0.66);
    part(group, new THREE.ConeGeometry(0.19, 0.36, 8), m.red,
      side * 0.18, 1.98, 0.32).rotation.z = side * Math.PI / 2;
  }
  part(group, new THREE.CapsuleGeometry(0.52, 0.48, 5, 12), m.biscuit, 0, 1.33, 0).scale.z = 0.62;
  part(group, dot, m.mint, 0, 1.5, 0.32);
  part(group, dot, m.red, 0, 1.12, 0.32);
  part(group, dot, m.goldGlow, 0, 1.98, 0.35);
  part(group, new THREE.SphereGeometry(0.77, 18, 12), m.biscuit, 0, 2.64, 0).scale.z = 0.52;
  part(group, new THREE.TorusGeometry(0.66, 0.04, 6, 24), m.snow, 0, 2.64, 0.21);
  part(group, new THREE.TorusGeometry(0.25, 0.05, 6, 12, Math.PI), m.snow, 0, 2.61, 0.4).rotation.z = Math.PI;
  return group;
}

export function createFestoon(stars: boolean): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const bulb = new THREE.SphereGeometry(0.17, 8, 6);
  const points: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    part(group, new THREE.CylinderGeometry(0.17, 0.22, 9, 8), stars ? m.chocolate : m.candy, side * 6.5, 4.5, 0);
    part(group, bulb, m.goldGlow, side * 6.5, 9, 0).scale.setScalar(2);
  }
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.65;
    const y = 7.35 + i * i * 0.014;
    points.push(new THREE.Vector3(x, y, 0));
    if (stars && i % 4 === 0) {
      const star = cookieStar(i === 0 ? 0.88 : 0.58);
      star.position.set(x, y - 0.55, 0);
      group.add(star);
    } else {
      part(group, bulb, stars ? m.goldGlow : m.bulbColors[(10 + i) % 4], x, y - 0.15, 0);
    }
  }
  part(group, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.065, 5), m.green, 0, 0, 0);
  return group;
}

export function createGingerbreadCottage(variant: number): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const v = ((variant % 3) + 3) % 3;
  const w = v === 0 ? 4.4 : v === 1 ? 3.9 : 5.0;
  const h = v === 0 ? 3.1 : v === 1 ? 3.55 : 2.95;
  const d = v === 0 ? 4.0 : v === 1 ? 3.8 : 4.4;

  // Snowy foundation cushion + baked gingerbread body
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.65, 0.42, d + 0.65), m.snow);
  base.position.y = 0.21;
  group.add(base);

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), v === 1 ? m.gingerWarm : m.ginger);
  body.position.y = h * 0.5 + 0.36;
  group.add(body);

  // Thick plush frosted roof with rounded snow-drift eave bolsters
  const roofRadius = Math.max(w, d) * 0.8;
  const roofH = v === 1 ? 2.75 : 2.35;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(roofRadius, roofH, 4), m.snow);
  roof.position.y = h + 0.36 + roofH * 0.5 - 0.14;
  roof.rotation.y = Math.PI * 0.25;
  group.add(roof);

  const eaveY = h + 0.36;
  const frontEave = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, w + 0.15, 4, 8), m.snow);
  frontEave.rotation.z = Math.PI * 0.5;
  frontEave.position.set(0, eaveY, d * 0.5 + 0.16);
  group.add(frontEave);

  for (const sx of [-1, 1]) {
    const sideEave = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, d + 0.15, 4, 8), m.snow);
    sideEave.rotation.x = Math.PI * 0.5;
    sideEave.position.set(sx * (w * 0.5 + 0.16), eaveY, 0);
    group.add(sideEave);
  }

  // Chimney with fluffy snow cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.35, 0.76), m.chocolate);
  chimney.position.set(w * 0.24, h + roofH * 0.55, -d * 0.14);
  group.add(chimney);
  const chimSnow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), m.snow);
  chimSnow.scale.set(1.2, 0.6, 1.2);
  chimSnow.position.set(w * 0.24, h + roofH * 0.55 + 0.72, -d * 0.14);
  group.add(chimSnow);

  // Festive front door & wreath
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.65, 0.14),
    v === 2 ? m.green : m.red
  );
  door.position.set(0, 1.2, d * 0.5 + 0.04);
  group.add(door);

  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 6, 12), m.green);
  wreath.position.set(0, 1.5, d * 0.5 + 0.15);
  group.add(wreath);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.1), m.red);
  bow.position.set(0, 1.22, d * 0.5 + 0.18);
  group.add(bow);

  // Warm golden glowing windows on all road-facing walls
  const winGeo = new THREE.PlaneGeometry(1.0, 1.1);
  const winPositions: Array<[number, number, number, number]> = [
    [-w * 0.29, h * 0.58 + 0.3, d * 0.5 + 0.05, 0],
    [w * 0.29, h * 0.58 + 0.3, d * 0.5 + 0.05, 0],
    [w * 0.5 + 0.05, h * 0.56 + 0.3, -d * 0.18, Math.PI * 0.5],
    [w * 0.5 + 0.05, h * 0.56 + 0.3, d * 0.2, Math.PI * 0.5],
    [-w * 0.5 - 0.05, h * 0.56 + 0.3, -d * 0.18, -Math.PI * 0.5],
    [-w * 0.5 - 0.05, h * 0.56 + 0.3, d * 0.2, -Math.PI * 0.5],
  ];
  for (const [wx, wy, wz, ry] of winPositions) {
    const win = new THREE.Mesh(winGeo, m.window);
    win.position.set(wx, wy, wz);
    win.rotation.y = ry;
    group.add(win);
  }

  // Warm golden & festive fairy-light bulbs tucked beneath eaves
  const bulbGeo = new THREE.SphereGeometry(0.12, 6, 6);
  for (let i = -2; i <= 2; i++) {
    const mat = m.bulbColors[(i + 2 + v) % m.bulbColors.length];
    const bFront = new THREE.Mesh(bulbGeo, mat);
    bFront.position.set(i * (w * 0.22), eaveY - 0.22, d * 0.5 + 0.2);
    group.add(bFront);
    const bSide = new THREE.Mesh(bulbGeo, mat);
    bSide.position.set(w * 0.5 + 0.2, eaveY - 0.22, i * (d * 0.22));
    group.add(bSide);
    const bSideL = new THREE.Mesh(bulbGeo, mat);
    bSideL.position.set(-w * 0.5 - 0.2, eaveY - 0.22, i * (d * 0.22));
    group.add(bSideL);
  }

  return group;
}

export function createChristmasTree(scale = 1): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.1, 7), m.wood);
  trunk.position.y = 0.55;
  group.add(trunk);

  const tiers: Array<[number, number, number]> = [
    [1.65, 1.85, 1.65],
    [1.3, 1.65, 2.7],
    [0.9, 1.45, 3.65],
  ];
  tiers.forEach(([r, th, y], idx) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, th, 8), idx % 2 === 0 ? m.pine : m.pineLight);
    cone.position.y = y;
    group.add(cone);

    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.86, th * 0.42, 8), m.snow);
    snowCap.position.y = y + th * 0.32;
    group.add(snowCap);
  });

  // Glowing ornaments + crisp 3D golden star topper
  const ornGeo = new THREE.SphereGeometry(0.13, 6, 6);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tierR = i % 2 === 0 ? 1.18 : 0.86;
    const ornY = i % 2 === 0 ? 1.75 : 2.85;
    const orn = new THREE.Mesh(ornGeo, m.bulbColors[i % m.bulbColors.length]);
    orn.position.set(Math.cos(a) * tierR, ornY, Math.sin(a) * tierR);
    group.add(orn);
  }

  const star = createStarTopper(0.36);
  star.position.y = 4.62;
  group.add(star);

  group.scale.setScalar(scale);
  return group;
}

export function createSideCandyCane(): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.3, 8), m.candy);
  stem.position.y = 1.15;
  group.add(stem);

  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.16, 8, 12, Math.PI), m.candy);
  hook.position.set(0.38, 2.3, 0);
  group.add(hook);
  return group;
}

export function createSideGiftBox(): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), m.red);
  box.position.y = 0.425;
  group.add(box);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.89, 0.18), m.gold);
  rib1.position.y = 0.43;
  group.add(rib1);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.89, 1.0), m.gold);
  rib2.position.y = 0.43;
  group.add(rib2);
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 6, 10), m.gold);
  bow.position.y = 0.92;
  group.add(bow);
  return group;
}

export function createChocolateArchBridge(): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();
  const spanHalf = 7.4;

  for (const side of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.3, 7.0, 2.8), m.chocolate);
    pier.position.set(side * spanHalf, 3.5, 0);
    group.add(pier);
    const pierSnow = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.45, 3.05), m.snow);
    pierSnow.position.set(side * spanHalf, 7.15, 0);
    group.add(pierSnow);
  }

  const deck = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 2.6, 1.15, 2.9), m.biscuit);
  deck.position.y = 6.75;
  group.add(deck);

  const snowDeck = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 2.9, 0.45, 3.18), m.snow);
  snowDeck.position.y = 7.46;
  group.add(snowDeck);
  const icing = new THREE.TorusGeometry(0.61, 0.09, 5, 12, Math.PI);
  for (let i = 0; i < 14; i++) {
    part(group, icing, m.snow, (i - 6.5) * 1.22, 7.25, 1.5).rotation.z = Math.PI;
  }
  const baker = createVillager();
  baker.position.set(0, 7.59, 0);
  baker.scale.setScalar(1.26);
  group.add(baker);

  const arch = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.42, 8, 18, Math.PI), m.chocolate);
  arch.position.set(0, 0.65, 0);
  arch.scale.set(1.12, 0.95, 1.6);
  group.add(arch);

  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.22, 8, 16), m.green);
  wreath.position.set(0, 6.75, 1.55);
  group.add(wreath);
  const bow = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.35, 0.24), m.red);
  bow.position.set(0, 5.95, 1.62);
  group.add(bow);

  const bulbGeo = new THREE.SphereGeometry(0.16, 6, 6);
  for (let i = -5; i <= 5; i++) {
    const bulb = new THREE.Mesh(bulbGeo, m.bulbColors[(i + 5) % m.bulbColors.length]);
    bulb.position.set(i * 1.35, 6.18, 1.52);
    group.add(bulb);
  }
  return group;
}

export function createVillageSkylineVista(): THREE.Group {
  const m = getMats();
  const group = new THREE.Group();

  // Giant glittering Village Square Christmas Tree with crisp star & tight warm sparkle halo
  const heroTree = createChristmasTree(4.3);
  heroTree.position.set(-1.5, 0, -3);
  group.add(heroTree);

  const starGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getSnowSpriteTexture(),
      color: 0xffd966,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  starGlow.position.set(-1.5, 4.62 * 4.3, -3);
  starGlow.scale.set(5.2, 5.2, 1);
  group.add(starGlow);

  // Whimsical Gingerbread Clocktower / Candy Spire
  const spire = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5.4, 14.5, 5.4), m.gingerWarm);
  tower.position.y = 7.25;
  spire.add(tower);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.7, 9.0, 4), m.snow);
  roof.position.y = 18.8;
  roof.rotation.y = Math.PI * 0.25;
  spire.add(roof);
  const finial = createStarTopper(1.1);
  finial.position.y = 23.8;
  spire.add(finial);
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.35, 16), m.window);
  clockFace.rotation.x = Math.PI * 0.5;
  clockFace.position.set(0, 11.8, 2.8);
  spire.add(clockFace);
  spire.position.set(13, 0, -7);
  group.add(spire);

  // Rich valley cluster of 10 glowing gingerbread cottages + cozy trees
  const layout: Array<[number, number, number, number]> = [
    [-38, 0, 5, 1.55],
    [-29, 0, 1, 1.75],
    [-21, 0, 6, 1.5],
    [-14, 0, 2, 1.85],
    [-8, 0, 7, 1.38],
    [6, 0, 6, 1.48],
    [11, 0, 2, 1.65],
    [21, 0, 5, 1.8],
    [30, 0, 1, 1.6],
    [39, 0, 6, 1.5],
  ];
  layout.forEach(([x, y, z, s], idx) => {
    const c = createGingerbreadCottage(idx);
    c.position.set(x, y, z);
    c.scale.setScalar(s);
    c.rotation.y = x < 0 ? 0.25 : -0.25;
    group.add(c);
  });

  for (const [tx, tz, ts] of [
    [-25, -4, 2.2],
    [-11, -5, 2.4],
    [8, -5, 2.3],
    [25, -4, 2.1],
  ]) {
    const tree = createChristmasTree(ts);
    tree.position.set(tx, 0, tz);
    group.add(tree);
  }

  return group;
}
