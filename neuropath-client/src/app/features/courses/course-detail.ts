import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { CourseDetail, CourseProgress, Lesson } from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-course-detail',
  imports: [RouterLink, ApiError],
  templateUrl: './course-detail.html',
  styleUrl: './course-detail.scss',
})
export class CourseDetailPage {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  readonly id = input.required<string>();

  protected readonly course = httpResource<CourseDetail>(() => this.api.url(`/api/courses/${this.id()}`));
  private readonly allProgress = httpResource<CourseProgress[]>(() =>
    this.auth.isLoggedIn() ? this.api.url('/api/courses/progress') : undefined,
  );

  /** Server progress, replaced locally after enroll / complete calls. */
  protected readonly progress = linkedSignal<CourseProgress | null>(() =>
    this.allProgress.hasValue() ? this.allProgress.value().find((p) => p.courseModuleId === +this.id()) ?? null : null,
  );

  protected readonly lessons = computed(() =>
    this.course.hasValue() ? [...this.course.value().lessons].sort((a, b) => a.orderIndex - b.orderIndex) : [],
  );

  /** Selected lesson: defaults to the user's current lesson, else the first one. */
  protected readonly selected = linkedSignal<Lesson | null>(() => {
    const lessons = this.lessons();
    const current = this.progress()?.currentLessonId;
    return lessons.find((l) => l.id === current) ?? lessons[0] ?? null;
  });

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Lessons are completed in order, so the first N are done. */
  protected isDone(lesson: Lesson): boolean {
    const done = this.progress()?.completedLessons ?? 0;
    return this.lessons().indexOf(lesson) < done;
  }

  protected async enroll(): Promise<void> {
    await this.run(async () => this.progress.set(await this.api.enroll(+this.id())));
  }

  protected async complete(lesson: Lesson): Promise<void> {
    await this.run(async () => {
      this.progress.set(await this.api.completeLesson(+this.id(), lesson.id));
      const next = this.lessons()[this.lessons().indexOf(lesson) + 1];
      if (next) this.selected.set(next);
    });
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
}
