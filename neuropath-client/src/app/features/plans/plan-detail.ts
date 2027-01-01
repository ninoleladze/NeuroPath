import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { Exercise, PlanExercise, TrainingPlan, TrainingPlanForm, UserExerciseLog } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import {
  MAX_GAMES_PER_DAY,
  PlanDay,
  PlanForm,
  STATE_LABELS,
  WEEK,
  addDays,
  gamesOn,
  isoDate,
  localDate,
  mondayOf,
  planDate,
  planState,
  playedKeys,
  weeklyMinutes,
} from './plans.shared';

interface ExerciseGroup {
  area: string;
  exercises: Exercise[];
}

/** One training plan: a Monday–Sunday grid of games, with add/remove, edit and delete. */
@Component({
  selector: 'app-plan-detail',
  imports: [RouterLink, DatePipe, FormsModule, ApiError, Icon, PlanForm],
  templateUrl: './plan-detail.html',
  styleUrl: './plan-detail.scss',
})
export class PlanDetail {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  /** Route parameter `:id`. */
  readonly id = input.required({ transform: numberAttribute });
  /** `?add=1` right after creating an empty plan. */
  readonly add = input<string | undefined>();

  protected readonly plan = httpResource<TrainingPlan>(() => this.api.url(`/api/training-plans/${this.id()}`));
  protected readonly exercises = httpResource<Exercise[]>(() => this.api.url('/api/exercises', { page: 1, pageSize: 50 }));
  protected readonly logs = httpResource<UserExerciseLog[]>(() => this.api.url('/api/sessions/logs', { page: 1, pageSize: 100 }));

  protected readonly week = WEEK;
  protected readonly stateLabels = STATE_LABELS;
  protected readonly maxPerDay = MAX_GAMES_PER_DAY;
  protected readonly localDate = localDate;
  protected readonly today = isoDate(new Date());

  protected readonly editing = signal(false);
  protected readonly deleting = signal(false);
  protected readonly actionError = signal<string | null>(null);
  /** The weekday whose "Add a game" picker is open. */
  protected readonly addingDay = signal<number | null>(null);
  protected readonly choice = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly removingId = signal<number | null>(null);

  protected readonly state = computed(() => (this.plan.hasValue() ? planState(this.plan.value(), this.today) : null));
  protected readonly minutes = computed(() => (this.plan.hasValue() ? weeklyMinutes(this.plan.value()) : 0));
  private readonly played = computed(() => (this.logs.hasValue() ? playedKeys(this.logs.value()) : new Set<string>()));

  /** The seven days of this week with their dates, and their games. */
  protected readonly days = computed(() => {
    if (!this.plan.hasValue()) return [];
    const plan = this.plan.value();
    const monday = mondayOf(this.today);
    const start = planDate(plan.startDate);
    const end = planDate(plan.endDate);
    const running = this.state() === 'current';
    return WEEK.map((day, i) => {
      const date = addDays(monday, i);
      const inPlan = date >= start && date <= end;
      const canTick = running && inPlan && date <= this.today;
      const games = gamesOn(plan, day.value).map((game) => ({
        game,
        done: canTick && this.played().has(`${game.exerciseId}@${date}`),
      }));
      return { day, date, isToday: running && date === this.today, showDate: running, games };
    });
  });

  /** Games played so far this week out of those planned up to today (running plans only). */
  protected readonly weekProgress = computed(() => {
    if (this.state() !== 'current') return null;
    const due = this.days().filter((d) => d.date <= this.today && d.date >= planDate(this.plan.value()!.startDate));
    const planned = due.reduce((n, d) => n + d.games.length, 0);
    const done = due.reduce((n, d) => n + d.games.filter((g) => g.done).length, 0);
    return planned ? { planned, done } : null;
  });

  /** Active games grouped by their main brain area, for the picker. */
  protected readonly groups = computed<ExerciseGroup[]>(() => {
    if (!this.exercises.hasValue()) return [];
    const map = new Map<string, Exercise[]>();
    for (const e of this.exercises.value()) {
      const area = e.brainAreas.find((a) => a.isPrimary)?.brainAreaName ?? e.categoryName ?? 'Other';
      map.set(area, [...(map.get(area) ?? []), e]);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([area, exercises]) => ({ area, exercises: exercises.sort((x, y) => x.title.localeCompare(y.title)) }));
  });

  protected readonly save = async (value: TrainingPlanForm): Promise<void> => {
    await this.api.put<TrainingPlan>(`/api/training-plans/${this.id()}`, value);
    this.editing.set(false);
    this.plan.reload();
  };

  protected inDay(day: PlanDay, exerciseId: number): boolean {
    return this.plan.hasValue() && gamesOn(this.plan.value(), day.value).some((g) => g.exerciseId === exerciseId);
  }

  protected openPicker(day: number): void {
    this.addingDay.set(day);
    this.choice.set(null);
    this.actionError.set(null);
  }

  protected async addGame(day: PlanDay): Promise<void> {
    const exerciseId = this.choice();
    if (!exerciseId || this.busy() || !this.plan.hasValue()) return;
    const existing = gamesOn(this.plan.value(), day.value);
    this.busy.set(true);
    this.actionError.set(null);
    try {
      const orderInDay = existing.length ? Math.max(...existing.map((g) => g.orderInDay)) + 1 : 0;
      await this.api.post(`/api/training-plans/${this.id()}/exercises`, { exerciseId, dayOfWeek: day.value, orderInDay });
      this.addingDay.set(null);
      this.plan.reload();
    } catch (e) {
      this.actionError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async removeGame(game: PlanExercise): Promise<void> {
    this.removingId.set(game.id);
    this.actionError.set(null);
    try {
      await this.api.delete(`/api/training-plans/exercises/${game.id}`);
      this.plan.reload();
    } catch (e) {
      this.actionError.set(errorMessage(e));
    } finally {
      this.removingId.set(null);
    }
  }

  protected async remove(): Promise<void> {
    if (!confirm('Delete this plan? Your played games and points are kept.')) return;
    this.deleting.set(true);
    this.actionError.set(null);
    try {
      await this.api.delete(`/api/training-plans/${this.id()}`);
      await this.router.navigate(['/plans']);
    } catch (e) {
      this.actionError.set(errorMessage(e));
      this.deleting.set(false);
    }
  }
}
