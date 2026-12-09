import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Quiz, QuizResult } from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-quiz-list',
  imports: [RouterLink, DecimalPipe, DatePipe, ApiError],
  template: `
    <div class="container page">
      <div class="page-header">
        <div>
          <h1>Quizzes</h1>
          <p>Test what you've learned. Pass to earn points.</p>
        </div>
      </div>

      @if (quizzes.isLoading()) {
        <div class="grid">
          @for (i of [1, 2, 3]; track i) { <div class="skeleton"></div> }
        </div>
      } @else if (quizzes.error()) {
        <app-api-error [error]="quizzes.error()" (retry)="quizzes.reload()" />
      } @else if (quizzes.hasValue()) {
        <div class="grid">
          @for (q of quizzes.value(); track q.id) {
            <div class="card hoverable quiz">
              <span class="badge">{{ q.difficultyName }}</span>
              <h3 style="margin-top: 12px">{{ q.title }}</h3>
              <p>{{ q.description }}</p>
              <div class="card-meta">
                <span class="badge">{{ q.questionCount }} questions</span>
                @if (q.timeLimitMinutes) { <span class="badge">⏱ {{ q.timeLimitMinutes }} min</span> }
                <span class="badge">Pass {{ q.passingScorePercent }}%</span>
                <span class="badge badge-primary">{{ q.totalPoints }} pts</span>
              </div>
              <a [routerLink]="['/quizzes', q.id]" class="btn btn-primary btn-block" style="margin-top: 16px">
                {{ auth.isLoggedIn() ? 'Start quiz' : 'Log in to start' }}
              </a>
            </div>
          } @empty {
            <p class="empty">No quizzes published yet.</p>
          }
        </div>
      }

      @if (history.hasValue() && history.value().length) {
        <h2 style="margin-top: 40px">Your recent attempts</h2>
        <div class="card table-wrap">
          <table>
            <thead><tr><th>Quiz</th><th>Score</th><th>Result</th><th>Date</th></tr></thead>
            <tbody>
              @for (h of history.value(); track h.id) {
                <tr>
                  <td>{{ h.quizTitle }}</td>
                  <td>{{ h.scorePercent | number: '1.0-0' }}%</td>
                  <td>
                    <span class="badge" [class.badge-success]="h.isPassed" [class.badge-danger]="!h.isPassed">
                      {{ h.isPassed ? 'Passed' : 'Failed' }}
                    </span>
                  </td>
                  <td class="muted">{{ h.completedAt | date: 'mediumDate' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: `
    .quiz p { min-height: 3em; }
    .table-wrap { padding: 0; overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 12px 16px; text-align: left; border-bottom: 1px solid var(--border); white-space: nowrap; }
    th { color: var(--text-muted); font-size: 0.8rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    tr:last-child td { border-bottom: 0; }
  `,
})
export class QuizList {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);
  protected readonly quizzes = httpResource<Quiz[]>(() => this.api.url('/api/quizzes'));
  protected readonly history = httpResource<QuizResult[]>(() =>
    this.auth.isLoggedIn() ? this.api.url('/api/quizzes/history', { page: 1, pageSize: 10 }) : undefined,
  );
}
