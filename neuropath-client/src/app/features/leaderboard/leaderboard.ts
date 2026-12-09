import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Board, BoardEntry, Champion, Champions, LeaderboardEntry, LeaderboardPeriod, StreakBoard } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { gameFor } from '../games/games';

type Tab = 'overall' | 'games' | 'quizzes' | 'streaks';
const TABS: Tab[] = ['overall', 'games', 'quizzes', 'streaks'];

@Component({
  selector: 'app-leaderboard',
  imports: [DecimalPipe, RouterLink, ApiError, Icon],
  templateUrl: './leaderboard.html',
  styleUrl: './leaderboard.scss',
})
export class Leaderboard {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  /** Query params (?tab=games&id=6&period=weekly) so a board can be linked to. */
  readonly tabParam = input<string | undefined>(undefined, { alias: 'tab' });
  readonly idParam = input<string | undefined>(undefined, { alias: 'id' });
  readonly periodParam = input<string | undefined>(undefined, { alias: 'period' });

  protected readonly tabs: { value: Tab; label: string }[] = [
    { value: 'overall', label: 'Overall' },
    { value: 'games', label: 'Games' },
    { value: 'quizzes', label: 'Quizzes' },
    { value: 'streaks', label: 'Streaks' },
  ];
  protected readonly periods: { value: LeaderboardPeriod; label: string }[] = [
    { value: 'weekly', label: 'Week' },
    { value: 'monthly', label: 'Month' },
    { value: 'alltime', label: 'All time' },
  ];
  protected readonly medals = ['1st', '2nd', '3rd'];

  protected readonly tab = linkedSignal<Tab>(() => (TABS.includes(this.tabParam() as Tab) ? (this.tabParam() as Tab) : 'overall'));
  protected readonly selectedId = linkedSignal<number | null>(() => (this.idParam() ? Number(this.idParam()) || null : null));
  protected readonly period = linkedSignal<LeaderboardPeriod>(() => {
    const p = this.periodParam() as LeaderboardPeriod;
    return this.periods.some((x) => x.value === p) ? p : this.tab() === 'overall' ? 'weekly' : 'alltime';
  });

  // ---- Overall ----
  protected readonly board = httpResource<LeaderboardEntry[]>(() =>
    this.tab() === 'overall' ? this.api.url('/api/leaderboard', { period: this.period() }) : undefined,
  );
  protected readonly podium = computed(() => (this.board.hasValue() ? this.board.value().filter((e) => e.rank <= 3) : []));

  // ---- Games / quizzes ----
  protected readonly champions = httpResource<Champions>(() =>
    this.tab() === 'games' || this.tab() === 'quizzes' ? this.api.url('/api/leaderboard/champions', { period: this.period() }) : undefined,
  );
  /** Games tab shows only exercises that have a playable game (their scores are comparable). */
  protected readonly cards = computed<Champion[]>(() => {
    if (!this.champions.hasValue()) return [];
    const c = this.champions.value();
    return this.tab() === 'games' ? c.games.filter((g) => gameFor(g.title)) : c.quizzes;
  });
  protected readonly detail = httpResource<Board>(() => {
    const id = this.selectedId();
    if (!id || (this.tab() !== 'games' && this.tab() !== 'quizzes')) return undefined;
    return this.api.url(`/api/leaderboard/${this.tab()}/${id}`, { period: this.period() });
  });
  /** Your own row, shown pinned under the list when you are outside the top 50. */
  protected readonly myRowOutside = computed(() => {
    if (!this.detail.hasValue()) return null;
    const d = this.detail.value();
    return d.me && !d.entries.some((e) => e.userId === d.me!.userId) ? d.me : null;
  });

  // ---- Streaks ----
  protected readonly streaks = httpResource<StreakBoard>(() => (this.tab() === 'streaks' ? this.api.url('/api/leaderboard/streaks') : undefined));

  protected iconFor(c: { title: string; kind: string }): string {
    return c.kind === 'quiz' ? 'quiz' : (gameFor(c.title)?.icon ?? 'gamepad');
  }

  protected nameFor(c: { title: string; kind: string }): string {
    return c.kind === 'game' ? (gameFor(c.title)?.name ?? c.title) : c.title;
  }

  protected scoreText(e: BoardEntry, kind: string): string {
    return kind === 'quiz' ? `${Math.round(e.score)}%` : String(e.score);
  }

  protected detailText(e: BoardEntry, kind: string): string {
    const plays = `${e.plays} ${e.plays === 1 ? (kind === 'quiz' ? 'attempt' : 'game') : kind === 'quiz' ? 'attempts' : 'games'}`;
    if (kind === 'quiz' && e.seconds != null) return `${this.duration(e.seconds)} · ${plays}`;
    if (e.accuracy != null) return `${Math.round(e.accuracy)}% accuracy · ${plays}`;
    return plays;
  }

  protected isMe(userId: string): boolean {
    return userId === this.auth.user()?.userId;
  }

  protected select(tab: Tab, id: number | null = null): void {
    this.tab.set(tab);
    this.selectedId.set(id);
    this.syncUrl();
  }

  protected setPeriod(p: LeaderboardPeriod): void {
    this.period.set(p);
    this.syncUrl();
  }

  private syncUrl(): void {
    void this.router.navigate([], {
      queryParams: { tab: this.tab() === 'overall' ? null : this.tab(), id: this.selectedId(), period: this.period() },
      replaceUrl: true,
    });
  }

  private duration(seconds: number): string {
    return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
  }
}
