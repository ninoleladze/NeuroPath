import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { ChallengeLeaderboardEntry, ChallengeStatus, MyChallenge, WeeklyChallenge } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';

interface Target {
  label: string;
  current: number;
  required: number;
  unit: string;
  met: boolean;
}

const STATUS_LABELS: Record<ChallengeStatus, string> = {
  Joined: 'Joined',
  InProgress: 'In progress',
  Completed: 'Completed',
  Failed: 'Not finished',
};

/** Weekly challenges: this week's targets, your progress, joining, the challenge board and your past challenges. */
@Component({
  selector: 'app-challenges',
  imports: [DatePipe, DecimalPipe, RouterLink, ApiError, Icon],
  templateUrl: './challenges.html',
  styleUrl: './challenges.scss',
})
export class Challenges {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  /** Ticks every minute so "2 days left" stays current while the page is open. */
  protected readonly now = signal(Date.now());

  protected readonly open = httpResource<WeeklyChallenge[]>(() => this.api.url('/api/challenges'));
  protected readonly mine = httpResource<MyChallenge[]>(() => (this.auth.isLoggedIn() ? this.api.url('/api/challenges/mine') : undefined));

  private readonly picked = signal<number | null>(null);

  private readonly individual = computed(() => (this.open.hasValue() ? this.open.value().filter((c) => !c.isTeamChallenge) : []));

  /** The challenge whose board is shown: the one the player picked, else the first running individual one. */
  protected readonly selected = computed<WeeklyChallenge | null>(() => {
    const list = this.individual();
    if (!list.length) return null;
    return list.find((c) => c.id === this.picked()) ?? list.find((c) => this.hasStarted(c)) ?? list[0];
  });

  protected readonly board = httpResource<ChallengeLeaderboardEntry[]>(() => {
    const c = this.selected();
    return c ? this.api.url(`/api/challenges/${c.id}/leaderboard`) : undefined;
  });

  protected readonly joining = signal<number | null>(null);
  protected readonly joinError = signal<{ id: number; message: string } | null>(null);

  private readonly progressById = computed(() => {
    const map = new Map<number, MyChallenge>();
    if (this.mine.hasValue()) for (const m of this.mine.value()) map.set(m.challenge.id, m);
    return map;
  });

  /** Joined challenges that are no longer open, newest first. */
  protected readonly history = computed<MyChallenge[]>(() => {
    if (!this.mine.hasValue()) return [];
    const openIds = new Set(this.open.hasValue() ? this.open.value().map((c) => c.id) : []);
    return this.mine.value().filter((m) => !openIds.has(m.challenge.id));
  });

  protected readonly completedCount = computed(() => (this.mine.hasValue() ? this.mine.value().filter((m) => m.status === 'Completed').length : 0));

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected progress(c: WeeklyChallenge): MyChallenge | undefined {
    return this.progressById().get(c.id);
  }

  protected isSelected(c: WeeklyChallenge): boolean {
    return this.selected()?.id === c.id;
  }

  protected pick(c: WeeklyChallenge): void {
    this.picked.set(c.id);
  }

  protected hasStarted(c: WeeklyChallenge): boolean {
    return parseUtc(c.startDate) <= this.now();
  }

  protected isFull(c: WeeklyChallenge): boolean {
    return c.maxParticipants !== null && c.participantCount >= c.maxParticipants;
  }

  protected statusLabel(status: ChallengeStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  /** "Starts Mon 28 Dec", "3 days left", "5 hours left", "Ends in 40 min". */
  protected timeLeft(c: WeeklyChallenge): string {
    const now = this.now();
    const start = parseUtc(c.startDate);
    if (start > now) {
      return `Starts ${new Date(start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
    }
    const ms = parseUtc(c.endDate) - now;
    if (ms <= 0) return 'Ended';
    const hours = Math.floor(ms / 3_600_000);
    if (hours >= 48) return `${Math.floor(hours / 24)} days left`;
    if (hours >= 1) return `${hours} ${hours === 1 ? 'hour' : 'hours'} left`;
    return `Ends in ${Math.max(1, Math.round(ms / 60_000))} min`;
  }

  /** Share of the challenge's time that has passed, 0–100. */
  protected elapsed(c: WeeklyChallenge): number {
    const start = parseUtc(c.startDate);
    const end = parseUtc(c.endDate);
    if (end <= start) return 100;
    return Math.min(100, Math.max(0, ((this.now() - start) / (end - start)) * 100));
  }

  protected targets(c: WeeklyChallenge, p?: MyChallenge): Target[] {
    const list: Target[] = [];
    if (c.targetExerciseCount > 0) {
      const current = p?.completedExercises ?? 0;
      list.push({ label: 'Games finished', current, required: c.targetExerciseCount, unit: 'games', met: current >= c.targetExerciseCount });
    }
    if (c.targetPoints > 0) {
      const current = p?.earnedPoints ?? 0;
      list.push({ label: 'Points earned', current, required: c.targetPoints, unit: 'points', met: current >= c.targetPoints });
    }
    if (c.targetAccuracy !== null && c.targetAccuracy > 0) {
      const current = Math.round(p?.currentAccuracy ?? 0);
      list.push({ label: 'Average accuracy', current, required: c.targetAccuracy, unit: '%', met: current >= c.targetAccuracy });
    }
    return list;
  }

  protected share(t: Target): number {
    return t.required > 0 ? Math.min(100, (t.current / t.required) * 100) : 0;
  }

  protected async join(c: WeeklyChallenge): Promise<void> {
    if (this.joining()) return;
    this.joining.set(c.id);
    this.joinError.set(null);
    try {
      await this.api.post<void>(`/api/challenges/${c.id}/join`);
    } catch (err) {
      // 409 means this account already joined (e.g. in another tab): just refresh.
      const status = (err as { status?: number }).status;
      if (status !== 409) this.joinError.set({ id: c.id, message: errorMessage(err) });
    } finally {
      this.joining.set(null);
      this.picked.set(c.id);
      this.mine.reload();
      this.open.reload();
      this.board.reload();
    }
  }

  protected isMe(row: ChallengeLeaderboardEntry): boolean {
    return row.userId === this.auth.user()?.userId;
  }
}
