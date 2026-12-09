import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { GameState } from './game-state';
import { shuffle } from './games';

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
  template: `
    <div class="ws-letters" [class.shake]="wrong()">
      @for (l of scrambled(); track $index) { <span class="ws-tile">{{ l }}</span> }
    </div>
    @if (reveal(); as w) {
      <p class="game-caption">It was <strong>{{ w }}</strong></p>
    } @else {
      <p class="game-caption">{{ word().length }} letters</p>
    }
    <form class="game-answer" (submit)="$event.preventDefault(); submit()">
      <input #box class="input game-input" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your word"
        [value]="guess()" (input)="guess.set($any($event.target).value)" aria-label="Your word" />
      <button type="submit" class="btn btn-primary">Enter</button>
      <button type="button" class="btn btn-ghost" (click)="skip()">Skip</button>
    </form>
  `,
  styles: `
    .ws-letters { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin: 12px 0 4px; }
    .ws-tile { width: clamp(40px, 11vw, 52px); aspect-ratio: 1; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--border-strong); background: var(--surface); color: var(--text); font-family: var(--mono); font-size: clamp(1.2rem, 5vw, 1.5rem); font-weight: 500; text-transform: uppercase; box-shadow: 0 2px 0 var(--border); }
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

  constructor() {
    this.nextWord();
    afterNextRender(() => this.box()?.nativeElement.focus());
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
    }
    this.box()?.nativeElement.focus();
  }

  protected skip(): void {
    if (!this.state.playing) return;
    this.state.miss();
    this.reveal.set(this.word());
    this.nextWord();
    this.box()?.nativeElement.focus();
  }
}
