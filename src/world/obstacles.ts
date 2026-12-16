import * as THREE from 'three';
import type {
  CollectibleKind,
  GameSnapshot,
  ObstacleEntity,
  ObstacleKind,
} from '../types';
import { getTrackCurvePos, laneToX } from '../game/constants';
import {
  getCandyCaneTexture,
  getChocolateTexture,
  getGingerbreadTexture,
  getGlowingWindowTexture,
  getGoldCoinTexture,
  getLollipopSwirlTexture,
  getSnowSpriteTexture,
  getWoodSlatTexture,
} from './textures';

interface BurstParticle {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class WorldEntityRenderer {
  private readonly root = new THREE.Group();
  private readonly obstacleMeshes = new Map<number, THREE.Group>();
  private readonly collectibleMeshes = new Map<number, THREE.Group>();
  private readonly bursts: BurstParticle[] = [];

  // Shared materials for zero-stall 60fps rendering
  private readonly woodMat: THREE.MeshStandardMaterial;
  private readonly snowMat: THREE.MeshStandardMaterial;
  private readonly candyMat: THREE.MeshStandardMaterial;
  private readonly chocoMat: THREE.MeshStandardMaterial;
  private readonly gingerbreadMat: THREE.MeshStandardMaterial;
  private readonly windowMat: THREE.MeshBasicMaterial;
  private readonly lollipopMat: THREE.MeshStandardMaterial;
  private readonly goldCoinFaceMat: THREE.MeshStandardMaterial;
  private readonly goldRimMat: THREE.MeshStandardMaterial;
  private readonly redMat: THREE.MeshStandardMaterial;
  private readonly greenMat: THREE.MeshStandardMaterial;
  private readonly goldMat: THREE.MeshStandardMaterial;
  private readonly coalMat: THREE.MeshStandardMaterial;
  private readonly orangeMat: THREE.MeshStandardMaterial;
  private readonly pineMat: THREE.MeshStandardMaterial;
  private readonly cyanGlowMat: THREE.MeshStandardMaterial;
  private readonly bulbWarmMat: THREE.MeshBasicMaterial;
  private readonly spriteTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene) {
    scene.add(this.root);

    this.woodMat = new THREE.MeshStandardMaterial({ map: getWoodSlatTexture(), roughness: 0.72 });
    this.snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.55 });
    this.candyMat = new THREE.MeshStandardMaterial({ map: getCandyCaneTexture(), roughness: 0.3 });
    this.chocoMat = new THREE.MeshStandardMaterial({ map: getChocolateTexture(), roughness: 0.65 });
    this.gingerbreadMat = new THREE.MeshStandardMaterial({
      map: getGingerbreadTexture(),
      roughness: 0.68,
    });
    this.windowMat = new THREE.MeshBasicMaterial({ map: getGlowingWindowTexture(), transparent: true });
    this.lollipopMat = new THREE.MeshStandardMaterial({
      map: getLollipopSwirlTexture(),
      roughness: 0.22,
    });
    this.goldCoinFaceMat = new THREE.MeshStandardMaterial({
      map: getGoldCoinTexture(),
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      metalness: 0.55,
      roughness: 0.25,
    });
    this.goldRimMat = new THREE.MeshStandardMaterial({
      color: 0xffd53b,
      emissive: 0xb45309,
      emissiveIntensity: 0.3,
      metalness: 0.7,
      roughness: 0.22,
    });
    this.redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    this.greenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42 });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.45,
      metalness: 0.55,
      roughness: 0.25,
    });
    this.coalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    this.orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    this.pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.72 });
    this.cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.8,
      roughness: 0.15,
      metalness: 0.3,
    });
    this.bulbWarmMat = new THREE.MeshBasicMaterial({ color: 0xffe97d });
    this.spriteTex = getSnowSpriteTexture();
  }

  public spawnBurst(x: number, y: number, z: number, color: number): void {
    const count = 10;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        x + Math.cos(angle) * 0.42,
        y + 0.35 + Math.random() * 0.2,
        z - 0.15
      );
      sprite.scale.setScalar(0.24 + Math.random() * 0.12);
      this.root.add(sprite);

      const spd = 3.8 + Math.random() * 3.4;
      this.bursts.push({
        mesh: sprite,
        vx: Math.cos(angle) * spd,
        vy: 2.6 + Math.random() * 3.2,
        vz: Math.sin(angle) * spd * 0.45,
        life: 0.38,
        maxLife: 0.38,
      });
    }
  }

  public update(dt: number, snapshot: GameSnapshot): void {
    const { obstacles, collectibles, trackCurveOffset, slopePitch, runTime } = snapshot;

    // 1. Sync obstacles
    const activeObsIds = new Set<number>();
    for (const obs of obstacles) {
      if (obs.hit) continue;
      activeObsIds.add(obs.id);
      let group = this.obstacleMeshes.get(obs.id);
      // A fresh run can reuse preview IDs for a different obstacle or pickup.
      if (group?.name !== obs.kind) {
        if (group) this.root.remove(group);
        group = this.createObstacleMesh(obs);
        group.name = obs.kind;
        this.obstacleMeshes.set(obs.id, group);
        this.root.add(group);
      }
      const curve = getTrackCurvePos(obs.z, trackCurveOffset);
      group.position.set(laneToX(obs.lane) + curve.xOffset, curve.yOffset, obs.z);
      group.rotation.x = slopePitch * 0.75;
    }

    for (const [id, group] of this.obstacleMeshes) {
      if (!activeObsIds.has(id)) {
        this.root.remove(group);
        this.obstacleMeshes.delete(id);
      }
    }

    // 2. Sync collectibles
    const activeColIds = new Set<number>();
    for (const col of collectibles) {
      if (col.collected) continue;
      activeColIds.add(col.id);
      let group = this.collectibleMeshes.get(col.id);
      if (group?.name !== col.kind) {
        if (group) this.root.remove(group);
        group = this.createCollectibleMesh(col.kind);
        group.name = col.kind;
        this.collectibleMeshes.set(col.id, group);
        this.root.add(group);
      }
      const curve = getTrackCurvePos(col.z, trackCurveOffset);
      const bob = Math.sin(runTime * 4.5 + col.bobPhase) * 0.14;
      group.position.set(col.x + curve.xOffset, col.y + curve.yOffset + bob, col.z);
      group.rotation.y = runTime * (col.kind === 'coin' ? 3.2 : 2.5) + col.bobPhase;
    }

    for (const [id, group] of this.collectibleMeshes) {
      if (!activeColIds.has(id)) {
        this.root.remove(group);
        this.collectibleMeshes.delete(id);
      }
    }

    // 3. Update sparkle bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.root.remove(b.mesh);
        b.mesh.material.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      b.vy -= 7.5 * dt;
      const alpha = b.life / b.maxLife;
      b.mesh.material.opacity = alpha * 0.72;
      b.mesh.scale.setScalar(0.1 + alpha * 0.22);
    }
  }

  private createObstacleMesh(obs: ObstacleEntity): THREE.Group {
    const g = new THREE.Group();
    const kind: ObstacleKind = obs.kind;

    switch (kind) {
      case 'fence': {
        for (const px of [-0.95, 0, 0.95]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 0.18), this.woodMat);
          post.position.set(px, 0.52, 0);
          post.castShadow = true;
          g.add(post);
        }
        for (const ry of [0.38, 0.78]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.15, 0.12), this.woodMat);
          rail.position.set(0, ry, 0.04);
          g.add(rail);
        }
        const snowCap = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 0.24), this.snowMat);
        snowCap.position.set(0, 1.04, 0);
        g.add(snowCap);
        break;
      }

      case 'candy_barrier': {
        for (const px of [-1.02, 1.02]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.13, 0.15, 1.05, 12),
            this.candyMat
          );
          post.position.set(px, 0.52, 0);
          post.castShadow = true;
          g.add(post);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), this.redMat);
          cap.position.set(px, 1.06, 0);
          g.add(cap);
        }
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 2.26, 12),
          this.candyMat
        );
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.76, 0);
        bar.castShadow = true;
        g.add(bar);
        break;
      }

      case 'gift_stack': {
        const boxes: Array<[number, number, number, number, number, number, THREE.MeshStandardMaterial]> = [
          [-0.55, 0.45, 0, 0.95, 0.9, 0.95, this.redMat],
          [0.52, 0.4, 0.08, 0.86, 0.8, 0.86, this.greenMat],
          [0.02, 0.92, -0.05, 0.7, 0.56, 0.7, this.goldMat],
        ];
        for (const [x, y, z, w, h, d, mat] of boxes) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          box.position.set(x, y, z);
          box.castShadow = true;
          g.add(box);
          const ribMat = mat === this.goldMat ? this.redMat : this.goldMat;
          const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.04, 0.12), ribMat);
          rib1.position.set(x, y, z);
          g.add(rib1);
          const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, h + 0.04, d + 0.04), ribMat);
          rib2.position.set(x, y, z);
          g.add(rib2);
        }
        break;
      }

      case 'overhead_arch': {
        // Twin chocolate-brick side pillars leaving 0..1.35 completely OPEN underneath!
        for (const px of [-1.22, 1.22]) {
          const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.05, 0.48), this.chocoMat);
          pillar.position.set(px, 1.52, 0);
          pillar.castShadow = true;
          g.add(pillar);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(2.85, 1.25, 0.65), this.gingerbreadMat);
        beam.position.set(0, 2.22, 0);
        beam.castShadow = true;
        g.add(beam);
        const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.24, 0.78), this.snowMat);
        roofSnow.position.set(0, 2.9, 0);
        g.add(roofSnow);
        // White icicles + warm glowing fairy bulbs along bottom lip
        for (let i = -4; i <= 4; i++) {
          const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), this.snowMat);
          icicle.rotation.x = Math.PI;
          icicle.position.set(i * 0.28, 1.48, 0.3);
          g.add(icicle);
          if (i % 2 === 0) {
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), this.bulbWarmMat);
            bulb.position.set(i * 0.28, 1.72, 0.36);
            g.add(bulb);
          }
        }
        break;
      }

      case 'candy_gate': {
        for (const px of [-1.22, 1.22]) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.18, 2.95, 12),
            this.candyMat
          );
          post.position.set(px, 1.47, 0);
          post.castShadow = true;
          g.add(post);
        }
        const banner = new THREE.Mesh(new THREE.BoxGeometry(2.74, 1.15, 0.32), this.redMat);
        banner.position.set(0, 2.15, 0);
        banner.castShadow = true;
        g.add(banner);
        const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, 0.38), this.goldMat);
        goldTrim.position.set(0, 2.74, 0);
        g.add(goldTrim);
        for (let i = -4; i <= 4; i++) {
          const scallop = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), this.snowMat);
          scallop.position.set(i * 0.29, 1.56, 0.12);
          g.add(scallop);
        }
        break;
      }

      case 'snowman': {
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 14), this.snowMat);
        b1.position.y = 0.72;
        b1.castShadow = true;
        g.add(b1);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 12), this.snowMat);
        b2.position.y = 1.66;
        b2.castShadow = true;
        g.add(b2);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), this.snowMat);
        head.position.y = 2.36;
        g.add(head);

        // Scarf, buttons, eyes, carrot nose, top hat, twig arms
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.09, 8, 18), this.redMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.y = 2.04;
        g.add(scarf);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 14), this.coalMat);
        brim.position.y = 2.7;
        g.add(brim);
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.48, 14), this.coalMat);
        crown.position.y = 2.96;
        g.add(crown);
        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.325, 0.1, 14), this.redMat);
        ribbon.position.y = 2.78;
        g.add(ribbon);
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 8), this.orangeMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(0, 2.35, 0.46);
        g.add(nose);
        for (const side of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), this.coalMat);
          eye.position.set(side * 0.14, 2.46, 0.34);
          g.add(eye);
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 6), this.woodMat);
          arm.position.set(side * 0.78, 1.78, 0);
          arm.rotation.z = side * -1.1;
          g.add(arm);
        }
        for (const by of [1.45, 1.72]) {
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this.coalMat);
          btn.position.set(0, by, 0.54);
          g.add(btn);
        }
        break;
      }

      case 'mini_cottage': {
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.05, 2.3), this.gingerbreadMat);
        body.position.y = 1.02;
        body.castShadow = true;
        g.add(body);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.78, 1.35, 4), this.snowMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 2.68;
        roof.castShadow = true;
        g.add(roof);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), this.windowMat);
        win.position.set(0, 1.05, 1.17);
        g.add(win);
        const awning = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.2, 0.62), this.candyMat);
        awning.position.set(0, 1.82, 1.25);
        awning.rotation.x = 0.28;
        g.add(awning);
        break;
      }

      case 'giant_lollipop': {
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.12, 2.1, 10),
          this.candyMat
        );
        stick.position.y = 1.05;
        stick.castShadow = true;
        g.add(stick);
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 0.95, 0.28, 22),
          this.lollipopMat
        );
        disc.rotation.x = Math.PI / 2;
        disc.position.y = 2.55;
        disc.castShadow = true;
        g.add(disc);
        const bow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.26), this.redMat);
        bow.position.set(0, 1.62, 0.12);
        g.add(bow);
        break;
      }

      case 'snow_tree': {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.85, 8), this.woodMat);
        trunk.position.y = 0.42;
        g.add(trunk);
        const tiers: Array<[number, number, number]> = [
          [1.22, 1.35, 1.35],
          [0.95, 1.15, 2.18],
          [0.64, 0.95, 2.92],
        ];
        for (const [r, h, y] of tiers) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), this.pineMat);
          cone.position.y = y;
          cone.castShadow = true;
          g.add(cone);
          const frost = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, h * 0.45, 10), this.snowMat);
          frost.position.y = y + h * 0.28;
          g.add(frost);
        }
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), this.goldMat);
        star.position.y = 3.55;
        g.add(star);
        const ornamentMats = [this.redMat, this.goldMat, this.cyanGlowMat];
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.11, 8, 8),
            ornamentMats[i % ornamentMats.length]
          );
          orb.position.set(Math.cos(ang) * 0.78, 1.45 + (i % 2) * 0.7, Math.sin(ang) * 0.78);
          g.add(orb);
        }
        break;
      }
    }

    return g;
  }

  private createCollectibleMesh(kind: CollectibleKind): THREE.Group {
    const g = new THREE.Group();

    switch (kind) {
      case 'coin': {
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.56, 0.14, 22),
          [this.goldRimMat, this.goldCoinFaceMat, this.goldCoinFaceMat]
        );
        coin.rotation.x = Math.PI / 2;
        g.add(coin);
        break;
      }

      case 'candy_cane': {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 10), this.candyMat);
        g.add(stem);
        const hook = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.1, 8, 14, Math.PI),
          this.candyMat
        );
        hook.position.set(0.24, 0.5, 0);
        g.add(hook);
        break;
      }

      case 'peppermint': {
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 0.5, 0.18, 20),
          this.lollipopMat
        );
        disc.rotation.x = Math.PI / 2;
        g.add(disc);
        break;
      }

      case 'magnet_pickup': {
        const uArc = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.11, 10, 18, Math.PI),
          this.redMat
        );
        uArc.rotation.z = Math.PI;
        uArc.position.y = -0.05;
        g.add(uArc);
        for (const sx of [-0.32, 0.32]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 0.2), this.redMat);
          leg.position.set(sx, 0.12, 0);
          g.add(leg);
          const tip = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.21), this.snowMat);
          tip.position.set(sx, 0.32, 0);
          g.add(tip);
        }
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.055, 8, 24), this.cyanGlowMat);
        g.add(halo);
        break;
      }

      case 'shield_pickup': {
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), this.cyanGlowMat);
        crystal.scale.set(1, 1.25, 0.65);
        g.add(crystal);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 8, 24), this.snowMat);
        g.add(halo);
        break;
      }

      case 'multiplier_pickup': {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), this.goldMat);
        g.add(star);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.06, 8, 24), this.goldMat);
        g.add(halo);
        break;
      }
    }

    return g;
  }
}
