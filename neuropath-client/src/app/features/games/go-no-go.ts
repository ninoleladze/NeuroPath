import { Component, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

type Signal = 'go' | 'stop' | null;

/**
 * Go / No-Go: tap fast on a green circle, hold back on a red square.
 * Faster taps score more; the pace quickens as you go.
 */
@Component({
  selector: 'app-go-no-go',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <p class="game-caption"><strong class="go">Green circle</strong>: tap! · <strong class="stop">Red square</strong>: don't!</p>
    <button type="button" class="gn-pad" [class.shake]="wrong()" (pointerdown)="tap()" aria-label="Tap pad">
      @switch (shown()) {
        @case ('go') { <span class="gn-shape circle"></span> }
        @case ('stop') { <span class="gn-shape square"></span> }
        @default { <span class="gn-dot"></span> }
      }
      @if (reaction(); as ms) { <span class="gn-ms">{{ ms }} ms</span> }
    </button>
    <p class="game-caption"><span class="kbd-hint">Tap the pad or press <strong>Space</strong> · </span>Window <strong>{{ windowMs() }} ms</strong></p>
  `,
  styles: `
    .gn-pad { position: relative; display: grid; place-items: center; width: min(100%, 340px, max(220px, (100svh - 300px) * 1.3)); aspect-ratio: 1.3; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; margin: 0 auto; border-radius: 16px; border: 1px solid var(--border); background: var(--surface-2); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
    .gn-shape { width: 110px; height: 110px; animation: pop 0.15s; }
    .circle { border-radius: 50%; background: #22c55e; box-shadow: 0 0 30px rgba(34, 197, 94, 0.45); }
    .square { border-radius: 10px; background: #ef4444; box-shadow: 0 0 30px rgba(239, 68, 68, 0.45); }
    .gn-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--text-muted); opacity: 0.5; }
    .gn-ms { position: absolute; bottom: 10px; font-family: var(--mono); font-size: 0.8rem; color: var(--text-muted); }
    .go { color: #22c55e !important; } .stop { color: #ef4444 !important; }
  `,
})
export class GoNoGo {
  private readonly state = inject(GameState);
  protected readonly shown = signal<Signal>(null);
  protected readonly wrong = signal(false);
  protected readonly reaction = signal<number | null>(null);
  protected readonly windowMs = signal(900);
  private shownAt = 0;
  private tapped = false;
  private trial = 0;

  constructor() {
    this.state.later(() => this.show(), 600);
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      e.preventDefault();
      this.tap();
    }
  }

  private show(): void {
    this.trial++;
    this.tapped = false;
    this.shown.set(Math.random() < 0.72 ? 'go' : 'stop');
    this.shownAt = performance.now();
    const shownNow = this.shown();
    this.state.later(() => this.close(shownNow), this.windowMs());
  }

  /** The window for this signal is over: score a missed go, or reward holding back on a stop. */
  private close(was: Signal): void {
    if (!this.tapped) {
      if (was === 'go') this.fail(0);
      else this.state.hit(5);
    }
    this.shown.set(null);
    if (this.trial % 8 === 0) this.windowMs.update((w) => Math.max(500, w - 50));
    this.state.later(() => this.show(), randInt(350, 900));
  }

  protected tap(): void {
    if (!this.state.playing || this.tapped) return;
    const now = this.shown();
    if (now === null) return; // tapping between signals does nothing
    this.tapped = true;
    if (now === 'go') {
      const ms = Math.round(performance.now() - this.shownAt);
      this.reaction.set(ms);
      this.state.hit(5 + Math.max(0, Math.round((this.windowMs() - ms) / 40)));
    } else {
      this.fail(10);
    }
  }

  private fail(penalty: number): void {
    this.state.miss(penalty);
    this.wrong.set(true);
    this.state.later(() => this.wrong.set(false), 350);
  }
}
