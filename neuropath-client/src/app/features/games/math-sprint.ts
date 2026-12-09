import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

interface Problem {
  text: string;
  answer: number;
}

@Component({
  selector: 'app-math-sprint',
  template: `
    <div class="ms-problem" [class.shake]="wrong()">{{ problem().text }} = ?</div>
    <form class="game-answer" (submit)="$event.preventDefault(); submit()">
      <input #box class="input game-input ms-input" inputmode="numeric" autocomplete="off" placeholder="Answer"
        [value]="guess()" (input)="onInput($event)" aria-label="Answer" />
      <button type="submit" class="btn btn-primary">Enter</button>
    </form>
    <p class="game-caption">Level <strong>{{ level() }}</strong></p>
  `,
  styles: `
    .ms-problem { text-align: center; font-size: clamp(2.4rem, 10vw, 3.8rem); font-weight: 900; letter-spacing: -0.02em; margin: 16px 0; font-variant-numeric: tabular-nums; }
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

  constructor() {
    afterNextRender(() => this.box()?.nativeElement.focus());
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
    this.box()?.nativeElement.focus();
  }
}
