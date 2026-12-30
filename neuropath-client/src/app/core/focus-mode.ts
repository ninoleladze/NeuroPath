import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/**
 * Focus mode while a game runs: the shell hides its top bar and footer, the screen is kept awake
 * (Screen Wake Lock, where the browser has it) and the player can switch the page to full screen.
 * Leaving focus mode undoes all three, including full screen if we turned it on.
 */
@Injectable({ providedIn: 'root' })
export class FocusMode {
  private readonly document = inject(DOCUMENT);

  /** True while a game is being played; the shell hides its chrome. */
  readonly active = signal(false);
  /** True while the page is in browser full screen. */
  readonly fullscreen = signal(false);
  /** Full screen needs the Fullscreen API on ordinary elements (not on iPhone Safari, for example). */
  readonly canFullscreen = !!this.document.fullscreenEnabled && typeof this.document.documentElement.requestFullscreen === 'function';

  private wakeLock: WakeLockSentinel | null = null;
  private ownFullscreen = false;

  constructor() {
    this.document.addEventListener('fullscreenchange', () => {
      const on = !!this.document.fullscreenElement;
      this.fullscreen.set(on);
      if (!on) this.ownFullscreen = false;
    });
    // The browser drops the wake lock when the tab is hidden; take it again when the player comes back.
    this.document.addEventListener('visibilitychange', () => {
      if (this.document.visibilityState === 'visible' && this.active()) void this.keepAwake();
    });
  }

  enter(): void {
    if (this.active()) return;
    this.active.set(true);
    void this.keepAwake();
  }

  leave(): void {
    if (!this.active()) return;
    this.active.set(false);
    this.releaseWakeLock();
    if (this.ownFullscreen && this.document.fullscreenElement) {
      this.document.exitFullscreen?.().catch(() => undefined);
    }
    this.ownFullscreen = false;
  }

  async toggleFullscreen(): Promise<void> {
    if (!this.canFullscreen) return;
    try {
      if (this.document.fullscreenElement) {
        await this.document.exitFullscreen();
      } else {
        await this.document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        this.ownFullscreen = true;
      }
    } catch {
      /* refused (no user gesture, or blocked by the browser): the game just stays in the page */
    }
  }

  private async keepAwake(): Promise<void> {
    if (this.wakeLock || !('wakeLock' in navigator)) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!this.active()) {
        void lock.release();
        return;
      }
      this.wakeLock = lock;
      lock.addEventListener('release', () => {
        if (this.wakeLock === lock) this.wakeLock = null;
      });
    } catch {
      /* not allowed (battery saver, hidden tab): the screen may dim as usual */
    }
  }

  private releaseWakeLock(): void {
    const lock = this.wakeLock;
    this.wakeLock = null;
    void lock?.release().catch(() => undefined);
  }
}
