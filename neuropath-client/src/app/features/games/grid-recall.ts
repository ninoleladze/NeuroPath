import { Component, computed, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { shuffle } from './games';

type Phase = 'show' | 'input' | 'win' | 'fail';

@Component({
  selector: 'app-grid-recall',
  template: `
    <p class="game-caption">
      @switch (phase()) {
        @case ('show') { Memorise <strong>{{ level() }}</strong> tiles… }
        @case ('input') { Tap the tiles · {{ picked().size }} / {{ level() }} }
        @case ('win') { <strong class="ok">Perfect!</strong> }
        @case ('fail') { <strong class="bad">Not quite</strong> — here they were }
      }
    </p>
    <div class="gr-grid" [style.grid-template-columns]="'repeat(' + size() + ', minmax(0, 1fr))'">
      @for (i of cells(); track i) {
        <button type="button" class="gr-cell" [disabled]="phase() !== 'input'"
          [class.lit]="(phase() !== 'input' && targets().has(i)) || picked().has(i)"
          [class.bad]="phase() === 'fail' && wrongCell() === i"
          (click)="tap(i)" [attr.aria-label]="'Tile ' + (i + 1)"></button>
      }
    </div>
    <p class="game-caption">Level <strong>{{ level() }}</strong></p>
  `,
  styles: `
    .gr-grid { display: grid; gap: 8px; width: min(100%, 380px, max(240px, 100svh - 290px)); margin: 0 auto; }
    .gr-cell { aspect-ratio: 1; min-width: 0; padding: 0; touch-action: manipulation; -webkit-tap-highlight-color: transparent; border-radius: 8px; border: 1px solid var(--border); background: var(--surface-2); cursor: pointer; transition: background 0.2s, transform 0.1s, box-shadow 0.2s; }
    .gr-cell:disabled { cursor: default; }
    .gr-cell:not(:disabled):hover { border-color: var(--primary); }
    .gr-cell.lit { background: var(--primary); border-color: var(--primary); }
    .gr-cell.bad { background: var(--danger); }
    .ok { color: var(--success); } .bad { color: var(--danger); }
  `,
})
export class GridRecall {
  private readonly state = inject(GameState);
  protected readonly level = signal(3);
  protected readonly size = computed(() => (this.level() <= 5 ? 4 : 5));
  protected readonly cells = computed(() => Array.from({ length: this.size() * this.size() }, (_, i) => i));
  protected readonly targets = signal(new Set<number>());
  protected readonly picked = signal(new Set<number>());
  protected readonly phase = signal<Phase>('show');
  protected readonly wrongCell = signal<number | null>(null);

  constructor() {
    this.round();
  }

  private round(): void {
    this.targets.set(new Set(shuffle(this.cells()).slice(0, this.level())));
    this.picked.set(new Set());
    this.wrongCell.set(null);
    this.phase.set('show');
    this.state.later(() => this.phase.set('input'), 900 + this.level() * 150);
  }

  protected tap(i: number): void {
    if (this.phase() !== 'input' || this.picked().has(i)) return;
    if (!this.targets().has(i)) {
      this.state.miss();
      this.wrongCell.set(i);
      this.phase.set('fail');
      this.level.update((l) => Math.max(3, l - 1));
      this.state.later(() => this.round(), 1100);
      return;
    }
    this.picked.update((p) => new Set(p).add(i));
    this.state.hit(3);
    if (this.picked().size === this.level()) {
      this.phase.set('win');
      this.state.bonus(this.level() * 5);
      this.level.update((l) => Math.min(12, l + 1));
      this.state.later(() => this.round(), 600);
    }
  }
}
