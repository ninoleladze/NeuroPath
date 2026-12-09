import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { BrainArea } from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-brain-area-list',
  imports: [RouterLink, ApiError],
  template: `
    <div class="container page">
      <div class="page-header">
        <div>
          <h1>Brain areas</h1>
          <p>The regions and functions NeuroPath exercises are designed to strengthen.</p>
        </div>
      </div>

      @if (areas.isLoading()) {
        <div class="grid">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) { <div class="skeleton"></div> }
        </div>
      } @else if (areas.error()) {
        <app-api-error [error]="areas.error()" (retry)="areas.reload()" />
      } @else if (areas.hasValue()) {
        <div class="grid">
          @for (area of areas.value(); track area.id) {
            <a class="card" [routerLink]="['/brain-areas', area.id]">
              <div class="area-icon" [style.background]="area.color || 'var(--primary)'">{{ area.name.charAt(0) }}</div>
              <h3>{{ area.name }}</h3>
              <p>{{ area.description }}</p>
            </a>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .area-icon {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border-radius: 10px;
      color: #fff;
      font-weight: 600;
      font-size: 1.2rem;
      margin-bottom: 14px;
      box-shadow: 0 8px 20px -8px currentColor;
    }
  `,
})
export class BrainAreaList {
  private readonly api = inject(ApiService);
  protected readonly areas = httpResource<BrainArea[]>(() => this.api.url('/api/brain-areas'));
}
