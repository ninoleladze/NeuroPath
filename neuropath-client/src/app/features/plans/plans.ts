import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Exercise, PlanExercise, TrainingPlan, TrainingPlanForm, UserExerciseLog } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import {
  PlanForm,
  STATE_LABELS,
  WEEK,
  gamesOn,
  isoDate,
  localDate,
  planState,
  playedKeys,
  suggestedWeek,
  weeklyMinutes,
} from './plans.shared';

/** "My training plans": today's planned games, every plan with its state, and a form to make a new one. */
@Component({
  selector: 'app-plans',
  imports: [RouterLink, DatePipe, ApiError, Icon, PlanForm],
  templateUrl: './plans.html',
  styleUrl: './plans.scss',
})
export class Plans {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly plans = httpResource<TrainingPlan[]>(() => this.api.url('/api/training-plans'));
  protected readonly logs = httpResource<UserExerciseLog[]>(() => this.api.url('/api/sessions/logs', { page: 1, pageSize: 50 }));

  protected readonly today = isoDate(new Date());
  protected readonly todayName = WEEK.find((d) => d.value === new Date().getDay())!.long;
  protected readonly creating = signal(false);
  protected readonly stateLabels = STATE_LABELS;
  protected readonly weekDays = WEEK;
  protected readonly gamesOn = gamesOn;
  protected readonly weeklyMinutes = weeklyMinutes;
  protected readonly localDate = localDate;

  private readonly played = computed(() => (this.logs.hasValue() ? playedKeys(this.logs.value()) : new Set<string>()));

  /** Running plans first, then upcoming, then finished (newest first within each group). */
  protected readonly sorted = computed(() => {
    if (!this.plans.hasValue()) return [];
    const rank = { current: 0, upcoming: 1, finished: 2 } as const;
    return this.plans
      .value()
      .map((plan) => ({ plan, state: planState(plan, this.today) }))
      .sort((a, b) => rank[a.state] - rank[b.state] || b.plan.startDate.localeCompare(a.plan.startDate));
  });

  /** Today's games from every running plan (the same game once), with a tick when it was played today. */
  protected readonly todaysGames = computed(() => {
    const day = new Date().getDay();
    const seen = new Set<number>();
    const games: { game: PlanExercise; planTitle: string; done: boolean }[] = [];
    for (const { plan, state } of this.sorted()) {
      if (state !== 'current') continue;
      for (const game of gamesOn(plan, day)) {
        if (seen.has(game.exerciseId)) continue;
        seen.add(game.exerciseId);
        games.push({ game, planTitle: plan.title, done: this.played().has(`${game.exerciseId}@${this.today}`) });
      }
    }
    return games;
  });

  protected readonly hasRunningPlan = computed(() => this.sorted().some((p) => p.state === 'current'));
  protected readonly doneToday = computed(() => this.todaysGames().filter((g) => g.done).length);

  protected readonly create = async (value: TrainingPlanForm, suggested: boolean): Promise<void> => {
    const plan = await this.api.post<TrainingPlan>('/api/training-plans', value);
    if (suggested) {
      try {
        const exercises = await this.api.get<Exercise[]>('/api/exercises', { page: 1, pageSize: 50 });
        for (const item of suggestedWeek(exercises)) {
          await this.api.post(`/api/training-plans/${plan.id}/exercises`, item);
        }
      } catch {
        // The plan exists; the games can still be added by hand on the next page.
      }
    }
    await this.router.navigate(['/plans', plan.id], { queryParams: suggested ? null : { add: 1 } });
  };

  protected dayHasGames(plan: TrainingPlan, day: number): boolean {
    return plan.exercises.some((x) => x.dayOfWeek === day);
  }
}
