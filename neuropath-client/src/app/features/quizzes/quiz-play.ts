import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { QuizDetail, QuizQuestion, QuizResult, QuizStart } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-quiz-play',
  imports: [RouterLink, DecimalPipe, ApiError],
  templateUrl: './quiz-play.html',
  styleUrl: './quiz-play.scss',
})
export class QuizPlay {
  protected readonly api = inject(ApiService);
  readonly id = input.required<string>();

  protected readonly quiz = httpResource<QuizDetail>(() => this.api.url(`/api/quizzes/${this.id()}`));
  protected readonly questions = computed(() =>
    this.quiz.hasValue() ? [...this.quiz.value().questions].sort((a, b) => a.orderIndex - b.orderIndex) : [],
  );

  protected readonly attempt = signal<QuizStart | null>(null);
  protected readonly index = signal(0);
  protected readonly answers = signal<Record<number, number>>({});
  protected readonly result = signal<QuizResult | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly remaining = signal<number | null>(null);

  protected readonly current = computed(() => this.questions()[this.index()] ?? null);
  protected readonly answeredCount = computed(() => Object.keys(this.answers()).length);
  protected readonly timeLeft = computed(() => {
    const s = this.remaining();
    return s === null ? null : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTimer());
  }

  protected async start(): Promise<void> {
    await this.run(async () => {
      const attempt = await this.api.startQuiz(+this.id());
      this.attempt.set(attempt);
      this.answers.set({});
      this.index.set(0);
      this.result.set(null);
      if (attempt.expiresAt) {
        const end = parseUtc(attempt.expiresAt);
        const tick = () => {
          const left = Math.max(0, Math.round((end - Date.now()) / 1000));
          this.remaining.set(left);
          if (left === 0) void this.submit();
        };
        tick();
        this.timer = setInterval(tick, 1000);
      }
    });
  }

  protected choose(questionId: number, answerId: number): void {
    this.answers.update((a) => ({ ...a, [questionId]: answerId }));
  }

  protected async submit(): Promise<void> {
    if (this.busy() || this.result()) return;
    this.stopTimer();
    await this.run(async () => {
      const answers = this.answers();
      const result = await this.api.submitQuiz({
        quizId: +this.id(),
        attemptId: this.attempt()?.attemptId ?? null,
        answers: this.questions().map((q) => ({ questionId: q.id, selectedAnswerId: answers[q.id] ?? null })),
      });
      this.result.set(result);
    });
  }

  protected resultFor(questionId: number) {
    return this.result()?.answerResults.find((r) => r.questionId === questionId);
  }

  protected answerText(question: QuizQuestion, answerId: number | null | undefined): string {
    return question.answers.find((a) => a.id === answerId)?.answerText ?? '— (skipped)';
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
