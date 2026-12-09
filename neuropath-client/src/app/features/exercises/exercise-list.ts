import { DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Exercise } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { gameFor } from '../games/games';

const PAGE_SIZE = 12;

@Component({
  selector: 'app-exercise-list',
  imports: [RouterLink, DecimalPipe, ApiError],
  template: `
    <div class="container page">
      <div class="page-header">
        <div>
          <h1>Exercises</h1>
          <p>Short, focused workouts for your brain. Pick one and log your result.</p>
        </div>
        <input class="input search" type="search" placeholder="Search exercises…" [value]="query()" (input)="query.set($any($event.target).value)" />
      </div>

      @if (categories().length > 1) {
        <div class="chips">
          <button type="button" class="badge" [class.badge-primary]="!category()" (click)="category.set(null)">All</button>
          @for (c of categories(); track c) {
            <button type="button" class="badge" [class.badge-primary]="category() === c" (click)="category.set(c)">{{ c }}</button>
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
              @if (isGame(e.title)) { <span class="badge badge-success">🎮 Game</span> }
              <span class="badge badge-primary">{{ e.categoryName }}</span>
              @if (e.isPremium) { <span class="badge badge-warning">Premium</span> }
            </div>
            <h3 style="margin-top: 12px">{{ e.title }}</h3>
            <p class="clamp">{{ e.description }}</p>
            <div class="card-meta">
              <span class="badge">⏱ {{ e.durationMinutes }} min</span>
              <span class="badge">⭐ {{ e.points }} pts</span>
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
        <p class="empty">No exercises match your search.</p>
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
    .chips button { cursor: pointer; font: inherit; font-size: 0.82rem; }
    .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  `,
})
export class ExerciseList {
  private readonly api = inject(ApiService);
  protected readonly isGame = (title: string) => gameFor(title) !== null;

  protected readonly pageNumber = signal(1);
  protected readonly page = httpResource<Exercise[]>(() =>
    this.api.url('/api/exercises', { page: this.pageNumber(), pageSize: PAGE_SIZE }),
  );

  /** Accumulates pages as the user clicks "Load more". */
  private readonly all = linkedSignal<Exercise[] | undefined, Exercise[]>({
    source: () => (this.page.hasValue() ? this.page.value() : undefined),
    computation: (latest, previous) => {
      if (!latest) return previous?.value ?? [];
      const known = new Set((previous?.value ?? []).map((e) => e.id));
      return [...(previous?.value ?? []), ...latest.filter((e) => !known.has(e.id))];
    },
  });

  protected readonly hasMore = computed(() => this.page.hasValue() && this.page.value().length === PAGE_SIZE);
  protected readonly query = signal('');
  protected readonly category = signal<string | null>(null);
  protected readonly categories = computed(() => [...new Set(this.all().map((e) => e.categoryName))].sort());

  protected readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    const c = this.category();
    return this.all().filter(
      (e) => (!c || e.categoryName === c) && (!q || e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q)),
    );
  });
}
