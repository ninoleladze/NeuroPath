import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { ExerciseDetail, ExerciseLogResult } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { GamePlayer } from '../games/game-player';
import { GameResult, gameFor, gameLength } from '../games/games';
import { ChestReveal } from '../bonus/chest-reveal';
import { BonusStore } from '../../core/bonus.store';
import { FocusMode } from '../../core/focus-mode';

type Phase = 'idle' | 'running' | 'review' | 'done';
type GamePhase = 'intro' | 'playing' | 'result';

@Component({
  selector: 'app-exercise-detail',
  imports: [RouterLink, DecimalPipe, ApiError, GamePlayer, Icon, ChestReveal],
  templateUrl: './exercise-detail.html',
  styleUrl: './exercise-detail.scss',
})
export class ExerciseDetailPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  readonly id = input.required<string>();

  protected readonly exercise = httpResource<ExerciseDetail>(() => this.api.url(`/api/exercises/${this.id()}`));

  // ---- Interactive game ----
  protected readonly game = computed(() => (this.exercise.hasValue() ? gameFor(this.exercise.value().title) : null));
  protected readonly length = computed(() => (this.exercise.hasValue() ? gameLength(this.exercise.value().durationMinutes) : 60));
  protected readonly gamePhase = signal<GamePhase>('intro');
  protected readonly gameResult = signal<GameResult | null>(null);
  protected readonly best = signal(0);
  protected readonly newBest = signal(false);
  /** Increments on every play so the player is recreated with a fresh state. */
  protected readonly run = signal(0);

  // ---- Manual (timer) mode for exercises without a game ----
  protected readonly phase = signal<Phase>('idle');
  protected readonly seconds = signal(0);
  protected readonly accuracy = signal(80);
  protected readonly hintsShown = signal(0);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<ExerciseLogResult | null>(null);
  private readonly bonus = inject(BonusStore);

  protected nextMultiplier(current: number): number {
    return Math.min(2, Math.round((current + 0.2) * 10) / 10);
  }

  protected readonly clock = computed(() => {
    const s = this.seconds();
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  });
  protected readonly visibleHints = computed(() =>
    this.exercise.hasValue() ? [...this.exercise.value().hints].sort((a, b) => a.hintOrder - b.hintOrder).slice(0, this.hintsShown()) : [],
  );

  private timer: ReturnType<typeof setInterval> | null = null;

  private readonly focus = inject(FocusMode);

  constructor() {
    // Focus mode (no top bar/footer, screen kept awake) only while a game is running.
    effect(() => (this.gamePhase() === 'playing' ? this.focus.enter() : this.focus.leave()));
    inject(DestroyRef).onDestroy(() => {
      this.stopTimer();
      this.focus.leave();
    });
  }

  // ---- Game ----
  protected play(): void {
    const g = this.game();
    if (!g) return;
    this.best.set(Number(localStorage.getItem(`np.best.${g.key}`)) || 0);
    this.result.set(null);
    this.error.set(null);
    this.gameResult.set(null);
    this.run.update((r) => r + 1);
    this.gamePhase.set('playing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected async onGameFinished(exercise: ExerciseDetail, r: GameResult): Promise<void> {
    const g = this.game();
    this.gameResult.set(r);
    this.gamePhase.set('result');
    if (g && r.score > this.best()) {
      this.newBest.set(this.best() > 0);
      localStorage.setItem(`np.best.${g.key}`, String(r.score));
    } else {
      this.newBest.set(false);
    }
    if (this.auth.isLoggedIn() && r.attempts > 0) await this.saveGame(exercise);
  }

  protected async saveGame(exercise: ExerciseDetail): Promise<void> {
    const r = this.gameResult();
    if (!r) return;
    await this.save(exercise, { score: r.score, accuracy: r.accuracy, seconds: r.seconds, hints: 0 });
  }

  // ---- Manual mode ----
  protected start(): void {
    this.seconds.set(0);
    this.hintsShown.set(0);
    this.result.set(null);
    this.error.set(null);
    this.phase.set('running');
    this.timer = setInterval(() => this.seconds.update((s) => s + 1), 1000);
  }

  protected finish(): void {
    this.stopTimer();
    this.phase.set('review');
  }

  protected showHint(): void {
    this.hintsShown.update((n) => n + 1);
  }

  protected async submit(exercise: ExerciseDetail): Promise<void> {
    const accuracy = this.accuracy();
    const ok = await this.save(exercise, {
      score: Math.round((exercise.points * accuracy) / 100),
      accuracy,
      seconds: Math.max(1, this.seconds()),
      hints: this.hintsShown(),
    });
    if (ok) this.phase.set('done');
  }

  private async save(exercise: ExerciseDetail, r: { score: number; accuracy: number; seconds: number; hints: number }): Promise<boolean> {
    this.saving.set(true);
    this.error.set(null);
    try {
      this.result.set(
        await this.api.logExercise({
          exerciseId: exercise.id,
          score: r.score,
          accuracyPercent: r.accuracy,
          durationSeconds: r.seconds,
          hintsUsed: r.hints,
        }),
      );
      this.bonus.reload(); // combo, boost and chest counters changed
      return true;
    } catch (e) {
      this.error.set(errorMessage(e));
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
