import * as THREE from 'three';
import type { GameSnapshot } from '../types';
import { getTrackCurvePos, LANE_WIDTH, SLOPE_GRADE } from '../game/constants';
import {
  getSnowRoadTexture,
  getSnowSpriteTexture,
  getWoodSlatTexture,
} from './textures';
import {
  createChocolateArchBridge,
  createChristmasTree,
  createGingerbreadCottage,
  createSideCandyCane,
  createSideGiftBox,
  createVillageSkylineVista,
} from './props';

const TRACK_Z_START = 18;
const TRACK_Z_END = -175;
const TRACK_SEGMENTS = 60;
const ROAD_HALF_W = LANE_WIDTH * 1.86; // 5.58 -> total 11.16
const BANK_OUTER_W = 42;

interface PooledProp {
  mesh: THREE.Object3D;
  offsetX: number;
  baseSlot: number;
  spacing: number;
  span: number;
}

function trackPos(z: number, curveOffset: number): { xOffset: number; yOffset: number } {
  if (z > 0) return { xOffset: 0, yOffset: z * SLOPE_GRADE };
  return getTrackCurvePos(z, curveOffset);
}

function createSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#0a2468');
  g.addColorStop(0.38, '#1d55b8');
  g.addColorStop(0.62, '#6fa0e8');
  g.addColorStop(1.0, '#2a4e99');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRibbon(width: number, xCenter: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  const count = (TRACK_SEGMENTS + 1) * 2;
  const pos = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const idx: number[] = [];

  for (let i = 0; i <= TRACK_SEGMENTS; i++) {
    const t = i / TRACK_SEGMENTS;
    const z = TRACK_Z_START + (TRACK_Z_END - TRACK_Z_START) * t;
    const v = i * 2;
    pos[v * 3] = xCenter - width * 0.5;
    pos[v * 3 + 2] = z;
    pos[(v + 1) * 3] = xCenter + width * 0.5;
    pos[(v + 1) * 3 + 2] = z;
    uv[v * 2] = 0;
    uv[v * 2 + 1] = t * 18;
    uv[(v + 1) * 2] = 1;
    uv[(v + 1) * 2 + 1] = t * 18;
    if (i < TRACK_SEGMENTS) {
      idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function createFenceSegment(woodMat: THREE.Material, snowMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.24, 1.25, 0.24);
  for (const pz of [-4.2, 0, 4.2]) {
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(0, 0.62, pz);
    g.add(post);
  }
  for (const ry of [0.45, 0.96]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 11.2), woodMat);
    rail.position.set(0, ry, 0);
    g.add(rail);
  }
  const snowCap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 11.3), snowMat);
  snowCap.position.set(0, 1.1, 0);
  g.add(snowCap);
  return g;
}

export class VillageEnvironment {
  private readonly roadMesh: THREE.Mesh;
  private readonly leftBank: THREE.Mesh;
  private readonly rightBank: THREE.Mesh;
  private readonly roadTex: THREE.CanvasTexture;
  private readonly props: PooledProp[] = [];
  private readonly bridges: Array<{ mesh: THREE.Group; slot: number }> = [];
  private readonly vista: THREE.Group;
  private readonly snowPoints: THREE.Points;
  private readonly snowVel: Float32Array;
  private readonly starsMat: THREE.PointsMaterial;
  private readonly camTarget = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3(0, 5.6, 8.6);
  private readonly desiredCamPos = new THREE.Vector3();
  private duckCamBlend = 0;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    scene.background = new THREE.Color(0x163d94);
    scene.fog = new THREE.FogExp2(0x2e5aa8, 0.0042);

    // Bright luminous moonlit + warm village lighting
    const hemi = new THREE.HemisphereLight(0x8bb8ff, 0xdceaff, 1.22);
    scene.add(hemi);

    const moonLight = new THREE.DirectionalLight(0xeef6ff, 1.4);
    moonLight.position.set(-28, 48, 22);
    scene.add(moonLight);

    const warmFill = new THREE.DirectionalLight(0xffad42, 0.95);
    warmFill.position.set(22, 14, -36);
    scene.add(warmFill);

    // Sky dome + twinkling stars + seamless full moon + soft flanking clouds
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 24, 16),
      new THREE.MeshBasicMaterial({ map: createSkyTexture(), side: THREE.BackSide, fog: false })
    );
    scene.add(sky);

    const starPos = new Float32Array(320 * 3);
    for (let i = 0; i < 320; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.random() * Math.PI * 0.44;
      const r = 235;
      starPos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      starPos[i * 3 + 1] = Math.cos(ph) * r + 6;
      starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starsMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 1.5,
      transparent: true,
      opacity: 0.92,
      fog: false,
    });
    scene.add(new THREE.Points(starGeo, this.starsMat));

    // Seamless glowing full moon in open upper-left-center sky (clear of HUD buttons)
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff7d6, fog: false })
    );
    moon.position.set(-14, 39, -158);
    scene.add(moon);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getSnowSpriteTexture(),
        color: 0xffe184,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    moonHalo.position.set(-14, 39, -159);
    moonHalo.scale.set(29, 29, 1);
    scene.add(moonHalo);

    // Soft lower clouds flanking the moon (never slicing across the moon disc)
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0x9ec0f8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      fog: false,
    });
    for (const [cx, cy, cz, sx] of [
      [-68, 28, -172, 24],
      [-42, 22, -176, 19],
      [34, 34, -172, 25],
      [74, 26, -168, 22],
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cloudMat);
      puff.position.set(cx, cy, cz);
      puff.scale.set(sx, sx * 0.26, sx * 0.32);
      scene.add(puff);
    }

    // Multi-layered wider, lower picturesque snow-capped alpine mountain ridge
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x2b54a3, roughness: 0.85, fog: false });
    const mtnBackMat = new THREE.MeshStandardMaterial({ color: 0x3561b4, roughness: 0.88, fog: false });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd8e8ff, roughness: 0.62, fog: false });

    const ridgeLayers = [
      { count: 16, radiusMin: 192, baseY: -30, hMin: 30, hSpan: 14, wMin: 24, wSpan: 8, mat: mtnBackMat },
      { count: 14, radiusMin: 168, baseY: -30, hMin: 24, hSpan: 12, wMin: 18, wSpan: 10, mat: mtnMat },
    ];
    for (const layer of ridgeLayers) {
      for (let i = 0; i < layer.count; i++) {
        const a = -Math.PI * 0.94 + (i / (layer.count - 1)) * Math.PI * 0.88;
        const r = layer.radiusMin + (i % 3) * 8;
        const h = layer.hMin + ((i * 7) % 5) * (layer.hSpan / 4);
        const rad = layer.wMin + ((i * 5) % 4) * (layer.wSpan / 3);
        const mx = Math.cos(a) * r;
        const mz = Math.sin(a) * r;

        const mtn = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), layer.mat);
        mtn.position.set(mx, layer.baseY + h * 0.5, mz);
        mtn.rotation.y = i * 0.6;
        scene.add(mtn);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.48, h * 0.45, 6), capMat);
        cap.position.set(mx, layer.baseY + h * 0.785, mz);
        cap.rotation.y = i * 0.6;
        scene.add(cap);
      }
    }

    // Curved downhill snow road + wide rolling flanking snowbanks
    this.roadTex = getSnowRoadTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      roughness: 0.52,
      metalness: 0.05,
    });
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xdbe9ff,
      roughness: 0.7,
      emissive: 0x203b70,
      emissiveIntensity: 0.14,
    });
    this.roadMesh = createRibbon(ROAD_HALF_W * 2, 0, roadMat);
    this.leftBank = createRibbon(BANK_OUTER_W, -(ROAD_HALF_W + BANK_OUTER_W * 0.5), bankMat);
    this.rightBank = createRibbon(BANK_OUTER_W, ROAD_HALF_W + BANK_OUTER_W * 0.5, bankMat);
    scene.add(this.roadMesh, this.leftBank, this.rightBank);

    // Pooled wooden snow-topped fences + candy canes & gift boxes
    const woodMat = new THREE.MeshStandardMaterial({ map: getWoodSlatTexture(), roughness: 0.8 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.55 });
    const fenceSpacing = 11.2;
    const fenceCount = 17;
    for (let i = 0; i < fenceCount; i++) {
      for (const side of [-1, 1] as const) {
        const seg = createFenceSegment(woodMat, snowMat);
        if (i % 3 === 0) {
          const cane = createSideCandyCane();
          cane.position.set(side * 0.85, 0, -1.5);
          cane.rotation.y = side === -1 ? 0.3 : Math.PI - 0.3;
          seg.add(cane);
        } else if (i % 3 === 1) {
          const gift = createSideGiftBox();
          gift.position.set(side * 0.9, 0, 1.2);
          gift.rotation.y = i * 0.5;
          seg.add(gift);
        }
        scene.add(seg);
        this.props.push({
          mesh: seg,
          offsetX: side * (ROAD_HALF_W + 0.16),
          baseSlot: i,
          spacing: fenceSpacing,
          span: fenceCount * fenceSpacing,
        });
      }
    }

    // Primary inner village tier: lush glowing gingerbread cottages & decorated Christmas trees
    const innerSpacing = 10.5;
    const innerCount = 18;
    for (let i = 0; i < innerCount; i++) {
      for (const side of [-1, 1] as const) {
        const isCottage = (i + (side === 1 ? 1 : 0)) % 3 !== 2;
        const mesh = isCottage
          ? createGingerbreadCottage(i + (side === 1 ? 2 : 0))
          : createChristmasTree(1.1 + (i % 3) * 0.22);
        mesh.rotation.y = side === -1 ? Math.PI * 0.36 : -Math.PI * 0.36;
        scene.add(mesh);
        this.props.push({
          mesh,
          offsetX: side * (isCottage ? 10.6 + (i % 3) * 0.9 : 8.9 + (i % 2) * 0.9),
          baseSlot: i,
          spacing: innerSpacing,
          span: innerCount * innerSpacing,
        });
      }
    }

    // Second outer village tier on elevated snowbanks for rich widescreen village depth
    const outerSpacing = 13.5;
    const outerCount = 14;
    for (let i = 0; i < outerCount; i++) {
      for (const side of [-1, 1] as const) {
        const isCottage = (i + (side === 1 ? 0 : 1)) % 2 === 0;
        const mesh = isCottage
          ? createGingerbreadCottage(i + 1)
          : createChristmasTree(1.35 + (i % 3) * 0.25);
        mesh.scale.multiplyScalar(isCottage ? 1.12 : 1.0);
        mesh.rotation.y = side === -1 ? Math.PI * 0.28 : -Math.PI * 0.28;
        scene.add(mesh);
        this.props.push({
          mesh,
          offsetX: side * (18.8 + ((i * 3) % 4) * 1.65),
          baseSlot: i + 0.45,
          spacing: outerSpacing,
          span: outerCount * outerSpacing,
        });
      }
    }

    // Periodic Chocolate & Gingerbread Arch Bridges
    for (let i = 0; i < 2; i++) {
      const bridge = createChocolateArchBridge();
      scene.add(bridge);
      this.bridges.push({ mesh: bridge, slot: i });
    }

    // Distant Downhill Village Skyline Vista
    this.vista = createVillageSkylineVista();
    scene.add(this.vista);

    // 450 falling snowflakes
    const snowCount = 450;
    const sPos = new Float32Array(snowCount * 3);
    this.snowVel = new Float32Array(snowCount);
    for (let i = 0; i < snowCount; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 70;
      sPos[i * 3 + 1] = Math.random() * 34 - 10;
      sPos[i * 3 + 2] = Math.random() * -130 + 16;
      this.snowVel[i] = 2.6 + Math.random() * 2.4;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.snowPoints = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({
        map: getSnowSpriteTexture(),
        color: 0xffffff,
        size: 0.46,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    scene.add(this.snowPoints);
  }

  private deformRibbon(mesh: THREE.Mesh, width: number, xCenter: number, curveOffset: number, bankTilt: number): void {
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= TRACK_SEGMENTS; i++) {
      const t = i / TRACK_SEGMENTS;
      const z = TRACK_Z_START + (TRACK_Z_END - TRACK_Z_START) * t;
      const { xOffset, yOffset } = trackPos(z, curveOffset);
      const v = i * 2;
      const lx = xCenter - width * 0.5;
      const rx = xCenter + width * 0.5;
      const leftLift = bankTilt < 0 ? Math.abs(lx) * 0.08 : 0;
      const rightLift = bankTilt > 0 ? Math.abs(rx) * 0.08 : 0;
      pos.setXYZ(v, lx + xOffset, yOffset + leftLift, z);
      pos.setXYZ(v + 1, rx + xOffset, yOffset + rightLift, z);
    }
    pos.needsUpdate = true;
  }

  update(dt: number, snapshot: GameSnapshot): void {
    this.elapsed += dt;
    const curve = snapshot.trackCurveOffset;
    const dist = snapshot.distance;

    // Deform curved downhill road & snowbanks + scroll road texture
    this.deformRibbon(this.roadMesh, ROAD_HALF_W * 2, 0, curve, 0);
    this.deformRibbon(this.leftBank, BANK_OUTER_W, -(ROAD_HALF_W + BANK_OUTER_W * 0.5), curve, -1);
    this.deformRibbon(this.rightBank, BANK_OUTER_W, ROAD_HALF_W + BANK_OUTER_W * 0.5, curve, 1);
    // Sync snow track UV 1:1 with world distance (18 repeats across 193 units)
    this.roadTex.offset.y = (dist * (18 / (TRACK_Z_START - TRACK_Z_END))) % 1;

    // Advance pooled fences, inner cottages, and outer village tier TOWARD the player (+Z) as distance increases
    for (const p of this.props) {
      const raw = ((dist + p.baseSlot * p.spacing) % p.span + p.span) % p.span;
      const z = TRACK_Z_START - p.span + raw;
      const { xOffset, yOffset } = trackPos(z, curve);
      const bankLift = Math.max(0, Math.abs(p.offsetX) - ROAD_HALF_W) * 0.075;
      p.mesh.position.set(xOffset + p.offsetX, yOffset + bankLift, z);
      p.mesh.rotation.x = -SLOPE_GRADE * 0.55;
    }

    // Advance grand overhead chocolate arch bridges TOWARD the player (+Z) every 95m
    // Hide right after sled clears underneath (z > 1.2) so bridges never clip the chase camera at z = 8.6
    const bridgeSpacing = 95;
    const bridgeSpan = bridgeSpacing * this.bridges.length;
    for (const b of this.bridges) {
      const raw = ((dist + b.slot * bridgeSpacing + 145) % bridgeSpan + bridgeSpan) % bridgeSpan;
      const z = TRACK_Z_START - bridgeSpan + raw;
      b.mesh.visible = z <= 1.2;
      if (b.mesh.visible) {
        const { xOffset, yOffset } = trackPos(z, curve);
        b.mesh.position.set(xOffset, yOffset, z);
        b.mesh.rotation.x = -SLOPE_GRADE * 0.4;
      }
    }

    // Distant downhill village skyline vista approaches subtly as zone.progress advances
    const vistaZ = -152 + snapshot.zone.progress * 18;
    const vPos = trackPos(vistaZ, curve);
    this.vista.position.set(vPos.xOffset, vPos.yOffset - 2.5, vistaZ);
    this.vista.scale.setScalar(0.95 + snapshot.zone.progress * 0.18);

    // Twinkle stars & animate falling snowflakes
    this.starsMat.opacity = 0.78 + Math.sin(this.elapsed * 2.4) * 0.16;
    const sPos = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
    const speedZ = snapshot.phase === 'playing' ? snapshot.speed * 0.45 : 3;
    for (let i = 0; i < this.snowVel.length; i++) {
      let y = sPos.getY(i) - this.snowVel[i] * dt;
      let z = sPos.getZ(i) + speedZ * dt;
      const x = sPos.getX(i) + Math.sin(this.elapsed + i) * 0.55 * dt;
      if (y < -22) y = 22;
      if (z > 18) z = -114;
      sPos.setXYZ(i, x, y, z);
    }
    sPos.needsUpdate = true;
  }

  setupCamera(camera: THREE.PerspectiveCamera, snapshot: GameSnapshot): void {
    const curveAhead = getTrackCurvePos(-28, snapshot.trackCurveOffset).xOffset * 0.55;
    if (snapshot.phase === 'title') {
      const sway = Math.sin(this.elapsed * 0.65) * 1.15;
      this.camPos.set(sway, 4.65, 7.6);
      this.camTarget.set(curveAhead * 0.45, -2.4, -26);
    } else {
      const duckTarget = snapshot.player.isDucking ? 1 : 0;
      this.duckCamBlend += (duckTarget - this.duckCamBlend) * 0.22;
      const targetX = snapshot.player.x * 0.48;
      const targetY = 5.6 + snapshot.player.y * 0.42 - this.duckCamBlend * 1.45;
      const targetZ = 8.6 - this.duckCamBlend * 0.45;
      this.desiredCamPos.set(targetX, targetY, targetZ);
      this.camPos.lerp(this.desiredCamPos, 0.2);
      this.camTarget.set(
        snapshot.player.x * 0.35 + curveAhead,
        -3.4 - this.duckCamBlend * 0.85,
        -28
      );
    }
    camera.position.copy(this.camPos);
    camera.lookAt(this.camTarget);
  }
}
