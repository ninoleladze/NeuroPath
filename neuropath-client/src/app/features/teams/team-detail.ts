import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { Team, TeamForm as TeamFormValue, TeamMember, TeamRole } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { TeamForm } from './team-form';
import { ROLE_LABELS, initialOf } from './teams.shared';

/** An inline "are you sure?" step: leaving, archiving, removing a member or handing over leadership. */
type Confirm = { kind: 'leave' } | { kind: 'archive' } | { kind: 'remove'; member: TeamMember } | { kind: 'handover'; member: TeamMember };

/** One team: its members and points, joining/leaving, and the leader's tools (edit, roles, remove, archive). */
@Component({
  selector: 'app-team-detail',
  imports: [DatePipe, DecimalPipe, RouterLink, ApiError, Icon, TeamForm],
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

  protected readonly editing = signal(false);
  /** The member whose management actions are open. */
  protected readonly managing = signal<string | null>(null);
  protected readonly confirm = signal<Confirm | null>(null);
  protected readonly busy = signal(false);
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly initial = initialOf;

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
