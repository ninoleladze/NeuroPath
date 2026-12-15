import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { MoodLog, MoodStats, MoodType } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';

interface MoodOption {
  value: MoodType;
  label: string;
  emoji: string;
  score: number;
}

export const MOODS: MoodOption[] = [
  { value: 'VeryLow', label: 'Very low', emoji: '😞', score: 1 },
  { value: 'Low', label: 'Low', emoji: '🙁', score: 2 },
  { value: 'Neutral', label: 'Okay', emoji: '😐', score: 3 },
  { value: 'Good', label: 'Good', emoji: '🙂', score: 4 },
  { value: 'Excellent', label: 'Excellent', emoji: '😄', score: 5 },
];

const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100; // the API caps pageSize at 100

/** Daily mood & wellness check-in: log how you feel, see 30-day averages and a short trend. */
@Component({
  selector: 'app-journal',
  imports: [ReactiveFormsModule, DatePipe, DecimalPipe, ApiError],
  templateUrl: './journal.html',
  styleUrl: './journal.scss',
})
export class Journal {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  protected readonly moods = MOODS;
  protected readonly pageSize = signal(PAGE_SIZE);

  protected readonly logs = httpResource<MoodLog[]>(() =>
    this.api.url('/api/mood-logs', { page: 1, pageSize: this.pageSize() }),
  );
  protected readonly stats = httpResource<MoodStats>(() => this.api.url('/api/mood-logs/stats'));

  /** Keeps the previous page on screen while a bigger page loads ("Load more"). */
  protected readonly list = linkedSignal<MoodLog[] | undefined, MoodLog[]>({
    source: () => (this.logs.hasValue() ? this.logs.value() : undefined),
    computation: (value, previous) => value ?? previous?.value ?? [],
  });

  protected readonly canLoadMore = computed(
    () => this.list().length >= this.pageSize() && this.pageSize() < MAX_PAGE_SIZE,
  );

  /** The last 14 check-ins, oldest first, for the trend bars. */
  protected readonly trend = computed(() =>
    this.list()
      .slice(0, 14)
      .reverse()
      .map((log) => ({ log, mood: this.mood(log.moodBefore) })),
  );

  /** True when the newest entry was written today (local time). */
  protected readonly loggedToday = computed(() => {
    const newest = this.list()[0];
    return (
      !!newest && new Date(parseUtc(newest.logDate)).toDateString() === new Date().toDateString()
    );
  });

  protected readonly form = this.fb.group({
    moodBefore: this.fb.control<MoodType | null>(null, Validators.required),
    energyLevel: this.fb.nonNullable.control(5),
    focusLevel: this.fb.nonNullable.control(5),
    stressLevel: this.fb.nonNullable.control(5),
    sleepHours: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(24)]),
    sleepQuality: this.fb.control<number | null>(null, [Validators.min(1), Validators.max(10)]),
    waterIntakeLiters: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(15),
    ]),
    physicalActivity: this.fb.nonNullable.control(false),
    notes: this.fb.nonNullable.control('', Validators.maxLength(1000)),
  });

  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly deletingId = signal<number | null>(null);
  protected readonly deleteError = signal<string | null>(null);

  /** Log time as epoch ms (the API may omit the UTC offset). */
  protected when(log: MoodLog): number {
    return parseUtc(log.logDate);
  }

  protected mood(value: MoodType | null | undefined): MoodOption {
    return MOODS.find((m) => m.value === value) ?? MOODS[2];
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);
    const v = this.form.getRawValue();
    try {
      await this.api.logMood({
        moodBefore: v.moodBefore!,
        energyLevel: Number(v.energyLevel),
        focusLevel: Number(v.focusLevel),
        stressLevel: Number(v.stressLevel),
        sleepHours: emptyToNull(v.sleepHours),
        sleepQuality: emptyToNull(v.sleepQuality),
        waterIntakeLiters: emptyToNull(v.waterIntakeLiters),
        physicalActivity: v.physicalActivity,
        notes: v.notes.trim() || null,
      });
      this.form.reset({
        moodBefore: null,
        energyLevel: 5,
        focusLevel: 5,
        stressLevel: 5,
        physicalActivity: false,
        notes: '',
      });
      this.saved.set(true);
      this.logs.reload();
      this.stats.reload();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(log: MoodLog): Promise<void> {
    if (!confirm('Delete this check-in?')) return;
    this.deletingId.set(log.id);
    this.deleteError.set(null);
    try {
      await this.api.deleteMoodLog(log.id);
      this.logs.reload();
      this.stats.reload();
    } catch (e) {
      this.deleteError.set(errorMessage(e));
    } finally {
      this.deletingId.set(null);
    }
  }

  protected loadMore(): void {
    this.pageSize.update((n) => Math.min(n + PAGE_SIZE, MAX_PAGE_SIZE));
  }
}

/** Number inputs give '' or null when cleared. */
function emptyToNull(value: number | string | null): number | null {
  return value === null || value === '' ? null : Number(value);
}
