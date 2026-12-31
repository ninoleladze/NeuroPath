import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import {
  ChallengeStatus,
  Team,
  TeamChallengeEntry,
  TeamForm as TeamFormValue,
  TeamMember,
  TeamRole,
  WeeklyChallenge,
} from '../../core/models';
import { parseUtc, timeLeftText } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { ReportButton } from '../../shared/report-button';
import { TeamForm } from './team-form';
import { ROLE_LABELS, initialOf } from './teams.shared';

/** A running or upcoming team challenge, with this team's entry when it is in. */
interface OpenTeamChallenge {
  challenge: WeeklyChallenge;
  entry: TeamChallengeEntry | null;
}

const CHALLENGE_STATUS: Record<ChallengeStatus, string> = {
  Joined: 'Entered',
  InProgress: 'In progress',
  Completed: 'Completed',
  Failed: 'Not finished',
};

/** An inline "are you sure?" step: leaving, archiving, removing a member or handing over leadership. */
type Confirm = { kind: 'leave' } | { kind: 'archive' } | { kind: 'remove'; member: TeamMember } | { kind: 'handover'; member: TeamMember };

/**
 * One team: its members and points, joining/leaving, the leader's tools (edit, roles, remove, archive)
 * and the team's challenges (progress in running ones, entering them, past results).
 */
@Component({
  selector: 'app-team-detail',
  imports: [DatePipe, DecimalPipe, RouterLink, ApiError, Icon, ReportButton, TeamForm],
  templateUrl: './team-detail.html',
  styleUrl: './team-detail.scss',
})
export class TeamDetail {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  /** Route parameter (/teams/:id), bound by withComponentInputBinding. */
  readonly id = input.required<string>();

  protected readonly team = httpResource<Team>(() => this.api.url(`/api/teams/${encodeURIComponent(this.id())}`));
  protected readonly members = httpResource<TeamMember[]>(() => this.api.url(`/api/teams/${encodeURIComponent(this.id())}/members`));

  /**
   * Your membership, worked out from the member list rather than `team.myRole`: the team endpoint is
   * anonymous, so right after a page reload it can go out before the session is restored.
   */
  protected readonly me = computed<TeamMember | null>(() => {
    const userId = this.auth.user()?.userId;
    if (!userId || !this.members.hasValue()) return null;
    return this.members.value().find((m) => m.userId === userId) ?? null;
  });
  protected readonly myRole = computed<TeamRole | null>(() => this.me()?.role ?? null);
  protected readonly isLeader = computed(() => this.myRole() === 'Leader');

  /** Who takes over when the leader leaves (same rule as the API: first co-leader, else the longest-serving member). */
  protected readonly successor = computed<TeamMember | null>(() => {
    const me = this.me();
    if (!me || me.role !== 'Leader' || !this.members.hasValue()) return null;
    const others = this.members.value().filter((m) => m.userId !== me.userId);
    const byJoined = (a: TeamMember, b: TeamMember) => parseUtc(a.joinedAt) - parseUtc(b.joinedAt);
    return [...others.filter((m) => m.role === 'CoLeader')].sort(byJoined)[0] ?? [...others].sort(byJoined)[0] ?? null;
  });

  private readonly topContribution = computed(() =>
    this.members.hasValue() ? Math.max(0, ...this.members.value().map((m) => m.contributedPoints)) : 0,
  );

  /** Open challenges (team ones are picked out below) and this team's challenge entries. */
  protected readonly openChallenges = httpResource<WeeklyChallenge[]>(() => this.api.url('/api/challenges'));
  protected readonly entries = httpResource<TeamChallengeEntry[]>(() =>
    this.api.url(`/api/teams/${encodeURIComponent(this.id())}/challenges`),
  );

  /** Ticks every minute so "2 days left" stays current. */
  protected readonly now = signal(Date.now());

  /**
   * Running and upcoming team challenges, each with this team's entry if it is in:
   * entered ones first, then by start, then the one ending soonest.
   */
  protected readonly running = computed<OpenTeamChallenge[]>(() => {
    if (!this.openChallenges.hasValue()) return [];
    const byId = new Map((this.entries.hasValue() ? this.entries.value() : []).map((e) => [e.challengeId, e]));
    return this.openChallenges
      .value()
      .filter((c) => c.isTeamChallenge)
      .map((challenge) => ({ challenge, entry: byId.get(challenge.id) ?? null }))
      .sort(
        (a, b) =>
          Number(!a.entry) - Number(!b.entry) ||
          parseUtc(a.challenge.startDate) - parseUtc(b.challenge.startDate) ||
          parseUtc(a.challenge.endDate) - parseUtc(b.challenge.endDate),
      );
  });

  /** Entries in challenges that are no longer open, newest first (the API already sorts them). */
  protected readonly past = computed<TeamChallengeEntry[]>(() => {
    if (!this.entries.hasValue()) return [];
    const open = new Set(this.running().map((r) => r.challenge.id));
    return this.entries.value().filter((e) => !open.has(e.challengeId));
  });

  protected readonly pastCompleted = computed(() => this.past().filter((e) => e.status === 'Completed').length);

  /** Leaders and co-leaders can enter the team (same rule as the API). */
  protected readonly canEnter = computed(() => this.myRole() === 'Leader' || this.myRole() === 'CoLeader');

  protected readonly entering = signal<number | null>(null);
  protected readonly challengeError = signal<{ id: number; message: string } | null>(null);

  protected readonly editing = signal(false);
  /** The member whose management actions are open. */
  protected readonly managing = signal<string | null>(null);
  protected readonly confirm = signal<Confirm | null>(null);
  protected readonly busy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly initial = initialOf;

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected statusLabel(status: ChallengeStatus): string {
    return CHALLENGE_STATUS[status] ?? status;
  }

  protected timeLeft(c: WeeklyChallenge): string {
    return timeLeftText(c.startDate, c.endDate, this.now());
  }

  protected hasStarted(c: WeeklyChallenge): boolean {
    return parseUtc(c.startDate) <= this.now();
  }

  protected isChallengeFull(c: WeeklyChallenge): boolean {
    return c.maxParticipants !== null && c.participantCount >= c.maxParticipants;
  }

  /** Progress toward the points target, 0–100 (team challenges only count points). */
  protected challengeShare(target: number, e: TeamChallengeEntry): number {
    if (target <= 0) return e.status === 'Completed' ? 100 : 0;
    return Math.min(100, (e.totalPoints / target) * 100);
  }

  /** "1st", "2nd", "3rd", "11th". */
  protected ordinal(n: number): string {
    const tens = n % 100;
    if (tens >= 11 && tens <= 13) return `${n}th`;
    return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
  }

  protected async enterChallenge(c: WeeklyChallenge): Promise<void> {
    if (this.entering() !== null) return;
    this.entering.set(c.id);
    this.challengeError.set(null);
    try {
      await this.api.post<void>(`/api/challenges/${c.id}/teams/${this.id()}/join`);
    } catch (err) {
      // 409 means the team is already in (another leader entered it): just refresh.
      if ((err as { status?: number }).status !== 409) this.challengeError.set({ id: c.id, message: errorMessage(err) });
    } finally {
      this.entering.set(null);
      this.entries.reload();
      this.openChallenges.reload();
    }
  }

  protected avatar(url: string | null): string | null {
    return this.api.asset(url);
  }

  protected when(value: string): number {
    return parseUtc(value);
  }

  protected isMe(m: TeamMember): boolean {
    return m.userId === this.auth.user()?.userId;
  }

  protected isFull(t: Team): boolean {
    return t.memberCount >= t.maxMembers;
  }

  /** Bar length for a member's contribution, relative to the top contributor. */
  protected share(m: TeamMember): number {
    const top = this.topContribution();
    return top > 0 ? (m.contributedPoints / top) * 100 : 0;
  }

  /** Same rules as the API: the leader manages everyone else, a co-leader manages plain members. */
  protected canManage(m: TeamMember): boolean {
    if (this.isMe(m)) return false;
    const role = this.myRole();
    return role === 'Leader' || (role === 'CoLeader' && m.role === 'Member');
  }

  protected toggleManage(m: TeamMember): void {
    this.managing.update((id) => (id === m.userId ? null : m.userId));
    this.confirm.set(null);
  }

  protected isConfirming(kind: Confirm['kind'], m?: TeamMember): boolean {
    const c = this.confirm();
    if (!c || c.kind !== kind) return false;
    return !m || ('member' in c && c.member.userId === m.userId);
  }

  protected readonly saveEdit = async (value: TeamFormValue): Promise<void> => {
    await this.api.put<Team>(`/api/teams/${this.id()}`, value);
    this.editing.set(false);
    this.notice.set('Team details saved.');
    this.actionError.set(null);
    this.team.reload();
  };

  protected join(): Promise<boolean> {
    return this.run(() => this.api.post(`/api/teams/${this.id()}/join`), 'Welcome to the team! Points you earn from now on count for it too.');
  }

  protected async leave(): Promise<void> {
    if (!this.isConfirming('leave')) {
      this.confirm.set({ kind: 'leave' });
      return;
    }
    const lastOne = this.members.hasValue() && this.members.value().length <= 1;
    await this.run(() => this.api.post(`/api/teams/${this.id()}/leave`), lastOne ? 'You left, and the team was archived.' : 'You left the team.');
  }

  protected async archive(): Promise<void> {
    if (!this.isConfirming('archive')) {
      this.confirm.set({ kind: 'archive' });
      return;
    }
    const ok = await this.run(() => this.api.delete(`/api/teams/${this.id()}`), 'Team archived.');
    if (ok) await this.router.navigate(['/teams']);
  }

  protected async remove(m: TeamMember): Promise<void> {
    if (!this.isConfirming('remove', m)) {
      this.confirm.set({ kind: 'remove', member: m });
      return;
    }
    await this.run(() => this.api.delete(`/api/teams/${this.id()}/members/${encodeURIComponent(m.userId)}`), `${m.userName} was removed from the team.`);
  }

  protected async setRole(m: TeamMember, role: TeamRole): Promise<void> {
    if (role === 'Leader' && !this.isConfirming('handover', m)) {
      this.confirm.set({ kind: 'handover', member: m });
      return;
    }
    const message = role === 'Leader' ? `${m.userName} is now the leader. You are a co-leader.` : `${m.userName} is now a ${ROLE_LABELS[role].toLowerCase()}.`;
    await this.run(() => this.api.put(`/api/teams/${this.id()}/members/${encodeURIComponent(m.userId)}/role`, { role }), message);
  }

  /** Runs an action, then reloads the team and its members. Returns whether it succeeded. */
  private async run(action: () => Promise<unknown>, success: string): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.actionError.set(null);
    this.notice.set(null);
    let ok = false;
    try {
      await action();
      this.notice.set(success);
      ok = true;
    } catch (e) {
      this.actionError.set(errorMessage(e));
    } finally {
      this.busy.set(false);
      this.confirm.set(null);
      if (ok) this.managing.set(null);
      this.team.reload();
      this.members.reload();
    }
    return ok;
  }
}
