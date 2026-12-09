import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Course } from '../../core/models';
import { ApiError } from '../../shared/api-error';

@Component({
  selector: 'app-course-list',
  imports: [RouterLink, ApiError],
  template: `
    <div class="container page">
      <div class="page-header">
        <div>
          <h1>Courses</h1>
          <p>Structured, multi-week programs made of short lessons.</p>
        </div>
      </div>

      @if (courses.isLoading()) {
        <div class="grid">
          @for (i of [1, 2, 3]; track i) { <div class="skeleton" style="min-height: 220px"></div> }
        </div>
      } @else if (courses.error()) {
        <app-api-error [error]="courses.error()" (retry)="courses.reload()" />
      } @else if (courses.hasValue()) {
        <div class="grid">
          @for (c of courses.value(); track c.id) {
            <a class="card course" [routerLink]="['/courses', c.id]">
              <div class="cover">
                @if (api.asset(c.imageUrl); as img) {
                  <img [src]="img" alt="" loading="lazy" />
                } @else {
                  <span class="cover-letter">{{ c.title.charAt(0) }}</span>
                }
                @if (c.isFeatured) { <span class="badge badge-warning featured">Featured</span> }
              </div>
              <h3>{{ c.title }}</h3>
              <p>{{ c.shortDescription || c.description }}</p>
              <div class="card-meta">
                <span class="badge">{{ c.lessonCount }} lessons</span>
                <span class="badge">{{ c.durationWeeks }} weeks</span>
                <span class="badge">{{ c.difficultyName }}</span>
                <span class="badge badge-primary">{{ c.totalPoints }} pts</span>
              </div>
            </a>
          } @empty {
            <p class="empty">No courses published yet.</p>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .course { padding: 0; overflow: hidden; }
    .course h3, .course p, .course .card-meta { margin-left: 20px; margin-right: 20px; }
    .course .card-meta { margin-bottom: 20px; }
    .cover {
      position: relative;
      height: 140px;
      display: grid;
      place-items: center;
      font-size: 3rem;
      margin-bottom: 16px;
      background: var(--primary-soft);
      color: var(--primary);
    }
    .cover img { width: 100%; height: 100%; object-fit: cover; }
    .cover-letter { font-family: var(--mono); font-size: 3rem; font-weight: 500; letter-spacing: -0.05em; }
    .featured { position: absolute; top: 12px; right: 12px; }
  `,
})
export class CourseList {
  protected readonly api = inject(ApiService);
  protected readonly courses = httpResource<Course[]>(() => this.api.url('/api/courses'));
}
