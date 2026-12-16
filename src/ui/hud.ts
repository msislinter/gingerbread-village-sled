import type { GameEvent, GamePhase, GameSnapshot } from '../types';

export interface HudCallbacks {
  onHome: () => void;
  onStart: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onActivateMagnet: () => void;
  onToggleMute: () => void;
}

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

const icon = (paths: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const PLAY = icon('<path fill="currentColor" d="M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z"/>');
const BOOK = icon('<path d="M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20"/>');
const HOME = icon('<path d="M2 11L12 3L22 11M5 9V21H10V15H14V21H19V9"/>');
const RETRY = icon('<path d="M4 11a8 8 0 1 1 1.6 6M4 4v7h7"/>');
const CUP = icon('<path fill="#ffb31c" stroke="#ffda62" d="M6 3H18V8Q18 15 12 16Q6 15 6 8Z"/><path stroke="#ffda62" d="M6 5H2Q2 12 8 12M18 5H22Q22 12 16 12M12 16V20M8 21H16"/><path stroke="#fff9cd" d="M9 6V9"/>');
const FULL = icon('<path d="M3 9V4H8M16 4H21V9M21 15V20H16M8 20H3V15"/>');
const EXIT_FULL = icon('<path d="M8 4V9H3M21 9H16V4M16 20V15H21M3 15H8V20"/>');
const keys = (chars: string) => [...chars].map(c => `<kbd>${c}</kbd>`).join('');

const scoreFormat = new Intl.NumberFormat('en-US');
const score = (value: number) => scoreFormat.format(Math.floor(value));
const distance = (meters: number) => `${score(meters)} m`;

function crashTip(snapshot: GameSnapshot): string {
  const obstacle = [...snapshot.obstacles].reverse().find(o => o.hit);
  switch (obstacle?.category) {
    case 'low': return 'Jump over low barriers or switch lanes.';
    case 'high': return 'Duck under gates and low arches.';
    default: return 'Switch lanes to dodge tall obstacles.';
  }
}

export class HudManager {
  private lastPhase: GamePhase | null = null;
  private lastMuted: boolean | null = null;
  private readonly elements = new Map<string, HTMLElement>();
  private readonly guide: HTMLDialogElement;
  private readonly fullscreen: HTMLButtonElement;
  private readonly magnet: HTMLButtonElement;

  constructor(private readonly root: HTMLElement, private readonly callbacks: HudCallbacks) {
    root.innerHTML = `
      <section class="title-screen" data-screen="title">
        <div class="record glass">${CUP}<div><small>Best score</small><strong data-el="title-best"></strong></div></div>
        <div class="menu">
          <h1>
            <span>Gingerbread</span>
            <span>Village Sled</span>
            <svg class="holly" viewBox="0 0 110 74" aria-hidden="true">
              <g stroke="#183354" stroke-width="4" stroke-linejoin="round">
                <path fill="#27bb75" d="M58 56Q41 26 10 23Q19 38 5 45Q23 46 23 61Q40 52 58 56Z"/>
                <path fill="#21aa6b" d="M51 53Q50 19 90 4Q86 22 105 24Q88 36 95 47Q73 40 51 53Z"/>
                <path fill="none" stroke="#9aeda1" d="M48 51L25 39M60 44L83 24"/>
                <g fill="#ff324a"><circle cx="44" cy="46" r="12"/><circle cx="66" cy="42" r="12"/><circle cx="58" cy="59" r="12"/></g>
              </g>
              <g fill="white"><circle cx="40" cy="42" r="3"/><circle cx="63" cy="38" r="3"/><circle cx="54" cy="55" r="3"/></g>
            </svg>
            <i class="spark"></i><i class="spark"></i><i class="spark"></i>
          </h1>
          <div class="menu-actions">
            <button class="primary" data-action="start">${PLAY}Play</button>
            <button class="secondary" data-action="help">${BOOK}How to play</button>
          </div>
        </div>
        <div class="shortcuts glass">
          <span>${keys('←→')} Steer</span><span>${keys('↑')} Jump</span>
          <span>${keys('↓')} Duck</span><span>${keys('E')} Magnet</span>
          <span><kbd>Esc</kbd> Pause</span>
        </div>
      </section>

      <section class="run" data-screen="playing">
        <button class="round glass" data-action="pause" aria-label="Pause">${icon('<path d="M8 5V19M16 5V19" stroke-width="5"/>')}</button>
        <div class="route glass">
          <span data-el="zone"></span><strong data-el="distance"></strong>
          <div class="track"><div data-el="progress"></div></div>
        </div>
        <div class="totals glass">
          <span><small>Score</small><strong data-el="score"></strong></span>
          <span>${COIN_SVG}<strong data-el="coins"></strong></span>
        </div>
        <div class="powers">
          <button class="magnet" data-action="magnet" aria-label="Activate magnet">${MAGNET_SVG}<b data-el="magnet-count"></b></button>
          <div>
            <div class="effect glass" data-el="pill-magnet">Magnet <meter min="0" data-el="magnet"></meter></div>
            <div class="effect glass" data-el="pill-mult">2× score <meter min="0" data-el="mult"></meter></div>
            <div class="effect glass" data-el="shield">Shield active</div>
          </div>
        </div>
        <div data-el="popups"></div>
        <div class="toast glass" data-el="zone-toast"></div>
      </section>

      <section class="overlay" data-screen="paused" aria-labelledby="pause-title">
        <div class="card">
          <h2 id="pause-title">Paused</h2>
          <p data-el="pause-status"></p>
          <button class="primary" data-action="resume">${PLAY}Resume</button>
          <button class="secondary" data-action="restart-pause">${RETRY}Restart run</button>
          <div class="links">
            <button data-action="help">${BOOK}Controls</button>
            <button data-action="home">${HOME}Main menu</button>
          </div>
        </div>
      </section>

      <section class="overlay" data-screen="gameover" aria-labelledby="result-title">
        <div class="card">
          <h2 id="result-title">Snowed out!</h2>
          <div class="result">
            <small data-el="result-label"></small>
            <strong data-el="go-score"></strong>
            <span>${CUP} Best <b data-el="go-best"></b></span>
          </div>
          <div class="stats">
            <div><small>Distance</small><strong data-el="go-distance"></strong></div>
            <div><small>Coins</small><strong data-el="go-coins"></strong></div>
            <div><small>Sweets</small><strong data-el="go-sweets"></strong></div>
          </div>
          <p data-el="tip"></p>
          <button class="primary" data-action="restart-go">${RETRY}Ride again</button>
          <button data-action="home">${HOME}Main menu</button>
        </div>
      </section>

      <div class="utilities">
        <button class="round glass" data-action="mute"></button>
        <button class="round glass" data-action="fullscreen"></button>
      </div>

      <dialog class="card" aria-labelledby="help-title">
        <button class="close" aria-label="Close controls" data-action="close">${icon('<path d="M5 5L19 19M19 5L5 19"/>')}</button>
        <h2 id="help-title">How to play</h2>
        <p>Ride as far as you can. Collect gold coins and sweets to beat your best score.</p>
        <div class="instructions">
          <div><b>${keys('←→')}</b><span>Switch lanes<small>Swipe left or right to dodge</small></span></div>
          <div><b>${keys('↑')}</b><span>Jump<small>Swipe up to clear low barriers</small></span></div>
          <div><b>${keys('↓')}</b><span>Duck or fast-fall<small>Swipe down to slide under gates</small></span></div>
          <div><b>${keys('E')}</b><span>Coin magnet<small>Tap the magnet to pull in treats</small></span></div>
          <div><b><kbd>Esc</kbd></b><span>Pause<small>Or tap the pause button</small></span></div>
        </div>
        <button class="primary" data-action="done">Got it</button>
      </dialog>`;

    root.querySelectorAll<HTMLElement>('[data-el]').forEach(el => this.elements.set(el.dataset.el!, el));
    this.guide = root.querySelector('dialog')!;
    this.magnet = this.button('magnet');
    this.fullscreen = this.button('fullscreen');
    this.fullscreen.hidden = !document.fullscreenEnabled;
    this.syncFullscreen();
    document.addEventListener('fullscreenchange', this.syncFullscreen);
    window.addEventListener('keydown', this.handleKey);
    root.addEventListener('click', this.handleClick);
  }

  private el(name: string): HTMLElement {
    return this.elements.get(name)!;
  }

  private button(action: string): HTMLButtonElement {
    return this.root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;
  }

  private syncFullscreen = (): void => {
    const active = !!document.fullscreenElement;
    this.fullscreen.innerHTML = active ? EXIT_FULL : FULL;
    this.fullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
  };

  private handleClick = (event: MouseEvent): void => {
    const button = (event.target as Element).closest('button');
    if (!button) return;
    if (event.detail > 0) button.blur();
    switch (button.dataset.action) {
      case 'start': this.callbacks.onStart(); break;
      case 'restart-pause':
      case 'restart-go': this.callbacks.onRestart(); break;
      case 'resume':
      case 'pause': this.callbacks.onTogglePause(); break;
      case 'home': this.callbacks.onHome(); break;
      case 'mute': this.callbacks.onToggleMute(); break;
      case 'magnet': this.callbacks.onActivateMagnet(); break;
      case 'help': this.guide.showModal(); break;
      case 'close':
      case 'done': this.guide.close(); break;
      case 'fullscreen': {
        const request = document.fullscreenElement
          ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        void request.catch(() => { this.fullscreen.hidden = true; });
        break;
      }
    }
  };

  private handleKey = (event: KeyboardEvent): void => {
    if (this.guide.open) return;
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLButtonElement) return;
    if (event.code === 'Enter' || (event.code === 'Space' && this.lastPhase === 'title')) {
      event.preventDefault();
      if (this.lastPhase === 'title') this.callbacks.onStart();
      if (this.lastPhase === 'paused') this.callbacks.onTogglePause();
      if (this.lastPhase === 'gameover') this.callbacks.onRestart();
    }
  };

  private setText(name: string, value: string): void {
    const el = this.el(name);
    if (el.textContent !== value) el.textContent = value;
  }

  update(snapshot: GameSnapshot, isMuted: boolean): void {
    const { phase, powerUps, zone, magnetCharges } = snapshot;
    if (this.lastPhase !== phase) {
      this.lastPhase = phase;
      this.guide.close();
      this.root.dataset.phase = phase;
      this.root.querySelectorAll<HTMLElement>('[data-screen]').forEach(el => {
        el.hidden = el.dataset.screen !== phase;
      });
      this.el('popups').replaceChildren();
      this.el('zone-toast').getAnimations().forEach(animation => animation.cancel());
      if (phase === 'title') {
        this.setText('title-best', score(snapshot.bestScore));
      } else if (phase === 'paused') {
        this.setText('pause-status', `${zone.name} · ${distance(snapshot.distance)}`);
        this.button('resume').focus({ preventScroll: true });
      } else if (phase === 'gameover') {
        this.setText('result-label', snapshot.isNewBest ? 'New best!' : 'Your score');
        this.setText('go-score', score(snapshot.score));
        this.setText('go-best', score(snapshot.bestScore));
        this.setText('go-coins', score(snapshot.coins));
        this.setText('go-sweets', score(snapshot.sweets));
        this.setText('go-distance', distance(snapshot.distance));
        this.setText('tip', `${zone.name} · ${crashTip(snapshot)}`);
        this.button('restart-go').focus({ preventScroll: true });
      }
    }
    if (this.lastMuted !== isMuted) {
      this.lastMuted = isMuted;
      const mute = this.button('mute');
      mute.innerHTML = isMuted ? SOUND_OFF_SVG : SOUND_ON_SVG;
      mute.setAttribute('aria-label', isMuted ? 'Turn sound on' : 'Mute sound');
    }
    if (phase !== 'playing') return;

    this.setText('score', score(snapshot.score));
    this.setText('coins', score(snapshot.coins));
    this.setText('zone', zone.name);
    this.setText('distance', distance(snapshot.distance));
    this.el('progress').style.transform = `scaleX(${zone.progress})`;
    this.setText('magnet-count', String(magnetCharges));
    this.magnet.disabled = magnetCharges <= 0;
    this.magnet.classList.toggle('active', powerUps.magnetTimer > 0);
    this.updateTimer('magnet', powerUps.magnetTimer, powerUps.magnetMax);
    this.updateTimer('mult', powerUps.multiplierTimer, powerUps.multiplierMax);
    this.el('shield').hidden = !powerUps.shieldActive;
  }

  private updateTimer(name: string, seconds: number, max: number): void {
    this.el(`pill-${name}`).hidden = seconds <= 0;
    if (seconds > 0) {
      const meter = this.el(name) as HTMLMeterElement;
      meter.max = max;
      meter.value = seconds;
    }
  }

  handleEvents(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'zone_change' && event.label) {
        const toast = this.el('zone-toast');
        toast.textContent = `Entering ${event.label}`;
        toast.animate({ opacity: [0, 1, 1, 0], offset: [0, 0.1, 0.8, 1] }, 1800);
      } else if (event.type === 'coin' || event.label) {
        const popup = document.createElement('div');
        popup.className = `popup ${event.type}`;
        popup.textContent = event.label ?? `+${event.value}`;
        const layer = this.el('popups');
        if (layer.childElementCount >= 5) layer.firstElementChild?.remove();
        layer.appendChild(popup);
        popup.onanimationend = () => popup.remove();
      }
    }
  }

  destroy(): void {
    document.removeEventListener('fullscreenchange', this.syncFullscreen);
    window.removeEventListener('keydown', this.handleKey);
    this.root.removeEventListener('click', this.handleClick);
    this.root.replaceChildren();
  }
}
