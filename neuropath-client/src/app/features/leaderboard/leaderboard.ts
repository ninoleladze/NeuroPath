import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LeaderboardEntry, LeaderboardPeriod } from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-leaderboard',
  imports: [DecimalPipe, ApiError],
  template: `
    <div class="container page narrow">
      <div class="page-header">
        <div>
          <h1>Leaderboard</h1>
          <p>Top brains by points earned.</p>
        </div>
        <div class="tabs" role="tablist">
          @for (p of periods; track p.value) {
            <button type="button" role="tab" [class.active]="period() === p.value" [attr.aria-selected]="period() === p.value" (click)="period.set(p.value)">
              {{ p.label }}
            </button>
          }
        </div>
      </div>

      @if (board.isLoading()) {
        <div class="skeleton" style="min-height: 320px"></div>
      } @else if (board.error()) {
        <app-api-error [error]="board.error()" (retry)="board.reload()" />
      } @else if (board.hasValue()) {
        @if (podium().length) {
          <div class="podium">
            @for (e of podium(); track e.userId) {
              <div class="card place" [attr.data-rank]="e.rank" [class.me]="e.userId === auth.user()?.userId">
                <span class="medal">{{ medals[e.rank - 1] }}</span>
                <span class="avatar">{{ e.userName.charAt(0).toUpperCase() }}</span>
                <strong>{{ e.userName }}</strong>
                <span class="pts">{{ e.totalPoints | number }} pts</span>
              </div>
            }
          </div>
        }

        <div class="card list">
          @for (e of board.value(); track e.userId) {
            <div class="entry" [class.me]="e.userId === auth.user()?.userId">
              <span class="rank">#{{ e.rank }}</span>
              <span class="avatar sm">{{ e.userName.charAt(0).toUpperCase() }}</span>
              <div class="who">
                <strong>{{ e.userName }}</strong>
                <span class="muted small">{{ e.exercisesCompleted }} exercises · {{ e.quizzesCompleted }} quizzes</span>
              </div>
              <span class="pts">{{ e.totalPoints | number }}</span>
            </div>
          } @empty {
            <p class="empty">No one has scored points in this period yet — be the first!</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .narrow { max-width: 820px; }
    .podium { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 20px; align-items: end; }
    .place { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 20px 10px; }
    .place[data-rank='1'] { order: 2; padding-top: 32px; border-color: rgba(251, 191, 36, 0.5); }
    .place[data-rank='2'] { order: 1; }
    .place[data-rank='3'] { order: 3; }
    .medal { font-family: var(--mono); font-size: 0.85rem; color: var(--text-muted); }
    .avatar { display: grid; place-items: center; width: 48px; height: 48px; border-radius: 12px; background: var(--primary-soft); color: var(--primary); font-weight: 600; flex: none; }
    .avatar.sm { width: 36px; height: 36px; font-size: 0.9rem; }
    .pts { font-weight: 700; }
    .list { padding: 6px; }
    .entry { display: flex; align-items: center; gap: 14px; padding: 12px; border-radius: var(--radius-sm); }
    .entry + .entry { border-top: 1px solid var(--border); }
    .entry.me, .place.me { background: color-mix(in srgb, var(--primary) 14%, transparent); }
    .rank { width: 40px; font-weight: 700; color: var(--text-muted); }
    .who { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    @media (max-width: 520px) { .podium { gap: 8px; } .place { padding: 14px 6px; } }
  `,
})
export class Leaderboard {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  protected readonly periods: { value: LeaderboardPeriod; label: string }[] = [
    { value: 'weekly', label: 'Week' },
    { value: 'monthly', label: 'Month' },
    { value: 'alltime', label: 'All time' },
  ];
  protected readonly medals = ['1st', '2nd', '3rd'];
  protected readonly period = signal<LeaderboardPeriod>('weekly');
  protected readonly board = httpResource<LeaderboardEntry[]>(() => this.api.url('/api/leaderboard', { period: this.period() }));
  protected readonly podium = computed(() => (this.board.hasValue() ? this.board.value().filter((e) => e.rank <= 3) : []));
}
