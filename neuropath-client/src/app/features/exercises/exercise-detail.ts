import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { ExerciseDetail, ExerciseLogResult } from '../../core/models';
import { ApiError } from '../../shared/api-error';

type Phase = 'idle' | 'running' | 'review' | 'done';

@Component({
  selector: 'app-exercise-detail',
  imports: [RouterLink, DecimalPipe, ApiError],
  templateUrl: './exercise-detail.html',
  styleUrl: './exercise-detail.scss',
})
export class ExerciseDetailPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  readonly id = input.required<string>();

  protected readonly exercise = httpResource<ExerciseDetail>(() => this.api.url(`/api/exercises/${this.id()}`));

  protected readonly phase = signal<Phase>('idle');
  protected readonly seconds = signal(0);
  protected readonly accuracy = signal(80);
  protected readonly hintsShown = signal(0);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<ExerciseLogResult | null>(null);

  protected readonly clock = computed(() => {
    const s = this.seconds();
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  });
  protected readonly visibleHints = computed(() =>
    this.exercise.hasValue() ? [...this.exercise.value().hints].sort((a, b) => a.hintOrder - b.hintOrder).slice(0, this.hintsShown()) : [],
  );

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTimer());
  }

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
    this.saving.set(true);
    this.error.set(null);
    try {
      const accuracy = this.accuracy();
      const result = await this.api.logExercise({
        exerciseId: exercise.id,
        accuracyPercent: accuracy,
        score: Math.round((exercise.points * accuracy) / 100),
        durationSeconds: Math.max(1, this.seconds()),
        hintsUsed: this.hintsShown(),
      });
      this.result.set(result);
      this.phase.set('done');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
