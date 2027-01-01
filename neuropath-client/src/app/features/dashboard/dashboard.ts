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
  MyChallenge,
  ProgressSummary,
  Streak,
  TrainingPlan,
  User,
  UserExerciseLog,
  UserAchievement,
  WeeklyChallenge,
} from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { gamesOn, isoDate, planState, playedKeys } from '../plans/plans.shared';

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
  protected readonly challenges = httpResource<WeeklyChallenge[]>(() => this.api.url('/api/challenges'));
  protected readonly myChallenges = httpResource<MyChallenge[]>(() => this.api.url('/api/challenges/mine'));

  /** The running individual challenge, with the player's progress if they joined it. */
  protected readonly weekly = computed(() => {
    if (!this.challenges.hasValue()) return null;
    const now = Date.now();
    const c = this.challenges.value().find((x) => !x.isTeamChallenge && parseUtc(x.startDate) <= now && parseUtc(x.endDate) >= now);
    if (!c) return null;
    const mine = this.myChallenges.hasValue() ? this.myChallenges.value().find((m) => m.challenge.id === c.id) : undefined;
    const daysLeft = Math.max(0, Math.ceil((parseUtc(c.endDate) - now) / 86_400_000));
    return { challenge: c, mine, daysLeft };
  });

  protected readonly sessions = httpResource<DailySession[]>(() => this.api.url('/api/sessions', { page: 1, pageSize: 5 }));

  protected readonly plans = httpResource<TrainingPlan[]>(() => this.api.url('/api/training-plans'));
  protected readonly recentLogs = httpResource<UserExerciseLog[]>(() => this.api.url('/api/sessions/logs', { page: 1, pageSize: 50 }));

  /** Today's games from the running training plans: how many are played and the next one to play. */
  protected readonly todayPlan = computed(() => {
    if (!this.plans.hasValue()) return null;
    const today = isoDate(new Date());
    const running = this.plans.value().filter((p) => planState(p, today) === 'current');
    if (!running.length) return { running: false, total: 0, done: 0, next: null };
    const played = this.recentLogs.hasValue() ? playedKeys(this.recentLogs.value()) : new Set<string>();
    const games = [...new Map(running.flatMap((p) => gamesOn(p, new Date().getDay())).map((g) => [g.exerciseId, g])).values()];
    const left = games.filter((g) => !played.has(`${g.exerciseId}@${today}`));
    return { running: true, total: games.length, done: games.length - left.length, next: left[0] ?? null };
  });

  protected readonly openSession = computed(() =>
    this.sessions.hasValue() ? this.sessions.value().find((s) => s.status === 'InProgress') ?? null : null,
  );
  protected readonly currentStreak = computed(() => (this.streak.hasValue() ? this.streak.value().currentStreak : 0));
  /** Based on the device's local time; after midnight it is still "evening" until 5 am. */
  protected readonly greeting = (() => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning';
    if (h >= 12 && h < 18) return 'Good afternoon';
    return 'Good evening';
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
