import * as THREE from 'three';
import type { GameSnapshot } from '../types';
import { getSnowSpriteTexture, getWoodSlatTexture } from './textures';

interface SprayParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const SPRAY_COUNT = 112;

export class GingerbreadSledCharacter {
  public readonly group = new THREE.Group();

  private readonly sledPivot = new THREE.Group();
  private readonly cookieRig = new THREE.Group();
  private readonly upperBodyGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly hatGroup = new THREE.Group();
  private readonly hatTipGroup = new THREE.Group();
  private readonly wavingArm = new THREE.Group();
  private readonly scarfTailLeft = new THREE.Group();
  private readonly scarfTailRight = new THREE.Group();

  private readonly shieldDome: THREE.Mesh;
  private readonly magnetRing: THREE.Mesh;
  private readonly multiplierRing: THREE.Mesh;

  private readonly sprayParticles: SprayParticle[] = [];
  private readonly sprayPositions = new Float32Array(SPRAY_COUNT * 3);
  private readonly sprayGeometry = new THREE.BufferGeometry();
  private readonly sprayPoints: THREE.Points;
  private spraySpawnAcc = 0;

  private duckBlend = 0;
  private wasJumping = false;
  private wasDucking = false;

  constructor() {
    this.group.add(this.sledPivot);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3, 4.4),
      new THREE.MeshBasicMaterial({
        map: getSnowSpriteTexture(), color: 0x192e58, transparent: true, opacity: 0.64, depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    this.sledPivot.add(shadow);

    this.buildWoodenSled();
    this.buildGingerbreadCookie();

    // Power-up FX meshes attached to sledPivot
    this.shieldDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.48, 22, 16),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.28,
        roughness: 0.15,
        metalness: 0.1,
        depthWrite: false,
      })
    );
    this.shieldDome.position.set(0, 0.98, 0.05);
    this.shieldDome.visible = false;
    this.sledPivot.add(this.shieldDome);

    this.magnetRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.07, 10, 32),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x2563eb,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    this.magnetRing.rotation.x = Math.PI / 2;
    this.magnetRing.position.set(0, 0.72, 0);
    this.magnetRing.visible = false;
    this.sledPivot.add(this.magnetRing);

    this.multiplierRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.055, 8, 28),
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.6,
      })
    );
    this.multiplierRing.rotation.x = Math.PI / 2;
    this.multiplierRing.position.set(0, 0.45, 0);
    this.multiplierRing.visible = false;
    this.sledPivot.add(this.multiplierRing);

    // Snow-spray particle cloud behind both rear sled runners
    for (let i = 0; i < SPRAY_COUNT; i++) {
      this.sprayParticles.push({
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
      });
      this.sprayPositions[i * 3 + 1] = -50;
    }
    this.sprayGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.sprayPositions, 3)
    );
    this.sprayPoints = new THREE.Points(
      this.sprayGeometry,
      new THREE.PointsMaterial({
        map: getSnowSpriteTexture(),
        color: 0xffffff,
        size: 0.66,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      })
    );
    this.sprayPoints.frustumCulled = false;
    this.group.add(this.sprayPoints);
  }

  private buildWoodenSled(): void {
    const sledGroup = new THREE.Group();
    const woodTex = getWoodSlatTexture();
    const deckMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.62,
      metalness: 0.05,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x562507,
      roughness: 0.58,
      metalness: 0.08,
    });
    const trimWoodMat = new THREE.MeshStandardMaterial({
      color: 0x8f4816,
      roughness: 0.55,
      metalness: 0.06,
    });
    const railMetalMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      roughness: 0.2,
      metalness: 0.82,
    });

    // Slatted wooden deck (~1.38w x 2.18l at y ~ 0.34)
    const slatWidth = 0.295;
    const slatXs = [-0.49, -0.165, 0.165, 0.49];
    for (const sx of slatXs) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(slatWidth, 0.085, 2.18), deckMat);
      slat.position.set(sx, 0.34, 0.02);
      slat.castShadow = true;
      slat.receiveShadow = true;
      sledGroup.add(slat);
    }

    // Dark walnut outer edge rails framing the wooden deck cleanly against bright snow
    for (const side of [-1, 1]) {
      const sideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 2.22), darkWoodMat);
      sideTrim.position.set(side * 0.67, 0.34, 0.02);
      sideTrim.castShadow = true;
      sledGroup.add(sideTrim);
    }

    // Three dark cross battens uniting the slatted deck (plus crisp rear bumper bar)
    for (const bz of [-0.82, 0.04, 0.92]) {
      const batten = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.085, 0.15), darkWoodMat);
      batten.position.set(0, 0.28, bz);
      sledGroup.add(batten);
    }

    // Twin bold curved wooden runners + silver runner rails at x = ±0.56
    for (const side of [-1, 1]) {
      const rx = side * 0.56;

      // Horizontal main runner bar (bolder walnut silhouette)
      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.125, 2.28), darkWoodMat);
      runner.position.set(rx, 0.09, 0.06);
      runner.castShadow = true;
      sledGroup.add(runner);

      // Gleaming silver runner rail underneath
      const steel = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.048, 2.34), railMetalMat);
      steel.position.set(rx, 0.024, 0.06);
      sledGroup.add(steel);

      // Upturned sleigh curl at the front (-Z)
      const curlCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rx, 0.09, -1.06),
        new THREE.Vector3(rx, 0.17, -1.35),
        new THREE.Vector3(rx, 0.38, -1.5),
        new THREE.Vector3(rx, 0.55, -1.38),
      ]);
      const curlMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curlCurve, 14, 0.064, 8, false),
        darkWoodMat
      );
      sledGroup.add(curlMesh);

      // Support struts connecting runner to deck
      for (const sz of [-0.74, 0.06, 0.84]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.23, 0.11), darkWoodMat);
        strut.position.set(rx, 0.2, sz);
        sledGroup.add(strut);
      }

      // Bold wooden side handle rail for the gingerbread cookie to hold
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.65, 0.36, 0.62),
        new THREE.Vector3(side * 0.67, 0.69, 0.3),
        new THREE.Vector3(side * 0.67, 0.7, -0.58),
        new THREE.Vector3(side * 0.63, 0.39, -0.94),
      ]);
      const handleMesh = new THREE.Mesh(
        new THREE.TubeGeometry(handleCurve, 14, 0.058, 8, false),
        trimWoodMat
      );
      handleMesh.castShadow = true;
      sledGroup.add(handleMesh);
    }

    // Front wooden crossbar joining the upturned runner tips
    const frontBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 1.28, 10),
      trimWoodMat
    );
    frontBar.rotation.z = Math.PI / 2;
    frontBar.position.set(0, 0.5, -1.4);
    sledGroup.add(frontBar);

    this.sledPivot.add(sledGroup);
  }

  private buildGingerbreadCookie(): void {
    this.cookieRig.position.set(0, 0.38, 0.12);
    this.sledPivot.add(this.cookieRig);

    const cookieMat = new THREE.MeshStandardMaterial({
      color: 0xe68a40,
      roughness: 0.66,
      metalness: 0.04,
    });
    const icingMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf2,
      roughness: 0.42,
    });
    const chocoMat = new THREE.MeshStandardMaterial({
      color: 0x26120a,
      roughness: 0.25,
      metalness: 0.12,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xf41c36,
      roughness: 0.55,
    });
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.4,
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.65,
    });

    // Stubby cookie legs stay planted forward onto the wooden sled deck
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.28, 6, 12), cookieMat);
      leg.rotation.x = Math.PI / 2;
      leg.rotation.z = side * 0.14;
      leg.position.set(side * 0.2, 0.12, -0.34);
      leg.castShadow = true;
      this.cookieRig.add(leg);

      const ankleCuff = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 6, 14), icingMat);
      ankleCuff.position.set(side * 0.22, 0.12, -0.45);
      this.cookieRig.add(ankleCuff);
    }

    // Upper body pivots at the hips so ducking physically folds/lies flat along the sled (never shrinks!)
    this.upperBodyGroup.position.set(0, 0.16, 0.02);
    this.cookieRig.add(this.upperBodyGroup);

    // Plump gingerbread cookie torso (coords relative to hip pivot y=0.16)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.34, 8, 16), cookieMat);
    torso.scale.set(1.06, 1.0, 0.84);
    torso.position.set(0, 0.28, -0.02);
    torso.castShadow = true;
    this.upperBodyGroup.add(torso);

    // Royal-icing hem piping around lower waist (clearly visible from behind!)
    const waistIcing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 8, 22), icingMat);
    waistIcing.rotation.x = Math.PI / 2;
    waistIcing.scale.set(1.04, 0.84, 1);
    waistIcing.position.set(0, 0.08, -0.02);
    this.upperBodyGroup.add(waistIcing);

    // Cute white icing piping dots on back so rear view screams Gingerbread Cookie!
    for (let i = -2; i <= 2; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), icingMat);
      dot.position.set(i * 0.11, 0.28 + Math.abs(i) * 0.025, 0.25);
      this.upperBodyGroup.add(dot);
    }

    // Gumdrop belly buttons on front (-Z)
    const topButton = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), redMat);
    topButton.position.set(0, 0.38, -0.29);
    this.upperBodyGroup.add(topButton);
    const botButton = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), greenMat);
    botButton.position.set(0, 0.22, -0.3);
    this.upperBodyGroup.add(botButton);

    // Rounded cookie arms reaching forward to grip the wooden sled handles
    for (const side of [-1, 1]) {
      const shoulder = side === -1 ? this.wavingArm : new THREE.Group();
      shoulder.position.set(side * 0.32, 0.38, -0.08);
      shoulder.rotation.set(1.19, 0, side * 0.46);
      this.upperBodyGroup.add(shoulder);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12), cookieMat);
      arm.position.y = -0.22;
      arm.castShadow = true;
      shoulder.add(arm);

      const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.024, 6, 14), icingMat);
      wristCuff.position.y = -0.31;
      wristCuff.rotation.x = Math.PI / 2;
      shoulder.add(wristCuff);
    }

    // Cozy red knitted scarf around neck + two fluttering tails trailing behind (+Z)
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.075, 10, 20), redMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.set(0, 0.6, -0.02);
    this.upperBodyGroup.add(scarfRing);

    const buildScarfTail = (parent: THREE.Group, xOff: number, len: number) => {
      parent.position.set(xOff, 0.58, 0.2);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, len), redMat);
      ribbon.position.set(0, -0.02, len * 0.5);
      ribbon.castShadow = true;
      parent.add(ribbon);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.048, 0.08), icingMat);
      stripe.position.set(0, -0.02, len - 0.1);
      parent.add(stripe);

      this.upperBodyGroup.add(parent);
    };
    buildScarfTail(this.scarfTailLeft, -0.1, 0.62);
    buildScarfTail(this.scarfTailRight, 0.1, 0.48);

    // Big adorable round Gingerbread Head
    this.headGroup.position.set(0, 0.91, -0.04);
    this.upperBodyGroup.add(this.headGroup);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 16), cookieMat);
    head.scale.set(1.04, 0.96, 0.86);
    head.castShadow = true;
    this.headGroup.add(head);

    // Glossy chocolate eyes, rosy cheeks, piped icing brows & smile (front -Z)
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), chocoMat);
      eye.position.set(side * 0.13, 0.06, -0.29);
      this.headGroup.add(eye);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), icingMat);
      glint.position.set(0.012, 0.015, -0.041);
      eye.add(glint);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), cheekMat);
      cheek.scale.set(1.2, 0.75, 0.5);
      cheek.position.set(side * 0.22, -0.04, -0.25);
      this.headGroup.add(cheek);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.025), icingMat);
      brow.position.set(side * 0.13, 0.15, -0.28);
      brow.rotation.z = -side * 0.18;
      this.headGroup.add(brow);
    }

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 6, 14, Math.PI),
      icingMat
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.05, -0.29);
    this.headGroup.add(smile);

    // Cozy curved Red Santa Hat arching playfully back-and-to-the-side with fluffy brim & pom-pom
    const hatGroup = this.hatGroup;
    hatGroup.position.set(0, 0.23, 0.01);
    hatGroup.rotation.z = -0.14;
    hatGroup.rotation.x = 0.08;
    this.headGroup.add(hatGroup);

    // Plush white fur brim band
    const furBrim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.095, 12, 24), icingMat);
    furBrim.rotation.x = Math.PI / 2;
    hatGroup.add(furBrim);

    // Segment 1: Rounded base dome hugging the crown
    const hatBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.325, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      redMat
    );
    hatBase.scale.set(1, 1.15, 1);
    hatBase.position.set(0, 0.02, 0);
    hatBase.castShadow = true;
    hatGroup.add(hatBase);

    // Segment 2: Smoothly curving mid-crown arching back and to the right-side
    const hatMid = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.285, 0.34, 16), redMat);
    hatMid.position.set(0.08, 0.32, 0.09);
    hatMid.rotation.set(0.46, 0, -0.38);
    hatMid.castShadow = true;
    hatGroup.add(hatMid);

    // Segment 3: Drooping soft folded tail + bouncing fluffy white pom-pom
    this.hatTipGroup.position.set(0.17, 0.44, 0.2);
    const hatBendJoint = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 12), redMat);
    this.hatTipGroup.add(hatBendJoint);

    const tipTail = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.42, 14), redMat);
    tipTail.position.set(0.14, -0.1, 0.14);
    tipTail.rotation.set(2.05, 0.18, -0.78);
    tipTail.castShadow = true;
    this.hatTipGroup.add(tipTail);

    const pomPom = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 14), icingMat);
    pomPom.position.set(0.27, -0.22, 0.28);
    this.hatTipGroup.add(pomPom);
    hatGroup.add(this.hatTipGroup);
  }

  public triggerLandingPuff(): void {
    for (let i = 0; i < 28; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.spawnSprayParticle(
        side * (0.42 + Math.random() * 0.48),
        0.12 + Math.random() * 0.15,
        0.85 + Math.random() * 0.55,
        2.1
      );
    }
  }

  private spawnSprayParticle(x: number, y: number, z: number, boost = 1): void {
    const slot = this.sprayParticles.find((p) => p.life <= 0);
    if (!slot) return;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = (Math.sign(x) * (0.85 + Math.random() * 1.65) + (Math.random() - 0.5) * 0.7) * boost;
    slot.vy = (1.15 + Math.random() * 1.85) * boost;
    slot.vz = 6.2 + Math.random() * 6.5;
    slot.maxLife = 0.34 + Math.random() * 0.28;
    slot.life = slot.maxLife;
  }

  public update(dt: number, snapshot: GameSnapshot): void {
    const { player, powerUps, phase, runTime, speed } = snapshot;

    // Detect jump landing & duck entry for crisp extra snow spray bursts
    if (this.wasJumping && !player.isJumping && player.y <= 0.02) {
      this.triggerLandingPuff();
    }
    if (!this.wasDucking && player.isDucking && !player.isJumping) {
      for (let i = 0; i < 14; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        this.spawnSprayParticle(
          side * (0.58 + Math.random() * 0.35),
          0.12 + Math.random() * 0.12,
          0.65 + Math.random() * 0.5,
          1.55
        );
      }
    }
    this.wasJumping = player.isJumping;
    this.wasDucking = player.isDucking;

    // Position sled + gingerbread character
    this.group.position.set(player.x, player.y, 0);

    // Smooth sled carving roll, subtle yaw into turn, and pitch
    const idleBob = phase === 'title' ? Math.sin(runTime * 2.6) * 0.035 : 0;
    const title = phase === 'title';
    // The road rises toward +Z, so the rig needs a negative X rotation to rest on it.
    this.group.rotation.x = -snapshot.slopePitch;
    this.sledPivot.position.y = 0.04;
    this.sledPivot.rotation.z = player.tiltRoll;
    this.sledPivot.rotation.y = title ? 2.23 : -player.tiltRoll * 0.42;
    this.sledPivot.rotation.x = title ? 0 : (player.pitchAngle - snapshot.slopePitch) * 0.72;
    this.wavingArm.rotation.set(title ? 0.15 : 1.19, 0, title ? -2.25 + Math.sin(runTime * 5) * 0.24 : -0.46);

    // Full-scale aerodynamic lie-flat sled tuck (folds deeply forward onto the wooden deck, zero shrinking!)
    const targetDuck = player.isDucking ? 1 : 0;
    this.duckBlend += (targetDuck - this.duckBlend) * Math.min(1, dt * 18);
    this.cookieRig.scale.setScalar(title ? 1.12 : 1);
    this.cookieRig.rotation.x = 0;
    this.cookieRig.position.set(0, 0.38 - this.duckBlend * 0.04 + idleBob, 0.12);

    this.upperBodyGroup.rotation.x = -this.duckBlend * 1.32;
    this.upperBodyGroup.position.set(
      0,
      0.16 + this.duckBlend * 0.08,
      0.02 + this.duckBlend * 0.44
    );

    // Lively head bob, peek-forward tilt during tuck, hat pom-pom bounce, and streamlined scarf tails
    const speedNorm = phase === 'playing' ? Math.min(1.6, speed / 24) : 0.45;
    const flutter = Math.sin(runTime * (12 * speedNorm)) * 0.18;
    const flutter2 = Math.cos(runTime * (14 * speedNorm) + 0.8) * 0.22;

    this.headGroup.scale.setScalar(title ? 1.23 : 1);
    this.headGroup.position.y = title ? 1.02 : 0.91;
    this.headGroup.rotation.y = title ? 0.58 : 0;
    this.headGroup.rotation.x = title ? 0.18 : this.duckBlend * 0.46;
    this.headGroup.rotation.z = -player.tiltRoll * 0.45 + Math.sin(runTime * 4.5) * 0.03;
    this.hatGroup.rotation.y = title ? 0.96 : 0;
    this.hatTipGroup.rotation.z = flutter * 0.65 - player.tiltRoll * 0.5;
    this.hatTipGroup.rotation.x = Math.abs(flutter) * 0.35 + this.duckBlend * 0.45;

    this.scarfTailLeft.rotation.x = 0.22 + flutter + this.duckBlend * 1.15;
    this.scarfTailLeft.rotation.y = -player.tiltRoll * 1.4 + flutter2 * 0.45;
    this.scarfTailRight.rotation.x = 0.15 + flutter2 + this.duckBlend * 1.12;
    this.scarfTailRight.rotation.y = -player.tiltRoll * 1.4 - flutter * 0.45;

    // Always keep the Gingerbread character clearly visible on the sled!
    this.cookieRig.visible = true;

    // Power-up FX visuals (gentle pulsing frost shimmer during invulnerability too)
    const showDome = powerUps.shieldActive || player.invulnerableTimer > 0;
    this.shieldDome.visible = showDome;
    if (showDome) {
      const domeMat = this.shieldDome.material as THREE.MeshStandardMaterial;
      if (powerUps.shieldActive) {
        domeMat.opacity = 0.24;
        this.shieldDome.scale.setScalar(1 + Math.sin(runTime * 6) * 0.035);
      } else {
        domeMat.opacity = 0.14 + Math.sin(runTime * 18) * 0.07;
        this.shieldDome.scale.setScalar(1.02 + Math.sin(runTime * 12) * 0.04);
      }
    }

    this.magnetRing.visible = powerUps.magnetTimer > 0;
    if (powerUps.magnetTimer > 0) {
      this.magnetRing.rotation.z = runTime * 4.2;
      this.magnetRing.rotation.x = Math.PI / 2 + Math.sin(runTime * 5) * 0.22;
    }

    this.multiplierRing.visible = powerUps.multiplierTimer > 0;
    if (powerUps.multiplierTimer > 0) {
      this.multiplierRing.rotation.z = -runTime * 5.6;
    }

    // Continuous billowy twin snow-spray rooster-tails behind both rear runners
    if (phase === 'playing' && !player.isJumping && player.y <= 0.05) {
      const baseRate = 58 + speed * 0.95;
      this.spraySpawnAcc += dt * baseRate;
      while (this.spraySpawnAcc >= 1) {
        this.spraySpawnAcc -= 1;
        this.spawnSprayParticle(-0.56 + (Math.random() - 0.5) * 0.22, 0.08 + Math.random() * 0.12, 1.04 + Math.random() * 0.24);
        this.spawnSprayParticle(0.56 + (Math.random() - 0.5) * 0.22, 0.08 + Math.random() * 0.12, 1.04 + Math.random() * 0.24);
      }
    }

    // Integrate snow-spray particles
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const p = this.sprayParticles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 5.5 * dt;
        if (p.life <= 0) {
          this.sprayPositions[i * 3 + 1] = -50;
        } else {
          this.sprayPositions[i * 3] = p.x;
          this.sprayPositions[i * 3 + 1] = Math.max(0.02, p.y);
          this.sprayPositions[i * 3 + 2] = p.z;
        }
      }
    }
    (this.sprayGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}
