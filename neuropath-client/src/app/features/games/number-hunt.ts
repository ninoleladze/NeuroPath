import { Component, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { shuffle } from './games';

@Component({
  selector: 'app-number-hunt',
  template: `
    <p class="game-caption">Find <strong class="nh-next">{{ next() }}</strong></p>
    <div class="nh-grid" [style.grid-template-columns]="'repeat(' + size() + ', minmax(0, 1fr))'">
      @for (n of numbers(); track n) {
        <button type="button" class="nh-cell" [class.found]="n < next()" [class.shake]="wrong() === n" (click)="tap(n)">{{ n }}</button>
      }
    </div>
    <p class="game-caption">Grids finished: <strong>{{ grids() }}</strong></p>
  `,
  styles: `
    .nh-next { font-size: 1.3rem; color: var(--primary) !important; }
    .nh-grid { display: grid; gap: 8px; width: min(100%, 420px, max(240px, 100svh - 300px)); margin: 0 auto; }
    .nh-cell { aspect-ratio: 1; min-width: 0; padding: 0; touch-action: manipulation; -webkit-tap-highlight-color: transparent; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-family: var(--mono); font-size: clamp(1rem, 4.5vw, 1.3rem); font-weight: 500; cursor: pointer; transition: background 0.15s, transform 0.1s; }
    .nh-cell:hover { border-color: var(--primary); }
    .nh-cell:active { transform: scale(0.94); }
    .nh-cell.found { background: var(--primary-soft); color: var(--primary); border-color: transparent; }
  `,
})
export class NumberHunt {
  private readonly state = inject(GameState);
  protected readonly size = signal(4);
  protected readonly numbers = signal<number[]>([]);
  protected readonly next = signal(1);
  protected readonly grids = signal(0);
  protected readonly wrong = signal<number | null>(null);

  constructor() {
    this.deal();
  }

  private deal(): void {
    const total = this.size() * this.size();
    this.numbers.set(shuffle(Array.from({ length: total }, (_, i) => i + 1)));
    this.next.set(1);
  }

  protected tap(n: number): void {
    if (!this.state.playing || n < this.next()) return;
    if (n !== this.next()) {
      this.state.miss(1);
      this.wrong.set(n);
      this.state.later(() => this.wrong.set(null), 350);
      return;
    }
    this.state.hit(2);
    this.next.update((x) => x + 1);
    if (this.next() > this.numbers().length) {
      this.grids.update((g) => g + 1);
      this.state.bonus(this.size() * 5);
      this.size.set(5);
      this.state.later(() => this.deal(), 400);
    }
  }
}
