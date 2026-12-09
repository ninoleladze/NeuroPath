import { httpResource } from '@angular/common/http';
import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { BrainAreaDetail } from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-brain-area-detail',
  imports: [RouterLink, ApiError],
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
          @if (a.scientificDescription) {
            <p class="muted pre-line">{{ a.scientificDescription }}</p>
          }
          <a routerLink="/exercises" class="btn btn-primary">Train this area</a>
        </header>

        <div class="grid-2" style="margin-top: 20px">
          <section>
            <h2>Cognitive skills</h2>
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
          <section>
            <h2>Neurotransmitters</h2>
            <div class="stack">
              @for (n of a.neurotransmitters; track n.id) {
                <div class="card">
                  <div class="row">
                    <h3>{{ n.name }}</h3>
                    @if (n.chemicalFormula) { <span class="badge">{{ n.chemicalFormula }}</span> }
                  </div>
                  <p>{{ n.function || n.description }}</p>
                  @if (n.boostTips) {
                    <p class="small" style="margin-top: 8px"><strong>Boost:</strong> {{ n.boostTips }}</p>
                  }
                </div>
              } @empty {
                <p class="empty">No neurotransmitters linked yet.</p>
              }
            </div>
          </section>
        </div>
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
    h2 { margin-bottom: 14px; }
  `,
})
export class BrainAreaDetailPage {
  private readonly api = inject(ApiService);
  readonly id = input.required<string>();
  protected readonly area = httpResource<BrainAreaDetail>(() => this.api.url(`/api/brain-areas/${this.id()}`));
}
