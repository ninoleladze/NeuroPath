import { Component, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { shuffle } from './games';

interface Card {
  symbol: string;
  flipped: boolean;
  matched: boolean;
}

const SYMBOLS = ['🧠', '⚡', '🎯', '🧩', '🔥', '🌙', '🎵', '🍀', '🚀', '💎', '🌈', '🦋'];

@Component({
  selector: 'app-memory-match',
  template: `
    <div class="mm-grid">
      @for (c of cards(); track $index) {
        <button type="button" class="mm-card" [class.flipped]="c.flipped || c.matched" [class.matched]="c.matched"
          (click)="flip($index)" [attr.aria-label]="c.flipped || c.matched ? c.symbol : 'Hidden card'">
          <span class="mm-inner">
            <span class="mm-face mm-back">?</span>
            <span class="mm-face mm-front">{{ c.symbol }}</span>
          </span>
        </button>
      }
    </div>
    <p class="game-caption">Boards cleared: <strong>{{ boards() }}</strong> · Moves: <strong>{{ moves() }}</strong></p>
  `,
  styles: `
    .mm-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; max-width: 420px; margin: 0 auto; }
    .mm-card { aspect-ratio: 1; border: 0; padding: 0; background: none; cursor: pointer; perspective: 600px; }
    .mm-inner { position: relative; display: block; width: 100%; height: 100%; transition: transform 0.35s; transform-style: preserve-3d; }
    .mm-card.flipped .mm-inner { transform: rotateY(180deg); }
    .mm-face { position: absolute; inset: 0; display: grid; place-items: center; border-radius: 14px; backface-visibility: hidden; font-size: clamp(1.6rem, 6vw, 2.3rem); }
    .mm-back { background: var(--gradient); color: rgba(255,255,255,0.85); font-weight: 800; box-shadow: var(--shadow); }
    .mm-front { background: var(--surface-2); border: 1px solid var(--border); transform: rotateY(180deg); }
    .mm-card.matched .mm-front { border-color: var(--success); background: color-mix(in srgb, var(--success) 14%, var(--surface-2)); box-shadow: 0 0 18px -6px var(--success); }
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
