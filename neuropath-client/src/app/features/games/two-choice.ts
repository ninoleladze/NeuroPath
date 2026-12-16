import { Component, Directive, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

/** One round of a left/right game: what to show and which side is correct. */
interface Round {
  /** Shown above the buttons (Same or Different) or inside the buttons (Which Is Bigger). */
  left: string;
  right: string;
  correct: 'left' | 'right';
}

/**
 * Shared base for quick left/right decision games: two buttons, ← / → keys,
 * points grow with the streak, a wrong answer costs 5.
 */
@Directive()
abstract class TwoChoiceGame {
  protected readonly state = inject(GameState);
  protected readonly level = signal(1);
  protected readonly wrong = signal(false);
  protected readonly round = signal<Round>({ left: '', right: '', correct: 'left' });
  private rightInLevel = 0;

  protected abstract next(level: number): Round;

  protected start(): void {
    this.round.set(this.next(this.level()));
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowLeft') { e.preventDefault(); this.answer('left'); }
    if (e.key === 'ArrowRight') { e.preventDefault(); this.answer('right'); }
  }

  protected answer(side: 'left' | 'right'): void {
    if (!this.state.playing) return;
    if (side === this.round().correct) {
      this.state.hit(10 + Math.min(this.state.streak(), 5) * 2 + (this.level() - 1) * 2);
      if (++this.rightInLevel >= 6) {
        this.rightInLevel = 0;
        this.level.update((l) => Math.min(6, l + 1));
      }
    } else {
      this.state.miss(5);
      this.rightInLevel = 0;
      this.wrong.set(true);
      this.state.later(() => this.wrong.set(false), 350);
    }
    this.round.set(this.next(this.level()));
  }
}

const TC_STYLES = `
  .tc-keys { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; max-width: 460px; margin: 0 auto; }
  .tc-key { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 64px; padding: 14px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; border-radius: 12px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; transition: transform 0.1s, border-color 0.15s; }
  .tc-key:hover { border-color: var(--primary); }
  .tc-key:active { transform: scale(0.96); }
  .tc-key small { font-family: var(--mono); font-weight: 400; font-size: 0.7rem; color: var(--text-muted); }
  .tc-big { font-family: var(--mono); font-size: clamp(1.3rem, 5vw, 1.9rem); font-weight: 500; }
`;

// ---------------------------------------------------------------------------------------------

const SYMBOLS = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ';
/** Characters that are easy to confuse, so "different" pairs are genuinely tricky. */
const LOOKALIKES: Record<string, string> = { '0': 'D', D: '0', '1': '7', '7': '1', '5': 'S', S: '5', '8': 'B', B: '8', '2': 'Z', Z: '2', M: 'N', N: 'M', U: 'V', V: 'U', '6': '9', '9': '6', E: 'F', F: 'E' };

@Component({
  selector: 'app-same-different',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @let r = round();
    <div class="sd-pair" [class.shake]="wrong()">
      <span class="sd-code">{{ r.left }}</span>
      <span class="sd-code">{{ r.right }}</span>
    </div>
    <p class="game-caption">Are the two codes exactly the <strong>same</strong>?</p>
    <div class="tc-keys">
      <button type="button" class="tc-key" (click)="answer('left')">Same <small class="kbd-hint">←</small></button>
      <button type="button" class="tc-key" (click)="answer('right')">Different <small class="kbd-hint">→</small></button>
    </div>
    <p class="game-caption">Length <strong>{{ r.left.length }}</strong></p>
  `,
  styles: TC_STYLES + `
    .sd-pair { display: flex; flex-direction: column; align-items: center; gap: 10px; margin: 8px 0; }
    .sd-code { font-family: var(--mono); font-size: clamp(1.6rem, 7vw, 2.4rem); letter-spacing: 0.18em; padding: 8px 18px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--border); }
  `,
})
export class SameDifferent extends TwoChoiceGame {
  constructor() {
    super();
    this.start();
  }

  protected next(level: number): Round {
    const length = 3 + level;
    const code = Array.from({ length }, () => SYMBOLS[randInt(0, SYMBOLS.length - 1)]);
    if (Math.random() < 0.5) return { left: code.join(''), right: code.join(''), correct: 'left' };

    const changed = [...code];
    const i = randInt(0, length - 1);
    const lookalike = LOOKALIKES[changed[i]];
    if (lookalike && Math.random() < 0.7) {
      changed[i] = lookalike;
    } else if (i < length - 1 && changed[i] !== changed[i + 1] && Math.random() < 0.5) {
      [changed[i], changed[i + 1]] = [changed[i + 1], changed[i]];
    } else {
      let c = changed[i];
      while (c === changed[i]) c = SYMBOLS[randInt(0, SYMBOLS.length - 1)];
      changed[i] = c;
    }
    return { left: code.join(''), right: changed.join(''), correct: 'right' };
  }
}

// ---------------------------------------------------------------------------------------------

/** An arithmetic expression and its value. */
function expression(level: number): { text: string; value: number } {
  const kind = level <= 1 ? 0 : level === 2 ? randInt(0, 1) : level === 3 ? randInt(1, 2) : randInt(1, 3);
  switch (kind) {
    case 0: { const v = randInt(10, 99); return { text: String(v), value: v }; }
    case 1: { const a = randInt(8, 60), b = randInt(8, 60); return { text: `${a} + ${b}`, value: a + b }; }
    case 2: { const a = randInt(3, 12), b = randInt(3, 12); return { text: `${a} × ${b}`, value: a * b }; }
    default: { const a = randInt(40, 120), b = randInt(5, 39); return { text: `${a} − ${b}`, value: a - b }; }
  }
}

@Component({
  selector: 'app-bigger-number',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @let r = round();
    <p class="game-caption">Tap the <strong>bigger</strong> one</p>
    <div class="tc-keys" [class.shake]="wrong()">
      <button type="button" class="tc-key bn-key" (click)="answer('left')"><span class="tc-big">{{ r.left }}</span><small class="kbd-hint">←</small></button>
      <button type="button" class="tc-key bn-key" (click)="answer('right')"><span class="tc-big">{{ r.right }}</span><small class="kbd-hint">→</small></button>
    </div>
    <p class="game-caption">Level <strong>{{ level() }}</strong></p>
  `,
  styles: TC_STYLES + `.bn-key { min-height: min(140px, max(88px, 100svh - 420px)); }`,
})
export class BiggerNumber extends TwoChoiceGame {
  constructor() {
    super();
    this.start();
  }

  protected next(level: number): Round {
    const a = expression(level);
    let b = expression(level);
    // Close values make it harder; never equal.
    for (let tries = 0; tries < 20 && (b.value === a.value || Math.abs(b.value - a.value) > 30 - level * 4); tries++) b = expression(level);
    if (b.value === a.value) b = { text: String(a.value + 1), value: a.value + 1 };
    return { left: a.text, right: b.text, correct: a.value > b.value ? 'left' : 'right' };
  }
}

// ---------------------------------------------------------------------------------------------

@Component({
  selector: 'app-arrow-focus',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @let r = round();
    <div class="af-row" [class.shake]="wrong()" aria-live="polite">{{ r.left }}</div>
    <p class="game-caption">Which way does the <strong>middle</strong> arrow point?</p>
    <div class="tc-keys">
      <button type="button" class="tc-key" (click)="answer('left')"><span class="tc-big">←</span><small>Left</small></button>
      <button type="button" class="tc-key" (click)="answer('right')"><span class="tc-big">→</span><small>Right</small></button>
    </div>
  `,
  styles: TC_STYLES + `
    .af-row { text-align: center; white-space: nowrap; font-size: clamp(1.9rem, 9vw, 4rem); letter-spacing: 0.08em; margin: 18px 0 6px; font-family: var(--mono); }
  `,
})
export class ArrowFocus extends TwoChoiceGame {
  constructor() {
    super();
    this.start();
  }

  protected next(level: number): Round {
    const middle: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
    const arrow = (d: 'left' | 'right') => (d === 'left' ? '←' : '→');
    const opposite = middle === 'left' ? 'right' : 'left';
    // More misleading neighbours as the level rises.
    const count = Math.min(4, 1 + Math.floor(level / 2));
    const roll = Math.random();
    const side = roll < 0.15 ? '—' : roll < 0.45 + level * 0.06 ? arrow(opposite) : arrow(middle);
    const row = `${side.repeat(count)}${arrow(middle)}${side.repeat(count)}`;
    return { left: row, right: '', correct: middle };
  }
}
