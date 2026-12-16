import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

/** Smallest tile edge in px: big enough to hit reliably with a finger (WCAG target size is 44 px). */
const MIN_TILE = 44;
const MAX_COLS = 7;

/** A grid of same-coloured tiles with one slightly different shade. Grid grows, the difference shrinks. */
@Component({
  selector: 'app-odd-one-out',
  template: `
    <p class="game-caption">Tap the <strong>different shade</strong></p>
    <div
      #grid
      class="oo-grid"
      [class.shake]="wrong()"
      [style.grid-template-columns]="'repeat(' + size() + ', minmax(0, 1fr))'"
      [style.gap.px]="gap()"
    >
      @for (i of cells(); track i) {
        <button type="button" class="oo-cell" [style.background]="i === odd() ? oddColour() : baseColour()" (click)="tap(i)" [attr.aria-label]="'Tile ' + (i + 1)"></button>
      }
    </div>
    <p class="game-caption">Level <strong>{{ level() }}</strong></p>
  `,
  styles: `
    /* Square board that fits the screen: full width on phones, but never taller than the space under the HUD. */
    .oo-grid {
      display: grid;
      width: min(100%, 400px, max(240px, 100vh - 290px));
      width: min(100%, 400px, max(240px, 100svh - 290px));
      margin: 0 auto;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    .oo-cell {
      aspect-ratio: 1;
      min-width: 0;
      padding: 0;
      border: 0;
      border-radius: 8px;
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      transition: transform 0.1s;
    }
    .oo-cell:active { transform: scale(0.94); }
    .oo-cell:focus-visible { outline: 3px solid var(--text); outline-offset: 2px; }
  `,
})
export class OddOneOut {
  private readonly state = inject(GameState);
  private readonly destroyRef = inject(DestroyRef);
  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('grid');

  protected readonly level = signal(1);
  /** Most columns that still give finger-sized tiles at the board's current width. */
  private readonly maxCols = signal(MAX_COLS);
  protected readonly size = computed(() => Math.min(this.maxCols(), 2 + Math.floor((this.level() + 1) / 2)));
  protected readonly gap = computed(() => (this.size() >= 6 ? 5 : 6));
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

    afterNextRender(() => {
      const el = this.grid().nativeElement;
      const measure = () => {
        const width = el.clientWidth;
        if (!width) return;
        const gap = 5;
        const cols = Math.max(4, Math.min(MAX_COLS, Math.floor((width + gap) / (MIN_TILE + gap))));
        if (cols === this.maxCols()) return;
        const before = this.size();
        this.maxCols.set(cols);
        // A smaller board (e.g. after rotating the phone) may no longer contain the odd tile.
        if (this.size() !== before) this.deal();
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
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
