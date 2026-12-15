import { httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { BrainArea, DailyTip } from '../../core/models';
import { Icon } from '../../shared/icon';
import { GAME_COUNT } from '../games/games';

@Component({
  selector: 'app-landing',
  imports: [RouterLink, Icon],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  // Public endpoints — these calls also wake up the free API instance early.
  protected readonly areas = httpResource<BrainArea[]>(() => this.api.url('/api/brain-areas'));
  protected readonly tip = httpResource<DailyTip>(() => this.api.url('/api/daily-tips/today'));

  protected readonly gameCount = GAME_COUNT;

  protected readonly previewBars = [
    { name: 'Memory', value: 72 },
    { name: 'Attention', value: 64 },
    { name: 'Logic', value: 51 },
  ];

  protected readonly features = [
    { icon: 'gamepad', title: 'Brain games', text: `${GAME_COUNT} timed, auto-scored games for memory, attention, logic, language and speed.` },
    { icon: 'book', title: 'Guided courses', text: 'Step-by-step lessons that build real cognitive skills, with progress you can see.' },
    { icon: 'quiz', title: 'Quizzes', text: 'Timed quizzes with instant feedback and explanations for every answer.' },
    { icon: 'flame', title: 'Streaks & points', text: 'Daily sessions keep your streak alive; points unlock achievements and shop items.' },
    { icon: 'trophy', title: 'Leaderboards', text: 'Weekly, monthly and all-time rankings to keep you motivated.' },
    { icon: 'chart', title: 'Progress insights', text: 'See your strongest and weakest brain areas and how they grow over time.' },
  ];
}
