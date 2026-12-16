import './style.css';
import * as THREE from 'three';
import type { GameSnapshot, InputAction } from './types';
import { getTrackCurvePos } from './game/constants';
import { InputController } from './game/input';
import { GameEngine } from './game/state';
import { SoundManager } from './audio/sound';
import { HudManager } from './ui/hud';
import { VillageEnvironment } from './world/environment';
import { GingerbreadSledCharacter } from './world/character';
import { WorldEntityRenderer } from './world/obstacles';

interface GameDebugHandle {
  engine: GameEngine;
  start: () => void;
  restart: () => void;
  togglePause: () => void;
  activateMagnet: () => boolean;
  queueAction: (action: InputAction) => void;
  getSnapshot: () => GameSnapshot;
}

declare global {
  interface Window {
    __GAME__?: GameDebugHandle;
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root');
  if (!canvas || !hudRoot) {
    throw new Error('Missing #game-canvas or #hud-root in index.html');
  }

  // Three.js renderer setup
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.2, 260);

  const updateViewport = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 0.85 ? 64 : 54;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  updateViewport();
  window.addEventListener('resize', updateViewport);

  // World & core systems
  const environment = new VillageEnvironment(scene);
  const character = new GingerbreadSledCharacter();
  scene.add(character.group);
  const entityRenderer = new WorldEntityRenderer(scene);

  const engine = new GameEngine();
  const sound = new SoundManager();
  const muteKey = 'gingerbread_village_sled_muted';
  try {
    sound.setMuted(localStorage.getItem(muteKey) === 'true');
  } catch {
    // Storage can be blocked in private browsing.
  }

  const startOrRestart = (): void => {
    sound.unlock();
    sound.playUiClick();
    engine.startRun();
    sound.setMusicPlaying(true);
  };

  const togglePause = (): void => {
    sound.unlock();
    const before = engine.getSnapshot().phase;
    if (before === 'playing' || before === 'paused') {
      sound.playUiClick();
      engine.togglePause();
      sound.setMusicPlaying(engine.getSnapshot().phase === 'playing');
    }
  };

  const activateMagnet = (): boolean => {
    sound.unlock();
    return engine.activateMagnet();
  };

  const hud = new HudManager(hudRoot, {
    onStart: startOrRestart,
    onRestart: startOrRestart,
    onHome: () => {
      sound.setMusicPlaying(false);
      sound.playUiClick();
      engine.returnToTitle();
    },
    onTogglePause: togglePause,
    onActivateMagnet: () => {
      activateMagnet();
    },
    onToggleMute: () => {
      sound.unlock();
      sound.toggleMute();
      sound.playUiClick();
      try {
        localStorage.setItem(muteKey, String(sound.isMuted()));
      } catch {
        // Mute still works for this session.
      }
    },
  });

  const pauseWhenAway = (): void => {
    engine.setPaused(true);
    sound.setMusicPlaying(false);
  };
  window.addEventListener('blur', pauseWhenAway);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseWhenAway();
  });

  // Keyboard & swipe gestures
  new InputController(
    {
      onAction: (action: InputAction) => {
        sound.unlock();
        if (engine.getSnapshot().phase === 'playing') {
          engine.queueAction(action);
        }
      },
      onPause: togglePause,
      onMagnet: () => {
        activateMagnet();
      },
      onUserGesture: () => {
        sound.unlock();
      },
    },
    canvas
  );

  // Expose deterministic handle for browser verification
  window.__GAME__ = {
    engine,
    start: startOrRestart,
    restart: startOrRestart,
    togglePause,
    activateMagnet,
    queueAction: (action: InputAction) => engine.queueAction(action),
    getSnapshot: () => engine.getSnapshot(),
  };

  // Main render & simulation loop
  let lastTimeMs = performance.now();
  let wasAirborne = false;
  let shakeIntensity = 0;

  const animate = (nowMs: number): void => {
    requestAnimationFrame(animate);

    const rawDt = (nowMs - lastTimeMs) / 1000;
    lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    const events = engine.step(dt);
    const snapshot = engine.getSnapshot();

    // Sync landing puff when player touches down
    if (wasAirborne && !snapshot.player.isJumping && snapshot.player.y <= 0.02) {
      character.triggerLandingPuff();
    }
    wasAirborne = snapshot.player.isJumping;

    // Audio & HUD event feedback + sparkle bursts + camera shake
    if (events.length > 0) {
      sound.handleEvents(events);
      hud.handleEvents(events);

      const curveAtPlayer = getTrackCurvePos(0, snapshot.trackCurveOffset);
      for (const ev of events) {
        const bx = (ev.worldX ?? snapshot.player.x) + curveAtPlayer.xOffset;
        const by = (ev.worldY ?? snapshot.player.y + 0.9) + curveAtPlayer.yOffset;
        if (ev.type === 'coin') {
          entityRenderer.spawnBurst(bx, by, 0, 0xffd83d);
        } else if (ev.type === 'sweet') {
          entityRenderer.spawnBurst(bx, by, 0, 0xff5e8a);
        } else if (ev.type === 'powerup' || ev.type === 'magnet_activate') {
          entityRenderer.spawnBurst(bx, by, 0, 0x38bdf8);
        } else if (ev.type === 'shield_break') {
          entityRenderer.spawnBurst(bx, by, 0, 0x7dd3fc);
          shakeIntensity = Math.max(shakeIntensity, 0.24);
        } else if (ev.type === 'crash') {
          entityRenderer.spawnBurst(bx, by, 0, 0xffffff);
          shakeIntensity = Math.max(shakeIntensity, 0.42);
          sound.setMusicPlaying(false);
        }
      }
    }

    // Update 3D world, sled character, entities, and camera
    environment.update(dt, snapshot);
    character.update(dt, snapshot);
    entityRenderer.update(dt, snapshot);
    environment.setupCamera(camera, snapshot);

    if (shakeIntensity > 0.004) {
      camera.position.x += (Math.random() - 0.5) * shakeIntensity;
      camera.position.y += (Math.random() - 0.5) * shakeIntensity * 0.8;
      shakeIntensity *= Math.pow(0.06, dt);
    } else {
      shakeIntensity = 0;
    }

    renderer.render(scene, camera);
    hud.update(snapshot, sound.isMuted());
  };

  // Render initial frame immediately
  const initialSnap = engine.getSnapshot();
  environment.update(0, initialSnap);
  character.update(0, initialSnap);
  entityRenderer.update(0, initialSnap);
  environment.setupCamera(camera, initialSnap);
  renderer.render(scene, camera);
  hud.update(initialSnap, sound.isMuted());

  requestAnimationFrame(animate);
}

bootstrap();
