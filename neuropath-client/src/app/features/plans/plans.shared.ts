import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { errorMessage } from '../../core/errors';
import { Exercise, PlanExercise, TrainingPlan, TrainingPlanForm, UserExerciseLog } from '../../core/models';
import { parseUtc } from '../../core/time';

// Same limits as CreateTrainingPlanDtoValidator / TrainingPlanService on the API.
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 1000;
export const MAX_GAMES_PER_DAY = 8;
const MAX_PLAN_DAYS = 366;

export interface PlanDay {
  /** 0 = Sunday … 6 = Saturday, like Date.getDay() and the API. */
  value: number;
  short: string;
  long: string;
}

/** The week starts on Monday. */
export const WEEK: PlanDay[] = [
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
  { value: 0, short: 'Sun', long: 'Sunday' },
];

export type PlanState = 'current' | 'upcoming' | 'finished';

/** A local date as yyyy-mm-dd. */
export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The calendar date of a plan's start/end (the API sends midnight UTC). */
export function planDate(value: string): string {
  return value.slice(0, 10);
}

/** yyyy-mm-dd plus a number of days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + days));
}

/** A yyyy-mm-dd date as a local Date (for the date pipe). */
export function localDate(date: string): Date {
  const [y, m, d] = planDate(date).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function planState(plan: TrainingPlan, today = isoDate(new Date())): PlanState {
  if (planDate(plan.startDate) > today) return 'upcoming';
  if (planDate(plan.endDate) < today) return 'finished';
  return 'current';
}

export const STATE_LABELS: Record<PlanState, string> = { current: 'Running', upcoming: 'Upcoming', finished: 'Finished' };

/** The plan's games for one weekday, in order. */
export function gamesOn(plan: TrainingPlan, day: number): PlanExercise[] {
  return plan.exercises.filter((x) => x.dayOfWeek === day);
}

/** Minutes of training planned in one week. */
export function weeklyMinutes(plan: TrainingPlan): number {
  return plan.exercises.reduce((sum, x) => sum + x.durationMinutes, 0);
}

/** "exerciseId@yyyy-mm-dd" for every game finished, in local time, so a plan can tick what was played. */
export function playedKeys(logs: UserExerciseLog[]): Set<string> {
  return new Set(logs.map((l) => `${l.exerciseId}@${isoDate(new Date(parseUtc(l.completedAt)))}`));
}

/** Monday of the week that contains `date` (yyyy-mm-dd). */
export function mondayOf(date: string): string {
  const day = localDate(date).getDay();
  return addDays(date, day === 0 ? -6 : 1 - day);
}

/**
 * A balanced starter week: two games a day from Monday to Friday, taking turns between
 * brain areas so each day trains two different things.
 */
export function suggestedWeek(exercises: Exercise[]): { exerciseId: number; dayOfWeek: number; orderInDay: number }[] {
  const byArea = new Map<string, Exercise[]>();
  for (const e of exercises) {
    const area = e.brainAreas.find((a) => a.isPrimary)?.brainAreaName ?? e.brainAreas[0]?.brainAreaName ?? e.categoryName;
    byArea.set(area, [...(byArea.get(area) ?? []), e]);
  }
  // Round-robin over the areas: area A game 1, area B game 1, …, area A game 2, …
  const queues = [...byArea.values()];
  const order: Exercise[] = [];
  for (let i = 0; order.length < exercises.length; i++) {
    for (const q of queues) if (q[i]) order.push(q[i]);
  }
  if (!order.length) return [];

  const result: { exerciseId: number; dayOfWeek: number; orderInDay: number }[] = [];
  let next = 0;
  for (const day of [1, 2, 3, 4, 5]) {
    const today: number[] = [];
    for (let slot = 0; slot < Math.min(2, order.length); slot++) {
      let pick = order[next++ % order.length];
      if (today.includes(pick.id)) pick = order[next++ % order.length];
      if (today.includes(pick.id)) continue;
      today.push(pick.id);
      result.push({ exerciseId: pick.id, dayOfWeek: day, orderInDay: slot });
    }
  }
  return result;
}

const LENGTHS = [
  { weeks: 2, label: '2 weeks' },
  { weeks: 4, label: '4 weeks' },
  { weeks: 8, label: '8 weeks' },
];

/** Create / edit form for a plan. The parent does the API call in `save` and the form shows its error. */
@Component({
  selector: 'app-plan-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <div class="field">
        <label [for]="idPrefix() + '-title'">Name</label>
        <input [id]="idPrefix() + '-title'" class="input" formControlName="title" autocomplete="off" [maxlength]="titleMax"
          placeholder="e.g. Sharper memory in January" />
        @if (form.controls.title.touched && form.controls.title.invalid) {
          <span class="error" role="alert">Give the plan a name.</span>
        }
      </div>

      <div class="field">
        <label [for]="idPrefix() + '-description'">Goal <span class="muted">(optional)</span></label>
        <textarea [id]="idPrefix() + '-description'" class="input" rows="2" formControlName="description" [maxlength]="descriptionMax"
          placeholder="What do you want to get better at?"></textarea>
      </div>

      <div class="form-2">
        <div class="field">
          <label [for]="idPrefix() + '-start'">Starts</label>
          <input [id]="idPrefix() + '-start'" class="input" type="date" formControlName="startDate" />
        </div>
        <div class="field">
          <label [for]="idPrefix() + '-end'">Ends</label>
          <input [id]="idPrefix() + '-end'" class="input" type="date" formControlName="endDate" [min]="form.controls.startDate.value" />
        </div>
      </div>
      <div class="row lengths" role="group" aria-label="Quick length">
        <span class="small muted">Length:</span>
        @for (l of lengths; track l.weeks) {
          <button type="button" class="btn btn-sm" [class.btn-primary]="lengthWeeks() === l.weeks" (click)="setLength(l.weeks)">{{ l.label }}</button>
        }
      </div>
      @if (dateError(); as e) {
        <span class="error" role="alert">{{ e }}</span>
      }

      @if (!plan()) {
        <label class="check">
          <input type="checkbox" formControlName="suggested" />
          <span>Start with a suggested week <span class="muted">(two games a day, Monday to Friday — you can change it)</span></span>
        </label>
      }

      @if (error(); as e) {
        <div class="alert alert-error" role="alert">{{ e }}</div>
      }

      <div class="row">
        <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Saving…' : submitLabel() }}</button>
        <button type="button" class="btn btn-ghost" [disabled]="saving()" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
  styles: `
    .lengths { gap: 6px; flex-wrap: wrap; margin-top: -6px; }
    .check { display: flex; gap: 8px; align-items: flex-start; cursor: pointer; }
    .check input { margin-top: 3px; }
    .error { color: var(--danger); font-size: 0.85rem; }
  `,
})
export class PlanForm implements OnInit {
  private readonly fb = inject(FormBuilder);

  /** The plan being edited; leave out to create a new one. */
  readonly plan = input<TrainingPlan | null>(null);
  readonly submitLabel = input('Create plan');
  readonly idPrefix = input('plan');
  /** Called with the form value (and the "suggested week" choice); reject to show the error in the form. */
  readonly save = input.required<(value: TrainingPlanForm, suggested: boolean) => Promise<unknown>>();
  readonly cancelled = output<void>();

  protected readonly titleMax = TITLE_MAX;
  protected readonly descriptionMax = DESCRIPTION_MAX;
  protected readonly lengths = LENGTHS;

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly dates = signal({ start: '', end: '' });

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(TITLE_MAX), Validators.pattern(/\S/)]],
    description: ['', [Validators.maxLength(DESCRIPTION_MAX)]],
    startDate: [isoDate(new Date()), Validators.required],
    endDate: [addDays(isoDate(new Date()), 27), Validators.required],
    suggested: [true],
  });

  /** Which quick-length button matches the chosen dates. */
  protected readonly lengthWeeks = computed(() => {
    const { start, end } = this.dates();
    return LENGTHS.find((l) => start && addDays(start, l.weeks * 7 - 1) === end)?.weeks ?? null;
  });

  protected readonly dateError = computed(() => {
    const { start, end } = this.dates();
    if (!start || !end) return 'Pick a start and an end date.';
    if (end < start) return 'The end date must not be before the start date.';
    if (localDate(end).getTime() - localDate(start).getTime() > MAX_PLAN_DAYS * 86_400_000) return 'A plan can be at most one year long.';
    return null;
  });

  ngOnInit(): void {
    const plan = this.plan();
    if (plan) {
      this.form.patchValue({
        title: plan.title,
        description: plan.description ?? '',
        startDate: planDate(plan.startDate),
        endDate: planDate(plan.endDate),
        suggested: false,
      });
    }
    this.syncDates();
    this.form.valueChanges.subscribe(() => this.syncDates());
  }

  private syncDates(): void {
    const v = this.form.getRawValue();
    this.dates.set({ start: v.startDate, end: v.endDate });
  }

  protected setLength(weeks: number): void {
    const start = this.form.controls.startDate.value || isoDate(new Date());
    this.form.patchValue({ startDate: start, endDate: addDays(start, weeks * 7 - 1) });
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    if (this.form.invalid || this.dateError()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.save()(
        { title: v.title.trim(), description: v.description.trim() || null, startDate: v.startDate, endDate: v.endDate },
        !this.plan() && v.suggested,
      );
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }
}
