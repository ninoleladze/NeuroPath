import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Exercise } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { gameFor, gameLength } from './games';

/** Hub with every exercise that has an interactive game. */
@Component({
  selector: 'app-games-page',
  imports: [RouterLink, ApiError],
  template: `
    <div class="container page">
      <section class="games-hero">
        <span class="badge badge-primary">🎮 Brain games</span>
        <h1>Play. Score. <span class="gradient-text">Get sharper.</span></h1>
        <p class="muted">Short, timed games for memory, attention, logic, language and speed. Every game is scored automatically —
          sign in and your results turn into points, streaks and leaderboard rank.</p>
      </section>

      @if (exercises.error()) {
        <app-api-error [error]="exercises.error()" (retry)="exercises.reload()" />
      }

      <div class="grid">
        @for (item of games(); track item.exercise.id) {
          <a class="card hoverable game-tile" [routerLink]="['/exercises', item.exercise.id]"
            [style.--g1]="item.game.colors[0]" [style.--g2]="item.game.colors[1]">
            <div class="tile-icon" aria-hidden="true">{{ item.game.emoji }}</div>
            <h3>{{ item.game.name }}</h3>
            <p>{{ item.exercise.description }}</p>
            <div class="card-meta">
              <span class="badge">⏱ {{ item.seconds }}s</span>
              <span class="badge">{{ item.exercise.difficultyName }}</span>
              <span class="badge badge-primary">{{ item.exercise.categoryName }}</span>
            </div>
            <span class="tile-play">Play →</span>
          </a>
        }
        @if (exercises.isLoading()) {
          @for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="skeleton"></div> }
        }
      </div>
    </div>
  `,
  styles: `
    .games-hero { max-width: 720px; margin-bottom: 28px; }
    .games-hero h1 { margin: 14px 0 10px; }
    .game-tile { position: relative; overflow: hidden; display: flex; flex-direction: column; color: inherit; }
    .game-tile:hover { text-decoration: none; }
    .game-tile::after { content: ''; position: absolute; inset: auto -40px -60px auto; width: 180px; height: 180px; border-radius: 50%;
      background: radial-gradient(circle, color-mix(in srgb, var(--g2) 26%, transparent), transparent 70%); pointer-events: none; }
    .tile-icon { width: 60px; height: 60px; display: grid; place-items: center; font-size: 1.9rem; border-radius: 18px; margin-bottom: 14px;
      background: linear-gradient(135deg, var(--g1), var(--g2)); box-shadow: 0 14px 30px -14px var(--g1); transition: transform 0.25s; }
    .game-tile:hover .tile-icon { transform: rotate(-6deg) scale(1.06); }
    .card-meta { margin-top: auto; padding-top: 14px; }
    .tile-play { margin-top: 14px; font-weight: 700; background: linear-gradient(90deg, var(--g1), var(--g2)); -webkit-background-clip: text; background-clip: text; color: transparent; }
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
