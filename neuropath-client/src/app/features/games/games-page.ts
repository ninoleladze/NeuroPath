import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { BrainArea, Exercise } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { gameFor, gameLength } from './games';

/**
 * Hub with every exercise that has an interactive game (3 per row on desktop, 2 on tablets and phones),
 * filterable by brain area (`?area=<id>`). Exercises without a game are listed below the games.
 */
@Component({
  selector: 'app-games-page',
  imports: [RouterLink, ApiError, Icon],
  template: `
    <div class="container page">
      <header class="head">
        <span class="eyebrow">Brain games</span>
        <h1>Short games. Real scores.</h1>
        @if (selected(); as s) {
          <p class="muted">Games that train <strong>{{ s.name.toLowerCase() }}</strong>, main focus first. <a [routerLink]="['/brain-areas', s.id]">About this area →</a></p>
        } @else {
          <p class="muted">Timed games for memory, attention, logic, language and speed. Sign in to turn every run into points and streaks.</p>
        }
      </header>

      @if (trainedAreas().length) {
        <div class="chips" role="group" aria-label="Filter by brain area">
          <button type="button" class="badge" [class.badge-primary]="!areaId()" [attr.aria-pressed]="!areaId()" (click)="selectArea(null)">All areas</button>
          @for (a of trainedAreas(); track a.id) {
            <button type="button" class="badge" [class.badge-primary]="areaId() === a.id" [attr.aria-pressed]="areaId() === a.id" (click)="selectArea(a.id)">
              <span class="swatch" aria-hidden="true" [style.background]="a.color || 'var(--primary)'"></span>
              {{ a.name }} <span class="count">{{ a.exerciseCount }}</span>
            </button>
          }
        </div>
      }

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
            @if (item.primary; as p) {
              <span class="area"><span class="swatch" aria-hidden="true" [style.background]="colorOf(p.brainAreaId)"></span>{{ p.brainAreaName }}</span>
            }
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

      @if (!exercises.isLoading() && !exercises.error() && !games().length && !others().length) {
        <p class="empty">No games for this brain area yet.</p>
      }

      @if (others().length) {
        <section class="others" aria-labelledby="others-title">
          <h2 id="others-title">More exercises</h2>
          <div class="grid">
            @for (e of others(); track e.id) {
              <a class="card hoverable" [routerLink]="['/exercises', e.id]">
                <strong>{{ e.title }}</strong>
                <p class="small muted" style="margin-top: 6px">{{ e.description }}</p>
                <div class="card-meta">
                  <span class="badge">{{ e.durationMinutes }} min</span>
                  <span class="badge">{{ e.difficultyName }}</span>
                </div>
              </a>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .head { margin-bottom: 28px; max-width: 620px; }
    .head h1 { margin: 8px 0 8px; }
    .head p { margin: 0; }

    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin: -8px 0 20px; }
    .chips button { cursor: pointer; font: inherit; font-size: 0.82rem; height: 30px; }
    .chips .count { font-family: var(--mono); opacity: 0.7; }
    .swatch { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: none; }
    .area { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--text-muted); }
    .others { margin-top: 36px; }
    .others h2 { margin-bottom: 14px; }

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
    @media (max-width: 600px) {
      .chips { flex-wrap: nowrap; overflow-x: auto; margin-inline: -16px; padding: 0 16px 4px; scrollbar-width: none; }
      .chips button { flex: none; }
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
  private readonly router = inject(Router);

  /** `?area=<id>` from the URL (bound by the router), e.g. from a brain-area page. */
  readonly area = input<string | undefined>();
  protected readonly areaId = linkedSignal<number | null>(() => {
    const id = Number(this.area());
    return Number.isInteger(id) && id > 0 ? id : null;
  });

  protected readonly exercises = httpResource<Exercise[]>(() => this.api.url('/api/exercises', { page: 1, pageSize: 50 }));
  protected readonly areas = httpResource<BrainArea[]>(() => this.api.url('/api/brain-areas'));

  /** Brain areas that have at least one exercise; the others say "coming soon" on their own page. */
  protected readonly trainedAreas = computed(() => (this.areas.hasValue() ? this.areas.value() : []).filter((a) => a.exerciseCount > 0));
  protected readonly selected = computed(() => {
    const id = this.areaId();
    return id && this.areas.hasValue() ? (this.areas.value().find((a) => a.id === id) ?? null) : null;
  });
  private readonly colors = computed(() => new Map((this.areas.hasValue() ? this.areas.value() : []).map((a) => [a.id, a.color])));
  protected readonly colorOf = (id: number) => this.colors().get(id) || 'var(--primary)';

  /** Exercises for the selected area (main focus first, then by impact), or all of them in API order. */
  private readonly visible = computed(() => {
    const all = this.exercises.hasValue() ? this.exercises.value() : [];
    const id = this.areaId();
    if (!id) return all;
    const rank = (e: Exercise) => {
      const link = e.brainAreas.find((b) => b.brainAreaId === id);
      return link ? (link.isPrimary ? 10 : 0) + link.impactLevel : -1;
    };
    return all.filter((e) => rank(e) >= 0).sort((a, b) => rank(b) - rank(a));
  });

  protected readonly games = computed(() =>
    this.visible().flatMap((exercise) => {
      const game = gameFor(exercise.title);
      const primary = exercise.brainAreas.find((b) => b.isPrimary) ?? exercise.brainAreas[0] ?? null;
      return game ? [{ exercise, game, primary, seconds: gameLength(exercise.durationMinutes) }] : [];
    }),
  );

  /** Exercises without an interactive game (e.g. added by trainers), so they stay reachable. */
  protected readonly others = computed(() => this.visible().filter((e) => !gameFor(e.title)));

  protected selectArea(id: number | null): void {
    this.areaId.set(id);
    // Keep the choice in the URL so it survives a reload and the back button works.
    void this.router.navigate([], { queryParams: { area: id }, replaceUrl: true });
  }
}
