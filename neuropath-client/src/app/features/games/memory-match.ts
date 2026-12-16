import { Component, inject, signal } from '@angular/core';
import { Icon } from '../../shared/icon';
import { GameState } from './game-state';
import { shuffle } from './games';

interface Card {
  symbol: string;
  flipped: boolean;
  matched: boolean;
}

const SYMBOLS = ['zap', 'target', 'puzzle', 'flame', 'moon', 'star', 'book', 'trophy', 'palette', 'layers', 'bulb', 'clock'];

@Component({
  selector: 'app-memory-match',
  imports: [Icon],
  template: `
    <div class="mm-grid">
      @for (c of cards(); track $index) {
        <button type="button" class="mm-card" [class.flipped]="c.flipped || c.matched" [class.matched]="c.matched"
          (click)="flip($index)" [attr.aria-label]="c.flipped || c.matched ? c.symbol : 'Hidden card'">
          <span class="mm-inner">
            <span class="mm-face mm-back"><app-icon name="brain" [size]="22" /></span>
            <span class="mm-face mm-front"><app-icon [name]="c.symbol" [size]="30" /></span>
          </span>
        </button>
      }
    </div>
    <p class="game-caption">Boards cleared: <strong>{{ boards() }}</strong> · Moves: <strong>{{ moves() }}</strong></p>
  `,
  styles: `
    .mm-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; width: min(100%, 420px, max(240px, 100svh - 290px)); margin: 0 auto; }
    .mm-card { aspect-ratio: 1; min-width: 0; border: 0; padding: 0; touch-action: manipulation; -webkit-tap-highlight-color: transparent; background: none; cursor: pointer; perspective: 600px; }
    .mm-inner { position: relative; display: block; width: 100%; height: 100%; transition: transform 0.35s; transform-style: preserve-3d; }
    .mm-card.flipped .mm-inner { transform: rotateY(180deg); }
    .mm-face { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 10px; backface-visibility: hidden; }
    .mm-back { background: var(--surface-2); border: 1px solid var(--border); color: var(--border-strong); }
    .mm-card:hover .mm-back { border-color: var(--primary); color: var(--primary); }
    .mm-front { background: var(--surface); border: 1px solid var(--border-strong); color: var(--text); transform: rotateY(180deg); }
    .mm-card.matched .mm-front { border-color: var(--primary); background: var(--primary-soft); color: var(--primary); }
  `,
})
export class MemoryMatch {
  private readonly state = inject(GameState);
  protected readonly cards = signal<Card[]>([]);
  protected readonly boards = signal(0);
  protected readonly moves = signal(0);
  private open: number[] = [];
  private locked = false;

  constructor() {
    this.deal();
  }

  private deal(): void {
    const picks = shuffle(SYMBOLS).slice(0, 8);
    this.cards.set(shuffle([...picks, ...picks]).map((symbol) => ({ symbol, flipped: false, matched: false })));
    this.open = [];
    this.locked = false;
  }

  protected flip(i: number): void {
    const card = this.cards()[i];
    if (this.locked || card.flipped || card.matched || !this.state.playing) return;
    this.setCard(i, { flipped: true });
    this.open.push(i);
    if (this.open.length < 2) return;

    const [a, b] = this.open;
    this.open = [];
    this.moves.update((m) => m + 1);
    if (this.cards()[a].symbol === this.cards()[b].symbol) {
      this.setCard(a, { matched: true });
      this.setCard(b, { matched: true });
      this.state.hit(10);
      if (this.cards().every((c) => c.matched)) {
        this.boards.update((n) => n + 1);
        this.state.bonus(30);
        this.locked = true;
        this.state.later(() => this.deal(), 700);
      }
    } else {
      this.state.miss();
      this.locked = true;
      this.state.later(() => {
        this.setCard(a, { flipped: false });
        this.setCard(b, { flipped: false });
        this.locked = false;
      }, 750);
    }
  }

  private setCard(i: number, patch: Partial<Card>): void {
    this.cards.update((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }
}
