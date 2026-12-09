import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Exercise } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { gameFor, gameLength } from './games';

/** Hub with every exercise that has an interactive game: 3 per row on desktop, 2 on tablets and phones. */
@Component({
  selector: 'app-games-page',
  imports: [RouterLink, ApiError, Icon],
  template: `
    <div class="container page">
      <header class="head">
        <span class="eyebrow">Brain games</span>
        <h1>Short games. Real scores.</h1>
        <p class="muted">Timed games for memory, attention, logic, language and speed. Sign in to turn every run into points and streaks.</p>
      </header>

      @if (exercises.error()) {
        <app-api-error [error]="exercises.error()" (retry)="exercises.reload()" />
      }

      <div class="games">
        @for (item of games(); track item.exercise.id) {
          <a class="tile" [routerLink]="['/exercises', item.exercise.id]">
            <div class="tile-top">
              <span class="icon-tile"><app-icon [name]="item.game.icon" [size]="20" /></span>
              <span class="time mono"><app-icon name="clock" [size]="13" />{{ item.seconds }}s</span>
            </div>
            <strong class="name">{{ item.game.name }}</strong>
            <span class="desc">{{ item.exercise.description }}</span>
            <div class="tile-foot">
              <span class="level">{{ item.exercise.difficultyName }}</span>
              <span class="play"><app-icon name="play" [size]="12" /> Play</span>
            </div>
          </a>
        }
        @if (exercises.isLoading()) {
          @for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="skeleton tile-skeleton"></div> }
        }
      </div>
    </div>
  `,
  styles: `
    .head { margin-bottom: 28px; max-width: 620px; }
    .head h1 { margin: 8px 0 8px; }
    .head p { margin: 0; }

    .games { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }

    .tile { display: flex; flex-direction: column; gap: 6px; padding: 20px; min-height: 200px; border: 1px solid var(--border); border-radius: var(--radius);
      background: var(--surface); color: inherit; box-shadow: var(--shadow); transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s; }
    .tile:hover { text-decoration: none; border-color: var(--border-strong); box-shadow: var(--shadow-lg); transform: translateY(-1px); }
    .tile:active { transform: scale(0.98); }
    .tile-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
    .time { display: inline-flex; align-items: center; gap: 4px; font-size: 0.78rem; color: var(--text-muted); }
    .name { font-size: 1.05rem; font-weight: 600; letter-spacing: -0.015em; }
    .desc { color: var(--text-muted); font-size: 0.9rem; line-height: 1.45; }
    .tile-foot { display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 14px; }
    .level { font-size: 0.78rem; color: var(--text-muted); }
    .play { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 999px; background: var(--primary); color: var(--on-primary); font-size: 0.82rem; font-weight: 500; }
    .tile-skeleton { min-height: 200px; }

    @media (max-width: 900px) {
      .games { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 520px) {
      .games { gap: 10px; }
      .tile { padding: 14px; min-height: 170px; gap: 4px; }
      .tile-top { margin-bottom: 8px; }
      .name { font-size: 0.95rem; }
      .desc { font-size: 0.8rem; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
      .level { display: none; }
      .tile-foot { padding-top: 10px; }
      .play { width: 100%; justify-content: center; }
    }
  `,
})
export class GamesPage {
  private readonly api = inject(ApiService);
  protected readonly exercises = httpResource<Exercise[]>(() => this.api.url('/api/exercises', { page: 1, pageSize: 50 }));

  protected readonly games = computed(() =>
    (this.exercises.hasValue() ? this.exercises.value() : []).flatMap((exercise) => {
      const game = gameFor(exercise.title);
      return game ? [{ exercise, game, seconds: gameLength(exercise.durationMinutes) }] : [];
    }),
  );
}
