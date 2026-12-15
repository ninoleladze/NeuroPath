import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { BrainAreaDetail, Exercise } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { gameFor } from '../games/games';

@Component({
  selector: 'app-brain-area-detail',
  imports: [RouterLink, ApiError, Icon],
  template: `
    <div class="container page">
      <a routerLink="/brain-areas" class="small">← All brain areas</a>

      @if (area.isLoading()) {
        <div class="skeleton" style="margin-top: 16px; min-height: 240px"></div>
      } @else if (area.error()) {
        <app-api-error [error]="area.error()" (retry)="area.reload()" />
      } @else if (area.hasValue()) {
        @let a = area.value();
        <header class="hero card" [style.--area]="a.color || 'var(--primary)'">
          <span class="badge">Brain area</span>
          <h1>{{ a.name }}</h1>
          <p class="lead">{{ a.description }}</p>
          <div class="row hero-actions">
            @if (a.exerciseCount > 0) {
              <a [routerLink]="['/exercises']" [queryParams]="{ area: a.id }" class="btn btn-primary">
                <app-icon name="play" [size]="14" /> Train this area
              </a>
              <span class="muted small">{{ a.exerciseCount }} {{ a.exerciseCount === 1 ? 'exercise' : 'exercises' }}</span>
            } @else {
              <span class="badge badge-warning">Exercises coming soon</span>
            }
          </div>
        </header>

        @if (a.scientificDescription) {
          <section class="card about" aria-labelledby="about-title">
            <h2 id="about-title">How it works</h2>
            <p class="pre-line">{{ a.scientificDescription }}</p>
          </section>
        }

        <section class="block" aria-labelledby="exercises-title">
          <h2 id="exercises-title">Exercises that train {{ a.name.toLowerCase() }}</h2>
          @if (exercises.isLoading()) {
            <div class="grid">
              @for (i of [1, 2, 3]; track i) { <div class="skeleton"></div> }
            </div>
          } @else if (exercises.error()) {
            <app-api-error [error]="exercises.error()" (retry)="exercises.reload()" />
          } @else {
            <div class="grid">
              @for (e of trainers(); track e.id) {
                <a class="card hoverable exercise" [routerLink]="['/exercises', e.id]">
                  <div class="row">
                    <span class="icon-tile" aria-hidden="true"><app-icon [name]="e.icon" [size]="18" /></span>
                    <span class="spacer"></span>
                    @if (e.link?.isPrimary) {
                      <span class="badge badge-primary">Main focus</span>
                    } @else {
                      <span class="badge">Also trains</span>
                    }
                  </div>
                  <h3>{{ e.title }}</h3>
                  <p class="clamp">{{ e.description }}</p>
                  <div class="card-meta">
                    @if (e.isGame) { <span class="badge badge-success">Game</span> }
                    <span class="badge">{{ e.durationMinutes }} min</span>
                    @if (e.link; as link) {
                      <span class="meter" role="img" [attr.aria-label]="'Impact ' + link.impactLevel + ' of 5'">
                        @for (n of five; track n) { <i [class.on]="n <= link.impactLevel"></i> }
                      </span>
                    }
                  </div>
                </a>
              } @empty {
                <p class="empty">No exercises train this area yet. New games for {{ a.name.toLowerCase() }} are on the way.</p>
              }
            </div>
          }
        </section>

        <div class="grid-2 block">
          <section aria-labelledby="regions-title">
            <h2 id="regions-title">Brain regions</h2>
            <div class="stack">
              @for (r of a.regions; track r.id) {
                <div class="card">
                  <div class="row">
                    <h3>{{ r.name }}</h3>
                    <span class="spacer"></span>
                    <span class="meter" role="img" [attr.aria-label]="'Involvement ' + r.connectionStrength + ' of 5'">
                      @for (n of five; track n) { <i [class.on]="n <= r.connectionStrength"></i> }
                    </span>
                  </div>
                  @if (r.latinName && r.latinName !== r.name) { <p class="latin">{{ r.latinName }}</p> }
                  <p>{{ r.functions }}</p>
                  @if (r.description) { <p class="small muted" style="margin-top: 6px">{{ r.description }}</p> }
                </div>
              } @empty {
                <p class="empty">No regions linked yet.</p>
              }
            </div>
          </section>

          <section aria-labelledby="skills-title">
            <h2 id="skills-title">Cognitive skills</h2>
            <div class="stack">
              @for (s of a.cognitiveSkills; track s.id) {
                <div class="card">
                  <h3>{{ s.name }}</h3>
                  <p>{{ s.description }}</p>
                </div>
              } @empty {
                <p class="empty">No skills linked yet.</p>
              }
            </div>
          </section>
        </div>

        <section class="block" aria-labelledby="nt-title">
          <h2 id="nt-title">Neurotransmitters</h2>
          <div class="grid">
            @for (n of a.neurotransmitters; track n.id) {
              <div class="card">
                <div class="row">
                  <h3>{{ n.name }}</h3>
                  @if (n.chemicalFormula) { <span class="badge mono">{{ n.chemicalFormula }}</span> }
                </div>
                @if (n.role) {
                  <p><strong>Here:</strong> {{ n.role }}</p>
                  <p class="small muted" style="margin-top: 6px">{{ n.function || n.description }}</p>
                } @else {
                  <p>{{ n.function || n.description }}</p>
                }
                @if (n.boostTips) {
                  <p class="small" style="margin-top: 8px"><strong>Boost:</strong> {{ n.boostTips }}</p>
                }
              </div>
            } @empty {
              <p class="empty">No neurotransmitters linked yet.</p>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    .hero {
      margin-top: 16px;
      padding: 32px 28px;
      background: radial-gradient(500px 200px at 100% 0%, color-mix(in srgb, var(--area) 30%, transparent), transparent 70%), var(--surface);
    }
    .hero h1 { margin-top: 12px; }
    .lead { font-size: 1.1rem; }
    .hero-actions { margin-top: 18px; }
    .about { margin-top: 20px; }
    .about h2 { margin-bottom: 10px; }
    .block { margin-top: 28px; }
    .grid > .empty { grid-column: 1 / -1; }
    h2 { margin-bottom: 14px; }
    .exercise h3 { margin-top: 12px; }
    .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .latin { font-style: italic; color: var(--text-muted); font-size: 0.85rem; margin-bottom: 6px; }
    .meter { display: inline-flex; gap: 3px; align-items: center; }
    .meter i { width: 10px; height: 6px; border-radius: 2px; background: var(--surface-2); border: 1px solid var(--border); }
    .meter i.on { background: var(--primary); border-color: transparent; }
    @media (max-width: 600px) {
      .hero { padding: 24px 18px; }
    }
  `,
})
export class BrainAreaDetailPage {
  private readonly api = inject(ApiService);
  readonly id = input.required<string>();
  protected readonly five = [1, 2, 3, 4, 5];

  protected readonly area = httpResource<BrainAreaDetail>(() => this.api.url(`/api/brain-areas/${this.id()}`));
  protected readonly exercises = httpResource<Exercise[]>(() =>
    this.api.url('/api/exercises', { brainAreaId: this.id(), page: 1, pageSize: 50 }),
  );

  /** Exercises for this area with the link details (primary/impact) and the matching game icon. */
  protected readonly trainers = computed(() => {
    const areaId = Number(this.id());
    const list = this.exercises.hasValue() ? this.exercises.value() : [];
    return list.map((e) => {
      const game = gameFor(e.title);
      return {
        ...e,
        isGame: game !== null,
        icon: game?.icon ?? 'brain',
        link: e.brainAreas.find((b) => b.brainAreaId === areaId) ?? null,
      };
    });
  });
}
