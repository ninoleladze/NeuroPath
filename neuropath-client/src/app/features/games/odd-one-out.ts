import { Component, computed, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

/** A grid of same-coloured tiles with one slightly different shade. Grid grows, the difference shrinks. */
@Component({
  selector: 'app-odd-one-out',
  template: `
    <p class="game-caption">Tap the tile with a <strong>different shade</strong></p>
    <div class="oo-grid" [class.shake]="wrong()" [style.grid-template-columns]="'repeat(' + size() + ', 1fr)'">
      @for (i of cells(); track i) {
        <button type="button" class="oo-cell" [style.background]="i === odd() ? oddColour() : baseColour()" (click)="tap(i)" [attr.aria-label]="'Tile ' + (i + 1)"></button>
      }
    </div>
    <p class="game-caption">Level <strong>{{ level() }}</strong></p>
  `,
  styles: `
    .oo-grid { display: grid; gap: 6px; width: min(100%, 380px); margin: 0 auto; }
    .oo-cell { aspect-ratio: 1; border: 0; border-radius: 8px; cursor: pointer; transition: transform 0.1s; }
    .oo-cell:active { transform: scale(0.94); }
  `,
})
export class OddOneOut {
  private readonly state = inject(GameState);
  protected readonly level = signal(1);
  protected readonly size = computed(() => Math.min(7, 2 + Math.floor((this.level() + 1) / 2)));
  protected readonly cells = computed(() => Array.from({ length: this.size() * this.size() }, (_, i) => i));
  protected readonly odd = signal(0);
  private readonly hue = signal(0);
  private readonly sat = signal(60);
  private readonly light = signal(50);
  /** Lightness difference of the odd tile: easy at first, very subtle later. */
  private readonly delta = computed(() => Math.max(4, 24 - this.level() * 1.6));
  protected readonly wrong = signal(false);

  protected readonly baseColour = computed(() => `hsl(${this.hue()} ${this.sat()}% ${this.light()}%)`);
  protected readonly oddColour = computed(() => {
    const l = this.light() > 50 ? this.light() - this.delta() : this.light() + this.delta();
    return `hsl(${this.hue()} ${this.sat()}% ${l}%)`;
  });

  constructor() {
    this.deal();
  }

  private deal(): void {
    this.hue.set(randInt(0, 359));
    this.sat.set(randInt(45, 80));
    this.light.set(randInt(38, 62));
    this.odd.set(randInt(0, this.size() * this.size() - 1));
  }

  protected tap(i: number): void {
    if (!this.state.playing) return;
    if (i === this.odd()) {
      this.state.hit(8 + this.level() * 2);
      this.level.update((l) => Math.min(20, l + 1));
    } else {
      this.state.miss(3);
      this.level.update((l) => Math.max(1, l - 1));
      this.wrong.set(true);
      this.state.later(() => this.wrong.set(false), 350);
    }
    this.deal();
  }
}
