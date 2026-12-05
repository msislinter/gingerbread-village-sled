import type { GameEvent, GamePhase, GameSnapshot } from '../types';

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onActivateMagnet: () => void;
  onToggleMute: () => void;
}

const PAUSE_SVG = `<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
  <rect x="4" y="3" width="6.5" height="20" rx="2.2" fill="#ffffff" stroke="#8a4b08" stroke-width="1.8"/>
  <rect x="15.5" y="3" width="6.5" height="20" rx="2.2" fill="#ffffff" stroke="#8a4b08" stroke-width="1.8"/>
</svg>`;

const COIN_SVG = `<svg class="hud-coin-icon" viewBox="0 0 32 32" aria-hidden="true">
  <defs>
    <radialGradient id="coinGrad" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#fff49c"/>
      <stop offset="50%" stop-color="#ffd026"/>
      <stop offset="100%" stop-color="#d97706"/>
    </radialGradient>
  </defs>
  <circle cx="16" cy="16" r="14.5" fill="url(#coinGrad)" stroke="#b45309" stroke-width="2"/>
  <circle cx="16" cy="16" r="11" fill="none" stroke="#fef08a" stroke-width="1.4" opacity="0.85"/>
  <path d="M16 7.5l2.5 5.1 5.6.8-4.05 3.95.96 5.6L16 20.3l-5.01 2.65.96-5.6L7.9 13.4l5.6-.8z" fill="#fffbeb" stroke="#b45309" stroke-width="1.1" stroke-linejoin="round"/>
</svg>`;

const MAGNET_SVG = `<svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
  <g transform="rotate(38 20 20)">
    <path d="M10 8v12a10 10 0 0 0 20 0V8h-6v12a4 4 0 0 1-8 0V8z" fill="#ef4444" stroke="#7f1d1d" stroke-width="2" stroke-linejoin="round"/>
    <rect x="10" y="7" width="6" height="6" rx="1" fill="#e2e8f0" stroke="#475569" stroke-width="1.5"/>
    <rect x="24" y="7" width="6" height="6" rx="1" fill="#e2e8f0" stroke="#475569" stroke-width="1.5"/>
  </g>
</svg>`;

const SOUND_ON_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/>
  <path d="M15.5 8.5a5 5 0 0 1 0 7"/>
  <path d="M19 5a9.5 9.5 0 0 1 0 14"/>
</svg>`;

const SOUND_OFF_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/>
  <line x1="22" y1="9" x2="16" y2="15"/>
  <line x1="16" y1="9" x2="22" y2="15"/>
</svg>`;

function formatScore(score: number): string {
  return String(Math.max(0, Math.floor(score))).padStart(6, '0');
}

export class HudManager {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private topBar!: HTMLElement;
  private bottomBar!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private scoreText!: HTMLElement;
  private multiplierTag!: HTMLElement;
  private coinText!: HTMLElement;
  private zoneChip!: HTMLElement;
  private magnetBtn!: HTMLButtonElement;
  private magnetBadge!: HTMLElement;
  private powerUpsContainer!: HTMLElement;
  private magnetTimerPill!: HTMLElement;
  private magnetTimerFill!: HTMLElement;
  private multTimerPill!: HTMLElement;
  private multTimerFill!: HTMLElement;
  private shieldPill!: HTMLElement;

  private popupsLayer!: HTMLElement;
  private zoneToast!: HTMLElement;
  private zoneToastTimer: number | null = null;

  private titleOverlay!: HTMLElement;
  private titleBestBadge!: HTMLElement;
  private pauseModal!: HTMLElement;
  private gameoverModal!: HTMLElement;
  private gameoverNewBest!: HTMLElement;
  private goScore!: HTMLElement;
  private goBest!: HTMLElement;
  private goCoins!: HTMLElement;
  private goSweets!: HTMLElement;
  private goDistance!: HTMLElement;
  private goZone!: HTMLElement;

  private lastPhase: GamePhase | null = null;
  private lastMuted: boolean | null = null;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.buildDom();
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="hud-top-bar">
        <div class="hud-top-left">
          <button type="button" class="hud-pause-btn hud-interactive" data-hud-interactive="true" aria-label="Pause">${PAUSE_SVG}</button>
          <button type="button" class="hud-mute-btn hud-interactive" data-hud-interactive="true" aria-label="Toggle Sound">${SOUND_ON_SVG}</button>
        </div>
        <div class="hud-top-right">
          <div class="hud-pill hud-score-pill">
            <span class="hud-multiplier-tag hud-hidden">2X</span>
            <span data-el="score">000000</span>
          </div>
          <div class="hud-pill hud-coin-pill">
            <span data-el="coins">0</span>
            ${COIN_SVG}
          </div>
          <div class="hud-zone-chip" data-el="zone-chip">Summit Cottages · 1000m</div>
        </div>
      </div>

      <div class="hud-bottom-bar">
        <div class="hud-bottom-left">
          <button type="button" class="hud-magnet-btn hud-interactive" data-hud-interactive="true" aria-label="Activate Magnet">
            ${MAGNET_SVG}
            <span class="hud-magnet-badge" data-el="magnet-count">2</span>
          </button>
          <div class="hud-powerups" data-el="powerups">
            <div class="hud-power-pill hud-hidden" data-el="pill-magnet">
              <span>MAGNET</span>
              <div class="hud-power-bar"><div class="hud-power-fill magnet" data-el="fill-magnet"></div></div>
            </div>
            <div class="hud-power-pill hud-hidden" data-el="pill-mult">
              <span>2X</span>
              <div class="hud-power-bar"><div class="hud-power-fill multiplier" data-el="fill-mult"></div></div>
            </div>
            <div class="hud-power-pill shield hud-hidden" data-el="pill-shield">
              <span>SHIELD ACTIVE</span>
            </div>
          </div>
        </div>
      </div>

      <div class="hud-popups" data-el="popups"></div>
      <div class="hud-zone-toast" data-el="zone-toast"></div>

      <div class="hud-title-overlay" data-el="title-overlay">
        <div class="hud-title-header">
          <div class="hud-title-banner">
            <div class="hud-title-banner-inner">
              <h1 class="hud-title-text">GINGERBREAD<br/>VILLAGE SLED</h1>
              <p class="hud-title-sub">Downhill Holiday Sled Run</p>
            </div>
          </div>
          <div class="hud-best-badge hud-hidden" data-el="title-best">BEST 000000</div>
        </div>
        <div class="hud-title-footer">
          <button type="button" class="hud-cta-btn hud-interactive" data-hud-interactive="true" data-action="start">PLAY</button>
          <div class="hud-controls-row">
            <span class="hud-control-chip">Swipe / Arrows: Steer</span>
            <span class="hud-control-chip">Up / Space: Jump</span>
            <span class="hud-control-chip">Down: Duck &amp; Fast-Fall</span>
            <span class="hud-control-chip">E / Magnet: Pull Coins</span>
          </div>
        </div>
      </div>

      <div class="hud-modal-backdrop hud-hidden" data-hud-interactive="true" data-el="pause-modal">
        <div class="hud-modal-card">
          <h2 class="hud-modal-title">PAUSED</h2>
          <div class="hud-modal-actions">
            <button type="button" class="hud-cta-btn" data-action="resume">RESUME</button>
            <button type="button" class="hud-secondary-btn" data-action="restart-pause">RESTART RUN</button>
          </div>
        </div>
      </div>

      <div class="hud-modal-backdrop hud-hidden" data-hud-interactive="true" data-el="gameover-modal">
        <div class="hud-modal-card">
          <h2 class="hud-modal-title">SNOWED OUT!</h2>
          <div class="hud-new-best-badge hud-hidden" data-el="go-new-best">NEW BEST!</div>
          <div class="hud-stats-grid">
            <div class="hud-stat-box">
              <span class="hud-stat-label">Score</span>
              <span class="hud-stat-value" data-el="go-score">000000</span>
            </div>
            <div class="hud-stat-box">
              <span class="hud-stat-label">Best</span>
              <span class="hud-stat-value" data-el="go-best">000000</span>
            </div>
            <div class="hud-stat-box">
              <span class="hud-stat-label">Coins</span>
              <span class="hud-stat-value" data-el="go-coins">0</span>
            </div>
            <div class="hud-stat-box">
              <span class="hud-stat-label">Sweets</span>
              <span class="hud-stat-value" data-el="go-sweets">0</span>
            </div>
            <div class="hud-stat-box">
              <span class="hud-stat-label">Distance</span>
              <span class="hud-stat-value" data-el="go-distance">0m</span>
            </div>
            <div class="hud-stat-box">
              <span class="hud-stat-label">Zone Reached</span>
              <span class="hud-stat-value" data-el="go-zone">Summit</span>
            </div>
          </div>
          <div class="hud-modal-actions">
            <button type="button" class="hud-cta-btn gold" data-action="restart-go">RIDE AGAIN</button>
          </div>
        </div>
      </div>
    `;

    const q = <T extends HTMLElement>(selector: string): T =>
      this.root.querySelector<T>(selector)!;

    this.topBar = q('.hud-top-bar');
    this.bottomBar = q('.hud-bottom-bar');
    this.pauseBtn = q('.hud-pause-btn');
    this.muteBtn = q('.hud-mute-btn');
    this.scoreText = q('[data-el="score"]');
    this.multiplierTag = q('.hud-multiplier-tag');
    this.coinText = q('[data-el="coins"]');
    this.zoneChip = q('[data-el="zone-chip"]');
    this.magnetBtn = q('.hud-magnet-btn');
    this.magnetBadge = q('[data-el="magnet-count"]');
    this.powerUpsContainer = q('[data-el="powerups"]');
    this.magnetTimerPill = q('[data-el="pill-magnet"]');
    this.magnetTimerFill = q('[data-el="fill-magnet"]');
    this.multTimerPill = q('[data-el="pill-mult"]');
    this.multTimerFill = q('[data-el="fill-mult"]');
    this.shieldPill = q('[data-el="pill-shield"]');

    this.popupsLayer = q('[data-el="popups"]');
    this.zoneToast = q('[data-el="zone-toast"]');

    this.titleOverlay = q('[data-el="title-overlay"]');
    this.titleBestBadge = q('[data-el="title-best"]');
    this.pauseModal = q('[data-el="pause-modal"]');
    this.gameoverModal = q('[data-el="gameover-modal"]');
    this.gameoverNewBest = q('[data-el="go-new-best"]');
    this.goScore = q('[data-el="go-score"]');
    this.goBest = q('[data-el="go-best"]');
    this.goCoins = q('[data-el="go-coins"]');
    this.goSweets = q('[data-el="go-sweets"]');
    this.goDistance = q('[data-el="go-distance"]');
    this.goZone = q('[data-el="go-zone"]');

    this.pauseBtn.addEventListener('click', () => this.callbacks.onTogglePause());
    this.muteBtn.addEventListener('click', () => this.callbacks.onToggleMute());
    this.magnetBtn.addEventListener('click', () => this.callbacks.onActivateMagnet());
    q('[data-action="start"]').addEventListener('click', () => this.callbacks.onStart());
    q('[data-action="resume"]').addEventListener('click', () => this.callbacks.onTogglePause());
    q('[data-action="restart-pause"]').addEventListener('click', () => this.callbacks.onRestart());
    q('[data-action="restart-go"]').addEventListener('click', () => this.callbacks.onRestart());
  }

  update(snapshot: GameSnapshot, isMuted: boolean): void {
    const isTitle = snapshot.phase === 'title';

    if (this.lastPhase !== snapshot.phase) {
      this.lastPhase = snapshot.phase;
      this.pauseBtn.classList.toggle('hud-hidden', isTitle);
      this.topBar.querySelector('.hud-top-right')!.classList.toggle('hud-hidden', isTitle);
      this.bottomBar.classList.toggle('hud-hidden', isTitle);
      this.titleOverlay.classList.toggle('hud-hidden', !isTitle);
      this.pauseModal.classList.toggle('hud-hidden', snapshot.phase !== 'paused');
      this.gameoverModal.classList.toggle('hud-hidden', snapshot.phase !== 'gameover');

      if (snapshot.phase === 'gameover') {
        this.goScore.textContent = formatScore(snapshot.score);
        this.goBest.textContent = formatScore(snapshot.bestScore);
        this.goCoins.textContent = String(snapshot.coins);
        this.goSweets.textContent = String(snapshot.sweets);
        this.goDistance.textContent = `${Math.floor(snapshot.distance)}m`;
        this.goZone.textContent = snapshot.zone.name;
        this.gameoverNewBest.classList.toggle('hud-hidden', !snapshot.isNewBest);
      }
    }

    if (this.lastMuted !== isMuted) {
      this.lastMuted = isMuted;
      this.muteBtn.innerHTML = isMuted ? SOUND_OFF_SVG : SOUND_ON_SVG;
      this.muteBtn.classList.toggle('is-muted', isMuted);
    }

    if (isTitle) {
      if (snapshot.bestScore > 0) {
        this.titleBestBadge.textContent = `BEST ${formatScore(snapshot.bestScore)}`;
        this.titleBestBadge.classList.remove('hud-hidden');
      } else {
        this.titleBestBadge.classList.add('hud-hidden');
      }
      return;
    }

    // Live gameplay counters
    this.scoreText.textContent = formatScore(snapshot.score);
    this.coinText.textContent = String(snapshot.coins);
    this.multiplierTag.classList.toggle('hud-hidden', snapshot.multiplier <= 1);
    this.zoneChip.textContent = `${snapshot.zone.name} · ${snapshot.zone.altitudeMeters}m`;

    // Magnet button state
    this.magnetBadge.textContent = String(snapshot.magnetCharges);
    const magnetOn = snapshot.powerUps.magnetTimer > 0;
    this.magnetBtn.classList.toggle('is-active', magnetOn);
    this.magnetBtn.disabled = snapshot.magnetCharges <= 0 && !magnetOn;

    // Power-up timer bars
    this.magnetTimerPill.classList.toggle('hud-hidden', !magnetOn);
    if (magnetOn) {
      const pct = Math.max(0, Math.min(100, (snapshot.powerUps.magnetTimer / snapshot.powerUps.magnetMax) * 100));
      this.magnetTimerFill.style.width = `${pct}%`;
    }

    const multOn = snapshot.powerUps.multiplierTimer > 0;
    this.multTimerPill.classList.toggle('hud-hidden', !multOn);
    if (multOn) {
      const pct = Math.max(0, Math.min(100, (snapshot.powerUps.multiplierTimer / snapshot.powerUps.multiplierMax) * 100));
      this.multTimerFill.style.width = `${pct}%`;
    }

    this.shieldPill.classList.toggle('hud-hidden', !snapshot.powerUps.shieldActive);
    this.powerUpsContainer.classList.toggle(
      'hud-hidden',
      !magnetOn && !multOn && !snapshot.powerUps.shieldActive
    );
  }

  handleEvents(events: readonly GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'coin' && ev.value) {
        this.spawnPopup(`+${ev.value}`, 'coin');
      } else if (ev.type === 'sweet') {
        this.spawnPopup(ev.label ?? `SWEET +${ev.value ?? 50}!`, 'sweet');
      } else if (ev.type === 'near_miss') {
        this.spawnPopup(ev.label ?? `NEAR MISS +${ev.value ?? 25}!`, 'near-miss');
      } else if (ev.type === 'powerup' || ev.type === 'magnet_activate' || ev.type === 'shield_break') {
        this.spawnPopup(ev.label ?? 'POWER UP!', 'powerup');
      } else if (ev.type === 'zone_change' && ev.label) {
        this.showZoneToast(ev.label);
      }
    }
  }

  private spawnPopup(text: string, variant: 'coin' | 'sweet' | 'powerup' | 'near-miss'): void {
    // Limit simultaneous floating nodes for crisp 60fps DOM performance
    if (this.popupsLayer.childElementCount > 10) {
      this.popupsLayer.firstElementChild?.remove();
    }

    const el = document.createElement('div');
    el.className = `hud-popup ${variant}`;
    el.textContent = text;
    const jitterX = (Math.random() - 0.5) * 90;
    const jitterY = (Math.random() - 0.5) * 26;
    el.style.left = `calc(50% + ${Math.round(jitterX)}px)`;
    el.style.top = `calc(42% + ${Math.round(jitterY)}px)`;
    this.popupsLayer.appendChild(el);

    window.setTimeout(() => {
      el.remove();
    }, 920);
  }

  private showZoneToast(zoneName: string): void {
    this.zoneToast.textContent = `Entering ${zoneName}`;
    this.zoneToast.classList.add('is-visible');
    if (this.zoneToastTimer !== null) {
      window.clearTimeout(this.zoneToastTimer);
    }
    this.zoneToastTimer = window.setTimeout(() => {
      this.zoneToast.classList.remove('is-visible');
      this.zoneToastTimer = null;
    }, 2200);
  }

  destroy(): void {
    if (this.zoneToastTimer !== null) {
      window.clearTimeout(this.zoneToastTimer);
      this.zoneToastTimer = null;
    }
    this.root.innerHTML = '';
  }
}
