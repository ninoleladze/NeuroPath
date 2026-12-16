import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';
import { NumPad, NumPadKey } from './num-pad';
import { isTouchDevice } from './touch';

interface Problem {
  text: string;
  answer: number;
}

@Component({
  selector: 'app-math-sprint',
  imports: [NumPad],
  template: `
    <div class="ms-problem" [class.shake]="wrong()">{{ problem().text }} = ?</div>
    <form class="game-answer" (submit)="$event.preventDefault(); submit()">
      <input #box class="input game-input ms-input" autocomplete="off" placeholder="Answer" aria-label="Answer"
        [attr.inputmode]="touch ? 'none' : 'numeric'" [readOnly]="touch"
        [value]="guess()" (input)="onInput($event)" />
      @if (!touch) { <button type="submit" class="btn btn-primary">Enter</button> }
    </form>
    @if (touch) { <app-num-pad (key)="onKey($event)" /> }
    <p class="game-caption">Level <strong>{{ level() }}</strong></p>
  `,
  styles: `
    .ms-problem { text-align: center; font-family: var(--mono); font-size: clamp(2.2rem, 9vw, 3.4rem); font-weight: 500; letter-spacing: -0.04em; margin: 8px 0 14px; }
    .ms-input { text-align: center; font-size: 1.4rem; max-width: 180px; }
  `,
})
export class MathSprint {
  private readonly state = inject(GameState);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  protected readonly level = signal(1);
  protected readonly problem = signal<Problem>(this.make(1));
  protected readonly guess = signal('');
  protected readonly wrong = signal(false);
  /** Phones get on-screen number keys instead of the system keyboard. */
  protected readonly touch = isTouchDevice();

  constructor() {
    if (!this.touch) afterNextRender(() => this.box()?.nativeElement.focus());
  }

  protected onKey(key: NumPadKey): void {
    if (key === 'enter') this.submit();
    else if (key === 'back') this.guess.update((g) => g.slice(0, -1));
    else if (this.guess().length < 6) this.guess.update((g) => g + key);
  }

  private make(level: number): Problem {
    const ops = level === 1 ? ['+', '-'] : ['+', '-', '×'];
    const op = ops[randInt(0, ops.length - 1)];
    const max = level === 1 ? 20 : level === 2 ? 50 : 100;
    if (op === '×') {
      const a = randInt(2, level >= 3 ? 15 : 10);
      const b = randInt(2, 10);
      return { text: `${a} × ${b}`, answer: a * b };
    }
    let a = randInt(1, max);
    let b = randInt(1, max);
    if (op === '-' && b > a) [a, b] = [b, a];
    return { text: `${a} ${op === '-' ? '−' : '+'} ${b}`, answer: op === '+' ? a + b : a - b };
  }

  protected onInput(e: Event): void {
    const input = e.target as HTMLInputElement;
    input.value = input.value.replace(/[^0-9-]/g, '');
    this.guess.set(input.value);
  }

  protected submit(): void {
    if (this.guess() === '' || !this.state.playing) return;
    if (Number(this.guess()) === this.problem().answer) {
      this.state.hit(10 * this.level());
      this.level.set(Math.min(3, 1 + Math.floor(this.state.correct() / 5)));
      this.problem.set(this.make(this.level()));
    } else {
      this.state.miss(3);
      this.wrong.set(true);
      this.state.later(() => this.wrong.set(false), 350);
    }
    this.guess.set('');
    if (!this.touch) this.box()?.nativeElement.focus();
  }
}
