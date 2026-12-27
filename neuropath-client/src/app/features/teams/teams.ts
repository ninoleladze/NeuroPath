import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { Team, TeamForm as TeamFormValue } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { TeamForm } from './team-form';
import { ROLE_LABELS, initialOf } from './teams.shared';

const PAGE = 20;
const MAX_SHOWN = 100; // the API's largest page
const SEARCH_DELAY_MS = 300;

/** Teams: the teams you are in, creating a team, and finding / joining one (ranked by team points). */
@Component({
  selector: 'app-teams',
  imports: [DecimalPipe, RouterLink, ApiError, Icon, TeamForm],
  templateUrl: './teams.html',
  styleUrl: './teams.scss',
})
export class Teams {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly auth = inject(AuthService);

  protected readonly term = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  private readonly query = signal(this.term().trim());
  private readonly shown = signal(PAGE);

  protected readonly mine = httpResource<Team[]>(() => (this.auth.isLoggedIn() ? this.api.url('/api/teams/mine') : undefined));

  protected readonly all = httpResource<Team[]>(() => {
    const query: Record<string, string | number> = { page: 1, pageSize: this.shown() };
    const q = this.query();
    if (q) query['search'] = q;
    return this.api.url('/api/teams', query);
  });

  /**
   * Your role per team id, from /api/teams/mine. The public list is anonymous, so right after a page
   * reload it can go out before the session is restored; /mine always carries the session.
   */
  private readonly myRoles = computed(() => new Map((this.mine.hasValue() ? this.mine.value() : []).map((t) => [t.id, t.myRole])));

  /** "Show more" only when the last page came back full. */
  protected readonly canShowMore = computed(() => this.all.hasValue() && this.all.value().length >= this.shown() && this.shown() < MAX_SHOWN);

  protected readonly creating = signal(this.route.snapshot.queryParamMap.get('create') === '1');
  protected readonly joining = signal<number | null>(null);
  protected readonly actionError = signal<string | null>(null);

  protected readonly roleLabels = ROLE_LABELS;
  protected readonly initial = initialOf;

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected onSearch(value: string): void {
    this.term.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.applySearch(), SEARCH_DELAY_MS);
  }

  protected clearSearch(): void {
    this.term.set('');
    clearTimeout(this.timer);
    this.applySearch();
  }

  private applySearch(): void {
    const q = this.term().trim();
    this.shown.set(PAGE);
    this.query.set(q);
    this.router.navigate([], { queryParams: { q: q || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected showMore(): void {
    this.shown.update((n) => Math.min(MAX_SHOWN, n + PAGE));
  }

  protected searching(): boolean {
    return this.query().length > 0;
  }

  protected avatar(url: string | null): string | null {
    return this.api.asset(url);
  }

  protected roleIn(t: Team): string | null {
    const role = this.myRoles().get(t.id);
    return role ? ROLE_LABELS[role] : null;
  }

  protected isFull(t: Team): boolean {
    return t.memberCount >= t.maxMembers;
  }

  /** Rank by team points; only meaningful when the list isn't filtered. */
  protected rank(index: number): number | null {
    return this.searching() ? null : index + 1;
  }

  protected readonly create = async (value: TeamFormValue): Promise<void> => {
    const team = await this.api.post<Team>('/api/teams', value);
    this.creating.set(false);
    await this.router.navigate(['/teams', team.id]);
  };

  protected async join(t: Team): Promise<void> {
    if (this.joining()) return;
    this.joining.set(t.id);
    this.actionError.set(null);
    try {
      await this.api.post<void>(`/api/teams/${t.id}/join`);
      await this.router.navigate(['/teams', t.id]);
    } catch (e) {
      // 409: already a member (e.g. joined in another tab) — just open the team.
      if ((e as { status?: number }).status === 409) {
        await this.router.navigate(['/teams', t.id]);
      } else {
        this.actionError.set(`${t.name}: ${errorMessage(e)}`);
        this.all.reload();
      }
    } finally {
      this.joining.set(null);
    }
  }
}
