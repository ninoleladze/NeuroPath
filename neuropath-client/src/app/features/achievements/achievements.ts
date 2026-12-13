import { DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AchievementOverview, AchievementProgress, AchievementRequirement, AchievementRequirementKind } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';

type Filter = 'all' | 'locked' | 'earned';

/** How each requirement reads, and where the player goes to make progress on it. */
const REQUIREMENTS: Record<AchievementRequirementKind, { label: string; unit: string; link: string; action: string }> = {
  points: { label: 'Points', unit: 'points', link: '/games', action: 'Play a game' },
  exercises: { label: 'Exercises finished', unit: 'exercises', link: '/games', action: 'Play a game' },
  streak: { label: 'Day streak', unit: 'days', link: '/games', action: 'Train today' },
  quizzes: { label: 'Quizzes passed', unit: 'quizzes', link: '/quizzes', action: 'Take a quiz' },
  courses: { label: 'Courses finished', unit: 'courses', link: '/courses', action: 'Open a course' },
};

@Component({
  selector: 'app-achievements',
  imports: [DatePipe, DecimalPipe, PercentPipe, RouterLink, ApiError, Icon],
  templateUrl: './achievements.html',
  styleUrl: './achievements.scss',
})
export class Achievements {
  private readonly api = inject(ApiService);

  protected readonly overview = httpResource<AchievementOverview>(() => this.api.url('/api/achievements/progress'));

  protected readonly filter = signal<Filter>('all');
  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'locked', label: 'In progress' },
    { value: 'earned', label: 'Earned' },
  ];

  protected readonly list = computed<AchievementProgress[]>(() => {
    if (!this.overview.hasValue()) return [];
    const all = this.overview.value().achievements;
    switch (this.filter()) {
      case 'earned': return all.filter((a) => a.isEarned);
      case 'locked': return all.filter((a) => !a.isEarned);
      default: return all;
    }
  });

  /** The locked achievement the player is closest to. */
  protected readonly nextUp = computed<AchievementProgress | null>(() => {
    if (!this.overview.hasValue()) return null;
    const locked = this.overview.value().achievements.filter((a) => !a.isEarned);
    return locked.reduce<AchievementProgress | null>((best, a) => (!best || a.progress > best.progress ? a : best), null);
  });

  protected readonly overall = computed(() => {
    if (!this.overview.hasValue()) return 0;
    const o = this.overview.value();
    return o.totalCount ? o.earnedCount / o.totalCount : 0;
  });

  protected count(filter: Filter): number {
    if (!this.overview.hasValue()) return 0;
    const all = this.overview.value().achievements;
    if (filter === 'earned') return all.filter((a) => a.isEarned).length;
    if (filter === 'locked') return all.filter((a) => !a.isEarned).length;
    return all.length;
  }

  protected label(r: AchievementRequirement): string {
    return REQUIREMENTS[r.kind]?.label ?? r.kind;
  }

  protected unit(r: AchievementRequirement): string {
    return REQUIREMENTS[r.kind]?.unit ?? '';
  }

  protected share(r: AchievementRequirement): number {
    return r.required > 0 ? Math.min(100, (r.current / r.required) * 100) : 0;
  }

  /** Call to action for the first requirement that is not met yet. */
  protected nextStep(a: AchievementProgress): { link: string; action: string } | null {
    const open = a.requirements.find((r) => !r.isMet);
    return open ? (REQUIREMENTS[open.kind] ?? null) : null;
  }
}
