import { Component, ElementRef, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../../shared/icon';
import { GameState } from './game-state';
import { shuffle } from './games';
import { isTouchDevice } from './touch';

const WORDS = [
  'brain', 'focus', 'logic', 'smile', 'dream', 'cloud', 'river', 'heart', 'apple', 'chair', 'dance', 'earth',
  'magic', 'sound', 'storm', 'tiger', 'water', 'quick', 'sharp', 'think', 'learn', 'train', 'light', 'music',
  'memory', 'neuron', 'puzzle', 'signal', 'planet', 'garden', 'rocket', 'silver', 'castle', 'window', 'bridge',
  'forest', 'island', 'orange', 'pencil', 'summer', 'winter', 'coffee', 'guitar', 'jungle', 'market', 'rabbit',
  'school', 'travel', 'yellow', 'animal', 'button', 'camera', 'dragon', 'energy', 'flower', 'friend', 'mirror',
  'nature', 'people', 'silent', 'stream', 'tomato', 'valley', 'wonder', 'balance', 'journey', 'thought', 'science',
];

@Component({
  selector: 'app-word-scramble',
  imports: [Icon],
  template: `
    <div class="ws-letters" [class.shake]="wrong()" role="group" aria-label="Letters">
      @for (l of scrambled(); track $index) {
        <button type="button" class="ws-tile" [disabled]="used().has($index)" (click)="tapTile($index)">{{ l }}</button>
      }
    </div>
    @if (reveal(); as w) {
      <p class="game-caption">It was <strong>{{ w }}</strong></p>
    } @else {
      <p class="game-caption">{{ word().length }} letters · {{ touch ? 'tap them in order' : 'type or tap them' }}</p>
    }
    <form class="game-answer" (submit)="$event.preventDefault(); submit()">
      <input #box class="input game-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your word" aria-label="Your word"
        [attr.inputmode]="touch ? 'none' : null" [readOnly]="touch"
        [value]="guess()" (input)="guess.set($any($event.target).value)" />
      @if (touch) {
        <button type="button" class="btn ws-del" (click)="backspace()" [disabled]="!guess()" aria-label="Delete last letter"><app-icon name="back" [size]="18" /></button>
      } @else {
        <button type="submit" class="btn btn-primary">Enter</button>
      }
      <button type="button" class="btn btn-ghost" (click)="skip()">Skip</button>
    </form>
  `,
  styles: `
    .ws-letters { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 12px 0 4px; }
    .ws-tile {
      width: clamp(44px, 11vw, 52px); aspect-ratio: 1; display: grid; place-items: center; padding: 0; border-radius: 8px;
      border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font: inherit; font-family: var(--mono);
      font-size: clamp(1.2rem, 5vw, 1.5rem); font-weight: 500; text-transform: uppercase; box-shadow: 0 2px 0 var(--border);
      cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform 0.08s, opacity 0.15s;
    }
    .ws-tile:not(:disabled):hover { border-color: var(--primary); }
    .ws-tile:active { transform: translateY(1px); }
    .ws-tile:disabled { opacity: 0.3; cursor: default; box-shadow: none; }
    .ws-del { width: 52px; padding: 0; }
  `,
})
export class WordScramble {
  private readonly state = inject(GameState);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly deck = shuffle(WORDS);
  private index = 0;

  protected readonly word = signal('');
  protected readonly scrambled = signal<string[]>([]);
  protected readonly guess = signal('');
  protected readonly wrong = signal(false);
  protected readonly reveal = signal<string | null>(null);
  /** Phones build the word by tapping the letter tiles instead of opening the system keyboard. */
  protected readonly touch = isTouchDevice();

  /** Tiles already spelled out in the answer (each typed letter uses the first free matching tile). */
  protected readonly used = computed(() => {
    const used = new Set<number>();
    const tiles = this.scrambled();
    for (const ch of this.guess().trim().toLowerCase()) {
      const i = tiles.findIndex((t, k) => t === ch && !used.has(k));
      if (i >= 0) used.add(i);
    }
    return used;
  });

  constructor() {
    this.nextWord();
    if (!this.touch) afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected tapTile(i: number): void {
    if (!this.state.playing || this.used().has(i)) return;
    this.guess.update((g) => g.trim() + this.scrambled()[i]);
    if (this.guess().length === this.word().length) this.submit();
    else if (!this.touch) this.box()?.nativeElement.focus();
  }

  protected backspace(): void {
    this.guess.update((g) => g.slice(0, -1));
  }

  private nextWord(): void {
    const w = this.deck[this.index++ % this.deck.length];
    let letters = shuffle([...w]);
    while (letters.join('') === w) letters = shuffle([...w]);
    this.word.set(w);
    this.scrambled.set(letters);
    this.guess.set('');
  }

  protected submit(): void {
    const g = this.guess().trim().toLowerCase();
    if (!g || !this.state.playing) return;
    // Another real word from the list with the same letters (heart/earth) also counts.
    const sameLetters = [...g].sort().join('') === [...this.word()].sort().join('');
    if (g === this.word() || (sameLetters && WORDS.includes(g))) {
      this.state.hit(this.word().length * 3);
      this.reveal.set(null);
      this.nextWord();
    } else {
      this.state.miss();
      this.wrong.set(true);
      this.state.later(() => this.wrong.set(false), 350);
      // Tapped letters are given back so the next try starts from a full row.
      if (this.touch) this.guess.set('');
    }
    if (!this.touch) this.box()?.nativeElement.focus();
  }

  protected skip(): void {
    if (!this.state.playing) return;
    this.state.miss();
    this.reveal.set(this.word());
    this.nextWord();
    if (!this.touch) this.box()?.nativeElement.focus();
  }
}
