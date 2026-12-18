import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { NotificationsStore } from './notifications.store';

/**
 * How many direct messages the signed-in user hasn't read (the dot on the Friends link and the Messages button).
 * Every new message also creates a notification, so instead of polling on its own this count is refreshed
 * whenever the notification bell's unread count changes.
 */
@Injectable({ providedIn: 'root' })
export class MessagesStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationsStore);

  readonly unread = signal(0);
  private readonly userId = computed(() => this.auth.user()?.userId ?? null);

  constructor() {
    effect(() => {
      const user = this.userId();
      this.notifications.unread();
      untracked(() => (user ? this.refresh() : this.unread.set(0)));
    });
  }

  async refresh(): Promise<void> {
    if (!this.auth.isLoggedIn()) return;
    try {
      this.unread.set(await this.api.get<number>('/api/messages/unread-count'));
    } catch {
      // A hint only; keep the last known value.
    }
  }

  /** Called after a conversation was marked read, so the dot updates without another request. */
  markedRead(count: number): void {
    if (count > 0) this.unread.update((n) => Math.max(0, n - count));
  }
}
