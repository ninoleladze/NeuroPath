import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { GameState } from './game-state';
import { randInt } from './games';

type Phase = 'show' | 'input' | 'feedback';

@Component({
  selector: 'app-digit-span',
  template: `
    <div class="ds-stage">
      @switch (phase()) {
        @case ('show') {
          @if (shown() !== null) { <span class="ds-digit">{{ shown() }}</span> }
        }
        @case ('input') {
          <form class="game-answer" (submit)="$event.preventDefault(); submit()">
            <input #box class="input game-input ds-input" inputmode="numeric" autocomplete="off" placeholder="Type the digits"
              [value]="guess()" (input)="onInput($event)" aria-label="Digits" />
            <button type="submit" class="btn btn-primary">Enter</button>
          </form>
        }
        @case ('feedback') {
          @if (lastOk()) {
            <span class="ds-msg ok">Correct! 🎉</span>
          } @else {
            <span class="ds-msg bad">It was {{ sequence().join(' ') }}</span>
          }
        }
      }
    </div>
    <p class="game-caption">Sequence length <strong>{{ length() }}</strong></p>
  `,
  styles: `
    .ds-stage { min-height: 170px; display: grid; place-items: center; }
    .ds-digit { font-size: clamp(4rem, 18vw, 6.5rem); font-weight: 900; background: var(--gradient); -webkit-background-clip: text; background-clip: text; color: transparent; animation: pop 0.45s; }
    .ds-input { letter-spacing: 0.3em; text-align: center; font-size: 1.4rem; }
    .ds-msg { font-size: 1.4rem; font-weight: 800; }
    .ok { color: var(--success); } .bad { color: var(--danger); }
  `,
})
export class DigitSpan {
  private readonly state = inject(GameState);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  protected readonly length = signal(3);
  protected readonly sequence = signal<number[]>([]);
  protected readonly phase = signal<Phase>('show');
  /** The digit on screen, or null during the short blank between digits. */
  protected readonly shown = signal<number | null>(null);
  protected readonly guess = signal('');
  protected readonly lastOk = signal(false);

  constructor() {
    this.round();
  }

  private round(): void {
    const seq: number[] = [];
    while (seq.length < this.length()) {
      const d = randInt(0, 9);
      if (d !== seq[seq.length - 1]) seq.push(d);
    }
    this.sequence.set(seq);
    this.guess.set('');
    this.phase.set('show');
    this.showDigit(0);
  }

  private showDigit(i: number): void {
    if (i >= this.sequence().length) {
      this.phase.set('input');
      this.state.later(() => this.box()?.nativeElement.focus(), 0);
      return;
    }
    this.shown.set(this.sequence()[i]);
    this.state.later(() => {
      this.shown.set(null);
      this.state.later(() => this.showDigit(i + 1), 200);
    }, 650);
  }

  protected onInput(e: Event): void {
    const input = e.target as HTMLInputElement;
    input.value = input.value.replace(/\D/g, '');
    this.guess.set(input.value);
  }

  protected submit(): void {
    if (!this.guess() || !this.state.playing) return;
    const ok = this.guess() === this.sequence().join('');
    this.lastOk.set(ok);
    if (ok) {
      this.state.hit(this.length() * 4);
      this.length.update((l) => Math.min(12, l + 1));
    } else {
      this.state.miss();
      this.length.update((l) => Math.max(3, l - 1));
    }
    this.phase.set('feedback');
    this.state.later(() => this.round(), ok ? 700 : 1500);
  }
}
