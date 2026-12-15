import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { BrainArea, Exercise } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { gameFor } from '../games/games';

const PAGE_SIZE = 12;

interface PageSource {
  area: number | null;
  page: number;
  items: Exercise[] | null;
}

@Component({
  selector: 'app-exercise-list',
  imports: [RouterLink, DecimalPipe, ApiError],
  template: `
    <div class="container page">
      <div class="page-header">
        <div>
          <h1>Exercises</h1>
          @if (selected(); as s) {
            <p>Exercises that train <strong>{{ s.name.toLowerCase() }}</strong>, main focus first. <a [routerLink]="['/brain-areas', s.id]">About this area →</a></p>
          } @else {
            <p>Short, focused workouts for your brain. Pick a brain area or browse them all.</p>
          }
        </div>
        <input class="input search" type="search" placeholder="Search exercises…" aria-label="Search exercises" [value]="query()" (input)="query.set($any($event.target).value)" />
      </div>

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

      @if (page.error()) {
        <app-api-error [error]="page.error()" (retry)="page.reload()" />
      }

      <div class="grid">
        @for (e of filtered(); track e.id) {
          <a class="card hoverable" [routerLink]="['/exercises', e.id]">
            <div class="row">
              @if (isGame(e.title)) { <span class="badge badge-success">Game</span> }
              <span class="badge">{{ e.categoryName }}</span>
              @if (e.isPremium) { <span class="badge badge-warning">Premium</span> }
            </div>
            <h3 style="margin-top: 12px">{{ e.title }}</h3>
            <p class="clamp">{{ e.description }}</p>
            @if (e.brainAreas.length) {
              <p class="trains small">
                <span class="muted">Trains</span>
                @for (b of e.brainAreas; track b.brainAreaId) {
                  <span class="area-tag" [class.primary]="b.isPrimary">
                    <span class="swatch" aria-hidden="true" [style.background]="colorOf(b.brainAreaId)"></span>{{ b.brainAreaName }}
                  </span>
                }
              </p>
            }
            <div class="card-meta">
              <span class="badge">{{ e.durationMinutes }} min</span>
              <span class="badge">{{ e.points }} pts</span>
              <span class="badge">{{ e.difficultyName }}</span>
              @if (e.averageRating > 0) { <span class="badge">★ {{ e.averageRating | number: '1.1-1' }}</span> }
            </div>
          </a>
        }
        @if (page.isLoading()) {
          @for (i of [1, 2, 3]; track i) { <div class="skeleton"></div> }
        }
      </div>

      @if (!page.isLoading() && !filtered().length && !page.error()) {
        <p class="empty">
          @if (query()) { No exercises match your search. } @else if (areaId()) { No exercises for this brain area yet. } @else { No exercises yet. }
        </p>
      }

      @if (hasMore() && !page.isLoading()) {
        <div class="center" style="margin-top: 24px">
          <button type="button" class="btn" (click)="pageNumber.update((p) => p + 1)">Load more</button>
        </div>
      }
    </div>
  `,
  styles: `
    .search { max-width: 280px; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; }
    .chips button { cursor: pointer; font: inherit; font-size: 0.82rem; height: 30px; }
    .chips .count { font-family: var(--mono); opacity: 0.7; }
    .swatch { display: inline-block; width: 8px; height: 8px; border-radius: 50%; flex: none; }
    .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .trains { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 10px; }
    .area-tag { display: inline-flex; align-items: center; gap: 5px; color: var(--text-muted); }
    .area-tag.primary { color: var(--text); font-weight: 500; }
    @media (max-width: 600px) {
      .search { max-width: none; width: 100%; }
      .chips { flex-wrap: nowrap; overflow-x: auto; margin-inline: -16px; padding: 0 16px 4px; scrollbar-width: none; }
      .chips button { flex: none; }
    }
  `,
})
export class ExerciseList {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  protected readonly isGame = (title: string) => gameFor(title) !== null;

  /** `?area=<id>` from the URL (bound by the router), e.g. from a brain-area page. */
  readonly area = input<string | undefined>();

  protected readonly areaId = linkedSignal<number | null>(() => {
    const id = Number(this.area());
    return Number.isInteger(id) && id > 0 ? id : null;
  });

  protected readonly areas = httpResource<BrainArea[]>(() => this.api.url('/api/brain-areas'));
  /** Brain areas that have at least one exercise; the others are "coming soon" on their own page. */
  protected readonly trainedAreas = computed(() => (this.areas.hasValue() ? this.areas.value() : []).filter((a) => a.exerciseCount > 0));
  protected readonly selected = computed(() => {
    const id = this.areaId();
    return id && this.areas.hasValue() ? (this.areas.value().find((a) => a.id === id) ?? null) : null;
  });
  private readonly colors = computed(() => new Map((this.areas.hasValue() ? this.areas.value() : []).map((a) => [a.id, a.color])));
  protected readonly colorOf = (id: number) => this.colors().get(id) || 'var(--primary)';

  /** Back to the first page whenever the brain area changes. */
  protected readonly pageNumber = linkedSignal(() => {
    this.areaId();
    return 1;
  });

  protected readonly page = httpResource<Exercise[]>(() => {
    const area = this.areaId();
    return this.api.url('/api/exercises', {
      page: this.pageNumber(),
      pageSize: PAGE_SIZE,
      ...(area ? { brainAreaId: area } : {}),
    });
  });

  /** Accumulates pages as the user clicks "Load more"; starts over when the brain area changes. */
  private readonly all = linkedSignal<PageSource, Exercise[]>({
    source: () => ({ area: this.areaId(), page: this.pageNumber(), items: this.page.hasValue() ? this.page.value() : null }),
    computation: (latest, previous) => {
      const sameArea = previous?.source.area === latest.area;
      if (!latest.items) return sameArea ? (previous?.value ?? []) : [];
      if (latest.page === 1 || !sameArea) return latest.items;
      const known = new Set((previous?.value ?? []).map((e) => e.id));
      return [...(previous?.value ?? []), ...latest.items.filter((e) => !known.has(e.id))];
    },
  });

  protected readonly hasMore = computed(() => this.page.hasValue() && this.page.value().length === PAGE_SIZE);
  protected readonly query = signal('');

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.all().filter((e) => !q || e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q));
  });

  protected selectArea(id: number | null): void {
    this.areaId.set(id);
    // Keep the choice in the URL so it survives a reload and the back button works.
    void this.router.navigate([], { queryParams: { area: id }, replaceUrl: true });
  }
}
