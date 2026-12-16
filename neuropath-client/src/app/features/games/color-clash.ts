import { Component, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { randInt, shuffle } from './games';

interface Colour {
  name: string;
  hex: string;
}

const COLOURS: Colour[] = [
  { name: 'RED', hex: '#ef4444' },
  { name: 'BLUE', hex: '#3b82f6' },
  { name: 'GREEN', hex: '#22c55e' },
  { name: 'YELLOW', hex: '#eab308' },
  { name: 'PURPLE', hex: '#a855f7' },
];

@Component({
  selector: 'app-color-clash',
  template: `
    @let r = round();
    <div class="cc-word" [style.color]="r.ink.hex" [class.shake]="wrong()">{{ r.word.name }}</div>
    <p class="game-caption">What colour is the <strong>ink</strong>?</p>
    <div class="cc-options">
      @for (o of r.options; track o.name) {
        <button type="button" class="cc-option" (click)="answer(o)">
          <span class="cc-swatch" [style.background]="o.hex"></span>{{ o.name }}
        </button>
      }
    </div>
  `,
  styles: `
    .cc-word { text-align: center; font-size: clamp(2.6rem, 10vw, 4rem); font-weight: 700; letter-spacing: -0.02em; margin: 12px 0 4px; }
    .cc-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; max-width: 420px; margin: 0 auto; }
    .cc-option { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 52px; padding: 12px; border-radius: 10px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-family: var(--mono); font-weight: 500; letter-spacing: 0.06em; cursor: pointer; transition: transform 0.1s, border-color 0.15s; }
    .cc-option:hover { border-color: var(--primary); }
    .cc-option:active { transform: scale(0.96); }
    .cc-swatch { width: 14px; height: 14px; border-radius: 50%; }
  `,
})
export class ColorClash {
  private readonly state = inject(GameState);
  protected readonly round = signal(this.next());
  protected readonly wrong = signal(false);

  private next() {
    const word = COLOURS[randInt(0, COLOURS.length - 1)];
    // Mostly mismatched (the Stroop effect), sometimes the same to keep you honest.
    const ink = Math.random() < 0.2 ? word : shuffle(COLOURS.filter((c) => c !== word))[0];
    const options = shuffle([ink, ...shuffle(COLOURS.filter((c) => c !== ink)).slice(0, 3)]);
    return { word, ink, options };
  }

  protected answer(choice: Colour): void {
    if (!this.state.playing) return;
    if (choice === this.round().ink) {
      this.state.hit(10 + Math.min(this.state.streak(), 5) * 2);
    } else {
      this.state.miss(5);
      this.wrong.set(true);
      this.state.later(() => this.wrong.set(false), 350);
    }
    this.round.set(this.next());
  }
}
