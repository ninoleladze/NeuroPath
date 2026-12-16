import { Component, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

const STEP_MS = 2200;
const LIT_MS = 1100;

/**
 * Position N-back: a tile lights up every step. Press MATCH when it is in the same place as
 * N steps ago. Starts at 1-back; six correct calls in a row raise N (up to 4).
 */
@Component({
  selector: 'app-n-back',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <p class="game-caption">Same place as <strong>{{ n() }}</strong> {{ n() === 1 ? 'step' : 'steps' }} ago? Press <strong>Match</strong></p>
    <div class="nb-grid" [class.shake]="wrong()">
      @for (i of cells; track i) {
        <span class="nb-cell" [class.lit]="lit() === i"></span>
      }
    </div>
    <button type="button" class="btn btn-primary btn-lg nb-match" [class.pressed]="pressed()" (click)="press()">Match <small class="kbd-hint">Space</small></button>
    <p class="game-caption">{{ n() }}-back · step <strong>{{ step() }}</strong></p>
  `,
  styles: `
    .nb-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; width: min(100%, 300px, max(180px, 100svh - 360px)); margin: 0 auto 16px; }
    .nb-cell { aspect-ratio: 1; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--border); transition: background 0.15s; }
    .nb-cell.lit { background: var(--primary); border-color: var(--primary); }
    .nb-match { display: flex; gap: 10px; align-items: center; justify-content: center; margin: 0 auto; min-width: 200px; height: 56px; touch-action: manipulation; }
    .nb-match small { font-family: var(--mono); font-weight: 400; opacity: 0.7; font-size: 0.72rem; }
    .nb-match.pressed { transform: scale(0.96); filter: brightness(0.9); }
  `,
})
export class NBack {
  private readonly state = inject(GameState);
  protected readonly cells = Array.from({ length: 9 }, (_, i) => i);
  protected readonly n = signal(1);
  protected readonly step = signal(0);
  protected readonly lit = signal<number | null>(null);
  protected readonly pressed = signal(false);
  protected readonly wrong = signal(false);
  private history: number[] = [];
  private answered = false;
  private run = 0;

  constructor() {
    this.state.later(() => this.tick(), 400);
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      this.press();
    }
  }

  private isMatch(): boolean {
    const h = this.history;
    return h.length > this.n() && h[h.length - 1] === h[h.length - 1 - this.n()];
  }

  /** Scores the step that just ended, then shows the next tile. */
  private tick(): void {
    if (!this.answered && this.isMatch()) this.fail(0);
    this.answered = false;

    const n = this.n();
    const h = this.history;
    // About a third of steps are matches once there is enough history.
    const pos = h.length >= n && Math.random() < 0.33 ? h[h.length - n] : randInt(0, 8);
    h.push(pos);
    if (h.length > 12) h.shift();
    this.step.update((s) => s + 1);
    this.lit.set(pos);
    this.state.later(() => this.lit.set(null), LIT_MS);
    this.state.later(() => this.tick(), STEP_MS);
  }

  protected press(): void {
    if (!this.state.playing || this.answered || this.history.length === 0) return;
    this.answered = true;
    this.pressed.set(true);
    this.state.later(() => this.pressed.set(false), 150);
    if (this.isMatch()) {
      this.state.hit(10 * this.n());
      if (++this.run >= 6 && this.n() < 4) {
        this.run = 0;
        this.n.update((x) => x + 1);
        this.history = [];
      }
    } else {
      this.fail(5);
    }
  }

  private fail(penalty: number): void {
    this.state.miss(penalty);
    this.run = 0;
    this.wrong.set(true);
    this.state.later(() => this.wrong.set(false), 350);
  }
}
