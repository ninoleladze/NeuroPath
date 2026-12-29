import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import {
  ChallengeLeaderboardEntry,
  ChallengeStatus,
  MyChallenge,
  MyTeamChallenge,
  Team,
  TeamChallengeStanding,
  WeeklyChallenge,
} from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';

/** One row of "Your past challenges": a solo challenge or one of your teams' entries. */
interface PastRow {
  key: string;
  title: string;
  startDate: string;
  endDate: string;
  team: string | null;
  detail: string;
  status: ChallengeStatus;
}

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

/**
 * Weekly challenges: this week's targets, your progress, joining (solo, or entering a team you lead),
 * the challenge board (players or teams) and your past challenges.
 */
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

  /** Your teams (for entering team challenges) and their team-challenge entries. */
  protected readonly myTeams = httpResource<Team[]>(() => (this.auth.isLoggedIn() ? this.api.url('/api/teams/mine') : undefined));
  protected readonly teamEntries = httpResource<MyTeamChallenge[]>(() =>
    this.auth.isLoggedIn() ? this.api.url('/api/challenges/mine/teams') : undefined,
  );

  private readonly picked = signal<number | null>(null);

  /** The challenge whose board is shown: the one the player picked, else the first running one (solo first). */
  protected readonly selected = computed<WeeklyChallenge | null>(() => {
    const list = this.open.hasValue() ? this.open.value() : [];
    if (!list.length) return null;
    return (
      list.find((c) => c.id === this.picked()) ??
      list.find((c) => !c.isTeamChallenge && this.hasStarted(c)) ??
      list.find((c) => this.hasStarted(c)) ??
      list[0]
    );
  });

  protected readonly board = httpResource<ChallengeLeaderboardEntry[]>(() => {
    const c = this.selected();
    return c && !c.isTeamChallenge ? this.api.url(`/api/challenges/${c.id}/leaderboard`) : undefined;
  });

  protected readonly teamBoard = httpResource<TeamChallengeStanding[]>(() => {
    const c = this.selected();
    return c?.isTeamChallenge ? this.api.url(`/api/challenges/${c.id}/teams`) : undefined;
  });

  /** Team picked in the "Enter with" list, per challenge. */
  protected readonly teamChoice = signal<Record<number, number>>({});

  protected readonly joining = signal<number | null>(null);
  protected readonly joinError = signal<{ id: number; message: string } | null>(null);

  private readonly progressById = computed(() => {
    const map = new Map<number, MyChallenge>();
    if (this.mine.hasValue()) for (const m of this.mine.value()) map.set(m.challenge.id, m);
    return map;
  });

  /** Your teams' entries grouped by challenge. */
  private readonly entriesByChallenge = computed(() => {
    const map = new Map<number, MyTeamChallenge[]>();
    if (this.teamEntries.hasValue()) {
      for (const e of this.teamEntries.value()) map.set(e.challengeId, [...(map.get(e.challengeId) ?? []), e]);
    }
    return map;
  });

  private readonly myTeamIds = computed(() => new Set(this.myTeams.hasValue() ? this.myTeams.value().map((t) => t.id) : []));

  /** Joined challenges (solo and team) that are no longer open, newest first. */
  protected readonly history = computed<PastRow[]>(() => {
    const openIds = new Set(this.open.hasValue() ? this.open.value().map((c) => c.id) : []);
    const rows: PastRow[] = [];
    if (this.mine.hasValue()) {
      for (const m of this.mine.value()) {
        if (openIds.has(m.challenge.id)) continue;
        rows.push({
          key: `u${m.challenge.id}`,
          title: m.challenge.title,
          startDate: m.challenge.startDate,
          endDate: m.challenge.endDate,
          team: null,
          detail: `${m.completedExercises} games · ${m.earnedPoints.toLocaleString()} pts`,
          status: m.status,
        });
      }
    }
    if (this.teamEntries.hasValue()) {
      for (const e of this.teamEntries.value()) {
        if (openIds.has(e.challengeId)) continue;
        rows.push({
          key: `t${e.challengeId}-${e.teamId}`,
          title: e.challengeTitle,
          startDate: e.startDate,
          endDate: e.endDate,
          team: e.teamName,
          detail: `${e.totalPoints.toLocaleString()} team pts`,
          status: e.status,
        });
      }
    }
    return rows.sort((a, b) => parseUtc(b.endDate) - parseUtc(a.endDate));
  });

  protected readonly completedCount = computed(() => this.history().filter((h) => h.status === 'Completed').length);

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

  /** Your teams entered in this challenge. */
  protected teamsIn(c: WeeklyChallenge): MyTeamChallenge[] {
    return this.entriesByChallenge().get(c.id) ?? [];
  }

  /** All of your teams in this challenge have finished it. */
  protected isTeamDone(c: WeeklyChallenge): boolean {
    const entries = this.teamsIn(c);
    return entries.length > 0 && entries.every((e) => e.status === 'Completed');
  }

  /** Teams you lead or co-lead that haven't entered this challenge yet. */
  protected enterable(c: WeeklyChallenge): Team[] {
    if (!this.myTeams.hasValue()) return [];
    const entered = new Set(this.teamsIn(c).map((e) => e.teamId));
    return this.myTeams.value().filter((t) => (t.myRole === 'Leader' || t.myRole === 'CoLeader') && !entered.has(t.id));
  }

  protected chosenTeam(c: WeeklyChallenge): number {
    const options = this.enterable(c);
    const picked = this.teamChoice()[c.id];
    return options.some((t) => t.id === picked) ? picked : (options[0]?.id ?? 0);
  }

  protected chooseTeam(c: WeeklyChallenge, value: string): void {
    this.teamChoice.update((m) => ({ ...m, [c.id]: Number(value) }));
  }

  protected chosenTeamName(c: WeeklyChallenge): string {
    const id = this.chosenTeam(c);
    return this.enterable(c).find((t) => t.id === id)?.name ?? '';
  }

  /** Team progress toward the points target (team challenges only count points). */
  protected teamShare(c: WeeklyChallenge, e: MyTeamChallenge): number {
    return c.targetPoints > 0 ? Math.min(100, (e.totalPoints / c.targetPoints) * 100) : e.status === 'Completed' ? 100 : 0;
  }

  protected async enterTeam(c: WeeklyChallenge): Promise<void> {
    const teamId = this.chosenTeam(c);
    if (this.joining() || !teamId) return;
    this.joining.set(c.id);
    this.joinError.set(null);
    try {
      await this.api.post<void>(`/api/challenges/${c.id}/teams/${teamId}/join`);
    } catch (err) {
      // 409 means the team is already in (e.g. a co-leader entered it): just refresh.
      const status = (err as { status?: number }).status;
      if (status !== 409) this.joinError.set({ id: c.id, message: errorMessage(err) });
    } finally {
      this.joining.set(null);
      this.picked.set(c.id);
      this.teamEntries.reload();
      this.open.reload();
      this.teamBoard.reload();
    }
  }

  protected isMyTeam(row: TeamChallengeStanding): boolean {
    return this.myTeamIds().has(row.teamId);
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
