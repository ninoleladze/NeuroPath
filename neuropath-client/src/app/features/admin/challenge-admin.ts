import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { WeeklyChallenge } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';

const PAGE = 20;
/** The API never returns more than 100 rows per request (Paging.MaxPageSize). */
const MAX_ROWS = 100;
const TITLE_MAX = 200;
const DESCRIPTION_MAX = 2000;
/** Same limits as CreateWeeklyChallengeDtoValidator on the API. */
const MAX_DAYS = 31;
const BONUS_MAX = 10_000;
const DAY_MS = 86_400_000;

type Filter = 'current' | 'ended' | 'inactive' | 'all';
type State = 'running' | 'upcoming' | 'ended' | 'inactive';

const STATES: Record<State, { label: string; badge: string }> = {
  running: { label: 'Running', badge: 'badge-success' },
  upcoming: { label: 'Upcoming', badge: 'badge-primary' },
  ended: { label: 'Ended', badge: '' },
  inactive: { label: 'Switched off', badge: 'badge-warning' },
};

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'current', label: 'Running & upcoming' },
  { value: 'ended', label: 'Ended' },
  { value: 'inactive', label: 'Switched off' },
  { value: 'all', label: 'All' },
];

/** `YYYY-MM-DDTHH:mm` in the browser's time zone, the format a datetime-local input uses. */
function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Monday 00:00 UTC of the week that contains `ms`, plus `weeks` weeks. */
function utcMonday(ms: number, weeks = 0): number {
  const d = new Date(ms);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - sinceMonday + weeks * 7);
}

/** Number input → number, or null when left empty. */
function optionalNumber(value: number | string | null): number | null {
  if (value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Admin screen for weekly challenges: list every challenge (also ended and switched-off ones),
 * create and edit them, and switch them on or off. Players see them on /challenges.
 */
@Component({
  selector: 'app-challenge-admin',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, ApiError, Icon],
  templateUrl: './challenge-admin.html',
  styleUrl: './challenge-admin.scss',
})
export class ChallengeAdmin {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly injector = inject(Injector);

  protected readonly titleMax = TITLE_MAX;
  protected readonly descriptionMax = DESCRIPTION_MAX;
  protected readonly bonusMax = BONUS_MAX;
  protected readonly filters = FILTERS;
  /** Read once: the list does not need a ticking clock. */
  private readonly now = Date.now();
  protected readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  protected readonly flash = signal<string | null>(null);

  // ---------- List ----------
  protected readonly filter = signal<Filter>('current');
  private readonly rows = signal(PAGE);

  protected readonly challenges = httpResource<WeeklyChallenge[]>(() =>
    this.api.url('/api/challenges/all', { filter: this.filter(), page: 1, pageSize: this.rows() }),
  );
  protected readonly list = computed(() => (this.challenges.hasValue() ? this.challenges.value() : []));
  protected readonly more = computed(() => this.list().length >= this.rows() && this.rows() < MAX_ROWS);

  protected setFilter(value: Filter): void {
    this.filter.set(value);
    this.rows.set(PAGE);
  }

  protected showMore(): void {
    this.rows.update((n) => Math.min(n + PAGE, MAX_ROWS));
  }

  protected state(c: WeeklyChallenge): { label: string; badge: string } {
    return STATES[this.stateOf(c)];
  }

  protected stateOf(c: WeeklyChallenge): State {
    if (!c.isActive) return 'inactive';
    if (parseUtc(c.endDate) < this.now) return 'ended';
    return parseUtc(c.startDate) > this.now ? 'upcoming' : 'running';
  }

  protected targets(c: WeeklyChallenge): string {
    const parts: string[] = [];
    if (c.targetExerciseCount > 0) parts.push(`${c.targetExerciseCount} game${c.targetExerciseCount === 1 ? '' : 's'}`);
    if (c.targetPoints > 0) parts.push(`${c.targetPoints} points`);
    if (c.targetAccuracy !== null) parts.push(`${c.targetAccuracy}% accuracy`);
    return parts.join(' · ') || 'No targets';
  }

  protected when(value: string): number {
    return parseUtc(value);
  }

  /** `challenge-12` while switching that challenge on or off. */
  protected readonly busy = signal<string | null>(null);
  protected readonly rowError = signal<{ id: number; message: string } | null>(null);

  protected async toggleActive(c: WeeklyChallenge): Promise<void> {
    this.busy.set(`challenge-${c.id}`);
    this.rowError.set(null);
    this.flash.set(null);
    try {
      await this.api.put(`/api/challenges/${c.id}/active`, { isActive: !c.isActive });
      this.flash.set(
        c.isActive
          ? `“${c.title}” is switched off. Players no longer see it.`
          : `“${c.title}” is switched on again.`,
      );
      this.challenges.reload();
    } catch (e) {
      this.rowError.set({ id: c.id, message: errorMessage(e) });
    } finally {
      this.busy.set(null);
    }
  }

  // ---------- Form ----------
  /** null: form closed; 'new': creating; a challenge: editing it. */
  protected readonly editing = signal<WeeklyChallenge | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  private readonly titleInput = viewChild<ElementRef<HTMLInputElement>>('titleInput');

  protected readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.maxLength(TITLE_MAX)]],
    description: ['', [Validators.required, Validators.maxLength(DESCRIPTION_MAX)]],
    start: ['', Validators.required],
    end: ['', Validators.required],
    targetExerciseCount: this.fb.nonNullable.control<number | string | null>(10),
    targetPoints: this.fb.nonNullable.control<number | string | null>(0),
    targetAccuracy: this.fb.nonNullable.control<number | string | null>(null),
    bonusPoints: this.fb.nonNullable.control<number | string | null>(150),
    maxParticipants: this.fb.nonNullable.control<number | string | null>(null),
    isTeamChallenge: false,
    imageUrl: '',
  });

  /** The type can't change once someone has joined (the API refuses it too). */
  protected readonly typeLocked = computed(() => {
    const e = this.editing();
    return e !== null && e !== 'new' && e.participantCount > 0;
  });

  protected startNew(): void {
    this.form.reset();
    this.setWeek(1);
    this.open('new');
  }

  protected edit(c: WeeklyChallenge): void {
    this.form.reset({
      title: c.title,
      description: c.description,
      start: toLocalInput(parseUtc(c.startDate)),
      end: toLocalInput(parseUtc(c.endDate)),
      targetExerciseCount: c.targetExerciseCount,
      targetPoints: c.targetPoints,
      targetAccuracy: c.targetAccuracy,
      bonusPoints: c.bonusPoints,
      maxParticipants: c.maxParticipants,
      isTeamChallenge: c.isTeamChallenge,
      imageUrl: c.imageUrl ?? '',
    });
    this.open(c);
  }

  /** Fills the dates with a Monday 00:00 – Sunday 23:59 UTC week, like the automatic challenges. */
  protected setWeek(weeksFromNow: number): void {
    const monday = utcMonday(Date.now(), weeksFromNow);
    this.form.patchValue({
      start: toLocalInput(monday),
      end: toLocalInput(monday + 7 * DAY_MS - 60_000),
    });
  }

  protected cancel(): void {
    this.editing.set(null);
    this.formError.set(null);
  }

  private open(target: WeeklyChallenge | 'new'): void {
    this.formError.set(null);
    this.flash.set(null);
    this.editing.set(target);
    if (this.typeLocked()) this.form.controls.isTeamChallenge.disable();
    else this.form.controls.isTeamChallenge.enable();
    afterNextRender(
      () => {
        const input = this.titleInput()?.nativeElement;
        input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        input?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /** Checks the rules the API enforces, so the admin gets the message before sending. */
  private problem(): string | null {
    const v = this.form.getRawValue();
    if (!v.title.trim()) return 'Give the challenge a title.';
    if (!v.description.trim()) return 'Describe the challenge for players.';
    const start = Date.parse(v.start);
    const end = Date.parse(v.end);
    if (Number.isNaN(start) || Number.isNaN(end)) return 'Pick a start and an end.';
    if (end <= start) return 'The end must be after the start.';
    if (end - start > MAX_DAYS * DAY_MS) return `A challenge can last at most ${MAX_DAYS} days.`;
    const games = optionalNumber(v.targetExerciseCount) ?? 0;
    const points = optionalNumber(v.targetPoints) ?? 0;
    if (games < 0 || points < 0) return 'Targets cannot be negative.';
    if (games === 0 && points === 0) return 'Set at least one target: games or points.';
    const accuracy = optionalNumber(v.targetAccuracy);
    if (accuracy !== null && (accuracy < 0 || accuracy > 100)) return 'Accuracy must be between 0 and 100 %.';
    const bonus = optionalNumber(v.bonusPoints) ?? 0;
    if (bonus < 0 || bonus > BONUS_MAX) return `Bonus points must be between 0 and ${BONUS_MAX}.`;
    const max = optionalNumber(v.maxParticipants);
    if (max !== null && max < 1) return 'Leave the participant limit empty, or set it to 1 or more.';
    return null;
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    const problem = this.problem();
    const v = this.form.getRawValue();
    if (problem) {
      this.formError.set(problem);
      return;
    }

    const target = this.editing();
    const body = {
      title: v.title.trim(),
      description: v.description.trim(),
      startDate: new Date(Date.parse(v.start)).toISOString(),
      endDate: new Date(Date.parse(v.end)).toISOString(),
      targetExerciseCount: Math.round(optionalNumber(v.targetExerciseCount) ?? 0),
      targetPoints: Math.round(optionalNumber(v.targetPoints) ?? 0),
      targetAccuracy: optionalNumber(v.targetAccuracy),
      bonusPoints: Math.round(optionalNumber(v.bonusPoints) ?? 0),
      maxParticipants: optionalNumber(v.maxParticipants),
      isTeamChallenge: v.isTeamChallenge,
      imageUrl: v.imageUrl.trim() || null,
    };

    this.saving.set(true);
    this.formError.set(null);
    try {
      if (target && target !== 'new') {
        await this.api.put<WeeklyChallenge>(`/api/challenges/${target.id}`, body);
        this.flash.set(`“${body.title}” saved.`);
      } else {
        await this.api.post<WeeklyChallenge>('/api/challenges', body);
        this.flash.set(`“${body.title}” created. Players can join it on the challenges page.`);
      }
      this.editing.set(null);
      this.challenges.reload();
    } catch (e) {
      this.formError.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }
}
