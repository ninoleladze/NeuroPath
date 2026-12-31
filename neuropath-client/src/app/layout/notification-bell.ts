import { Component, DOCUMENT, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { NotificationsStore } from '../core/notifications.store';
import { AppNotification } from '../core/models';
import { errorMessage } from '../core/errors';
import { parseUtc } from '../core/time';
import { Icon } from '../shared/icon';

const POLL_MS = 60_000;

/** Where a notification leads, by type. Types without a page in the client stay plain text. */
const LINKS: Record<string, string> = {
  AchievementUnlocked: '/profile',
  SupportReply: '/help',
  CertificateEarned: '/courses',
  LevelUp: '/dashboard',
  RewardEarned: '/bonus',
  StreakReminder: '/games',
  EmailVerified: '/profile',
  FriendRequest: '/friends',
  MessageReceived: '/messages',
  ChallengeStarted: '/challenges',
  ChallengeCompleted: '/challenges',
};

const ICONS: Record<string, string> = {
  AchievementUnlocked: 'trophy',
  CertificateEarned: 'star',
  LevelUp: 'zap',
  RewardEarned: 'star',
  StreakReminder: 'flame',
  ChallengeStarted: 'target',
  NewArticle: 'book',
  FriendRequest: 'user',
  TeamInvite: 'user',
  MessageReceived: 'mail',
  EmailVerified: 'check',
  SupportReply: 'mail',
  ChallengeCompleted: 'trophy',
};

/** Nav-bar bell with an unread badge and a dropdown of the latest notifications. */
@Component({
  selector: 'app-notification-bell',
  imports: [Icon, NgTemplateOutlet, RouterLink],
  templateUrl: './notification-bell.html',
  styleUrl: './notification-bell.scss',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close(true)',
  },
})
export class NotificationBell {
  protected readonly store = inject(NotificationsStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  protected readonly open = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  protected readonly badge = computed(() => {
    const n = this.store.unread();
    return n > 99 ? '99+' : String(n);
  });
  protected readonly buttonLabel = computed(() => {
    const n = this.store.unread();
    return n ? `Notifications, ${n} unread` : 'Notifications';
  });
  protected readonly errorText = computed(() => (this.store.error() ? errorMessage(this.store.error()) : ''));

  constructor() {
    this.store.refreshCount();

    const timer = setInterval(() => {
      if (this.document.visibilityState === 'visible') this.store.refreshCount();
    }, POLL_MS);
    const onVisible = () => {
      if (this.document.visibilityState === 'visible') this.store.refreshCount();
    };
    this.document.addEventListener('visibilitychange', onVisible);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('visibilitychange', onVisible);
    });

    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.close(false));
  }

  protected toggle(): void {
    if (this.open()) {
      this.close(false);
      return;
    }
    this.open.set(true);
    this.store.refreshCount();
    this.store.loadFirst();
  }

  protected close(restoreFocus: boolean): void {
    if (!this.open()) return;
    this.open.set(false);
    if (restoreFocus) this.trigger().nativeElement.focus();
  }

  protected onDocumentClick(event: MouseEvent): void {
    // composedPath() still holds buttons that the click itself removed (e.g. "Mark all as read").
    if (this.open() && !event.composedPath().includes(this.host.nativeElement)) this.close(false);
  }

  protected link(n: AppNotification): string | null {
    // "Thanks for your report" has no page of its own.
    if (n.referenceType === 'Report') return null;
    return LINKS[n.type] ?? null;
  }

  /** Query string for the link: a reply to feedback opens the Help page on its feedback tab. */
  protected linkParams(n: AppNotification): Record<string, string> | null {
    return n.type === 'SupportReply' && n.referenceType === 'Feedback' ? { tab: 'feedback' } : null;
  }

  protected icon(n: AppNotification): string {
    return ICONS[n.type] ?? 'bell';
  }

  protected activate(n: AppNotification): void {
    this.store.markRead(n);
  }

  protected remove(n: AppNotification, event: Event): void {
    event.stopPropagation();
    this.store.remove(n);
  }

  protected ago(value: string): string {
    const seconds = Math.max(0, Math.round((Date.now() - parseUtc(value)) / 1000));
    if (seconds < 60) return 'just now';
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
    return new Date(parseUtc(value)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  protected fullDate(value: string): string {
    return new Date(parseUtc(value)).toLocaleString();
  }
}
