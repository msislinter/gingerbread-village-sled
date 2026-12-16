import type { InputAction } from '../types';

export const DEFAULT_INPUT_BUFFER_MS = 150;
export const SWIPE_THRESHOLD_PX = 26;

interface BufferedInput {
  action: InputAction;
  expiresAt: number;
}

/**
 * 150ms input buffer queue so swipes/keys pressed slightly before landing
 * or mid-lane-switch execute seamlessly on the next eligible frame.
 */
export class InputBuffer {
  private queue: BufferedInput[] = [];
  private readonly windowMs: number;

  constructor(windowMs: number = DEFAULT_INPUT_BUFFER_MS) {
    this.windowMs = windowMs;
  }

  enqueue(action: InputAction, nowMs: number): void {
    this.prune(nowMs);
    // Keep queue crisp (max 3 pending intents, avoid flooding identical consecutive actions)
    const last = this.queue[this.queue.length - 1];
    if (last && last.action === action && last.expiresAt - nowMs > this.windowMs * 0.5) {
      last.expiresAt = nowMs + this.windowMs;
      return;
    }
    if (this.queue.length >= 3) {
      this.queue.shift();
    }
    this.queue.push({ action, expiresAt: nowMs + this.windowMs });
  }

  prune(nowMs: number): void {
    while (this.queue.length > 0 && this.queue[0].expiresAt < nowMs) {
      this.queue.shift();
    }
  }

  peek(nowMs: number): InputAction | null {
    this.prune(nowMs);
    return this.queue.length > 0 ? this.queue[0].action : null;
  }

  consume(
    canExecute: (action: InputAction) => boolean,
    nowMs: number
  ): InputAction | null {
    this.prune(nowMs);
    for (let i = 0; i < this.queue.length; i++) {
      const candidate = this.queue[i];
      if (canExecute(candidate.action)) {
        this.queue.splice(i, 1);
        return candidate.action;
      }
    }
    return null;
  }

  clear(): void {
    this.queue.length = 0;
  }

  get length(): number {
    return this.queue.length;
  }
}

export interface InputCallbacks {
  onAction: (action: InputAction) => void;
  onPause: () => void;
  onMagnet: () => void;
  onUserGesture?: () => void;
}

const KEY_TO_ACTION: Record<string, InputAction> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  ArrowDown: 'duck',
  KeyS: 'duck',
};

const PAUSE_KEYS = new Set(['Escape', 'KeyP']);
const MAGNET_KEYS = new Set(['KeyE', 'ShiftLeft', 'ShiftRight', 'KeyM']);

/**
 * Unified keyboard + touch/mouse swipe controller.
 * Triggers swipe as soon as movement exceeds SWIPE_THRESHOLD_PX for zero-lag feel.
 */
export class InputController {
  private readonly callbacks: InputCallbacks;
  private readonly swipeTarget: HTMLElement | Window;
  private readonly swipeThreshold: number;

  private activePointerId: number | null = null;
  private startX = 0;
  private startY = 0;
  private swipeConsumed = false;

  constructor(
    callbacks: InputCallbacks,
    swipeTarget?: HTMLElement | Window,
    swipeThreshold: number = SWIPE_THRESHOLD_PX
  ) {
    this.callbacks = callbacks;
    this.swipeTarget = swipeTarget ?? window;
    this.swipeThreshold = swipeThreshold;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    this.swipeTarget.addEventListener(
      'pointerdown',
      this.handlePointerDown as EventListener
    );
    window.addEventListener(
      'pointermove',
      this.handlePointerMove as EventListener
    );
    window.addEventListener(
      'pointerup',
      this.handlePointerUp as EventListener
    );
    window.addEventListener(
      'pointercancel',
      this.handlePointerUp as EventListener
    );
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof Element && event.target.closest('dialog')) return;
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
    this.callbacks.onUserGesture?.();

    const code = event.code;
    if (PAUSE_KEYS.has(code)) {
      if (!event.repeat) {
        event.preventDefault();
        this.callbacks.onPause();
      }
      return;
    }

    if (MAGNET_KEYS.has(code)) {
      if (!event.repeat) {
        event.preventDefault();
        this.callbacks.onMagnet();
      }
      return;
    }

    const action = KEY_TO_ACTION[code];
    if (action) {
      event.preventDefault();
      if (!event.repeat) {
        this.callbacks.onAction(action);
      }
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.callbacks.onUserGesture?.();

    // Ignore clicks starting on HUD buttons or interactive overlays
    const target = event.target as HTMLElement | null;
    if (target && typeof target.closest === 'function') {
      if (target.closest('button, a, input, [data-hud-interactive]')) {
        return;
      }
    }

    // Only track primary button for mouse pointers
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    this.activePointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.swipeConsumed = false;
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId || this.swipeConsumed) {
      return;
    }

    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < this.swipeThreshold) {
      return;
    }

    this.swipeConsumed = true;
    if (absX >= absY) {
      this.callbacks.onAction(dx < 0 ? 'left' : 'right');
    } else {
      this.callbacks.onAction(dy < 0 ? 'jump' : 'duck');
    }
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) {
      return;
    }

    // Also resolve quick flicks whose final delta exceeded threshold on release
    if (!this.swipeConsumed) {
      const dx = event.clientX - this.startX;
      const dy = event.clientY - this.startY;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      if (Math.max(absX, absY) >= this.swipeThreshold) {
        if (absX >= absY) {
          this.callbacks.onAction(dx < 0 ? 'left' : 'right');
        } else {
          this.callbacks.onAction(dy < 0 ? 'jump' : 'duck');
        }
      }
    }

    this.activePointerId = null;
    this.swipeConsumed = false;
  };

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.swipeTarget.removeEventListener(
      'pointerdown',
      this.handlePointerDown as EventListener
    );
    window.removeEventListener(
      'pointermove',
      this.handlePointerMove as EventListener
    );
    window.removeEventListener(
      'pointerup',
      this.handlePointerUp as EventListener
    );
    window.removeEventListener(
      'pointercancel',
      this.handlePointerUp as EventListener
    );
  }
}
