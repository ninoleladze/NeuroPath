import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { ThemeService } from '../core/theme.service';
import { FocusMode } from '../core/focus-mode';
import { BonusStore } from '../core/bonus.store';
import { MessagesStore } from '../core/messages.store';
import { NotificationBell } from './notification-bell';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationBell],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
  host: { '[class.focus-mode]': 'focus.active()' },
})
export class Shell {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly focus = inject(FocusMode);
  protected readonly bonus = inject(BonusStore);
  protected readonly messages = inject(MessagesStore);
  protected readonly menuOpen = signal(false);
  protected readonly year = new Date().getFullYear();

  protected readonly links = [
    { path: '/games', label: 'Games' },
    { path: '/brain-areas', label: 'Brain areas' },
    { path: '/courses', label: 'Courses' },
    { path: '/quizzes', label: 'Quizzes' },
    { path: '/leaderboard', label: 'Leaderboard' },
  ];

  constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.menuOpen.set(false));
  }

  protected initial(): string {
    return (this.auth.user()?.userName ?? '?').charAt(0).toUpperCase();
  }
}
