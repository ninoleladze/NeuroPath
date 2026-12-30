import { Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { Icon } from '../../shared/icon';
import { FocusMode } from '../../core/focus-mode';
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
import { GoNoGo } from './go-no-go';
import { NBack } from './n-back';
import { OddOneOut } from './odd-one-out';
import { ArrowFocus, BiggerNumber, SameDifferent } from './two-choice';
import { EmotionMatch, WordLink } from './choice-games';

/** Runs one timed game: 3-2-1 countdown, HUD with score/accuracy/streak, time bar, then emits the result. */
@Component({
  selector: 'app-game-player',
  imports: [Icon, MemoryMatch, ColorClash, NumberHunt, GridRecall, WordScramble, DigitSpan, MathSprint, MiniSudoku, OddOneOut, NBack, GoNoGo, SameDifferent, BiggerNumber, ArrowFocus, WordLink, EmotionMatch],
  providers: [GameState],
  template: `
    <div class="gp">
      <div class="gp-hud">
        <div class="gp-stat"><span>Score</span><strong>{{ state.score() }}</strong></div>
        <div class="gp-stat"><span>Accuracy</span><strong>{{ state.accuracy() }}%</strong></div>
        <div class="gp-stat"><span>Streak</span><strong>{{ state.streak() }}</strong></div>
        <div class="gp-time" [class.low]="secondsLeft() <= 10">{{ secondsLeft() }}<small>s</small></div>
        @if (focus.canFullscreen) {
          <button
            type="button"
            class="gp-btn"
            (click)="focus.toggleFullscreen()"
            [attr.aria-label]="focus.fullscreen() ? 'Exit full screen' : 'Full screen'"
            [attr.aria-pressed]="focus.fullscreen()"
            [title]="focus.fullscreen() ? 'Exit full screen' : 'Full screen'"
          >
            <app-icon [name]="focus.fullscreen() ? 'minimize' : 'maximize'" [size]="16" />
          </button>
        }
        <button type="button" class="gp-btn gp-quit" (click)="quit.emit()" aria-label="Quit game" title="Quit game"><app-icon name="x" [size]="16" /></button>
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
              <div class="gp-count">{{ n || 'Go' }}</div>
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
              @case ('odd-one-out') { <app-odd-one-out /> }
              @case ('n-back') { <app-n-back /> }
              @case ('go-no-go') { <app-go-no-go /> }
              @case ('same-different') { <app-same-different /> }
              @case ('bigger-number') { <app-bigger-number /> }
              @case ('arrow-focus') { <app-arrow-focus /> }
              @case ('word-link') { <app-word-link /> }
              @case ('emotion-match') { <app-emotion-match /> }
            }
          }
          @case ('over') {
            <div class="gp-count small">Time's up</div>
          }
        }
      </div>
    </div>
  `,
  styles: `
    .gp { position: relative; }
    .gp-hud { display: flex; align-items: stretch; gap: 0; border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
    .gp-stat { display: flex; flex-direction: column; justify-content: center; padding: 8px 16px; border-right: 1px solid var(--border); min-width: 92px; }
    .gp-stat span { font-family: var(--mono); font-size: 0.68rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.08em; }
    .gp-stat strong { font-family: var(--mono); font-size: 1.2rem; font-weight: 500; font-variant-numeric: tabular-nums; }
    .gp-time { margin-left: auto; display: flex; align-items: center; padding: 0 16px; font-family: var(--mono); font-size: 1.6rem; font-weight: 500; font-variant-numeric: tabular-nums; }
    .gp-time small { font-size: 0.9rem; color: var(--text-muted); margin-left: 2px; }
    .gp-time.low { color: var(--danger); animation: pulse 1s infinite; }
    .gp-btn { display: grid; place-items: center; width: 48px; border: 0; border-left: 1px solid var(--border); background: transparent; color: var(--text-muted); cursor: pointer; }
    .gp-btn:hover { color: var(--text); background: var(--surface-2); }
    .gp-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
    .gp-quit:hover { color: var(--danger); }
    .gp-bar { height: 3px; border-radius: 99px; background: var(--surface-2); overflow: hidden; margin: 10px 0 8px; }
    .gp-bar span { display: block; height: 100%; background: var(--primary); transition: width 0.25s linear; }
    .gp-board { position: relative; min-height: 360px; padding: 16px 0 4px; display: flex; flex-direction: column; justify-content: center; }
    .gp-count { text-align: center; font-family: var(--mono); font-size: clamp(4rem, 14vw, 6rem); font-weight: 500; letter-spacing: -0.05em; color: var(--text); animation: pop 0.4s; }
    .gp-count.small { font-family: var(--font); font-size: 1.8rem; font-weight: 600; letter-spacing: -0.03em; }
    .gp-pop { position: absolute; top: 0; right: 8px; font-family: var(--mono); font-size: 1.1rem; font-weight: 500; color: var(--success); animation: float-up 0.8s forwards; pointer-events: none; z-index: 2; }
    .gp-pop.bad { color: var(--danger); }
    @media (max-width: 520px) {
      .gp-stat { min-width: 0; padding: 6px 10px; }
      .gp-stat strong { font-size: 1rem; }
      .gp-time { font-size: 1.2rem; padding: 0 10px; }
      .gp-btn { width: 44px; }
    }
    @media (max-width: 380px) {
      .gp-stat { padding: 6px 8px; }
      .gp-stat span { font-size: 0.6rem; letter-spacing: 0.04em; }
      .gp-time { padding: 0 8px; }
      .gp-btn { width: 40px; }
    }
    /* Phones held sideways: no empty space to scroll past. */
    @media (max-height: 520px) {
      .gp-board { min-height: 0; padding-top: 8px; }
      .gp-bar { margin: 6px 0 4px; }
    }
    /* Sideways with room to spare in width: the score panel moves to a narrow column on the left,
       so the board gets the full height of the screen. */
    @media (max-height: 520px) and (orientation: landscape) and (min-width: 560px) {
      .gp { display: grid; grid-template-columns: 104px minmax(0, 1fr); grid-template-rows: auto 1fr; column-gap: 14px; align-items: start; }
      .gp-hud { grid-column: 1; grid-row: 1; flex-wrap: wrap; }
      .gp-stat { flex: 1 1 100%; min-width: 0; padding: 5px 10px; border-right: 0; border-bottom: 1px solid var(--border); }
      .gp-stat strong { font-size: 1rem; }
      .gp-time { flex: 1 1 100%; margin: 0; justify-content: center; padding: 6px 0; font-size: 1.3rem; border-bottom: 1px solid var(--border); }
      .gp-btn { flex: 1 1 0; width: auto; height: 40px; border-left: 0; }
      .gp-btn + .gp-btn { border-left: 1px solid var(--border); }
      .gp-bar { grid-column: 1; grid-row: 2; margin: 8px 0 0; }
      .gp-board { grid-column: 2; grid-row: 1 / span 2; padding: 0; min-height: 0; }
    }
  `,
})
export class GamePlayer {
  readonly game = input.required<GameInfo>();
  /** Length of the run in seconds. */
  readonly length = input.required<number>();
  readonly finished = output<GameResult>();
  readonly quit = output<void>();

  protected readonly state = inject(GameState);
  protected readonly focus = inject(FocusMode);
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
