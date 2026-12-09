import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BonusStore } from '../../core/bonus.store';
import { errorMessage } from '../../core/errors';
import {
  BrainAreaProgress,
  CourseProgress,
  DailySession,
  DailyTip,
  ProgressSummary,
  Streak,
  User,
  UserAchievement,
} from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DecimalPipe, DatePipe, ApiError],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  protected readonly bonus = inject(BonusStore);

  protected readonly me = httpResource<User>(() => this.api.url('/api/users/me'));
  protected readonly summary = httpResource<ProgressSummary>(() => this.api.url('/api/progress/summary'));
  protected readonly streak = httpResource<Streak>(() => this.api.url('/api/shop/streak')); // 404 until first activity
  protected readonly tip = httpResource<DailyTip>(() => this.api.url('/api/daily-tips/today'));
  protected readonly areas = httpResource<BrainAreaProgress[]>(() => this.api.url('/api/progress/brain-areas'));
  protected readonly courses = httpResource<CourseProgress[]>(() => this.api.url('/api/courses/progress'));
  protected readonly achievements = httpResource<UserAchievement[]>(() => this.api.url('/api/achievements/mine'));
  protected readonly sessions = httpResource<DailySession[]>(() => this.api.url('/api/sessions', { page: 1, pageSize: 5 }));

  protected readonly openSession = computed(() =>
    this.sessions.hasValue() ? this.sessions.value().find((s) => s.status === 'InProgress') ?? null : null,
  );
  protected readonly currentStreak = computed(() => (this.streak.hasValue() ? this.streak.value().currentStreak : 0));
  protected readonly maxXp = computed(() =>
    this.areas.hasValue() ? Math.max(1, ...this.areas.value().map((a) => a.experiencePoints)) : 1,
  );
  protected readonly greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  })();

  protected readonly finishing = signal(false);
  protected readonly sessionError = signal<string | null>(null);

  protected async finishSession(session: DailySession): Promise<void> {
    this.finishing.set(true);
    this.sessionError.set(null);
    try {
      await this.api.post(`/api/sessions/${session.id}/complete`);
      this.sessions.reload();
      this.summary.reload();
      this.streak.reload();
      this.me.reload();
    } catch (e) {
      this.sessionError.set(errorMessage(e));
    } finally {
      this.finishing.set(false);
    }
  }
}
