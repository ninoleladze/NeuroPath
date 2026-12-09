import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { ColorClash } from './color-clash';
import { DigitSpan } from './digit-span';
import { GameState } from './game-state';
import { GameInfo, GameResult } from './games';
import { GridRecall } from './grid-recall';
import { MathSprint } from './math-sprint';
import { MemoryMatch } from './memory-match';
import { MiniSudoku } from './mini-sudoku';
import { NumberHunt } from './number-hunt';
import { WordScramble } from './word-scramble';

/** Runs one timed game: 3-2-1 countdown, HUD with score/accuracy/streak, time bar, then emits the result. */
@Component({
  selector: 'app-game-player',
  imports: [MemoryMatch, ColorClash, NumberHunt, GridRecall, WordScramble, DigitSpan, MathSprint, MiniSudoku],
  providers: [GameState],
  template: `
    <div class="gp" [style.--g1]="game().colors[0]" [style.--g2]="game().colors[1]">
      <div class="gp-hud">
        <div class="gp-stat"><span>Score</span><strong>{{ state.score() }}</strong></div>
        <div class="gp-stat"><span>Accuracy</span><strong>{{ state.accuracy() }}%</strong></div>
        <div class="gp-stat"><span>Streak</span><strong>🔥 {{ state.streak() }}</strong></div>
        <div class="gp-time" [class.low]="secondsLeft() <= 10">{{ secondsLeft() }}<small>s</small></div>
        <button type="button" class="gp-quit" (click)="quit.emit()" aria-label="Quit game">✕</button>
      </div>
      <div class="gp-bar"><span [style.width.%]="percentLeft()"></span></div>

      <div class="gp-board">
        @if (state.pop(); as p) {
          @for (x of [p]; track x.id) {
            <span class="gp-pop" [class.bad]="!x.good">{{ x.text }}</span>
          }
        }
        @switch (state.status()) {
          @case ('countdown') {
            @for (n of [count()]; track n) {
              <div class="gp-count">{{ n || 'Go!' }}</div>
            }
          }
          @case ('playing') {
            @switch (game().key) {
              @case ('memory-match') { <app-memory-match /> }
              @case ('color-clash') { <app-color-clash /> }
              @case ('number-hunt') { <app-number-hunt /> }
              @case ('grid-recall') { <app-grid-recall /> }
              @case ('word-scramble') { <app-word-scramble /> }
              @case ('digit-span') { <app-digit-span /> }
              @case ('math-sprint') { <app-math-sprint /> }
              @case ('mini-sudoku') { <app-mini-sudoku /> }
            }
          }
          @case ('over') {
            <div class="gp-count small">Time's up! ⏰</div>
          }
        }
      </div>
    </div>
  `,
  styles: `
    .gp { position: relative; }
    .gp-hud { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .gp-stat { display: flex; flex-direction: column; padding: 6px 14px; border-radius: 12px; background: var(--surface-2); min-width: 84px; }
    .gp-stat span { font-size: 0.72rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.06em; font-weight: 600; }
    .gp-stat strong { font-size: 1.25rem; font-variant-numeric: tabular-nums; }
    .gp-time { margin-left: auto; font-size: 2rem; font-weight: 900; font-variant-numeric: tabular-nums; background: linear-gradient(135deg, var(--g1), var(--g2)); -webkit-background-clip: text; background-clip: text; color: transparent; }
    .gp-time small { font-size: 1rem; }
    .gp-time.low { animation: pulse 1s infinite; }
    .gp-quit { width: 34px; height: 34px; border-radius: 50%; border: 1px solid var(--border); background: transparent; color: var(--text-muted); cursor: pointer; font-size: 0.9rem; }
    .gp-quit:hover { color: var(--danger); border-color: var(--danger); }
    .gp-bar { height: 6px; border-radius: 99px; background: var(--surface-2); overflow: hidden; margin: 12px 0 8px; }
    .gp-bar span { display: block; height: 100%; background: linear-gradient(90deg, var(--g1), var(--g2)); transition: width 0.25s linear; }
    .gp-board { position: relative; min-height: 360px; padding: 16px 0 4px; display: flex; flex-direction: column; justify-content: center; }
    .gp-count { text-align: center; font-size: clamp(4rem, 16vw, 7rem); font-weight: 900; background: linear-gradient(135deg, var(--g1), var(--g2)); -webkit-background-clip: text; background-clip: text; color: transparent; animation: pop 0.6s; }
    .gp-count.small { font-size: 2.4rem; }
    .gp-pop { position: absolute; top: 0; right: 8px; font-size: 1.4rem; font-weight: 900; color: var(--success); animation: float-up 0.8s forwards; pointer-events: none; z-index: 2; }
    .gp-pop.bad { color: var(--danger); }
  `,
})
export class GamePlayer {
  readonly game = input.required<GameInfo>();
  /** Length of the run in seconds. */
  readonly length = input.required<number>();
  readonly finished = output<GameResult>();
  readonly quit = output<void>();

  protected readonly state = inject(GameState);
  protected readonly count = signal(3);
  private readonly msLeft = signal(0);
  protected readonly secondsLeft = computed(() => Math.ceil(this.msLeft() / 1000));
  protected readonly percentLeft = computed(() => (this.msLeft() / (this.length() * 1000)) * 100);

  private timer: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.stop();
    });
    queueMicrotask(() => this.startCountdown());
  }

  private startCountdown(): void {
    this.msLeft.set(this.length() * 1000);
    this.timer = setInterval(() => {
      if (this.count() > 0) {
        this.count.update((c) => c - 1);
      } else {
        this.stop();
        this.startGame();
      }
    }, 700);
  }

  private startGame(): void {
    const deadline = Date.now() + this.length() * 1000;
    this.state.status.set('playing');
    this.timer = setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      this.msLeft.set(left);
      if (left === 0) this.end();
    }, 200);
  }

  private end(): void {
    this.stop();
    this.state.status.set('over');
    const result: GameResult = {
      score: this.state.score(),
      accuracy: this.state.accuracy(),
      correct: this.state.correct(),
      attempts: this.state.attempts(),
      bestStreak: this.state.bestStreak(),
      seconds: this.length(),
    };
    setTimeout(() => !this.destroyed && this.finished.emit(result), 900);
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
